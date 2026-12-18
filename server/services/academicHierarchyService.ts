import type { DatabaseSync } from 'node:sqlite';
import { runInTransaction } from '../db.ts';
import { auditLog, isSafeExternalUrl } from '../security.ts';
import { slugifyCatalogName } from '../palestinianCatalog.ts';
import {
  normalizeAcademicName,
  normalizeCatalogRegion,
  normalizeInstitutionType,
  normalizeVerificationStatus,
} from '../utils/catalogHelpers.ts';

export interface MajorDuplicateRow {
  id: number;
  name_ar: string;
  name_en: string;
  department_id: number;
  department_name_ar: string;
  department_name_en: string;
  faculty_id: number;
  faculty_name_ar: string;
  faculty_name_en: string;
  university_id: number;
  university_name_ar: string;
  university_name_en: string;
}

export function scanMajorDuplicates(db: DatabaseSync) {
  const rows = db
    .prepare(
      `SELECT m.id, m.name_ar, m.name_en, d.id AS department_id, d.name_ar AS department_name_ar, d.name_en AS department_name_en,
              f.id AS faculty_id, f.name_ar AS faculty_name_ar, f.name_en AS faculty_name_en,
              u.id AS university_id, u.name_ar AS university_name_ar, u.name_en AS university_name_en
       FROM majors m
       JOIN departments d ON d.id = m.department_id
       JOIN faculties f ON f.id = d.faculty_id
       JOIN universities u ON u.id = f.university_id
       ORDER BY u.id ASC, m.id ASC`
    )
    .all() as unknown as MajorDuplicateRow[];

  const withinUniBuckets = new Map<string, MajorDuplicateRow[]>();
  const globalBuckets = new Map<string, MajorDuplicateRow[]>();

  for (const r of rows) {
    const normEn = normalizeAcademicName(r.name_en);
    const normAr = normalizeAcademicName(r.name_ar);
    const baseKey = normEn || normAr;
    const uniKey = `${r.university_id}::${baseKey}`;

    const listU = withinUniBuckets.get(uniKey) ?? [];
    listU.push(r);
    withinUniBuckets.set(uniKey, listU);

    const listG = globalBuckets.get(baseKey) ?? [];
    listG.push(r);
    globalBuckets.set(baseKey, listG);
  }

  const withinUniversityDuplicates = Array.from(withinUniBuckets.values())
    .filter((items) => items.length > 1)
    .map((items) => ({
      scope: 'same_university' as const,
      normalizedName: normalizeAcademicName(items[0].name_en),
      universityId: items[0].university_id,
      universityNameAr: items[0].university_name_ar,
      universityNameEn: items[0].university_name_en,
      count: items.length,
      items,
    }));

  const sharedAcrossUniversities = Array.from(globalBuckets.values())
    .filter((items) => new Set(items.map((i) => i.university_id)).size > 1)
    .map((items) => ({
      scope: 'cross_university' as const,
      normalizedName: normalizeAcademicName(items[0].name_en),
      universityCount: new Set(items.map((i) => i.university_id)).size,
      count: items.length,
      sampleNameAr: items[0].name_ar,
      sampleNameEn: items[0].name_en,
    }))
    .sort((a, b) => b.universityCount - a.universityCount)
    .slice(0, 30);

  return {
    withinUniversityDuplicates,
    sharedAcrossUniversities,
    totalMajorsScanned: rows.length,
  };
}

export function importAcademicCatalogRows(
  db: DatabaseSync,
  actorUserId: number,
  format: 'csv' | 'json',
  rows: Array<Record<string, unknown>>,
  defaultSourceName: string,
  defaultSourceUrl: string
) {
  const nowIso = new Date().toISOString();

  return runInTransaction(db, () => {
    let country = db.prepare("SELECT id FROM countries WHERE code = 'PS' LIMIT 1").get() as { id: number } | undefined;
    if (!country) {
      const ci = db
        .prepare("INSERT INTO countries (code, name_ar, name_en, status) VALUES ('PS', 'فلسطين', 'Palestine', 'published')")
        .run();
      country = { id: Number(ci.lastInsertRowid) };
    }

    let createdPrograms = 0;
    let skippedDuplicates = 0;
    const errors: Array<{ row: number; reason: string }> = [];

    rows.forEach((raw, idx) => {
      const uniAr = String(raw.university_ar ?? raw.universityAr ?? '').trim();
      const uniEn = String(raw.university_en ?? raw.universityEn ?? '').trim();
      const facAr = String(raw.faculty_ar ?? raw.facultyAr ?? '').trim();
      const facEn = String(raw.faculty_en ?? raw.facultyEn ?? '').trim();
      const deptAr = String(raw.department_ar ?? raw.departmentAr ?? '').trim();
      const deptEn = String(raw.department_en ?? raw.departmentEn ?? '').trim();
      const majorAr = String(raw.major_ar ?? raw.majorAr ?? '').trim();
      const majorEn = String(raw.major_en ?? raw.majorEn ?? '').trim();
      const degCodeRaw = String(raw.degree_code ?? raw.degreeCode ?? 'bachelor').trim().toLowerCase();
      const degCode = degCodeRaw === 'diploma' || degCodeRaw === 'master' ? degCodeRaw : 'bachelor';
      const region = normalizeCatalogRegion(raw.region, 'gaza');
      const instType = normalizeInstitutionType(raw.institution_type ?? raw.institutionType, 'university');
      const verStatus = normalizeVerificationStatus(raw.verification_status ?? raw.verificationStatus, 'verified');
      const isVerified = verStatus === 'verified';
      const govAr = String(raw.governorate_ar ?? raw.governorateAr ?? '').trim().slice(0, 120);
      const govEn = String(raw.governorate_en ?? raw.governorateEn ?? '').trim().slice(0, 120);
      const srcUrl = String(raw.source_url ?? raw.sourceUrl ?? defaultSourceUrl).trim();
      const srcName = String(raw.source_name ?? raw.sourceName ?? defaultSourceName).trim() || 'Official Catalog Import';

      if (!uniAr || !uniEn || !facAr || !facEn || !deptAr || !deptEn || !majorAr || !majorEn) {
        errors.push({ row: idx + 1, reason: 'missing_required_fields' });
        return;
      }
      if (srcUrl && !isSafeExternalUrl(srcUrl)) {
        errors.push({ row: idx + 1, reason: 'invalid_source_url' });
        return;
      }

      let uni = db
        .prepare('SELECT id FROM universities WHERE LOWER(TRIM(name_en)) = LOWER(?) OR LOWER(TRIM(name_ar)) = LOWER(?)')
        .get(uniEn, uniAr) as { id: number } | undefined;
      if (!uni) {
        const officialSite = String(raw.official_website ?? raw.officialWebsite ?? '').trim();
        const safeSite = officialSite && isSafeExternalUrl(officialSite) ? officialSite : null;
        const uIns = db
          .prepare(
            `INSERT INTO universities (
               country_id, name_ar, name_en, slug, region, city, governorate_ar, governorate_en,
               institution_type, official_website, source_url, source_note, verification_status, verified_at, is_active, status
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            country!.id,
            uniAr,
            uniEn,
            slugifyCatalogName(uniEn),
            region,
            String(raw.city ?? '').trim(),
            govAr,
            govEn,
            instType,
            safeSite,
            srcUrl || safeSite,
            srcName,
            verStatus,
            isVerified ? nowIso : null,
            isVerified ? 1 : 0,
            isVerified ? 'published' : 'draft'
          );
        uni = { id: Number(uIns.lastInsertRowid) };
      }

      let col = db
        .prepare('SELECT id FROM colleges WHERE university_id = ? AND (LOWER(TRIM(name_en)) = LOWER(?) OR LOWER(TRIM(name_ar)) = LOWER(?))')
        .get(uni.id, facEn, facAr) as { id: number } | undefined;
      if (!col) {
        const cIns = db
          .prepare('INSERT INTO colleges (university_id, name_ar, name_en, status) VALUES (?, ?, ?, ?)')
          .run(uni.id, facAr, facEn, isVerified ? 'published' : 'draft');
        col = { id: Number(cIns.lastInsertRowid) };
      }

      let fac = db
        .prepare('SELECT id FROM faculties WHERE university_id = ? AND (LOWER(TRIM(name_en)) = LOWER(?) OR LOWER(TRIM(name_ar)) = LOWER(?))')
        .get(uni.id, facEn, facAr) as { id: number } | undefined;
      if (!fac) {
        const fIns = db
          .prepare(
            `INSERT INTO faculties (
               university_id, legacy_college_id, name_ar, name_en, slug,
               verification_status, source_name, source_url, verified_at, is_active, status, created_at, updated_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            uni.id,
            col.id,
            facAr,
            facEn,
            slugifyCatalogName(facEn),
            verStatus,
            srcName.slice(0, 200),
            srcUrl ? srcUrl.slice(0, 500) : null,
            isVerified ? nowIso : null,
            isVerified ? 1 : 0,
            isVerified ? 'published' : 'draft',
            nowIso,
            nowIso
          );
        fac = { id: Number(fIns.lastInsertRowid) };
      }

      let dept = db
        .prepare('SELECT id FROM departments WHERE faculty_id = ? AND (LOWER(TRIM(name_en)) = LOWER(?) OR LOWER(TRIM(name_ar)) = LOWER(?))')
        .get(fac.id, deptEn, deptAr) as { id: number } | undefined;
      if (!dept) {
        const dIns = db
          .prepare(
            `INSERT INTO departments (
               faculty_id, name_ar, name_en, slug,
               verification_status, source_url, verified_at, is_active, status, created_at, updated_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            fac.id,
            deptAr,
            deptEn,
            slugifyCatalogName(deptEn),
            verStatus,
            srcUrl ? srcUrl.slice(0, 500) : null,
            isVerified ? nowIso : null,
            isVerified ? 1 : 0,
            isVerified ? 'published' : 'draft',
            nowIso,
            nowIso
          );
        dept = { id: Number(dIns.lastInsertRowid) };
      }

      let maj = db
        .prepare('SELECT id FROM majors WHERE department_id = ? AND (LOWER(TRIM(name_en)) = LOWER(?) OR LOWER(TRIM(name_ar)) = LOWER(?))')
        .get(dept.id, majorEn, majorAr) as { id: number } | undefined;
      if (!maj) {
        const mIns = db
          .prepare(
            `INSERT INTO majors (
               department_id, name_ar, name_en, slug,
               verification_status, source_name, source_url, verified_at, is_active, status, created_at, updated_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            dept.id,
            majorAr,
            majorEn,
            slugifyCatalogName(majorEn),
            verStatus,
            srcName.slice(0, 200),
            srcUrl ? srcUrl.slice(0, 500) : null,
            isVerified ? nowIso : null,
            isVerified ? 1 : 0,
            isVerified ? 'published' : 'draft',
            nowIso,
            nowIso
          );
        maj = { id: Number(mIns.lastInsertRowid) };
      }

      let deg = db.prepare('SELECT id FROM academic_degrees WHERE code = ?').get(degCode) as { id: number } | undefined;
      if (!deg) {
        const degNames: Record<string, [string, string, number]> = {
          diploma: ['دبلوم متوسط / مهني', 'Diploma', 1],
          bachelor: ['بكالوريوس', 'Bachelor', 2],
          master: ['ماجستير', 'Master', 3],
        };
        const [dar, den, ord] = degNames[degCode];
        const di = db
          .prepare('INSERT INTO academic_degrees (code, name_ar, name_en, sort_order, is_active) VALUES (?, ?, ?, ?, 1)')
          .run(degCode, dar, den, ord);
        deg = { id: Number(di.lastInsertRowid) };
      }

      const existsProg = db
        .prepare('SELECT id FROM academic_programs WHERE university_id = ? AND major_id = ? AND academic_degree_id = ?')
        .get(uni.id, maj.id, deg.id);
      if (existsProg) {
        skippedDuplicates++;
        return;
      }

      const lpIns = db
        .prepare('INSERT INTO programs (college_id, degree_id, name_ar, name_en, status) VALUES (?, ?, ?, ?, ?)')
        .run(col.id, deg.id, majorAr, majorEn, isVerified ? 'published' : 'draft');
      const credits = Number(raw.credits ?? raw.total_credits ?? (degCode === 'diploma' ? 72 : degCode === 'master' ? 36 : 132));
      const years = Number(raw.study_years ?? raw.studyYears ?? (degCode === 'diploma' ? 2 : degCode === 'master' ? 2 : 4));

      const apIns = db
        .prepare(
          `INSERT INTO academic_programs
           (university_id, major_id, academic_degree_id, legacy_program_id, total_credits, study_years, language,
            verification_status, verified_at, is_active, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          uni.id,
          maj.id,
          deg.id,
          Number(lpIns.lastInsertRowid),
          credits,
          years,
          'ar',
          verStatus,
          isVerified ? nowIso : null,
          isVerified ? 1 : 0,
          isVerified ? 'published' : 'draft',
          nowIso,
          nowIso
        );

      if (srcUrl) {
        db.prepare(
          `INSERT INTO academic_program_sources
           (academic_program_id, source_name, source_url, source_type, verification_status, verified_at, created_at, updated_at)
           VALUES (?, ?, ?, 'official_catalog', ?, ?, ?, ?)`
        ).run(Number(apIns.lastInsertRowid), srcName.slice(0, 200), srcUrl.slice(0, 500), verStatus, isVerified ? nowIso : null, nowIso, nowIso);
      }
      createdPrograms++;
    });

    auditLog(db, actorUserId, 'v1_catalog_imported', 'academic_catalog', format, {
      processed: rows.length,
      createdPrograms,
      skippedDuplicates,
      errorCount: errors.length,
    });

    return { processed: rows.length, createdPrograms, skippedDuplicates, errors };
  });
}
