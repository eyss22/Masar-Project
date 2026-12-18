import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { runInTransaction } from '../db.ts';
import {
  auditLog,
  isSafeExternalUrl,
  requireAdmin,
  type AuthenticatedRequest,
} from '../security.ts';
import { slugifyCatalogName } from '../palestinianCatalog.ts';
import {
  escapeLikePattern,
  hasNormalizedNameConflict,
  normalizeCatalogRegion,
  normalizeInstitutionType,
  normalizeVerificationStatus,
  parseCsvRows,
  parsePagination,
} from '../utils/catalogHelpers.ts';
import {
  importAcademicCatalogRows,
  scanMajorDuplicates,
} from '../services/academicHierarchyService.ts';
import { buildOpenApiSpec, renderApiDocsHtml } from './v1Docs.ts';

function resolveRequestOrigin(req: { protocol: string; get: (name: string) => string | undefined }): string {
  const host = (req.get('x-forwarded-host') || req.get('host') || 'localhost:3000').split(',')[0].trim();
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  const safeHost = host.replace(/[^a-zA-Z0-9.:-]/g, '') || 'localhost:3000';
  const safeProto = proto === 'https' ? 'https' : 'http';
  return `${safeProto}://${safeHost}`;
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function isAdminUser(req: AuthenticatedRequest): boolean {
  return req.authUser?.role === 'super_admin';
}

function attachSourcesToPrograms(db: DatabaseSync, programs: Array<Record<string, unknown>>) {
  if (programs.length === 0) return [];
  const ids = programs.map((p) => Number(p.id));
  const placeholders = ids.map(() => '?').join(',');
  const sourceRows = db
    .prepare(
      `SELECT id, academic_program_id, source_name, source_url, source_type, verification_status, verified_at, notes
       FROM academic_program_sources
       WHERE academic_program_id IN (${placeholders})
       ORDER BY id ASC`
    )
    .all(...ids) as Array<Record<string, unknown>>;

  const sourceMap = new Map<number, Array<Record<string, unknown>>>();
  for (const s of sourceRows) {
    const pid = Number(s.academic_program_id);
    const list = sourceMap.get(pid) ?? [];
    list.push(s);
    sourceMap.set(pid, list);
  }

  return programs.map((p) => ({
    ...p,
    sources: sourceMap.get(Number(p.id)) ?? [],
  }));
}

export function createV1Router(): Router {
  const router = Router();

  // Scoped CORS + Cache-Control ONLY for public read-only catalog & discovery endpoints
  router.use((req, res, next) => {
    const isAdminOrPrivate = req.path.startsWith('/admin') || req.path.startsWith('/student');
    if (!isAdminOrPrivate && (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      if (req.query.includeInactive !== 'true' && req.query.activeOnly !== 'false') {
        res.setHeader('Cache-Control', 'public, max-age=300');
      }
    }
    next();
  });

  // =========================================================================
  // API Discovery, OpenAPI 3.0 Spec, Interactive Docs & Portable Catalog Export
  // =========================================================================

  router.get('/', (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const origin = resolveRequestOrigin(req);
    const counts = {
      universities: (
        db
          .prepare(
            "SELECT COUNT(*) AS c FROM universities WHERE status = 'published' AND is_active = 1 AND COALESCE(verification_status, 'verified') = 'verified'"
          )
          .get() as { c: number }
      ).c,
      faculties: (
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM faculties f
             JOIN universities u ON u.id = f.university_id
             WHERE f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified'
               AND u.status = 'published' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'`
          )
          .get() as { c: number }
      ).c,
      departments: (
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM departments d
             JOIN faculties f ON f.id = d.faculty_id
             JOIN universities u ON u.id = f.university_id
             WHERE d.status = 'published' AND d.is_active = 1 AND COALESCE(d.verification_status, 'verified') = 'verified'
               AND f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified'
               AND u.status = 'published' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'`
          )
          .get() as { c: number }
      ).c,
      majors: (
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM majors m
             JOIN departments d ON d.id = m.department_id
             JOIN faculties f ON f.id = d.faculty_id
             JOIN universities u ON u.id = f.university_id
             WHERE m.status = 'published' AND m.is_active = 1 AND COALESCE(m.verification_status, 'verified') = 'verified'
               AND d.status = 'published' AND d.is_active = 1 AND COALESCE(d.verification_status, 'verified') = 'verified'
               AND f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified'
               AND u.status = 'published' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'`
          )
          .get() as { c: number }
      ).c,
      academicPrograms: (
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM academic_programs ap
             JOIN majors m ON m.id = ap.major_id
             JOIN departments d ON d.id = m.department_id
             JOIN faculties f ON f.id = d.faculty_id
             JOIN universities u ON u.id = ap.university_id
             WHERE ap.status = 'published' AND ap.is_active = 1 AND COALESCE(ap.verification_status, 'verified') = 'verified'
               AND m.is_active = 1 AND COALESCE(m.verification_status, 'verified') = 'verified'
               AND d.is_active = 1 AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified'
               AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'`
          )
          .get() as { c: number }
      ).c,
    };

    res.json({
      service: 'masar-palestinian-academic-api',
      version: '1.0.0',
      corsPublicRead: true,
      baseUrl: `${origin}/api/v1`,
      docsUrl: `${origin}/api/docs`,
      openApiUrl: `${origin}/api/v1/openapi.json`,
      exportUrls: {
        json: `${origin}/api/v1/catalog/export?format=json`,
        csv: `${origin}/api/v1/catalog/export?format=csv`,
      },
      regions: ['gaza', 'west_bank', 'jerusalem', 'national'],
      counts,
      endpoints: {
        universities: '/api/v1/universities',
        universityDetail: '/api/v1/universities/{id}',
        universityFaculties: '/api/v1/universities/{id}/faculties',
        facultyDepartments: '/api/v1/faculties/{id}/departments',
        facultyMajors: '/api/v1/faculties/{id}/majors',
        departmentMajors: '/api/v1/departments/{id}/majors',
        majors: '/api/v1/majors',
        academicDegrees: '/api/v1/academic-degrees',
        academicPrograms: '/api/v1/academic-programs',
        catalogExport: '/api/v1/catalog/export',
        openApi: '/api/v1/openapi.json',
      },
    });
  });

  router.get('/openapi.json', (req, res) => {
    res.json(buildOpenApiSpec(resolveRequestOrigin(req)));
  });

  router.get('/docs', (req, res) => {
    res.type('html').send(renderApiDocsHtml(resolveRequestOrigin(req)));
  });

  router.get('/catalog/export', (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const region = String(req.query.region ?? '').trim().toLowerCase();
    const format = String(req.query.format ?? 'json').trim().toLowerCase();
    const hasRegion = region === 'gaza' || region === 'west_bank' || region === 'jerusalem' || region === 'national';

    const flatRows = db
      .prepare(
        `SELECT u.id AS university_id, u.slug AS university_slug, u.name_ar AS university_ar, u.name_en AS university_en,
                u.region, u.city, u.governorate_ar, u.governorate_en, u.institution_type, u.official_website,
                f.id AS faculty_id, f.name_ar AS faculty_ar, f.name_en AS faculty_en,
                d.id AS department_id, d.name_ar AS department_ar, d.name_en AS department_en,
                m.id AS major_id, m.name_ar AS major_ar, m.name_en AS major_en,
                deg.code AS degree_code, deg.name_ar AS degree_ar, deg.name_en AS degree_en,
                ap.id AS academic_program_id, ap.total_credits, ap.study_years, ap.language,
                COALESCE(u.source_url, f.source_url, m.source_url) AS source_url
         FROM academic_programs ap
         JOIN universities u ON u.id = ap.university_id
         JOIN majors m ON m.id = ap.major_id
         JOIN departments d ON d.id = m.department_id
         JOIN faculties f ON f.id = d.faculty_id
         JOIN academic_degrees deg ON deg.id = ap.academic_degree_id
         WHERE u.status = 'published' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'
           AND f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified'
           AND d.status = 'published' AND d.is_active = 1 AND COALESCE(d.verification_status, 'verified') = 'verified'
           AND m.status = 'published' AND m.is_active = 1 AND COALESCE(m.verification_status, 'verified') = 'verified'
           AND ap.status = 'published' AND ap.is_active = 1 AND COALESCE(ap.verification_status, 'verified') = 'verified'
           ${hasRegion ? 'AND u.region = ?' : ''}
         ORDER BY CASE u.region WHEN 'gaza' THEN 1 WHEN 'west_bank' THEN 2 WHEN 'jerusalem' THEN 3 ELSE 4 END,
                  u.id ASC, f.id ASC, d.id ASC, m.id ASC, deg.sort_order ASC`
      )
      .all(...(hasRegion ? [region] : [])) as Array<Record<string, unknown>>;

    if (format === 'csv') {
      const headers = [
        'university_ar',
        'university_en',
        'region',
        'city',
        'governorate_ar',
        'institution_type',
        'official_website',
        'faculty_ar',
        'faculty_en',
        'department_ar',
        'department_en',
        'major_ar',
        'major_en',
        'degree_code',
        'credits',
        'study_years',
        'language',
        'source_url',
      ];
      const lines = [headers.join(',')];
      for (const r of flatRows) {
        lines.push(
          [
            csvCell(r.university_ar),
            csvCell(r.university_en),
            csvCell(r.region),
            csvCell(r.city),
            csvCell(r.governorate_ar),
            csvCell(r.institution_type),
            csvCell(r.official_website),
            csvCell(r.faculty_ar),
            csvCell(r.faculty_en),
            csvCell(r.department_ar),
            csvCell(r.department_en),
            csvCell(r.major_ar),
            csvCell(r.major_en),
            csvCell(r.degree_code),
            csvCell(r.total_credits),
            csvCell(r.study_years),
            csvCell(r.language),
            csvCell(r.source_url),
          ].join(',')
        );
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="masar-palestinian-catalog.csv"');
      res.send('\uFEFF' + lines.join('\n'));
      return;
    }

    const uniMap = new Map<number, {
      id: number;
      slug: unknown;
      name_ar: unknown;
      name_en: unknown;
      region: unknown;
      city: unknown;
      governorate_ar: unknown;
      governorate_en: unknown;
      institution_type: unknown;
      official_website: unknown;
      faculties: Map<number, {
        id: number;
        name_ar: unknown;
        name_en: unknown;
        departments: Map<number, {
          id: number;
          name_ar: unknown;
          name_en: unknown;
          majors: Map<number, {
            id: number;
            name_ar: unknown;
            name_en: unknown;
            programs: Array<Record<string, unknown>>;
          }>;
        }>;
      }>;
    }>();

    for (const r of flatRows) {
      const uid = Number(r.university_id);
      let u = uniMap.get(uid);
      if (!u) {
        u = {
          id: uid,
          slug: r.university_slug,
          name_ar: r.university_ar,
          name_en: r.university_en,
          region: r.region,
          city: r.city,
          governorate_ar: r.governorate_ar,
          governorate_en: r.governorate_en,
          institution_type: r.institution_type,
          official_website: r.official_website,
          faculties: new Map(),
        };
        uniMap.set(uid, u);
      }
      const fid = Number(r.faculty_id);
      let f = u.faculties.get(fid);
      if (!f) {
        f = { id: fid, name_ar: r.faculty_ar, name_en: r.faculty_en, departments: new Map() };
        u.faculties.set(fid, f);
      }
      const did = Number(r.department_id);
      let d = f.departments.get(did);
      if (!d) {
        d = { id: did, name_ar: r.department_ar, name_en: r.department_en, majors: new Map() };
        f.departments.set(did, d);
      }
      const mid = Number(r.major_id);
      let m = d.majors.get(mid);
      if (!m) {
        m = { id: mid, name_ar: r.major_ar, name_en: r.major_en, programs: [] };
        d.majors.set(mid, m);
      }
      m.programs.push({
        id: r.academic_program_id,
        degree_code: r.degree_code,
        degree_ar: r.degree_ar,
        degree_en: r.degree_en,
        total_credits: r.total_credits,
        study_years: r.study_years,
        language: r.language,
        source_url: r.source_url,
      });
    }

    const universities = Array.from(uniMap.values()).map((u) => ({
      ...u,
      faculties: Array.from(u.faculties.values()).map((f) => ({
        ...f,
        departments: Array.from(f.departments.values()).map((d) => ({
          ...d,
          majors: Array.from(d.majors.values()),
        })),
      })),
    }));

    res.json({
      exportedAt: new Date().toISOString(),
      regionFilter: hasRegion ? region : 'all',
      totalPrograms: flatRows.length,
      totalUniversities: universities.length,
      universities,
    });
  });

  // =========================================================================
  // Public Academic Hierarchy Read Endpoints (/api/v1/*)
  // =========================================================================

  router.get('/universities', (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const q = String(req.query.q ?? '').trim();
    const region = String(req.query.region ?? '').trim().toLowerCase();
    const verificationFilter = String(req.query.verificationStatus ?? '').trim().toLowerCase();
    const countryId = req.query.countryId ? Number(req.query.countryId) : null;
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const { page, perPage, offset } = parsePagination(req.query as Record<string, unknown>, 50, 200);

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (!includeInactive) {
      conditions.push("u.status = 'published' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'");
    } else if (verificationFilter === 'verified' || verificationFilter === 'pending_review' || verificationFilter === 'incomplete') {
      conditions.push("COALESCE(u.verification_status, 'verified') = ?");
      params.push(verificationFilter);
    }
    if (region === 'gaza' || region === 'west_bank' || region === 'jerusalem' || region === 'national') {
      conditions.push('u.region = ?');
      params.push(region);
    }
    if (countryId && Number.isInteger(countryId) && countryId > 0) {
      conditions.push('u.country_id = ?');
      params.push(countryId);
    }
    if (q) {
      const pattern = `%${escapeLikePattern(q.toLowerCase())}%`;
      conditions.push(
        "(LOWER(u.name_ar) LIKE ? ESCAPE '\\' OR LOWER(u.name_en) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(u.city, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(u.governorate_ar, '')) LIKE ? ESCAPE '\\')"
      );
      params.push(pattern, pattern, pattern, pattern);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM universities u ${where}`).get(...params) as { cnt: number }
    ).cnt;

    const facWhere = includeInactive
      ? 'f.university_id = u.id'
      : "f.university_id = u.id AND f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified'";
    const progWhere = includeInactive
      ? 'ap.university_id = u.id'
      : "ap.university_id = u.id AND ap.status = 'published' AND ap.is_active = 1 AND COALESCE(ap.verification_status, 'verified') = 'verified'";

    const data = db
      .prepare(
        `SELECT u.id, u.country_id, u.name_ar, u.name_en, u.slug, u.region, u.city,
                u.governorate_ar, u.governorate_en, u.institution_type,
                u.official_website, u.source_url, u.source_note,
                COALESCE(u.verification_status, 'verified') AS verification_status, u.verified_at,
                u.is_active, u.status,
                (SELECT COUNT(*) FROM faculties f WHERE ${facWhere}) AS faculties_count,
                (SELECT COUNT(*) FROM academic_programs ap WHERE ${progWhere}) AS programs_count
         FROM universities u
         ${where}
         ORDER BY CASE u.region WHEN 'gaza' THEN 1 WHEN 'west_bank' THEN 2 WHEN 'jerusalem' THEN 3 ELSE 4 END, u.id ASC
         LIMIT ? OFFSET ?`
      )
      .all(...params, perPage, offset);

    res.json({
      data,
      meta: { total, page, perPage, lastPage: Math.max(1, Math.ceil(total / perPage)) },
    });
  });

  router.get('/universities/:id', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const uniId = Number(req.params.id);
    if (!Number.isInteger(uniId) || uniId <= 0) {
      res.status(400).json({ error: 'invalid_university_id' });
      return;
    }

    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const university = db
      .prepare(
        `SELECT id, country_id, name_ar, name_en, slug, region, city,
                governorate_ar, governorate_en, institution_type,
                official_website, source_url, source_note,
                COALESCE(verification_status, 'verified') AS verification_status, verified_at,
                is_active, status
         FROM universities WHERE id = ? ${includeInactive ? '' : "AND status = 'published' AND is_active = 1 AND COALESCE(verification_status, 'verified') = 'verified'"}`
      )
      .get(uniId) as Record<string, unknown> | undefined;

    if (!university) {
      res.status(404).json({ error: 'university_not_found' });
      return;
    }

    const facFilter = includeInactive
      ? ''
      : "AND f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified'";
    const deptFilter = includeInactive
      ? ''
      : "AND d.status = 'published' AND d.is_active = 1 AND COALESCE(d.verification_status, 'verified') = 'verified'";

    const faculties = db
      .prepare(
        `SELECT f.id, f.university_id, f.legacy_college_id, f.name_ar, f.name_en, f.slug,
                COALESCE(f.verification_status, 'verified') AS verification_status, f.source_name, f.source_url, f.verified_at,
                f.is_active, f.status,
                (SELECT COUNT(*) FROM departments d WHERE d.faculty_id = f.id ${deptFilter}) AS departments_count
         FROM faculties f
         WHERE f.university_id = ? ${facFilter}
         ORDER BY f.id ASC`
      )
      .all(uniId);

    res.json({ data: { ...university, faculties } });
  });

  router.get('/universities/:id/faculties', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const uniId = Number(req.params.id);
    if (!Number.isInteger(uniId) || uniId <= 0) {
      res.status(400).json({ error: 'invalid_university_id' });
      return;
    }
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const university = db
      .prepare(
        `SELECT id, name_ar, name_en, region, governorate_ar, governorate_en, institution_type,
                COALESCE(verification_status, 'verified') AS verification_status
         FROM universities
         WHERE id = ? ${includeInactive ? '' : "AND status = 'published' AND is_active = 1 AND COALESCE(verification_status, 'verified') = 'verified'"}`
      )
      .get(uniId) as Record<string, unknown> | undefined;
    if (!university) {
      res.status(404).json({ error: 'university_not_found' });
      return;
    }

    const q = String(req.query.q ?? '').trim();
    const conditions = ['f.university_id = ?'];
    const params: Array<string | number> = [uniId];
    if (!includeInactive) {
      conditions.push("f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified'");
    }
    if (q) {
      const pattern = `%${escapeLikePattern(q.toLowerCase())}%`;
      conditions.push("(LOWER(f.name_ar) LIKE ? ESCAPE '\\' OR LOWER(f.name_en) LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern);
    }

    const deptFilter = includeInactive
      ? ''
      : "AND d.status = 'published' AND d.is_active = 1 AND COALESCE(d.verification_status, 'verified') = 'verified'";
    const majFilter = includeInactive
      ? ''
      : "AND m.status = 'published' AND m.is_active = 1 AND COALESCE(m.verification_status, 'verified') = 'verified'";

    const data = db
      .prepare(
        `SELECT f.id, f.university_id, f.legacy_college_id, f.name_ar, f.name_en, f.slug,
                COALESCE(f.verification_status, 'verified') AS verification_status, f.source_name, f.source_url, f.verified_at,
                f.is_active, f.status,
                (SELECT COUNT(*) FROM departments d WHERE d.faculty_id = f.id ${deptFilter}) AS departments_count,
                (SELECT COUNT(*) FROM majors m JOIN departments d ON d.id = m.department_id WHERE d.faculty_id = f.id ${deptFilter} ${majFilter}) AS majors_count
         FROM faculties f
         WHERE ${conditions.join(' AND ')}
         ORDER BY f.id ASC`
      )
      .all(...params);

    res.json({ data, university });
  });

  router.get('/faculties/:id/departments', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const facultyId = Number(req.params.id);
    if (!Number.isInteger(facultyId) || facultyId <= 0) {
      res.status(400).json({ error: 'invalid_faculty' });
      return;
    }
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const faculty = db
      .prepare(
        `SELECT f.id, f.university_id, f.name_ar, f.name_en, COALESCE(f.verification_status, 'verified') AS verification_status
         FROM faculties f
         JOIN universities u ON u.id = f.university_id
         WHERE f.id = ? ${includeInactive ? '' : "AND f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified' AND u.status = 'published' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'"}`
      )
      .get(facultyId) as Record<string, unknown> | undefined;
    if (!faculty) {
      res.status(404).json({ error: 'faculty_not_found' });
      return;
    }

    const q = String(req.query.q ?? '').trim();
    const conditions = ['d.faculty_id = ?'];
    const params: Array<string | number> = [facultyId];
    if (!includeInactive) {
      conditions.push("d.status = 'published' AND d.is_active = 1 AND COALESCE(d.verification_status, 'verified') = 'verified'");
    }
    if (q) {
      const pattern = `%${escapeLikePattern(q.toLowerCase())}%`;
      conditions.push("(LOWER(d.name_ar) LIKE ? ESCAPE '\\' OR LOWER(d.name_en) LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern);
    }

    const data = db
      .prepare(
        `SELECT d.id, d.faculty_id, d.name_ar, d.name_en, d.slug,
                COALESCE(d.verification_status, 'verified') AS verification_status,
                d.is_active, d.status,
                (SELECT COUNT(*) FROM majors m WHERE m.department_id = d.id ${includeInactive ? '' : "AND m.status = 'published' AND m.is_active = 1 AND COALESCE(m.verification_status, 'verified') = 'verified'"}) AS majors_count
         FROM departments d
         WHERE ${conditions.join(' AND ')}
         ORDER BY d.id ASC`
      )
      .all(...params);

    res.json({ data, faculty });
  });

  // Direct Faculty (College) -> Majors (Specializations) dependent cascade for students & admins
  router.get('/faculties/:id/majors', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const facultyId = Number(req.params.id);
    if (!Number.isInteger(facultyId) || facultyId <= 0) {
      res.status(400).json({ error: 'invalid_faculty' });
      return;
    }
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const degreeId = req.query.degreeId ? Number(req.query.degreeId) : null;

    const faculty = db
      .prepare(
        `SELECT f.id, f.university_id, f.name_ar, f.name_en,
                COALESCE(f.verification_status, 'verified') AS verification_status,
                f.source_name, f.source_url, f.verified_at
         FROM faculties f
         JOIN universities u ON u.id = f.university_id
         WHERE f.id = ? ${includeInactive ? '' : "AND f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified' AND u.status = 'published' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'"}`
      )
      .get(facultyId) as Record<string, unknown> | undefined;

    if (!faculty) {
      res.status(404).json({ error: 'faculty_not_found' });
      return;
    }

    const q = String(req.query.q ?? '').trim();
    const conditions = ['d.faculty_id = ?'];
    const params: Array<string | number> = [facultyId];
    if (!includeInactive) {
      conditions.push(
        "m.status = 'published' AND m.is_active = 1 AND COALESCE(m.verification_status, 'verified') = 'verified' AND d.status = 'published' AND d.is_active = 1 AND COALESCE(d.verification_status, 'verified') = 'verified'"
      );
      conditions.push(
        "EXISTS (SELECT 1 FROM academic_programs ap WHERE ap.major_id = m.id AND ap.status = 'published' AND ap.is_active = 1 AND COALESCE(ap.verification_status, 'verified') = 'verified')"
      );
    }
    if (degreeId && Number.isInteger(degreeId) && degreeId > 0) {
      conditions.push(
        `EXISTS (SELECT 1 FROM academic_programs ap WHERE ap.major_id = m.id AND ap.academic_degree_id = ? ${
          includeInactive ? '' : "AND ap.status = 'published' AND ap.is_active = 1 AND COALESCE(ap.verification_status, 'verified') = 'verified'"
        })`
      );
      params.push(degreeId);
    }
    if (q) {
      const pattern = `%${escapeLikePattern(q.toLowerCase())}%`;
      conditions.push("(LOWER(m.name_ar) LIKE ? ESCAPE '\\' OR LOWER(m.name_en) LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern);
    }

    const majors = db
      .prepare(
        `SELECT m.id, m.department_id, m.name_ar, m.name_en, m.slug,
                COALESCE(m.verification_status, 'verified') AS verification_status,
                m.source_name, m.source_url, m.verified_at,
                m.is_active, m.status,
                d.name_ar AS department_name_ar, d.name_en AS department_name_en, d.faculty_id
         FROM majors m
         JOIN departments d ON d.id = m.department_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY m.id ASC`
      )
      .all(...params) as Array<Record<string, unknown>>;

    const majorIds = majors.map((m) => Number(m.id));
    const progMap = new Map<number, Array<Record<string, unknown>>>();
    if (majorIds.length > 0) {
      const ph = majorIds.map(() => '?').join(',');
      const progRows = db
        .prepare(
          `SELECT ap.id, ap.university_id, ap.major_id, ap.academic_degree_id, ap.legacy_program_id,
                  ap.total_credits, ap.study_years, ap.language,
                  COALESCE(ap.verification_status, 'verified') AS verification_status, ap.verified_at,
                  ap.is_active, ap.status,
                  deg.code AS degree_code, deg.name_ar AS degree_name_ar, deg.name_en AS degree_name_en
           FROM academic_programs ap
           JOIN academic_degrees deg ON deg.id = ap.academic_degree_id
           WHERE ap.major_id IN (${ph}) ${includeInactive ? '' : "AND ap.status = 'published' AND ap.is_active = 1 AND COALESCE(ap.verification_status, 'verified') = 'verified'"}
           ORDER BY deg.sort_order ASC, ap.id ASC`
        )
        .all(...majorIds) as Array<Record<string, unknown>>;
      for (const pr of progRows) {
        const mid = Number(pr.major_id);
        const list = progMap.get(mid) ?? [];
        list.push(pr);
        progMap.set(mid, list);
      }
    }

    const data = majors.map((m) => ({
      ...m,
      programs: progMap.get(Number(m.id)) ?? [],
    }));

    res.json({ data, faculty });
  });

  router.get('/departments/:id/majors', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const departmentId = Number(req.params.id);
    if (!Number.isInteger(departmentId) || departmentId <= 0) {
      res.status(400).json({ error: 'invalid_department' });
      return;
    }
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const degreeId = req.query.degreeId ? Number(req.query.degreeId) : null;

    const department = db
      .prepare(
        `SELECT d.id, d.faculty_id, f.university_id, d.name_ar, d.name_en
         FROM departments d
         JOIN faculties f ON f.id = d.faculty_id
         JOIN universities u ON u.id = f.university_id
         WHERE d.id = ? ${includeInactive ? '' : "AND d.status = 'published' AND d.is_active = 1 AND COALESCE(d.verification_status, 'verified') = 'verified' AND f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified' AND u.status = 'published' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'"}`
      )
      .get(departmentId) as Record<string, unknown> | undefined;
    if (!department) {
      res.status(404).json({ error: 'department_not_found' });
      return;
    }

    const q = String(req.query.q ?? '').trim();
    const conditions = ['m.department_id = ?'];
    const params: Array<string | number> = [departmentId];
    if (!includeInactive) {
      conditions.push("m.status = 'published' AND m.is_active = 1 AND COALESCE(m.verification_status, 'verified') = 'verified'");
    }
    if (degreeId && Number.isInteger(degreeId) && degreeId > 0) {
      conditions.push(
        `EXISTS (SELECT 1 FROM academic_programs ap WHERE ap.major_id = m.id AND ap.academic_degree_id = ? ${
          includeInactive ? '' : "AND ap.status = 'published' AND ap.is_active = 1 AND COALESCE(ap.verification_status, 'verified') = 'verified'"
        })`
      );
      params.push(degreeId);
    }
    if (q) {
      const pattern = `%${escapeLikePattern(q.toLowerCase())}%`;
      conditions.push("(LOWER(m.name_ar) LIKE ? ESCAPE '\\' OR LOWER(m.name_en) LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern);
    }

    const majors = db
      .prepare(
        `SELECT m.id, m.department_id, m.name_ar, m.name_en, m.slug,
                COALESCE(m.verification_status, 'verified') AS verification_status, m.source_name, m.source_url, m.verified_at,
                m.is_active, m.status
         FROM majors m
         WHERE ${conditions.join(' AND ')}
         ORDER BY m.id ASC`
      )
      .all(...params) as Array<Record<string, unknown>>;

    const majorIds = majors.map((m) => Number(m.id));
    const progMap = new Map<number, Array<Record<string, unknown>>>();
    if (majorIds.length > 0) {
      const ph = majorIds.map(() => '?').join(',');
      const progRows = db
        .prepare(
          `SELECT ap.id, ap.university_id, ap.major_id, ap.academic_degree_id, ap.legacy_program_id,
                  ap.total_credits, ap.study_years, ap.language,
                  COALESCE(ap.verification_status, 'verified') AS verification_status, ap.verified_at,
                  ap.is_active, ap.status,
                  deg.code AS degree_code, deg.name_ar AS degree_name_ar, deg.name_en AS degree_name_en
           FROM academic_programs ap
           JOIN academic_degrees deg ON deg.id = ap.academic_degree_id
           WHERE ap.major_id IN (${ph}) ${includeInactive ? '' : "AND ap.status = 'published' AND ap.is_active = 1 AND COALESCE(ap.verification_status, 'verified') = 'verified'"}
           ORDER BY deg.sort_order ASC, ap.id ASC`
        )
        .all(...majorIds) as Array<Record<string, unknown>>;
      for (const pr of progRows) {
        const mid = Number(pr.major_id);
        const list = progMap.get(mid) ?? [];
        list.push(pr);
        progMap.set(mid, list);
      }
    }

    const data = majors.map((m) => ({
      ...m,
      programs: progMap.get(Number(m.id)) ?? [],
    }));

    res.json({ data, department });
  });

  router.get('/majors', (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const q = String(req.query.q ?? '').trim();
    const universityId = req.query.universityId ? Number(req.query.universityId) : null;
    const facultyId = req.query.facultyId ? Number(req.query.facultyId) : null;
    const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;
    const degreeId = req.query.degreeId ? Number(req.query.degreeId) : null;
    const region = String(req.query.region ?? '').trim().toLowerCase();
    const { page, perPage, offset } = parsePagination(req.query as Record<string, unknown>, 50, 200);

    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (!includeInactive) {
      conditions.push(
        "m.status = 'published' AND m.is_active = 1 AND COALESCE(m.verification_status, 'verified') = 'verified' AND d.is_active = 1 AND COALESCE(d.verification_status, 'verified') = 'verified' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'"
      );
    }
    if (universityId) {
      conditions.push('f.university_id = ?');
      params.push(universityId);
    }
    if (facultyId) {
      conditions.push('d.faculty_id = ?');
      params.push(facultyId);
    }
    if (departmentId) {
      conditions.push('m.department_id = ?');
      params.push(departmentId);
    }
    if (region === 'gaza' || region === 'west_bank' || region === 'jerusalem' || region === 'national') {
      conditions.push('u.region = ?');
      params.push(region);
    }
    if (degreeId) {
      conditions.push('EXISTS (SELECT 1 FROM academic_programs ap WHERE ap.major_id = m.id AND ap.academic_degree_id = ?)');
      params.push(degreeId);
    }
    if (q) {
      const pattern = `%${escapeLikePattern(q.toLowerCase())}%`;
      conditions.push(
        "(LOWER(m.name_ar) LIKE ? ESCAPE '\\' OR LOWER(m.name_en) LIKE ? ESCAPE '\\' OR LOWER(d.name_ar) LIKE ? ESCAPE '\\' OR LOWER(u.name_ar) LIKE ? ESCAPE '\\')"
      );
      params.push(pattern, pattern, pattern, pattern);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt
           FROM majors m
           JOIN departments d ON d.id = m.department_id
           JOIN faculties f ON f.id = d.faculty_id
           JOIN universities u ON u.id = f.university_id
           ${where}`
        )
        .get(...params) as { cnt: number }
    ).cnt;

    const data = db
      .prepare(
        `SELECT m.id, m.department_id, m.name_ar, m.name_en, m.slug,
                COALESCE(m.verification_status, 'verified') AS verification_status, m.is_active, m.status,
                d.name_ar AS department_name_ar, d.name_en AS department_name_en,
                f.id AS faculty_id, f.name_ar AS faculty_name_ar, f.name_en AS faculty_name_en,
                u.id AS university_id, u.name_ar AS university_name_ar, u.name_en AS university_name_en, u.region
         FROM majors m
         JOIN departments d ON d.id = m.department_id
         JOIN faculties f ON f.id = d.faculty_id
         JOIN universities u ON u.id = f.university_id
         ${where}
         ORDER BY u.id ASC, f.id ASC, d.id ASC, m.id ASC
         LIMIT ? OFFSET ?`
      )
      .all(...params, perPage, offset);

    res.json({
      data,
      meta: { total, page, perPage, lastPage: Math.max(1, Math.ceil(total / perPage)) },
    });
  });

  router.get('/academic-degrees', (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const data = authReq.db
      .prepare(
        `SELECT id, code, name_ar, name_en, sort_order, is_active
         FROM academic_degrees
         ${includeInactive ? '' : 'WHERE is_active = 1'}
         ORDER BY sort_order ASC, id ASC`
      )
      .all();
    res.json({ data });
  });

  router.get('/academic-programs', (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const includeInactive = isAdminUser(authReq) && req.query.activeOnly === 'false';
    const q = String(req.query.q ?? '').trim();
    const universityId = req.query.universityId ? Number(req.query.universityId) : null;
    const facultyId = req.query.facultyId ? Number(req.query.facultyId) : null;
    const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;
    const majorId = req.query.majorId ? Number(req.query.majorId) : null;
    const degreeId = req.query.degreeId ? Number(req.query.degreeId) : null;
    const region = String(req.query.region ?? '').trim().toLowerCase();
    const verificationStatus = String(req.query.verificationStatus ?? '').trim().toLowerCase();
    const { page, perPage, offset } = parsePagination(req.query as Record<string, unknown>, 50, 200);

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (!includeInactive) {
      conditions.push(
        "ap.status = 'published' AND ap.is_active = 1 AND COALESCE(ap.verification_status, 'verified') = 'verified' AND m.is_active = 1 AND COALESCE(m.verification_status, 'verified') = 'verified' AND d.is_active = 1 AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'"
      );
    } else if (verificationStatus === 'verified' || verificationStatus === 'pending_review' || verificationStatus === 'incomplete') {
      conditions.push("COALESCE(ap.verification_status, 'verified') = ?");
      params.push(verificationStatus);
    }
    if (universityId) {
      conditions.push('ap.university_id = ?');
      params.push(universityId);
    }
    if (facultyId) {
      conditions.push('d.faculty_id = ?');
      params.push(facultyId);
    }
    if (departmentId) {
      conditions.push('m.department_id = ?');
      params.push(departmentId);
    }
    if (majorId) {
      conditions.push('ap.major_id = ?');
      params.push(majorId);
    }
    if (degreeId) {
      conditions.push('ap.academic_degree_id = ?');
      params.push(degreeId);
    }
    if (region === 'gaza' || region === 'west_bank' || region === 'jerusalem' || region === 'national') {
      conditions.push('u.region = ?');
      params.push(region);
    }
    if (q) {
      const pattern = `%${escapeLikePattern(q.toLowerCase())}%`;
      conditions.push(
        "(LOWER(m.name_ar) LIKE ? ESCAPE '\\' OR LOWER(m.name_en) LIKE ? ESCAPE '\\' OR LOWER(u.name_ar) LIKE ? ESCAPE '\\' OR LOWER(f.name_ar) LIKE ? ESCAPE '\\')"
      );
      params.push(pattern, pattern, pattern, pattern);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt
           FROM academic_programs ap
           JOIN majors m ON m.id = ap.major_id
           JOIN departments d ON d.id = m.department_id
           JOIN faculties f ON f.id = d.faculty_id
           JOIN universities u ON u.id = ap.university_id
           ${where}`
        )
        .get(...params) as { cnt: number }
    ).cnt;

    const rows = db
      .prepare(
        `SELECT ap.id, ap.university_id, ap.major_id, ap.academic_degree_id, ap.legacy_program_id,
                ap.total_credits, ap.study_years, ap.language,
                COALESCE(ap.verification_status, 'verified') AS verification_status, ap.verified_at,
                ap.is_active, ap.status, ap.created_at, ap.updated_at,
                m.name_ar AS major_name_ar, m.name_en AS major_name_en,
                d.id AS department_id, d.name_ar AS department_name_ar, d.name_en AS department_name_en,
                f.id AS faculty_id, f.name_ar AS faculty_name_ar, f.name_en AS faculty_name_en,
                u.name_ar AS university_name_ar, u.name_en AS university_name_en, u.region,
                deg.code AS degree_code, deg.name_ar AS degree_name_ar, deg.name_en AS degree_name_en
         FROM academic_programs ap
         JOIN majors m ON m.id = ap.major_id
         JOIN departments d ON d.id = m.department_id
         JOIN faculties f ON f.id = d.faculty_id
         JOIN universities u ON u.id = ap.university_id
         JOIN academic_degrees deg ON deg.id = ap.academic_degree_id
         ${where}
         ORDER BY u.id ASC, f.id ASC, d.id ASC, m.id ASC
         LIMIT ? OFFSET ?`
      )
      .all(...params, perPage, offset) as Array<Record<string, unknown>>;

    res.json({
      data: attachSourcesToPrograms(db, rows),
      meta: { total, page, perPage, lastPage: Math.max(1, Math.ceil(total / perPage)) },
    });
  });

  // =========================================================================
  // Protected Admin CRUD, Governance, Duplicates & Import (/api/v1/admin/*)
  // =========================================================================

  router.get('/admin/overview', requireAdmin, (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const overview = {
      universities: (db.prepare('SELECT COUNT(*) AS cnt FROM universities').get() as { cnt: number }).cnt,
      verifiedUniversities: (
        db.prepare("SELECT COUNT(*) AS cnt FROM universities WHERE is_active = 1 AND status = 'published' AND COALESCE(verification_status, 'verified') = 'verified'").get() as { cnt: number }
      ).cnt,
      unverifiedUniversities: (
        db.prepare("SELECT COUNT(*) AS cnt FROM universities WHERE COALESCE(verification_status, 'verified') != 'verified'").get() as { cnt: number }
      ).cnt,
      faculties: (db.prepare('SELECT COUNT(*) AS cnt FROM faculties').get() as { cnt: number }).cnt,
      verifiedFaculties: (
        db.prepare("SELECT COUNT(*) AS cnt FROM faculties WHERE is_active = 1 AND status = 'published' AND COALESCE(verification_status, 'verified') = 'verified'").get() as { cnt: number }
      ).cnt,
      departments: (db.prepare('SELECT COUNT(*) AS cnt FROM departments').get() as { cnt: number }).cnt,
      majors: (db.prepare('SELECT COUNT(*) AS cnt FROM majors').get() as { cnt: number }).cnt,
      verifiedMajors: (
        db.prepare("SELECT COUNT(*) AS cnt FROM majors WHERE is_active = 1 AND status = 'published' AND COALESCE(verification_status, 'verified') = 'verified'").get() as { cnt: number }
      ).cnt,
      academicDegrees: (db.prepare('SELECT COUNT(*) AS cnt FROM academic_degrees').get() as { cnt: number }).cnt,
      academicPrograms: (db.prepare('SELECT COUNT(*) AS cnt FROM academic_programs').get() as { cnt: number }).cnt,
      activeAcademicPrograms: (
        db.prepare("SELECT COUNT(*) AS cnt FROM academic_programs WHERE is_active = 1 AND status = 'published' AND COALESCE(verification_status, 'verified') = 'verified'").get() as {
          cnt: number;
        }
      ).cnt,
      sources: (db.prepare('SELECT COUNT(*) AS cnt FROM academic_program_sources').get() as { cnt: number }).cnt,
      verifiedSources: (
        db.prepare("SELECT COUNT(*) AS cnt FROM academic_program_sources WHERE verification_status = 'verified'").get() as {
          cnt: number;
        }
      ).cnt,
    };
    res.json({ data: overview });
  });

  // Verification Audit & Incomplete/Pending Review Report (never exposed to students)
  router.get('/admin/verification-report', requireAdmin, (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const regionBreakdown = db
      .prepare(
        `SELECT region,
                COUNT(*) AS total,
                SUM(CASE WHEN is_active = 1 AND status = 'published' AND COALESCE(verification_status, 'verified') = 'verified' THEN 1 ELSE 0 END) AS verified_count,
                SUM(CASE WHEN COALESCE(verification_status, 'verified') != 'verified' THEN 1 ELSE 0 END) AS unverified_count
         FROM universities
         GROUP BY region
         ORDER BY CASE region WHEN 'gaza' THEN 1 WHEN 'west_bank' THEN 2 WHEN 'jerusalem' THEN 3 ELSE 4 END`
      )
      .all();

    const pendingUniversities = db
      .prepare(
        `SELECT id, name_ar, name_en, region, city, governorate_ar, governorate_en, institution_type,
                official_website, source_url, source_note, COALESCE(verification_status, 'verified') AS verification_status,
                is_active, status
         FROM universities
         WHERE COALESCE(verification_status, 'verified') != 'verified' OR is_active = 0 OR status != 'published'
         ORDER BY id DESC`
      )
      .all();

    const pendingFaculties = db
      .prepare(
        `SELECT f.id, f.university_id, f.name_ar, f.name_en,
                COALESCE(f.verification_status, 'verified') AS verification_status,
                f.source_url, f.is_active, f.status,
                u.name_ar AS university_name_ar, u.name_en AS university_name_en
         FROM faculties f
         JOIN universities u ON u.id = f.university_id
         WHERE COALESCE(f.verification_status, 'verified') != 'verified' OR f.is_active = 0 OR f.status != 'published'
         ORDER BY f.id DESC`
      )
      .all();

    const pendingMajors = db
      .prepare(
        `SELECT m.id, m.department_id, m.name_ar, m.name_en,
                COALESCE(m.verification_status, 'verified') AS verification_status,
                m.source_url, m.is_active, m.status,
                d.name_ar AS department_name_ar, f.name_ar AS faculty_name_ar,
                u.name_ar AS university_name_ar, u.name_en AS university_name_en
         FROM majors m
         JOIN departments d ON d.id = m.department_id
         JOIN faculties f ON f.id = d.faculty_id
         JOIN universities u ON u.id = f.university_id
         WHERE COALESCE(m.verification_status, 'verified') != 'verified' OR m.is_active = 0 OR m.status != 'published'
         ORDER BY m.id DESC`
      )
      .all();

    res.json({
      data: {
        regionBreakdown,
        pendingUniversities,
        pendingFaculties,
        pendingMajors,
      },
    });
  });

  // Quick Verify & Publish / Approve action for Admin Review Queue
  router.post('/admin/verification/approve', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const { entityType, entityId, verificationStatus, sourceUrl } = req.body ?? {};
    const targetId = Number(entityId);
    const cleanVer = normalizeVerificationStatus(verificationStatus, 'verified');
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const cleanUrl = sourceUrl ? String(sourceUrl).trim().slice(0, 500) : null;
    if (cleanUrl && !isSafeExternalUrl(cleanUrl)) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }
    const nowIso = new Date().toISOString();
    const activeInt = cleanVer === 'verified' ? 1 : 0;
    const pubStatus = cleanVer === 'verified' ? 'published' : 'draft';
    const verAt = cleanVer === 'verified' ? nowIso : null;

    if (entityType === 'university') {
      const upd = db
        .prepare(
          `UPDATE universities
           SET verification_status = ?, verified_at = ?, is_active = ?, status = ?,
               source_url = COALESCE(?, source_url)
           WHERE id = ?`
        )
        .run(cleanVer, verAt, activeInt, pubStatus, cleanUrl, targetId);
      if (upd.changes === 0) {
        res.status(404).json({ error: 'university_not_found' });
        return;
      }
    } else if (entityType === 'faculty') {
      const upd = db
        .prepare(
          `UPDATE faculties
           SET verification_status = ?, verified_at = ?, is_active = ?, status = ?,
               source_url = COALESCE(?, source_url), updated_at = ?
           WHERE id = ?`
        )
        .run(cleanVer, verAt, activeInt, pubStatus, cleanUrl, nowIso, targetId);
      if (upd.changes === 0) {
        res.status(404).json({ error: 'faculty_not_found' });
        return;
      }
    } else if (entityType === 'major') {
      const upd = db
        .prepare(
          `UPDATE majors
           SET verification_status = ?, verified_at = ?, is_active = ?, status = ?,
               source_url = COALESCE(?, source_url), updated_at = ?
           WHERE id = ?`
        )
        .run(cleanVer, verAt, activeInt, pubStatus, cleanUrl, nowIso, targetId);
      if (upd.changes === 0) {
        res.status(404).json({ error: 'major_not_found' });
        return;
      }
    } else {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }

    auditLog(db, authReq.authUser!.id, 'v1_entity_verification_updated', String(entityType), targetId, {
      verificationStatus: cleanVer,
    });
    res.json({ ok: true, verification_status: cleanVer });
  });

  // --- Universities ---
  router.post('/admin/universities', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const {
      countryId,
      nameAr,
      nameEn,
      region,
      city,
      governorateAr,
      governorateEn,
      institutionType,
      officialWebsite,
      sourceUrl,
      sourceNote,
      verificationStatus,
      isActive,
      status,
    } = req.body ?? {};
    const cleanAr = String(nameAr ?? '').trim().slice(0, 200);
    const cleanEn = String(nameEn ?? '').trim().slice(0, 200);
    const cleanRegion = normalizeCatalogRegion(region, 'west_bank');
    const cleanInstType = normalizeInstitutionType(institutionType, 'university');
    const cleanVerStatus = normalizeVerificationStatus(verificationStatus, 'verified');
    const cleanCity = String(city ?? '').trim().slice(0, 120);
    const cleanGovAr = String(governorateAr ?? '').trim().slice(0, 120);
    const cleanGovEn = String(governorateEn ?? '').trim().slice(0, 120);
    const cleanUrl = officialWebsite ? String(officialWebsite).trim().slice(0, 500) : null;
    const cleanSrcUrl = sourceUrl ? String(sourceUrl).trim().slice(0, 500) : cleanUrl;
    if (!cleanAr || !cleanEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    if ((cleanUrl && !isSafeExternalUrl(cleanUrl)) || (cleanSrcUrl && !isSafeExternalUrl(cleanSrcUrl))) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }

    let resolvedCountryId = countryId ? Number(countryId) : 0;
    if (!resolvedCountryId) {
      const ps = db.prepare("SELECT id FROM countries WHERE code = 'PS' LIMIT 1").get() as { id: number } | undefined;
      if (ps) {
        resolvedCountryId = ps.id;
      } else {
        const cIns = db.prepare("INSERT INTO countries (code, name_ar, name_en, status) VALUES ('PS', 'فلسطين', 'Palestine', 'published')").run();
        resolvedCountryId = Number(cIns.lastInsertRowid);
      }
    } else {
      const exists = db.prepare('SELECT id FROM countries WHERE id = ?').get(resolvedCountryId);
      if (!exists) {
        res.status(400).json({ error: 'invalid_country' });
        return;
      }
    }

    const existingUnis = db
      .prepare('SELECT id, name_ar, name_en FROM universities WHERE country_id = ?')
      .all(resolvedCountryId) as Array<{ id: number; name_ar: string; name_en: string }>;
    if (hasNormalizedNameConflict(existingUnis, cleanAr, cleanEn)) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }

    const cleanStatus = status === 'draft' || status === 'archived' ? status : cleanVerStatus === 'verified' ? 'published' : 'draft';
    const activeInt = isActive === false || isActive === 0 ? 0 : cleanVerStatus === 'verified' ? 1 : 0;
    const slug = slugifyCatalogName(cleanEn);
    const verifiedAt = cleanVerStatus === 'verified' ? new Date().toISOString() : null;

    const ins = db
      .prepare(
        `INSERT INTO universities (
           country_id, name_ar, name_en, slug, region, city, governorate_ar, governorate_en,
           institution_type, official_website, source_url, source_note, verification_status, verified_at, is_active, status
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        resolvedCountryId,
        cleanAr,
        cleanEn,
        slug,
        cleanRegion,
        cleanCity,
        cleanGovAr,
        cleanGovEn,
        cleanInstType,
        cleanUrl,
        cleanSrcUrl,
        sourceNote ? String(sourceNote).trim().slice(0, 255) : null,
        cleanVerStatus,
        verifiedAt,
        activeInt,
        cleanStatus
      );
    const id = Number(ins.lastInsertRowid);
    auditLog(db, authReq.authUser!.id, 'v1_university_created', 'university', id, {
      nameAr: cleanAr,
      nameEn: cleanEn,
      region: cleanRegion,
      verificationStatus: cleanVerStatus,
    });
    res.status(201).json({ id });
  });

  router.patch('/admin/universities/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'invalid_university_id' });
      return;
    }
    const existing = db.prepare('SELECT * FROM universities WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'university_not_found' });
      return;
    }
    const b = req.body ?? {};
    const nameAr = b.nameAr !== undefined ? String(b.nameAr).trim().slice(0, 200) : String(existing.name_ar);
    const nameEn = b.nameEn !== undefined ? String(b.nameEn).trim().slice(0, 200) : String(existing.name_en);
    if (!nameAr || !nameEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const siblingUnis = db
      .prepare('SELECT id, name_ar, name_en FROM universities WHERE country_id = ?')
      .all(Number(existing.country_id)) as Array<{ id: number; name_ar: string; name_en: string }>;
    if (hasNormalizedNameConflict(siblingUnis, nameAr, nameEn, id)) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }

    const region = b.region !== undefined ? normalizeCatalogRegion(b.region, normalizeCatalogRegion(existing.region)) : normalizeCatalogRegion(existing.region);
    const institutionType = b.institutionType !== undefined ? normalizeInstitutionType(b.institutionType) : normalizeInstitutionType(existing.institution_type);
    const city = b.city !== undefined ? String(b.city).trim().slice(0, 120) : String(existing.city ?? '');
    const governorateAr = b.governorateAr !== undefined ? String(b.governorateAr).trim().slice(0, 120) : String(existing.governorate_ar ?? '');
    const governorateEn = b.governorateEn !== undefined ? String(b.governorateEn).trim().slice(0, 120) : String(existing.governorate_en ?? '');
    const officialWebsite =
      b.officialWebsite !== undefined
        ? b.officialWebsite
          ? String(b.officialWebsite).trim().slice(0, 500)
          : null
        : (existing.official_website as string | null);
    const sourceUrl =
      b.sourceUrl !== undefined
        ? b.sourceUrl
          ? String(b.sourceUrl).trim().slice(0, 500)
          : null
        : (existing.source_url as string | null);
    if ((officialWebsite && !isSafeExternalUrl(officialWebsite)) || (sourceUrl && !isSafeExternalUrl(sourceUrl))) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }
    const verificationStatus =
      b.verificationStatus !== undefined
        ? normalizeVerificationStatus(b.verificationStatus)
        : normalizeVerificationStatus(existing.verification_status);
    const isActive = b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active ?? 1);
    const status = b.status === 'draft' || b.status === 'published' || b.status === 'archived' ? b.status : String(existing.status);
    const verifiedAt =
      verificationStatus === 'verified'
        ? (existing.verified_at as string | null) ?? new Date().toISOString()
        : (existing.verified_at as string | null);

    db.prepare(
      `UPDATE universities
       SET name_ar = ?, name_en = ?, region = ?, city = ?, governorate_ar = ?, governorate_en = ?,
           institution_type = ?, official_website = ?, source_url = ?, verification_status = ?, verified_at = ?,
           is_active = ?, status = ?
       WHERE id = ?`
    ).run(
      nameAr,
      nameEn,
      region,
      city,
      governorateAr,
      governorateEn,
      institutionType,
      officialWebsite,
      sourceUrl,
      verificationStatus,
      verifiedAt,
      isActive,
      status,
      id
    );
    auditLog(db, authReq.authUser!.id, 'v1_university_updated', 'university', id, {
      nameEn,
      region,
      verificationStatus,
      isActive,
      status,
    });
    res.json({ ok: true });
  });

  router.delete('/admin/universities/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'invalid_university_id' });
      return;
    }
    const existing = db.prepare('SELECT id, name_ar, name_en FROM universities WHERE id = ?').get(id) as
      | { id: number; name_ar: string; name_en: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'university_not_found' });
      return;
    }
    const enrolled = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM academic_profiles ap
           LEFT JOIN programs p ON p.id = ap.program_id
           LEFT JOIN colleges c ON c.id = p.college_id
           WHERE ap.university_id = ? OR c.university_id = ?`
        )
        .get(id, id) as { cnt: number }
    ).cnt;
    if (enrolled > 0) {
      res.status(409).json({ error: 'university_has_enrolled_students' });
      return;
    }

    runInTransaction(db, () => {
      db.prepare('DELETE FROM academic_programs WHERE university_id = ?').run(id);
      db.prepare('DELETE FROM faculties WHERE university_id = ?').run(id);
      db.prepare('UPDATE resources SET university_id = NULL WHERE university_id = ?').run(id);
      const colIds = (db.prepare('SELECT id FROM colleges WHERE university_id = ?').all(id) as Array<{ id: number }>).map((r) => r.id);
      for (const cid of colIds) {
        const progIds = (db.prepare('SELECT id FROM programs WHERE college_id = ?').all(cid) as Array<{ id: number }>).map((r) => r.id);
        for (const pid of progIds) {
          db.prepare('DELETE FROM reference_plans WHERE program_id = ?').run(pid);
          db.prepare('DELETE FROM guidance_programs WHERE program_id = ?').run(pid);
          db.prepare('DELETE FROM resource_target_programs WHERE program_id = ?').run(pid);
          db.prepare('DELETE FROM programs WHERE id = ?').run(pid);
        }
        db.prepare('UPDATE resources SET college_id = NULL WHERE college_id = ?').run(cid);
        db.prepare('DELETE FROM colleges WHERE id = ?').run(cid);
      }
      db.prepare('DELETE FROM universities WHERE id = ?').run(id);
      auditLog(db, authReq.authUser!.id, 'v1_university_deleted', 'university', id, {
        nameAr: existing.name_ar,
        nameEn: existing.name_en,
      });
    });
    res.json({ ok: true });
  });

  // --- Faculties ---
  router.post('/admin/faculties', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const { universityId, nameAr, nameEn, verificationStatus, sourceName, sourceUrl, isActive, status } = req.body ?? {};
    const uniId = Number(universityId);
    const cleanAr = String(nameAr ?? '').trim().slice(0, 200);
    const cleanEn = String(nameEn ?? '').trim().slice(0, 200);
    if (!Number.isInteger(uniId) || uniId <= 0 || !cleanAr || !cleanEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const cleanSrcUrl = sourceUrl ? String(sourceUrl).trim().slice(0, 500) : null;
    if (cleanSrcUrl && !isSafeExternalUrl(cleanSrcUrl)) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }
    if (!db.prepare('SELECT id FROM universities WHERE id = ?').get(uniId)) {
      res.status(400).json({ error: 'invalid_university' });
      return;
    }
    const existingFacs = db
      .prepare('SELECT id, name_ar, name_en FROM faculties WHERE university_id = ?')
      .all(uniId) as Array<{ id: number; name_ar: string; name_en: string }>;
    if (hasNormalizedNameConflict(existingFacs, cleanAr, cleanEn)) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }

    const nowIso = new Date().toISOString();
    const cleanVerStatus = normalizeVerificationStatus(verificationStatus, 'verified');
    const cleanStatus = status === 'draft' || status === 'archived' ? status : cleanVerStatus === 'verified' ? 'published' : 'draft';
    const activeInt = isActive === false || isActive === 0 ? 0 : cleanVerStatus === 'verified' ? 1 : 0;

    const id = runInTransaction(db, () => {
      let col = db
        .prepare('SELECT id FROM colleges WHERE university_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?))')
        .get(uniId, cleanAr, cleanEn) as { id: number } | undefined;
      if (!col) {
        const cIns = db
          .prepare('INSERT INTO colleges (university_id, name_ar, name_en, status) VALUES (?, ?, ?, ?)')
          .run(uniId, cleanAr, cleanEn, cleanStatus);
        col = { id: Number(cIns.lastInsertRowid) };
      }
      const fIns = db
        .prepare(
          `INSERT INTO faculties (
             university_id, legacy_college_id, name_ar, name_en, slug,
             verification_status, source_name, source_url, verified_at, is_active, status, created_at, updated_at
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          uniId,
          col.id,
          cleanAr,
          cleanEn,
          slugifyCatalogName(cleanEn),
          cleanVerStatus,
          sourceName ? String(sourceName).trim().slice(0, 200) : null,
          cleanSrcUrl,
          cleanVerStatus === 'verified' ? nowIso : null,
          activeInt,
          cleanStatus,
          nowIso,
          nowIso
        );
      const fid = Number(fIns.lastInsertRowid);
      auditLog(db, authReq.authUser!.id, 'v1_faculty_created', 'faculty', fid, {
        universityId: uniId,
        nameEn: cleanEn,
        verificationStatus: cleanVerStatus,
      });
      return fid;
    });
    res.status(201).json({ id });
  });

  router.patch('/admin/faculties/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'invalid_faculty' });
      return;
    }
    const existing = db.prepare('SELECT * FROM faculties WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'faculty_not_found' });
      return;
    }
    const b = req.body ?? {};
    const nameAr = b.nameAr !== undefined ? String(b.nameAr).trim().slice(0, 200) : String(existing.name_ar);
    const nameEn = b.nameEn !== undefined ? String(b.nameEn).trim().slice(0, 200) : String(existing.name_en);
    if (!nameAr || !nameEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const siblingFacs = db
      .prepare('SELECT id, name_ar, name_en FROM faculties WHERE university_id = ?')
      .all(Number(existing.university_id)) as Array<{ id: number; name_ar: string; name_en: string }>;
    if (hasNormalizedNameConflict(siblingFacs, nameAr, nameEn, id)) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }
    const sourceUrl =
      b.sourceUrl !== undefined
        ? b.sourceUrl
          ? String(b.sourceUrl).trim().slice(0, 500)
          : null
        : (existing.source_url as string | null);
    if (sourceUrl && !isSafeExternalUrl(sourceUrl)) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }
    const sourceName =
      b.sourceName !== undefined
        ? b.sourceName
          ? String(b.sourceName).trim().slice(0, 200)
          : null
        : (existing.source_name as string | null);
    const verificationStatus =
      b.verificationStatus !== undefined
        ? normalizeVerificationStatus(b.verificationStatus)
        : normalizeVerificationStatus(existing.verification_status);
    const isActive = b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active ?? 1);
    const status = b.status === 'draft' || b.status === 'published' || b.status === 'archived' ? b.status : String(existing.status);
    const nowIso = new Date().toISOString();
    const verifiedAt =
      verificationStatus === 'verified' ? (existing.verified_at as string | null) ?? nowIso : (existing.verified_at as string | null);

    runInTransaction(db, () => {
      db.prepare(
        `UPDATE faculties
         SET name_ar = ?, name_en = ?, verification_status = ?, source_name = ?, source_url = ?, verified_at = ?,
             is_active = ?, status = ?, updated_at = ?
         WHERE id = ?`
      ).run(nameAr, nameEn, verificationStatus, sourceName, sourceUrl, verifiedAt, isActive, status, nowIso, id);
      if (existing.legacy_college_id) {
        db.prepare('UPDATE colleges SET name_ar = ?, name_en = ?, status = ? WHERE id = ?').run(
          nameAr,
          nameEn,
          isActive && status === 'published' ? 'published' : 'draft',
          Number(existing.legacy_college_id)
        );
      }
      auditLog(db, authReq.authUser!.id, 'v1_faculty_updated', 'faculty', id, {
        nameEn,
        verificationStatus,
        isActive,
        status,
      });
    });
    res.json({ ok: true });
  });

  router.delete('/admin/faculties/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'invalid_faculty' });
      return;
    }
    const existing = db.prepare('SELECT id, legacy_college_id, name_en FROM faculties WHERE id = ?').get(id) as
      | { id: number; legacy_college_id: number | null; name_en: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'faculty_not_found' });
      return;
    }
    const enrolled = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM academic_profiles ap
           LEFT JOIN programs p ON p.id = ap.program_id
           WHERE ap.faculty_id = ? OR p.college_id = ?`
        )
        .get(id, existing.legacy_college_id ?? -1) as { cnt: number }
    ).cnt;
    if (enrolled > 0) {
      res.status(409).json({ error: 'college_has_enrolled_students' });
      return;
    }

    runInTransaction(db, () => {
      db.prepare('DELETE FROM faculties WHERE id = ?').run(id);
      if (existing.legacy_college_id) {
        db.prepare('DELETE FROM programs WHERE college_id = ?').run(existing.legacy_college_id);
        db.prepare('DELETE FROM colleges WHERE id = ?').run(existing.legacy_college_id);
      }
      auditLog(db, authReq.authUser!.id, 'v1_faculty_deleted', 'faculty', id, { nameEn: existing.name_en });
    });
    res.json({ ok: true });
  });

  // --- Departments ---
  router.post('/admin/departments', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const { facultyId, nameAr, nameEn, isActive, status } = req.body ?? {};
    const facId = Number(facultyId);
    const cleanAr = String(nameAr ?? '').trim().slice(0, 200);
    const cleanEn = String(nameEn ?? '').trim().slice(0, 200);
    if (!Number.isInteger(facId) || facId <= 0 || !cleanAr || !cleanEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    if (!db.prepare('SELECT id FROM faculties WHERE id = ?').get(facId)) {
      res.status(400).json({ error: 'invalid_faculty' });
      return;
    }
    const existingDepts = db
      .prepare('SELECT id, name_ar, name_en FROM departments WHERE faculty_id = ?')
      .all(facId) as Array<{ id: number; name_ar: string; name_en: string }>;
    if (hasNormalizedNameConflict(existingDepts, cleanAr, cleanEn)) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }

    const nowIso = new Date().toISOString();
    const ins = db
      .prepare(
        `INSERT INTO departments (faculty_id, name_ar, name_en, slug, verification_status, verified_at, is_active, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'verified', ?, ?, ?, ?, ?)`
      )
      .run(
        facId,
        cleanAr,
        cleanEn,
        slugifyCatalogName(cleanEn),
        nowIso,
        isActive === false || isActive === 0 ? 0 : 1,
        status === 'draft' || status === 'archived' ? status : 'published',
        nowIso,
        nowIso
      );
    const id = Number(ins.lastInsertRowid);
    auditLog(db, authReq.authUser!.id, 'v1_department_created', 'department', id, { facultyId: facId, nameEn: cleanEn });
    res.status(201).json({ id });
  });

  router.patch('/admin/departments/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'invalid_department' });
      return;
    }
    const existing = db.prepare('SELECT * FROM departments WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'department_not_found' });
      return;
    }
    const b = req.body ?? {};
    const nameAr = b.nameAr !== undefined ? String(b.nameAr).trim().slice(0, 200) : String(existing.name_ar);
    const nameEn = b.nameEn !== undefined ? String(b.nameEn).trim().slice(0, 200) : String(existing.name_en);
    if (!nameAr || !nameEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const siblingDepts = db
      .prepare('SELECT id, name_ar, name_en FROM departments WHERE faculty_id = ?')
      .all(Number(existing.faculty_id)) as Array<{ id: number; name_ar: string; name_en: string }>;
    if (hasNormalizedNameConflict(siblingDepts, nameAr, nameEn, id)) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }
    const isActive = b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active ?? 1);
    const status = b.status === 'draft' || b.status === 'published' || b.status === 'archived' ? b.status : String(existing.status);
    const verificationStatus =
      b.verificationStatus !== undefined
        ? normalizeVerificationStatus(b.verificationStatus)
        : normalizeVerificationStatus(existing.verification_status);
    db.prepare(
      'UPDATE departments SET name_ar = ?, name_en = ?, verification_status = ?, is_active = ?, status = ?, updated_at = ? WHERE id = ?'
    ).run(nameAr, nameEn, verificationStatus, isActive, status, new Date().toISOString(), id);
    auditLog(db, authReq.authUser!.id, 'v1_department_updated', 'department', id, { nameEn, isActive, verificationStatus });
    res.json({ ok: true });
  });

  router.delete('/admin/departments/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'invalid_department' });
      return;
    }
    const existing = db.prepare('SELECT id, name_en FROM departments WHERE id = ?').get(id) as
      | { id: number; name_en: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'department_not_found' });
      return;
    }
    const enrolled = (db.prepare('SELECT COUNT(*) AS cnt FROM academic_profiles WHERE department_id = ?').get(id) as { cnt: number }).cnt;
    if (enrolled > 0) {
      res.status(409).json({ error: 'college_has_enrolled_students' });
      return;
    }
    db.prepare('DELETE FROM departments WHERE id = ?').run(id);
    auditLog(db, authReq.authUser!.id, 'v1_department_deleted', 'department', id, { nameEn: existing.name_en });
    res.json({ ok: true });
  });

  // --- Majors ---
  router.post('/admin/majors', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const { departmentId, nameAr, nameEn, verificationStatus, sourceName, sourceUrl, isActive, status } = req.body ?? {};
    const deptId = Number(departmentId);
    const cleanAr = String(nameAr ?? '').trim().slice(0, 200);
    const cleanEn = String(nameEn ?? '').trim().slice(0, 200);
    if (!Number.isInteger(deptId) || deptId <= 0 || !cleanAr || !cleanEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const cleanSrcUrl = sourceUrl ? String(sourceUrl).trim().slice(0, 500) : null;
    if (cleanSrcUrl && !isSafeExternalUrl(cleanSrcUrl)) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }
    if (!db.prepare('SELECT id FROM departments WHERE id = ?').get(deptId)) {
      res.status(400).json({ error: 'invalid_department' });
      return;
    }

    const existingMajors = db
      .prepare('SELECT id, name_ar, name_en FROM majors WHERE department_id = ?')
      .all(deptId) as Array<{ id: number; name_ar: string; name_en: string }>;
    if (hasNormalizedNameConflict(existingMajors, cleanAr, cleanEn)) {
      res.status(409).json({ error: 'duplicate_major_entry' });
      return;
    }

    const nowIso = new Date().toISOString();
    const cleanVerStatus = normalizeVerificationStatus(verificationStatus, 'verified');
    const cleanStatus = status === 'draft' || status === 'archived' ? status : cleanVerStatus === 'verified' ? 'published' : 'draft';
    const activeInt = isActive === false || isActive === 0 ? 0 : cleanVerStatus === 'verified' ? 1 : 0;

    const ins = db
      .prepare(
        `INSERT INTO majors (
           department_id, name_ar, name_en, slug,
           verification_status, source_name, source_url, verified_at, is_active, status, created_at, updated_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        deptId,
        cleanAr,
        cleanEn,
        slugifyCatalogName(cleanEn),
        cleanVerStatus,
        sourceName ? String(sourceName).trim().slice(0, 200) : null,
        cleanSrcUrl,
        cleanVerStatus === 'verified' ? nowIso : null,
        activeInt,
        cleanStatus,
        nowIso,
        nowIso
      );
    const id = Number(ins.lastInsertRowid);
    auditLog(db, authReq.authUser!.id, 'v1_major_created', 'major', id, {
      departmentId: deptId,
      nameEn: cleanEn,
      verificationStatus: cleanVerStatus,
    });
    res.status(201).json({ id });
  });

  router.patch('/admin/majors/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'invalid_major' });
      return;
    }
    const existing = db.prepare('SELECT * FROM majors WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'major_not_found' });
      return;
    }
    const b = req.body ?? {};
    const nameAr = b.nameAr !== undefined ? String(b.nameAr).trim().slice(0, 200) : String(existing.name_ar);
    const nameEn = b.nameEn !== undefined ? String(b.nameEn).trim().slice(0, 200) : String(existing.name_en);
    if (!nameAr || !nameEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const siblingMajors = db
      .prepare('SELECT id, name_ar, name_en FROM majors WHERE department_id = ?')
      .all(Number(existing.department_id)) as Array<{ id: number; name_ar: string; name_en: string }>;
    if (hasNormalizedNameConflict(siblingMajors, nameAr, nameEn, id)) {
      res.status(409).json({ error: 'duplicate_major_entry' });
      return;
    }
    const sourceUrl =
      b.sourceUrl !== undefined
        ? b.sourceUrl
          ? String(b.sourceUrl).trim().slice(0, 500)
          : null
        : (existing.source_url as string | null);
    if (sourceUrl && !isSafeExternalUrl(sourceUrl)) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }
    const sourceName =
      b.sourceName !== undefined
        ? b.sourceName
          ? String(b.sourceName).trim().slice(0, 200)
          : null
        : (existing.source_name as string | null);
    const verificationStatus =
      b.verificationStatus !== undefined
        ? normalizeVerificationStatus(b.verificationStatus)
        : normalizeVerificationStatus(existing.verification_status);
    const isActive = b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active ?? 1);
    const status = b.status === 'draft' || b.status === 'published' || b.status === 'archived' ? b.status : String(existing.status);
    const nowIso = new Date().toISOString();
    const verifiedAt =
      verificationStatus === 'verified' ? (existing.verified_at as string | null) ?? nowIso : (existing.verified_at as string | null);

    runInTransaction(db, () => {
      db.prepare(
        `UPDATE majors
         SET name_ar = ?, name_en = ?, verification_status = ?, source_name = ?, source_url = ?, verified_at = ?,
             is_active = ?, status = ?, updated_at = ?
         WHERE id = ?`
      ).run(nameAr, nameEn, verificationStatus, sourceName, sourceUrl, verifiedAt, isActive, status, nowIso, id);
      db.prepare(
        `UPDATE programs SET name_ar = ?, name_en = ?
         WHERE id IN (SELECT legacy_program_id FROM academic_programs WHERE major_id = ? AND legacy_program_id IS NOT NULL)`
      ).run(nameAr, nameEn, id);
      auditLog(db, authReq.authUser!.id, 'v1_major_updated', 'major', id, { nameEn, verificationStatus, isActive });
    });
    res.json({ ok: true });
  });

  router.delete('/admin/majors/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'invalid_major' });
      return;
    }
    const existing = db.prepare('SELECT id, name_en FROM majors WHERE id = ?').get(id) as
      | { id: number; name_en: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'major_not_found' });
      return;
    }
    const enrolled = (db.prepare('SELECT COUNT(*) AS cnt FROM academic_profiles WHERE major_id = ?').get(id) as { cnt: number }).cnt;
    if (enrolled > 0) {
      res.status(409).json({ error: 'college_has_enrolled_students' });
      return;
    }
    db.prepare('DELETE FROM majors WHERE id = ?').run(id);
    auditLog(db, authReq.authUser!.id, 'v1_major_deleted', 'major', id, { nameEn: existing.name_en });
    res.json({ ok: true });
  });

  // --- Academic Degrees ---
  router.post('/admin/academic-degrees', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const { code, nameAr, nameEn, sortOrder, isActive } = req.body ?? {};
    const cleanCode = String(code ?? '').trim().toLowerCase();
    const cleanAr = String(nameAr ?? '').trim().slice(0, 100);
    const cleanEn = String(nameEn ?? '').trim().slice(0, 100);
    if ((cleanCode !== 'diploma' && cleanCode !== 'bachelor' && cleanCode !== 'master') || !cleanAr || !cleanEn) {
      res.status(400).json({ error: 'invalid_degree' });
      return;
    }
    if (db.prepare('SELECT id FROM academic_degrees WHERE code = ?').get(cleanCode)) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }
    const ins = db
      .prepare('INSERT INTO academic_degrees (code, name_ar, name_en, sort_order, is_active) VALUES (?, ?, ?, ?, ?)')
      .run(cleanCode, cleanAr, cleanEn, Number(sortOrder ?? 1), isActive === false || isActive === 0 ? 0 : 1);
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  router.patch('/admin/academic-degrees/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM academic_degrees WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'invalid_degree' });
      return;
    }
    const b = req.body ?? {};
    const nameAr = b.nameAr !== undefined ? String(b.nameAr).trim().slice(0, 100) : String(existing.name_ar);
    const nameEn = b.nameEn !== undefined ? String(b.nameEn).trim().slice(0, 100) : String(existing.name_en);
    const sortOrder = b.sortOrder !== undefined ? Number(b.sortOrder) : Number(existing.sort_order ?? 1);
    const isActive = b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active ?? 1);
    db.prepare('UPDATE academic_degrees SET name_ar = ?, name_en = ?, sort_order = ?, is_active = ? WHERE id = ?').run(
      nameAr,
      nameEn,
      sortOrder,
      isActive,
      id
    );
    res.json({ ok: true });
  });

  // --- Academic Programs & Toggle ---
  router.post('/admin/academic-programs', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const {
      universityId,
      majorId,
      academicDegreeId,
      totalCredits,
      studyYears,
      language,
      isActive,
      status,
      sourceName,
      sourceUrl,
    } = req.body ?? {};
    const uniId = Number(universityId);
    const majId = Number(majorId);
    const degId = Number(academicDegreeId);
    if (!Number.isInteger(uniId) || uniId <= 0 || !Number.isInteger(majId) || majId <= 0 || !Number.isInteger(degId) || degId <= 0) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    if (sourceUrl && !isSafeExternalUrl(String(sourceUrl).trim())) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }

    const majorRow = db
      .prepare(
        `SELECT m.id, m.name_ar, m.name_en, f.university_id, f.legacy_college_id
         FROM majors m
         JOIN departments d ON d.id = m.department_id
         JOIN faculties f ON f.id = d.faculty_id
         WHERE m.id = ?`
      )
      .get(majId) as
      | { id: number; name_ar: string; name_en: string; university_id: number; legacy_college_id: number | null }
      | undefined;

    if (!majorRow) {
      res.status(400).json({ error: 'invalid_major' });
      return;
    }
    if (majorRow.university_id !== uniId) {
      res.status(422).json({ error: 'academic_hierarchy_mismatch' });
      return;
    }
    if (!db.prepare('SELECT id FROM academic_degrees WHERE id = ?').get(degId)) {
      res.status(400).json({ error: 'invalid_degree' });
      return;
    }
    const dup = db
      .prepare('SELECT id FROM academic_programs WHERE university_id = ? AND major_id = ? AND academic_degree_id = ?')
      .get(uniId, majId, degId);
    if (dup) {
      res.status(409).json({ error: 'duplicate_academic_program' });
      return;
    }

    const cleanVerStatus = normalizeVerificationStatus(req.body?.verificationStatus, 'verified');
    const cleanStatus = status === 'draft' || status === 'archived' ? status : cleanVerStatus === 'verified' ? 'published' : 'draft';
    const activeInt = isActive === false || isActive === 0 ? 0 : cleanVerStatus === 'verified' ? 1 : 0;
    const nowIso = new Date().toISOString();
    const verifiedAt = cleanVerStatus === 'verified' ? nowIso : null;

    const id = runInTransaction(db, () => {
      let legacyProgId: number | null = null;
      if (majorRow.legacy_college_id) {
        const lp = db
          .prepare('INSERT INTO programs (college_id, degree_id, name_ar, name_en, status) VALUES (?, ?, ?, ?, ?)')
          .run(majorRow.legacy_college_id, degId, majorRow.name_ar, majorRow.name_en, activeInt ? cleanStatus : 'draft');
        legacyProgId = Number(lp.lastInsertRowid);
      }

      const ins = db
        .prepare(
          `INSERT INTO academic_programs
           (university_id, major_id, academic_degree_id, legacy_program_id, total_credits, study_years, language,
            verification_status, verified_at, is_active, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          uniId,
          majId,
          degId,
          legacyProgId,
          totalCredits ? Number(totalCredits) : null,
          studyYears ? Number(studyYears) : null,
          language === 'en' || language === 'bilingual' ? language : 'ar',
          cleanVerStatus,
          verifiedAt,
          activeInt,
          cleanStatus,
          nowIso,
          nowIso
        );
      const progId = Number(ins.lastInsertRowid);

      if (sourceName && sourceUrl) {
        db.prepare(
          `INSERT INTO academic_program_sources
           (academic_program_id, source_name, source_url, source_type, verification_status, verified_at, created_at, updated_at)
           VALUES (?, ?, ?, 'official_catalog', 'verified', ?, ?, ?)`
        ).run(progId, String(sourceName).trim().slice(0, 200), String(sourceUrl).trim().slice(0, 500), nowIso, nowIso, nowIso);
      }

      auditLog(db, authReq.authUser!.id, 'v1_academic_program_created', 'academic_program', progId, {
        universityId: uniId,
        majorId: majId,
        academicDegreeId: degId,
        verificationStatus: cleanVerStatus,
      });
      return progId;
    });

    res.status(201).json({ id });
  });

  router.patch('/admin/academic-programs/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'academic_program_not_found' });
      return;
    }
    const existing = db.prepare('SELECT * FROM academic_programs WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'academic_program_not_found' });
      return;
    }
    const b = req.body ?? {};
    const totalCredits = b.totalCredits !== undefined ? (b.totalCredits ? Number(b.totalCredits) : null) : (existing.total_credits as number | null);
    const studyYears = b.studyYears !== undefined ? (b.studyYears ? Number(b.studyYears) : null) : (existing.study_years as number | null);
    const language =
      b.language === 'ar' || b.language === 'en' || b.language === 'bilingual'
        ? b.language
        : String(existing.language ?? 'ar');
    const verificationStatus =
      b.verificationStatus !== undefined
        ? normalizeVerificationStatus(b.verificationStatus)
        : normalizeVerificationStatus(existing.verification_status);
    const isActive = b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active ?? 1);
    const status = b.status === 'draft' || b.status === 'published' || b.status === 'archived' ? b.status : String(existing.status);
    const nowIso = new Date().toISOString();
    const verifiedAt =
      verificationStatus === 'verified' ? (existing.verified_at as string | null) ?? nowIso : (existing.verified_at as string | null);

    runInTransaction(db, () => {
      db.prepare(
        `UPDATE academic_programs
         SET total_credits = ?, study_years = ?, language = ?, verification_status = ?, verified_at = ?,
             is_active = ?, status = ?, updated_at = ?
         WHERE id = ?`
      ).run(totalCredits, studyYears, language, verificationStatus, verifiedAt, isActive, status, nowIso, id);
      if (existing.legacy_program_id) {
        db.prepare('UPDATE programs SET status = ? WHERE id = ?').run(
          isActive && status === 'published' && verificationStatus === 'verified' ? 'published' : 'draft',
          Number(existing.legacy_program_id)
        );
      }
      auditLog(db, authReq.authUser!.id, 'v1_academic_program_updated', 'academic_program', id, {
        verificationStatus,
        isActive,
        status,
      });
    });
    res.json({ ok: true });
  });

  router.patch('/admin/academic-programs/:id/toggle', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'academic_program_not_found' });
      return;
    }
    const existing = db
      .prepare('SELECT id, is_active, legacy_program_id, status FROM academic_programs WHERE id = ?')
      .get(id) as { id: number; is_active: number; legacy_program_id: number | null; status: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'academic_program_not_found' });
      return;
    }

    const nextActive = existing.is_active ? 0 : 1;
    const nowIso = new Date().toISOString();
    runInTransaction(db, () => {
      db.prepare('UPDATE academic_programs SET is_active = ?, updated_at = ? WHERE id = ?').run(nextActive, nowIso, id);
      if (existing.legacy_program_id) {
        db.prepare('UPDATE programs SET status = ? WHERE id = ?').run(nextActive ? 'published' : 'draft', existing.legacy_program_id);
      }
      auditLog(db, authReq.authUser!.id, 'v1_academic_program_toggled', 'academic_program', id, {
        isActive: Boolean(nextActive),
      });
    });

    res.json({ ok: true, is_active: nextActive });
  });

  router.delete('/admin/academic-programs/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'academic_program_not_found' });
      return;
    }
    const existing = db.prepare('SELECT id, legacy_program_id FROM academic_programs WHERE id = ?').get(id) as
      | { id: number; legacy_program_id: number | null }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'academic_program_not_found' });
      return;
    }
    const enrolled = (
      db
        .prepare('SELECT COUNT(*) AS cnt FROM academic_profiles WHERE academic_program_id = ? OR program_id = ?')
        .get(id, existing.legacy_program_id ?? -1) as { cnt: number }
    ).cnt;
    if (enrolled > 0) {
      res.status(409).json({ error: 'college_has_enrolled_students' });
      return;
    }
    runInTransaction(db, () => {
      db.prepare('DELETE FROM academic_programs WHERE id = ?').run(id);
      if (existing.legacy_program_id) {
        db.prepare('DELETE FROM programs WHERE id = ?').run(existing.legacy_program_id);
      }
      auditLog(db, authReq.authUser!.id, 'v1_academic_program_deleted', 'academic_program', id, {});
    });
    res.json({ ok: true });
  });

  // --- Sources Governance ---
  router.get('/admin/sources', requireAdmin, (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const status = String(req.query.status ?? '').trim();
    const { page, perPage, offset } = parsePagination(req.query as Record<string, unknown>, 50, 200);
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (status === 'verified' || status === 'pending_review' || status === 'needs_update') {
      conditions.push('s.verification_status = ?');
      params.push(status);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = (db.prepare(`SELECT COUNT(*) AS cnt FROM academic_program_sources s ${where}`).get(...params) as { cnt: number }).cnt;
    const data = db
      .prepare(
        `SELECT s.*, u.name_ar AS university_name_ar, u.name_en AS university_name_en,
                m.name_ar AS major_name_ar, m.name_en AS major_name_en, deg.code AS degree_code
         FROM academic_program_sources s
         JOIN academic_programs ap ON ap.id = s.academic_program_id
         JOIN universities u ON u.id = ap.university_id
         JOIN majors m ON m.id = ap.major_id
         JOIN academic_degrees deg ON deg.id = ap.academic_degree_id
         ${where}
         ORDER BY s.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, perPage, offset);
    res.json({ data, meta: { total, page, perPage, lastPage: Math.max(1, Math.ceil(total / perPage)) } });
  });

  router.post('/admin/sources', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const { academicProgramId, sourceName, sourceUrl, sourceType, verificationStatus, notes } = req.body ?? {};
    const progId = Number(academicProgramId);
    const cleanName = String(sourceName ?? '').trim().slice(0, 200);
    const cleanUrl = String(sourceUrl ?? '').trim().slice(0, 500);
    if (!Number.isInteger(progId) || progId <= 0 || !cleanName || !cleanUrl) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    if (!isSafeExternalUrl(cleanUrl)) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }
    if (!db.prepare('SELECT id FROM academic_programs WHERE id = ?').get(progId)) {
      res.status(404).json({ error: 'academic_program_not_found' });
      return;
    }
    const verStatus =
      verificationStatus === 'pending_review' || verificationStatus === 'needs_update' ? verificationStatus : 'verified';
    const nowIso = new Date().toISOString();
    const ins = db
      .prepare(
        `INSERT INTO academic_program_sources
         (academic_program_id, source_name, source_url, source_type, verification_status, verified_at, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        progId,
        cleanName,
        cleanUrl,
        String(sourceType ?? 'official_catalog').trim().slice(0, 60),
        verStatus,
        verStatus === 'verified' ? nowIso : null,
        notes ? String(notes).trim().slice(0, 500) : null,
        nowIso,
        nowIso
      );
    auditLog(db, authReq.authUser!.id, 'v1_source_created', 'academic_program_source', Number(ins.lastInsertRowid), {
      academicProgramId: progId,
      verificationStatus: verStatus,
    });
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  router.patch('/admin/sources/:id', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM academic_program_sources WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'resource_not_found' });
      return;
    }
    const b = req.body ?? {};
    const verStatus =
      b.verificationStatus === 'verified' || b.verificationStatus === 'pending_review' || b.verificationStatus === 'needs_update'
        ? b.verificationStatus
        : String(existing.verification_status);
    const sourceUrl = b.sourceUrl !== undefined ? String(b.sourceUrl).trim().slice(0, 500) : String(existing.source_url);
    if (!isSafeExternalUrl(sourceUrl)) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }
    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE academic_program_sources
       SET source_name = ?, source_url = ?, verification_status = ?, verified_at = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      b.sourceName !== undefined ? String(b.sourceName).trim().slice(0, 200) : String(existing.source_name),
      sourceUrl,
      verStatus,
      verStatus === 'verified' ? String(existing.verified_at || nowIso) : existing.verified_at ? String(existing.verified_at) : null,
      b.notes !== undefined ? (b.notes ? String(b.notes).trim().slice(0, 500) : null) : existing.notes ? String(existing.notes) : null,
      nowIso,
      id
    );
    auditLog(db, authReq.authUser!.id, 'v1_source_updated', 'academic_program_source', id, { verificationStatus: verStatus });
    res.json({ ok: true });
  });

  // --- Duplicate Major Detection ---
  router.get('/admin/majors/duplicates', requireAdmin, (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    res.json({ data: scanMajorDuplicates(db) });
  });

  // --- Bulk CSV / JSON Academic Catalog Import ---
  router.post('/admin/catalog/import', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const { format, payload, defaultSourceName, defaultSourceUrl } = req.body ?? {};

    let rows: Array<Record<string, unknown>> = [];
    if (format === 'csv') {
      if (typeof payload !== 'string' || !payload.trim()) {
        res.status(400).json({ error: 'invalid_import_payload' });
        return;
      }
      rows = parseCsvRows(payload);
    } else if (format === 'json') {
      if (Array.isArray(payload)) {
        rows = payload as Array<Record<string, unknown>>;
      } else if (typeof payload === 'string') {
        try {
          const parsed = JSON.parse(payload);
          if (Array.isArray(parsed)) rows = parsed;
        } catch {
          res.status(400).json({ error: 'invalid_import_payload' });
          return;
        }
      }
    } else {
      res.status(400).json({ error: 'invalid_import_payload' });
      return;
    }

    if (rows.length === 0 || rows.length > 500) {
      res.status(400).json({ error: 'invalid_import_payload' });
      return;
    }

    const cleanDefaultSourceUrl = defaultSourceUrl ? String(defaultSourceUrl).trim() : '';
    if (cleanDefaultSourceUrl && !isSafeExternalUrl(cleanDefaultSourceUrl)) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }

    const summary = importAcademicCatalogRows(
      db,
      authReq.authUser!.id,
      format,
      rows,
      String(defaultSourceName ?? 'Official Catalog Import').trim(),
      cleanDefaultSourceUrl
    );

    res.status(201).json({ ok: true, data: summary });
  });

  return router;
}
