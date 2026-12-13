import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { runInTransaction } from '../db.ts';
import {
  auditLog,
  isSafeExternalUrl,
  requireAdmin,
  requireAuth,
  type AuthenticatedRequest,
} from '../security.ts';
import { slugifyCatalogName } from '../palestinianCatalog.ts';

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

function normalizeAcademicName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePagination(query: Record<string, unknown>, defaultPerPage = 50, maxPerPage = 200) {
  const pageRaw = Number(query.page ?? 1);
  const perPageRaw = Number(query.perPage ?? query.per_page ?? defaultPerPage);
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  const perPage = Number.isInteger(perPageRaw) && perPageRaw >= 1 ? Math.min(maxPerPage, perPageRaw) : defaultPerPage;
  return { page, perPage, offset: (page - 1) * perPage };
}

function parseCsvRows(csvText: string): Array<Record<string, string>> {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const out: Array<Record<string, string>> = [];
  for (let r = 1; r < rows.length; r++) {
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) {
        record[headers[c]] = rows[r][c] ?? '';
      }
    }
    out.push(record);
  }
  return out;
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

  // =========================================================================
  // Public-Authenticated Academic Hierarchy Read Endpoints (/api/v1/*)
  // =========================================================================

  router.get('/universities', requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const q = String(req.query.q ?? '').trim();
    const region = String(req.query.region ?? '').trim();
    const countryId = req.query.countryId ? Number(req.query.countryId) : null;
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const { page, perPage, offset } = parsePagination(req.query as Record<string, unknown>, 50, 200);

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (!includeInactive) {
      conditions.push("u.status = 'published' AND u.is_active = 1");
    }
    if (region === 'gaza' || region === 'west_bank' || region === 'national') {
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
        "(LOWER(u.name_ar) LIKE ? ESCAPE '\\' OR LOWER(u.name_en) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(u.city, '')) LIKE ? ESCAPE '\\')"
      );
      params.push(pattern, pattern, pattern);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM universities u ${where}`).get(...params) as { cnt: number }
    ).cnt;

    const data = db
      .prepare(
        `SELECT u.id, u.country_id, u.name_ar, u.name_en, u.slug, u.region, u.city, u.official_website, u.source_note, u.is_active, u.status,
                (SELECT COUNT(*) FROM faculties f WHERE f.university_id = u.id AND f.status = 'published' AND f.is_active = 1) AS faculties_count,
                (SELECT COUNT(*) FROM academic_programs ap WHERE ap.university_id = u.id AND ap.status = 'published' AND ap.is_active = 1) AS programs_count
         FROM universities u
         ${where}
         ORDER BY CASE u.region WHEN 'gaza' THEN 1 WHEN 'west_bank' THEN 2 ELSE 3 END, u.id ASC
         LIMIT ? OFFSET ?`
      )
      .all(...params, perPage, offset);

    res.json({
      data,
      meta: { total, page, perPage, lastPage: Math.max(1, Math.ceil(total / perPage)) },
    });
  });

  router.get('/universities/:id', requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const uniId = Number(req.params.id);
    if (!Number.isInteger(uniId) || uniId <= 0) {
      res.status(400).json({ error: 'invalid_university_id' });
      return;
    }

    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const university = db
      .prepare(
        `SELECT id, country_id, name_ar, name_en, slug, region, city, official_website, source_note, is_active, status
         FROM universities WHERE id = ? ${includeInactive ? '' : "AND status = 'published' AND is_active = 1"}`
      )
      .get(uniId) as Record<string, unknown> | undefined;

    if (!university) {
      res.status(404).json({ error: 'university_not_found' });
      return;
    }

    const faculties = db
      .prepare(
        `SELECT f.id, f.university_id, f.legacy_college_id, f.name_ar, f.name_en, f.slug, f.is_active, f.status,
                (SELECT COUNT(*) FROM departments d WHERE d.faculty_id = f.id ${includeInactive ? '' : "AND d.status = 'published' AND d.is_active = 1"}) AS departments_count
         FROM faculties f
         WHERE f.university_id = ? ${includeInactive ? '' : "AND f.status = 'published' AND f.is_active = 1"}
         ORDER BY f.id ASC`
      )
      .all(uniId);

    res.json({ data: { ...university, faculties } });
  });

  router.get('/universities/:id/faculties', requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const uniId = Number(req.params.id);
    if (!Number.isInteger(uniId) || uniId <= 0) {
      res.status(400).json({ error: 'invalid_university_id' });
      return;
    }
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const university = db
      .prepare('SELECT id, name_ar, name_en, region FROM universities WHERE id = ?')
      .get(uniId) as Record<string, unknown> | undefined;
    if (!university) {
      res.status(404).json({ error: 'university_not_found' });
      return;
    }

    const q = String(req.query.q ?? '').trim();
    const conditions = ['f.university_id = ?'];
    const params: Array<string | number> = [uniId];
    if (!includeInactive) {
      conditions.push("f.status = 'published' AND f.is_active = 1");
    }
    if (q) {
      const pattern = `%${escapeLikePattern(q.toLowerCase())}%`;
      conditions.push("(LOWER(f.name_ar) LIKE ? ESCAPE '\\' OR LOWER(f.name_en) LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern);
    }

    const data = db
      .prepare(
        `SELECT f.id, f.university_id, f.legacy_college_id, f.name_ar, f.name_en, f.slug, f.is_active, f.status,
                (SELECT COUNT(*) FROM departments d WHERE d.faculty_id = f.id ${includeInactive ? '' : "AND d.status = 'published' AND d.is_active = 1"}) AS departments_count,
                (SELECT COUNT(*) FROM majors m JOIN departments d ON d.id = m.department_id WHERE d.faculty_id = f.id ${includeInactive ? '' : "AND m.status = 'published' AND m.is_active = 1"}) AS majors_count
         FROM faculties f
         WHERE ${conditions.join(' AND ')}
         ORDER BY f.id ASC`
      )
      .all(...params);

    res.json({ data, university });
  });

  router.get('/faculties/:id/departments', requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const facultyId = Number(req.params.id);
    if (!Number.isInteger(facultyId) || facultyId <= 0) {
      res.status(400).json({ error: 'invalid_faculty' });
      return;
    }
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const faculty = db
      .prepare('SELECT id, university_id, name_ar, name_en FROM faculties WHERE id = ?')
      .get(facultyId) as Record<string, unknown> | undefined;
    if (!faculty) {
      res.status(404).json({ error: 'faculty_not_found' });
      return;
    }

    const q = String(req.query.q ?? '').trim();
    const conditions = ['d.faculty_id = ?'];
    const params: Array<string | number> = [facultyId];
    if (!includeInactive) {
      conditions.push("d.status = 'published' AND d.is_active = 1");
    }
    if (q) {
      const pattern = `%${escapeLikePattern(q.toLowerCase())}%`;
      conditions.push("(LOWER(d.name_ar) LIKE ? ESCAPE '\\' OR LOWER(d.name_en) LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern);
    }

    const data = db
      .prepare(
        `SELECT d.id, d.faculty_id, d.name_ar, d.name_en, d.slug, d.is_active, d.status,
                (SELECT COUNT(*) FROM majors m WHERE m.department_id = d.id ${includeInactive ? '' : "AND m.status = 'published' AND m.is_active = 1"}) AS majors_count
         FROM departments d
         WHERE ${conditions.join(' AND ')}
         ORDER BY d.id ASC`
      )
      .all(...params);

    res.json({ data, faculty });
  });

  router.get('/departments/:id/majors', requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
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
         WHERE d.id = ?`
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
      conditions.push("m.status = 'published' AND m.is_active = 1");
    }
    if (degreeId && Number.isInteger(degreeId) && degreeId > 0) {
      conditions.push(
        `EXISTS (SELECT 1 FROM academic_programs ap WHERE ap.major_id = m.id AND ap.academic_degree_id = ? ${
          includeInactive ? '' : "AND ap.status = 'published' AND ap.is_active = 1"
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
        `SELECT m.id, m.department_id, m.name_ar, m.name_en, m.slug, m.is_active, m.status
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
                  ap.total_credits, ap.study_years, ap.language, ap.is_active, ap.status,
                  deg.code AS degree_code, deg.name_ar AS degree_name_ar, deg.name_en AS degree_name_en
           FROM academic_programs ap
           JOIN academic_degrees deg ON deg.id = ap.academic_degree_id
           WHERE ap.major_id IN (${ph}) ${includeInactive ? '' : "AND ap.status = 'published' AND ap.is_active = 1"}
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

  router.get('/majors', requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const includeInactive = isAdminUser(authReq) && req.query.includeInactive === 'true';
    const q = String(req.query.q ?? '').trim();
    const universityId = req.query.universityId ? Number(req.query.universityId) : null;
    const facultyId = req.query.facultyId ? Number(req.query.facultyId) : null;
    const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;
    const degreeId = req.query.degreeId ? Number(req.query.degreeId) : null;
    const region = String(req.query.region ?? '').trim();
    const { page, perPage, offset } = parsePagination(req.query as Record<string, unknown>, 50, 200);

    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (!includeInactive) {
      conditions.push("m.status = 'published' AND m.is_active = 1 AND d.is_active = 1 AND f.is_active = 1 AND u.is_active = 1");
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
    if (region === 'gaza' || region === 'west_bank' || region === 'national') {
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
        `SELECT m.id, m.department_id, m.name_ar, m.name_en, m.slug, m.is_active, m.status,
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

  router.get('/academic-degrees', requireAuth, (req, res) => {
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

  router.get('/academic-programs', requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const includeInactive = isAdminUser(authReq) && req.query.activeOnly === 'false';
    const q = String(req.query.q ?? '').trim();
    const universityId = req.query.universityId ? Number(req.query.universityId) : null;
    const facultyId = req.query.facultyId ? Number(req.query.facultyId) : null;
    const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;
    const majorId = req.query.majorId ? Number(req.query.majorId) : null;
    const degreeId = req.query.degreeId ? Number(req.query.degreeId) : null;
    const region = String(req.query.region ?? '').trim();
    const { page, perPage, offset } = parsePagination(req.query as Record<string, unknown>, 50, 200);

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (!includeInactive) {
      conditions.push("ap.status = 'published' AND ap.is_active = 1 AND m.is_active = 1 AND d.is_active = 1 AND f.is_active = 1 AND u.is_active = 1");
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
    if (region === 'gaza' || region === 'west_bank' || region === 'national') {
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
                ap.total_credits, ap.study_years, ap.language, ap.is_active, ap.status, ap.created_at, ap.updated_at,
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
      faculties: (db.prepare('SELECT COUNT(*) AS cnt FROM faculties').get() as { cnt: number }).cnt,
      departments: (db.prepare('SELECT COUNT(*) AS cnt FROM departments').get() as { cnt: number }).cnt,
      majors: (db.prepare('SELECT COUNT(*) AS cnt FROM majors').get() as { cnt: number }).cnt,
      academicDegrees: (db.prepare('SELECT COUNT(*) AS cnt FROM academic_degrees').get() as { cnt: number }).cnt,
      academicPrograms: (db.prepare('SELECT COUNT(*) AS cnt FROM academic_programs').get() as { cnt: number }).cnt,
      activeAcademicPrograms: (
        db.prepare("SELECT COUNT(*) AS cnt FROM academic_programs WHERE is_active = 1 AND status = 'published'").get() as {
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

  // --- Universities ---
  router.post('/admin/universities', requireAdmin, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const { countryId, nameAr, nameEn, region, city, officialWebsite, sourceNote, isActive, status } = req.body ?? {};
    const cleanAr = String(nameAr ?? '').trim().slice(0, 200);
    const cleanEn = String(nameEn ?? '').trim().slice(0, 200);
    const cleanRegion = region === 'gaza' || region === 'west_bank' || region === 'national' ? region : 'west_bank';
    const cleanCity = String(city ?? '').trim().slice(0, 120);
    const cleanUrl = officialWebsite ? String(officialWebsite).trim().slice(0, 500) : null;
    if (!cleanAr || !cleanEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    if (cleanUrl && !isSafeExternalUrl(cleanUrl)) {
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

    const dup = db
      .prepare('SELECT id FROM universities WHERE country_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?))')
      .get(resolvedCountryId, cleanAr, cleanEn);
    if (dup) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }

    const cleanStatus = status === 'draft' || status === 'archived' ? status : 'published';
    const activeInt = isActive === false || isActive === 0 ? 0 : 1;
    const slug = slugifyCatalogName(cleanEn);

    const ins = db
      .prepare(
        `INSERT INTO universities (country_id, name_ar, name_en, slug, region, city, official_website, source_note, is_active, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        resolvedCountryId,
        cleanAr,
        cleanEn,
        slug,
        cleanRegion,
        cleanCity,
        cleanUrl,
        sourceNote ? String(sourceNote).trim().slice(0, 255) : null,
        activeInt,
        cleanStatus
      );
    const id = Number(ins.lastInsertRowid);
    auditLog(db, authReq.authUser!.id, 'v1_university_created', 'university', id, { nameAr: cleanAr, nameEn: cleanEn, region: cleanRegion });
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
    const region =
      b.region === 'gaza' || b.region === 'west_bank' || b.region === 'national'
        ? b.region
        : String(existing.region ?? 'west_bank');
    const city = b.city !== undefined ? String(b.city).trim().slice(0, 120) : String(existing.city ?? '');
    const officialWebsite =
      b.officialWebsite !== undefined
        ? b.officialWebsite
          ? String(b.officialWebsite).trim().slice(0, 500)
          : null
        : (existing.official_website as string | null);
    if (officialWebsite && !isSafeExternalUrl(officialWebsite)) {
      res.status(400).json({ error: 'invalid_source_url' });
      return;
    }
    const isActive = b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active ?? 1);
    const status = b.status === 'draft' || b.status === 'published' || b.status === 'archived' ? b.status : String(existing.status);

    db.prepare(
      `UPDATE universities SET name_ar = ?, name_en = ?, region = ?, city = ?, official_website = ?, is_active = ?, status = ? WHERE id = ?`
    ).run(nameAr, nameEn, region, city, officialWebsite, isActive, status, id);
    auditLog(db, authReq.authUser!.id, 'v1_university_updated', 'university', id, { nameEn, region, isActive, status });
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
    const { universityId, nameAr, nameEn, isActive, status } = req.body ?? {};
    const uniId = Number(universityId);
    const cleanAr = String(nameAr ?? '').trim().slice(0, 200);
    const cleanEn = String(nameEn ?? '').trim().slice(0, 200);
    if (!Number.isInteger(uniId) || uniId <= 0 || !cleanAr || !cleanEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    if (!db.prepare('SELECT id FROM universities WHERE id = ?').get(uniId)) {
      res.status(400).json({ error: 'invalid_university' });
      return;
    }
    const dup = db
      .prepare('SELECT id FROM faculties WHERE university_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?))')
      .get(uniId, cleanAr, cleanEn);
    if (dup) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }

    const nowIso = new Date().toISOString();
    const cleanStatus = status === 'draft' || status === 'archived' ? status : 'published';
    const activeInt = isActive === false || isActive === 0 ? 0 : 1;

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
          `INSERT INTO faculties (university_id, legacy_college_id, name_ar, name_en, slug, is_active, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(uniId, col.id, cleanAr, cleanEn, slugifyCatalogName(cleanEn), activeInt, cleanStatus, nowIso, nowIso);
      const fid = Number(fIns.lastInsertRowid);
      auditLog(db, authReq.authUser!.id, 'v1_faculty_created', 'faculty', fid, { universityId: uniId, nameEn: cleanEn });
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
    const isActive = b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active ?? 1);
    const status = b.status === 'draft' || b.status === 'published' || b.status === 'archived' ? b.status : String(existing.status);
    const nowIso = new Date().toISOString();

    runInTransaction(db, () => {
      db.prepare('UPDATE faculties SET name_ar = ?, name_en = ?, is_active = ?, status = ?, updated_at = ? WHERE id = ?').run(
        nameAr,
        nameEn,
        isActive,
        status,
        nowIso,
        id
      );
      if (existing.legacy_college_id) {
        db.prepare('UPDATE colleges SET name_ar = ?, name_en = ?, status = ? WHERE id = ?').run(
          nameAr,
          nameEn,
          status,
          Number(existing.legacy_college_id)
        );
      }
      auditLog(db, authReq.authUser!.id, 'v1_faculty_updated', 'faculty', id, { nameEn, isActive, status });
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
    const dup = db
      .prepare('SELECT id FROM departments WHERE faculty_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?))')
      .get(facId, cleanAr, cleanEn);
    if (dup) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }

    const nowIso = new Date().toISOString();
    const ins = db
      .prepare(
        `INSERT INTO departments (faculty_id, name_ar, name_en, slug, is_active, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        facId,
        cleanAr,
        cleanEn,
        slugifyCatalogName(cleanEn),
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
    const isActive = b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active ?? 1);
    const status = b.status === 'draft' || b.status === 'published' || b.status === 'archived' ? b.status : String(existing.status);
    db.prepare('UPDATE departments SET name_ar = ?, name_en = ?, is_active = ?, status = ?, updated_at = ? WHERE id = ?').run(
      nameAr,
      nameEn,
      isActive,
      status,
      new Date().toISOString(),
      id
    );
    auditLog(db, authReq.authUser!.id, 'v1_department_updated', 'department', id, { nameEn, isActive });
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
    const { departmentId, nameAr, nameEn, isActive, status } = req.body ?? {};
    const deptId = Number(departmentId);
    const cleanAr = String(nameAr ?? '').trim().slice(0, 200);
    const cleanEn = String(nameEn ?? '').trim().slice(0, 200);
    if (!Number.isInteger(deptId) || deptId <= 0 || !cleanAr || !cleanEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    if (!db.prepare('SELECT id FROM departments WHERE id = ?').get(deptId)) {
      res.status(400).json({ error: 'invalid_department' });
      return;
    }

    const existingMajors = db
      .prepare('SELECT id, name_ar, name_en FROM majors WHERE department_id = ?')
      .all(deptId) as Array<{ id: number; name_ar: string; name_en: string }>;
    const normAr = normalizeAcademicName(cleanAr);
    const normEn = normalizeAcademicName(cleanEn);
    if (existingMajors.some((m) => normalizeAcademicName(m.name_ar) === normAr || normalizeAcademicName(m.name_en) === normEn)) {
      res.status(409).json({ error: 'duplicate_major_entry' });
      return;
    }

    const nowIso = new Date().toISOString();
    const ins = db
      .prepare(
        `INSERT INTO majors (department_id, name_ar, name_en, slug, is_active, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        deptId,
        cleanAr,
        cleanEn,
        slugifyCatalogName(cleanEn),
        isActive === false || isActive === 0 ? 0 : 1,
        status === 'draft' || status === 'archived' ? status : 'published',
        nowIso,
        nowIso
      );
    const id = Number(ins.lastInsertRowid);
    auditLog(db, authReq.authUser!.id, 'v1_major_created', 'major', id, { departmentId: deptId, nameEn: cleanEn });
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
    const isActive = b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active ?? 1);
    const status = b.status === 'draft' || b.status === 'published' || b.status === 'archived' ? b.status : String(existing.status);
    db.prepare('UPDATE majors SET name_ar = ?, name_en = ?, is_active = ?, status = ?, updated_at = ? WHERE id = ?').run(
      nameAr,
      nameEn,
      isActive,
      status,
      new Date().toISOString(),
      id
    );
    auditLog(db, authReq.authUser!.id, 'v1_major_updated', 'major', id, { nameEn, isActive });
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

    const cleanStatus = status === 'draft' || status === 'archived' ? status : 'published';
    const activeInt = isActive === false || isActive === 0 ? 0 : 1;
    const nowIso = new Date().toISOString();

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
           (university_id, major_id, academic_degree_id, legacy_program_id, total_credits, study_years, language, is_active, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          uniId,
          majId,
          degId,
          legacyProgId,
          totalCredits ? Number(totalCredits) : null,
          studyYears ? Number(studyYears) : null,
          language === 'en' || language === 'bilingual' ? language : 'ar',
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
      });
      return progId;
    });

    res.status(201).json({ id });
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
      .all() as Array<{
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
    }>;

    // Group within the same university (true catalog anomaly) and across universities (shared standard major)
    const withinUniBuckets = new Map<string, typeof rows>();
    const globalBuckets = new Map<string, typeof rows>();

    for (const r of rows) {
      const normEn = normalizeAcademicName(r.name_en);
      const normAr = normalizeAcademicName(r.name_ar);
      const uniKey = `${r.university_id}::${normEn || normAr}`;
      const listU = withinUniBuckets.get(uniKey) ?? [];
      listU.push(r);
      withinUniBuckets.set(uniKey, listU);

      const gKey = normEn || normAr;
      const listG = globalBuckets.get(gKey) ?? [];
      listG.push(r);
      globalBuckets.set(gKey, listG);
    }

    const withinUniversityDuplicates = Array.from(withinUniBuckets.entries())
      .filter(([, items]) => items.length > 1)
      .map(([, items]) => ({
        scope: 'same_university' as const,
        normalizedName: normalizeAcademicName(items[0].name_en),
        universityId: items[0].university_id,
        universityNameAr: items[0].university_name_ar,
        universityNameEn: items[0].university_name_en,
        count: items.length,
        items,
      }));

    const sharedAcrossUniversities = Array.from(globalBuckets.entries())
      .filter(([, items]) => new Set(items.map((i) => i.university_id)).size > 1)
      .map(([, items]) => ({
        scope: 'cross_university' as const,
        normalizedName: normalizeAcademicName(items[0].name_en),
        universityCount: new Set(items.map((i) => i.university_id)).size,
        count: items.length,
        sampleNameAr: items[0].name_ar,
        sampleNameEn: items[0].name_en,
      }))
      .sort((a, b) => b.universityCount - a.universityCount)
      .slice(0, 30);

    res.json({
      data: {
        withinUniversityDuplicates,
        sharedAcrossUniversities,
        totalMajorsScanned: rows.length,
      },
    });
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

    const nowIso = new Date().toISOString();
    const summary = runInTransaction(db, () => {
      let country = db.prepare("SELECT id FROM countries WHERE code = 'PS' LIMIT 1").get() as { id: number } | undefined;
      if (!country) {
        const ci = db.prepare("INSERT INTO countries (code, name_ar, name_en, status) VALUES ('PS', 'فلسطين', 'Palestine', 'published')").run();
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
        const regionRaw = String(raw.region ?? 'gaza').trim().toLowerCase();
        const region = regionRaw === 'west_bank' || regionRaw === 'national' ? regionRaw : 'gaza';
        const srcUrl = String(raw.source_url ?? raw.sourceUrl ?? cleanDefaultSourceUrl).trim();
        const srcName = String(raw.source_name ?? raw.sourceName ?? defaultSourceName ?? 'Official Catalog Import').trim();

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
          const uIns = db
            .prepare(
              `INSERT INTO universities (country_id, name_ar, name_en, slug, region, city, official_website, source_note, is_active, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'published')`
            )
            .run(
              country!.id,
              uniAr,
              uniEn,
              slugifyCatalogName(uniEn),
              region,
              String(raw.city ?? '').trim(),
              officialSite && isSafeExternalUrl(officialSite) ? officialSite : null,
              srcName
            );
          uni = { id: Number(uIns.lastInsertRowid) };
        }

        let col = db
          .prepare('SELECT id FROM colleges WHERE university_id = ? AND (LOWER(TRIM(name_en)) = LOWER(?) OR LOWER(TRIM(name_ar)) = LOWER(?))')
          .get(uni.id, facEn, facAr) as { id: number } | undefined;
        if (!col) {
          const cIns = db
            .prepare("INSERT INTO colleges (university_id, name_ar, name_en, status) VALUES (?, ?, ?, 'published')")
            .run(uni.id, facAr, facEn);
          col = { id: Number(cIns.lastInsertRowid) };
        }

        let fac = db
          .prepare('SELECT id FROM faculties WHERE university_id = ? AND (LOWER(TRIM(name_en)) = LOWER(?) OR LOWER(TRIM(name_ar)) = LOWER(?))')
          .get(uni.id, facEn, facAr) as { id: number } | undefined;
        if (!fac) {
          const fIns = db
            .prepare(
              `INSERT INTO faculties (university_id, legacy_college_id, name_ar, name_en, slug, is_active, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 1, 'published', ?, ?)`
            )
            .run(uni.id, col.id, facAr, facEn, slugifyCatalogName(facEn), nowIso, nowIso);
          fac = { id: Number(fIns.lastInsertRowid) };
        }

        let dept = db
          .prepare('SELECT id FROM departments WHERE faculty_id = ? AND (LOWER(TRIM(name_en)) = LOWER(?) OR LOWER(TRIM(name_ar)) = LOWER(?))')
          .get(fac.id, deptEn, deptAr) as { id: number } | undefined;
        if (!dept) {
          const dIns = db
            .prepare(
              `INSERT INTO departments (faculty_id, name_ar, name_en, slug, is_active, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, 1, 'published', ?, ?)`
            )
            .run(fac.id, deptAr, deptEn, slugifyCatalogName(deptEn), nowIso, nowIso);
          dept = { id: Number(dIns.lastInsertRowid) };
        }

        let maj = db
          .prepare('SELECT id FROM majors WHERE department_id = ? AND (LOWER(TRIM(name_en)) = LOWER(?) OR LOWER(TRIM(name_ar)) = LOWER(?))')
          .get(dept.id, majorEn, majorAr) as { id: number } | undefined;
        if (!maj) {
          const mIns = db
            .prepare(
              `INSERT INTO majors (department_id, name_ar, name_en, slug, is_active, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, 1, 'published', ?, ?)`
            )
            .run(dept.id, majorAr, majorEn, slugifyCatalogName(majorEn), nowIso, nowIso);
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
          .prepare("INSERT INTO programs (college_id, degree_id, name_ar, name_en, status) VALUES (?, ?, ?, ?, 'published')")
          .run(col.id, deg.id, majorAr, majorEn);
        const credits = Number(raw.credits ?? raw.total_credits ?? (degCode === 'diploma' ? 72 : degCode === 'master' ? 36 : 132));
        const years = Number(raw.study_years ?? raw.studyYears ?? (degCode === 'diploma' ? 2 : degCode === 'master' ? 2 : 4));

        const apIns = db
          .prepare(
            `INSERT INTO academic_programs
             (university_id, major_id, academic_degree_id, legacy_program_id, total_credits, study_years, language, is_active, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'published', ?, ?)`
          )
          .run(uni.id, maj.id, deg.id, Number(lpIns.lastInsertRowid), credits, years, 'ar', nowIso, nowIso);

        if (srcUrl) {
          db.prepare(
            `INSERT INTO academic_program_sources
             (academic_program_id, source_name, source_url, source_type, verification_status, verified_at, created_at, updated_at)
             VALUES (?, ?, ?, 'official_catalog', 'verified', ?, ?, ?)`
          ).run(Number(apIns.lastInsertRowid), srcName.slice(0, 200), srcUrl.slice(0, 500), nowIso, nowIso, nowIso);
        }
        createdPrograms++;
      });

      auditLog(db, authReq.authUser!.id, 'v1_catalog_imported', 'academic_catalog', format, {
        processed: rows.length,
        createdPrograms,
        skippedDuplicates,
        errorCount: errors.length,
      });

      return { processed: rows.length, createdPrograms, skippedDuplicates, errors };
    });

    res.status(201).json({ ok: true, data: summary });
  });

  return router;
}
