import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { getStorageDir, runInTransaction } from '../db.ts';
import {
  auditLog,
  detectAndValidateUpload,
  generateStrongTemporaryPassword,
  hashPassword,
  isSafeExternalUrl,
  removeUploadedFile,
  requireAdmin,
  saveValidatedUpload,
  validateNewPassword,
  type AuthenticatedRequest,
} from '../security.ts';

function normalizeBookScope(
  raw: unknown
): 'all_students' | 'university' | 'college_all_majors' | 'selected_colleges' | 'selected_majors' | 'custom_group' | null {
  const s = String(raw ?? 'all_students').trim() || 'all_students';
  if (s === 'college' || s === 'college_all_majors') return 'college_all_majors';
  if (
    s === 'all_students' ||
    s === 'university' ||
    s === 'selected_colleges' ||
    s === 'selected_majors' ||
    s === 'custom_group'
  ) {
    return s;
  }
  return null;
}

function hydrateBooksWithTargets(
  db: DatabaseSync,
  rows: Array<Record<string, unknown>>
): Array<Record<string, unknown>> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => Number(r.id));
  const placeholders = ids.map(() => '?').join(',');

  const targetProgramRows = db
    .prepare(
      `SELECT rtp.resource_id, p.id AS program_id, p.name_ar, p.name_en, p.college_id
       FROM resource_target_programs rtp
       JOIN programs p ON p.id = rtp.program_id
       WHERE rtp.resource_id IN (${placeholders})
       ORDER BY p.id ASC`
    )
    .all(...ids) as Array<{
    resource_id: number;
    program_id: number;
    name_ar: string;
    name_en: string;
    college_id: number;
  }>;

  const targetCollegeRows = db
    .prepare(
      `SELECT rtc.resource_id, c.id AS college_id, c.name_ar, c.name_en, c.university_id
       FROM resource_target_colleges rtc
       JOIN colleges c ON c.id = rtc.college_id
       WHERE rtc.resource_id IN (${placeholders})
       ORDER BY c.id ASC`
    )
    .all(...ids) as Array<{
    resource_id: number;
    college_id: number;
    name_ar: string;
    name_en: string;
    university_id: number;
  }>;

  const programMap = new Map<number, Array<{ id: number; name_ar: string; name_en: string; college_id: number }>>();
  for (const t of targetProgramRows) {
    const arr = programMap.get(t.resource_id) ?? [];
    arr.push({ id: t.program_id, name_ar: t.name_ar, name_en: t.name_en, college_id: t.college_id });
    programMap.set(t.resource_id, arr);
  }

  const collegeMap = new Map<number, Array<{ id: number; name_ar: string; name_en: string; university_id: number }>>();
  for (const c of targetCollegeRows) {
    const arr = collegeMap.get(c.resource_id) ?? [];
    arr.push({ id: c.college_id, name_ar: c.name_ar, name_en: c.name_en, university_id: c.university_id });
    collegeMap.set(c.resource_id, arr);
  }

  return rows.map((r) => {
    const id = Number(r.id);
    const targetPrograms = programMap.get(id) ?? [];
    const targetColleges = collegeMap.get(id) ?? [];
    return {
      ...r,
      hasFile: Boolean(r.file_path),
      hasCover: Boolean(r.cover_path),
      targetCollegeIds: targetColleges.map((c) => c.id),
      targetColleges,
      targetProgramIds: targetPrograms.map((t) => t.id),
      targetPrograms,
    };
  });
}

export function createAdminRouter(): Router {
  const router = Router();
  router.use(requireAdmin);

  // ADM-01 / ADM-12 Real DB Reports (never exposes private student GPAs or plans)
  router.get('/reports', (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const nowIso = new Date().toISOString();
    const thirtyDaysAgoDate = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().slice(0, 10);

    const totalStudents = (db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'student'").get() as { cnt: number }).cnt;
    const activeStudents = (
      db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'student' AND status = 'active'").get() as { cnt: number }
    ).cnt;
    const suspendedStudents = (
      db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'student' AND status = 'suspended'").get() as { cnt: number }
    ).cnt;

    const activeTrialCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM subscriptions s
           JOIN users u ON u.id = s.user_id
           WHERE u.role = 'student' AND s.trial_ends_at > ? AND (s.paid_until IS NULL OR s.paid_until <= ?)`
        )
        .get(nowIso, nowIso) as { cnt: number }
    ).cnt;

    const activePaidCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM subscriptions s
           JOIN users u ON u.id = s.user_id
           WHERE u.role = 'student' AND s.paid_until IS NOT NULL AND s.paid_until > ?`
        )
        .get(nowIso) as { cnt: number }
    ).cnt;

    const mauCount = (
      db
        .prepare(
          `SELECT COUNT(DISTINCT user_id) AS cnt FROM activity_log
           WHERE activity_date >= ? AND activity_type != 'daily_goal_bonus'`
        )
        .get(thirtyDaysAgoDate) as { cnt: number }
    ).cnt;

    const counts = {
      universities: (db.prepare('SELECT COUNT(*) AS cnt FROM universities').get() as { cnt: number }).cnt,
      colleges: (db.prepare('SELECT COUNT(*) AS cnt FROM colleges').get() as { cnt: number }).cnt,
      programs: (db.prepare('SELECT COUNT(*) AS cnt FROM programs').get() as { cnt: number }).cnt,
      referencePlans: (db.prepare('SELECT COUNT(*) AS cnt FROM reference_plans').get() as { cnt: number }).cnt,
      courses: (db.prepare('SELECT COUNT(*) AS cnt FROM courses').get() as { cnt: number }).cnt,
      topics: (db.prepare('SELECT COUNT(*) AS cnt FROM topics').get() as { cnt: number }).cnt,
      resources: (db.prepare('SELECT COUNT(*) AS cnt FROM resources').get() as { cnt: number }).cnt,
      paths: (db.prepare('SELECT COUNT(*) AS cnt FROM learning_paths').get() as { cnt: number }).cnt,
      trainingCourses: (
        db.prepare("SELECT COUNT(*) AS cnt FROM professional_opportunities WHERE type = 'training_course'").get() as { cnt: number }
      ).cnt,
      certificates: (
        db.prepare("SELECT COUNT(*) AS cnt FROM professional_opportunities WHERE type = 'professional_certificate'").get() as {
          cnt: number;
        }
      ).cnt,
      questions: (db.prepare('SELECT COUNT(*) AS cnt FROM question_bank').get() as { cnt: number }).cnt,
      guidanceItems: (db.prepare('SELECT COUNT(*) AS cnt FROM guidance_items').get() as { cnt: number }).cnt,
      openRequests: (db.prepare("SELECT COUNT(*) AS cnt FROM user_requests WHERE status = 'open'").get() as { cnt: number }).cnt,
    };

    res.json({
      students: {
        total: totalStudents,
        active: activeStudents,
        suspended: suspendedStudents,
        activeTrial: activeTrialCount,
        activeSimulatedPaid: activePaidCount,
        expired: Math.max(0, totalStudents - activeTrialCount - activePaidCount),
        mauLast30Days: mauCount,
        mauDenominatorDefinition: 'total_registered_students',
      },
      catalog: counts,
    });
  });

  // ADM-02 User Accounts (status management + secure password management)
  router.get('/users', (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const users = db
      .prepare(
        `SELECT u.id, u.full_name, u.email, u.role, u.status, u.email_verified_at, u.locale,
                u.must_change_password, u.password_changed_at, u.created_at,
                s.trial_ends_at, s.paid_until
         FROM users u
         LEFT JOIN subscriptions s ON s.user_id = u.id
         ORDER BY u.id ASC`
      )
      .all();
    res.json({ users });
  });

  router.patch('/users/:id/status', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const targetId = Number(req.params.id);
    const { status } = req.body ?? {};
    if (status !== 'active' && status !== 'suspended') {
      res.status(400).json({ error: 'invalid_status' });
      return;
    }
    if (targetId === authReq.authUser!.id) {
      res.status(400).json({ error: 'cannot_suspend_self' });
      return;
    }
    const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(targetId) as
      | { id: number; role: string }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'user_not_found' });
      return;
    }

    runInTransaction(db, () => {
      db.prepare('UPDATE users SET status = ?, session_version = session_version + 1, updated_at = ? WHERE id = ?').run(
        status,
        new Date().toISOString(),
        targetId
      );
      if (status === 'suspended') {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
      }
      auditLog(db, authReq.authUser!.id, `user_status_${status}`, 'user', targetId, { status });
    });

    res.json({ ok: true });
  });

  // Admin Password Management (manual update or one-time generated temporary reset, revokes sessions, logs safely)
  router.post('/users/:id/password', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'invalid_user_id' });
      return;
    }

    const target = db
      .prepare('SELECT id, role, status, email FROM users WHERE id = ?')
      .get(targetId) as { id: number; role: string; status: string; email: string } | undefined;

    if (!target) {
      res.status(404).json({ error: 'user_not_found' });
      return;
    }

    // Role hierarchy protection: cannot modify equal or higher role (super_admin) via admin user-management
    if (target.role === 'super_admin') {
      res.status(403).json({ error: 'cannot_modify_higher_or_equal_role' });
      return;
    }

    const { mode, newPassword, confirmPassword, forceChangeOnNextLogin } = req.body ?? {};
    const cleanMode: 'manual' | 'generate' = mode === 'generate' ? 'generate' : 'manual';
    const forceChange = forceChangeOnNextLogin !== undefined ? Boolean(forceChangeOnNextLogin) : cleanMode === 'generate';

    let resolvedPassword = '';
    if (cleanMode === 'generate') {
      resolvedPassword = generateStrongTemporaryPassword(16);
    } else {
      if (String(newPassword ?? '') !== String(confirmPassword ?? '')) {
        res.status(400).json({ error: 'password_mismatch' });
        return;
      }
      resolvedPassword = String(newPassword ?? '');
    }

    const check = validateNewPassword(resolvedPassword);
    if (!check.valid) {
      res.status(400).json({ error: check.reason });
      return;
    }

    const nowIso = new Date().toISOString();
    const passwordHash = hashPassword(resolvedPassword);

    runInTransaction(db, () => {
      db.prepare(
        `UPDATE users
         SET password_hash = ?, must_change_password = ?, password_changed_at = ?, password_reset_by = ?,
             session_version = session_version + 1, updated_at = ?
         WHERE id = ?`
      ).run(passwordHash, forceChange ? 1 : 0, nowIso, authReq.authUser!.id, nowIso, targetId);

      // Invalidate all active sessions immediately so old credentials/cookies are kicked out
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);

      auditLog(
        db,
        authReq.authUser!.id,
        cleanMode === 'generate' ? 'admin_password_reset_generated' : 'admin_password_updated',
        'user',
        targetId,
        {
          mode: cleanMode,
          forceChangeOnNextLogin: forceChange,
          targetEmail: target.email,
        }
      );
    });

    res.json({
      ok: true,
      mode: cleanMode,
      forceChangeOnNextLogin: forceChange,
      temporaryPassword: cleanMode === 'generate' ? resolvedPassword : null,
    });
  });

  // ADM-03..06 Directory, Reference Plans, Library CRUD
  router.get('/catalog', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
    const rawBooks = db
      .prepare(
        `SELECT r.id, r.title_ar, r.title_en, r.description_ar, r.description_en,
                r.resource_type, r.language, r.author, r.license, r.status,
                r.file_path, r.cover_path, r.external_url,
                r.category_id, r.custom_audience_label,
                r.scope_type, r.university_id, r.college_id, r.academic_level, r.semester_number,
                r.view_count, r.download_count, r.created_at, r.updated_at,
                lc.slug AS category_slug, lc.name_ar AS category_name_ar, lc.name_en AS category_name_en,
                u.name_ar AS university_name_ar, u.name_en AS university_name_en,
                c.name_ar AS college_name_ar, c.name_en AS college_name_en,
                (SELECT tr.topic_id FROM topic_resources tr WHERE tr.resource_id = r.id LIMIT 1) AS topic_id
         FROM resources r
         LEFT JOIN library_categories lc ON lc.id = r.category_id
         LEFT JOIN universities u ON u.id = r.university_id
         LEFT JOIN colleges c ON c.id = r.college_id
         WHERE r.resource_type = 'book'
         ORDER BY r.id DESC
         LIMIT 250`
      )
      .all() as Array<Record<string, unknown>>;

    res.json({
      countries: db.prepare('SELECT * FROM countries ORDER BY id').all(),
      universities: db.prepare('SELECT * FROM universities ORDER BY id').all(),
      colleges: db.prepare('SELECT * FROM colleges ORDER BY id').all(),
      degrees: db.prepare('SELECT * FROM academic_degrees ORDER BY id').all(),
      programs: db.prepare('SELECT * FROM programs ORDER BY id').all(),
      referencePlans: db.prepare('SELECT * FROM reference_plans ORDER BY id DESC').all(),
      courses: db.prepare('SELECT * FROM courses ORDER BY id DESC').all(),
      topics: db
        .prepare(
          `SELECT t.*, c.code AS course_code, c.title_ar AS course_title_ar, c.title_en AS course_title_en
           FROM topics t
           JOIN courses c ON c.id = t.course_id
           ORDER BY c.id DESC, t.sort_order ASC, t.id ASC`
        )
        .all(),
      resources: db
        .prepare(
          `SELECT r.id, r.title_ar, r.title_en, r.resource_type, r.language, r.author, r.license,
                  r.status, r.file_path, r.cover_path, r.external_url, r.category_id, r.custom_audience_label,
                  r.scope_type, r.university_id, r.college_id, r.academic_level, r.semester_number,
                  r.view_count, r.download_count, r.created_at,
                  (SELECT tr.topic_id FROM topic_resources tr WHERE tr.resource_id = r.id LIMIT 1) AS topic_id
           FROM resources r
           ORDER BY r.id DESC
           LIMIT 250`
        )
        .all(),
      libraryCategories: db
        .prepare(
          `SELECT lc.*,
                  (SELECT COUNT(*) FROM resources r WHERE r.category_id = lc.id AND r.resource_type = 'book') AS book_count
           FROM library_categories lc
           ORDER BY lc.sort_order ASC, lc.id ASC`
        )
        .all(),
      books: hydrateBooksWithTargets(db, rawBooks),
    });
  });

  router.post('/universities', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const { countryId, nameAr, nameEn, sourceNote, status } = req.body ?? {};
    if (!countryId || !nameAr || !nameEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const cleanAr = String(nameAr).trim();
    const cleanEn = String(nameEn).trim();
    const dup = db
      .prepare(
        `SELECT id FROM universities
         WHERE country_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?))`
      )
      .get(Number(countryId), cleanAr, cleanEn);
    if (dup) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }
    const cleanStatus = ['draft', 'published', 'archived'].includes(status) ? status : 'draft';
    const ins = db
      .prepare('INSERT INTO universities (country_id, name_ar, name_en, source_note, status) VALUES (?, ?, ?, ?, ?)')
      .run(Number(countryId), cleanAr, cleanEn, sourceNote ? String(sourceNote).trim() : null, cleanStatus);
    auditLog(db, authReq.authUser!.id, 'university_created', 'university', Number(ins.lastInsertRowid), { nameEn: cleanEn, status: cleanStatus });
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  router.post('/colleges', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const { universityId, nameAr, nameEn, status } = req.body ?? {};
    if (!universityId || !nameAr || !nameEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const uni = db.prepare('SELECT id FROM universities WHERE id = ?').get(Number(universityId));
    if (!uni) {
      res.status(400).json({ error: 'invalid_university' });
      return;
    }
    const cleanAr = String(nameAr).trim();
    const cleanEn = String(nameEn).trim();
    const dup = db
      .prepare(
        `SELECT id FROM colleges
         WHERE university_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?))`
      )
      .get(Number(universityId), cleanAr, cleanEn);
    if (dup) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }
    const cleanStatus = ['draft', 'published', 'archived'].includes(status) ? status : 'published';
    const ins = db
      .prepare('INSERT INTO colleges (university_id, name_ar, name_en, status) VALUES (?, ?, ?, ?)')
      .run(Number(universityId), cleanAr, cleanEn, cleanStatus);
    auditLog(db, authReq.authUser!.id, 'college_created', 'college', Number(ins.lastInsertRowid), { universityId, nameEn: cleanEn });
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  router.post('/programs', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const { collegeId, degreeId, nameAr, nameEn, status } = req.body ?? {};
    if (!collegeId || !degreeId || !nameAr || !nameEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const col = db.prepare('SELECT id FROM colleges WHERE id = ?').get(Number(collegeId));
    const deg = db.prepare('SELECT id FROM academic_degrees WHERE id = ?').get(Number(degreeId));
    if (!col || !deg) {
      res.status(400).json({ error: 'invalid_college_or_degree' });
      return;
    }
    const cleanAr = String(nameAr).trim();
    const cleanEn = String(nameEn).trim();
    const dup = db
      .prepare(
        `SELECT id FROM programs
         WHERE college_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?))`
      )
      .get(Number(collegeId), cleanAr, cleanEn);
    if (dup) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }
    const cleanStatus = ['draft', 'published', 'archived'].includes(status) ? status : 'published';
    const ins = db
      .prepare('INSERT INTO programs (college_id, degree_id, name_ar, name_en, status) VALUES (?, ?, ?, ?, ?)')
      .run(Number(collegeId), Number(degreeId), cleanAr, cleanEn, cleanStatus);
    auditLog(db, authReq.authUser!.id, 'program_created', 'program', Number(ins.lastInsertRowid), { collegeId, nameEn: cleanEn });
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  router.patch('/universities/:id/status', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const { status } = req.body ?? {};
    if (!['draft', 'published', 'archived'].includes(status)) {
      res.status(400).json({ error: 'invalid_status' });
      return;
    }
    db.prepare('UPDATE universities SET status = ? WHERE id = ?').run(status, Number(req.params.id));
    auditLog(authReq.db, authReq.authUser!.id, 'university_status_changed', 'university', Number(req.params.id), { status });
    res.json({ ok: true });
  });

  router.post('/courses', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const { code, titleAr, titleEn, descriptionAr, descriptionEn, status } = req.body ?? {};
    if (!titleAr || !titleEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    const cleanStatus = ['draft', 'published', 'archived'].includes(status) ? status : 'draft';
    const courseId = runInTransaction(db, () => {
      const ins = db
        .prepare('INSERT INTO courses (code, title_ar, title_en, description_ar, description_en, status) VALUES (?, ?, ?, ?, ?, ?)')
        .run(
          code ? String(code).trim() : null,
          String(titleAr).trim(),
          String(titleEn).trim(),
          String(descriptionAr ?? ''),
          String(descriptionEn ?? ''),
          cleanStatus
        );
      const id = Number(ins.lastInsertRowid);
      if (cleanStatus === 'published') {
        db.prepare(
          `INSERT INTO topics (course_id, title_ar, title_en, description_ar, description_en, sort_order, status)
           VALUES (?, ?, ?, '', '', 1, 'published')`
        ).run(id, 'الكتب والمراجع الأساسية', 'Core Books & References');
      }
      auditLog(db, authReq.authUser!.id, 'course_created', 'course', id, { titleEn, status: cleanStatus });
      return id;
    });
    res.status(201).json({ id: courseId });
  });

  router.patch('/courses/:id/status', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const { status } = req.body ?? {};
    if (!['draft', 'published', 'archived'].includes(status)) {
      res.status(400).json({ error: 'invalid_status' });
      return;
    }
    authReq.db.prepare('UPDATE courses SET status = ? WHERE id = ?').run(status, Number(req.params.id));
    auditLog(authReq.db, authReq.authUser!.id, 'course_status_changed', 'course', Number(req.params.id), { status });
    res.json({ ok: true });
  });

  router.post('/resources', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const {
      title,
      titleAr,
      titleEn,
      resourceType,
      language,
      author,
      license,
      externalUrl,
      contentText,
      topicId,
      courseId,
      courseName,
      status,
    } = req.body ?? {};
    const cleanTitleAr = String(titleAr ?? title ?? titleEn ?? '').trim().slice(0, 250);
    const cleanTitleEn = String(titleEn ?? title ?? titleAr ?? '').trim().slice(0, 250);
    if (!cleanTitleAr || !cleanTitleEn) {
      res.status(400).json({ error: 'missing_required_fields' });
      return;
    }
    if (externalUrl && !isSafeExternalUrl(String(externalUrl))) {
      res.status(400).json({ error: 'unsafe_external_url' });
      return;
    }
    const nowIso = new Date().toISOString();
    const cleanStatus = ['draft', 'published', 'archived'].includes(status) ? status : 'draft';
    const validTypes = ['book', 'summary', 'video', 'lecture', 'exercise', 'exam', 'article', 'external_link'];
    const cleanType = validTypes.includes(resourceType) ? resourceType : 'summary';

    let resolvedTopicId: number | null = topicId ? Number(topicId) : null;
    if (resolvedTopicId !== null) {
      const topicRow = db.prepare('SELECT id FROM topics WHERE id = ?').get(resolvedTopicId) as { id: number } | undefined;
      if (!topicRow) {
        res.status(400).json({ error: 'invalid_topic' });
        return;
      }
    } else if (courseId) {
      const courseRow = db.prepare('SELECT id FROM courses WHERE id = ?').get(Number(courseId)) as { id: number } | undefined;
      if (!courseRow) {
        res.status(400).json({ error: 'invalid_course' });
        return;
      }
    }

    const result = runInTransaction(db, () => {
      let targetTopicId = resolvedTopicId;

      if (targetTopicId === null) {
        let targetCourseId: number | null = courseId ? Number(courseId) : null;

        if (!targetCourseId) {
          const cleanCourseName = String(courseName ?? '').trim();
          const targetAr = cleanCourseName || 'كتب ومراجع عامة';
          const targetEn = cleanCourseName || 'General Books & References';

          const matchedCourse = db
            .prepare(
              `SELECT id FROM courses
               WHERE LOWER(TRIM(title_ar)) = LOWER(?) OR LOWER(TRIM(title_en)) = LOWER(?)
               ORDER BY id ASC LIMIT 1`
            )
            .get(targetAr, targetEn) as { id: number } | undefined;

          if (matchedCourse) {
            targetCourseId = matchedCourse.id;
          } else {
            const cIns = db
              .prepare(
                `INSERT INTO courses (code, title_ar, title_en, description_ar, description_en, status)
                 VALUES (NULL, ?, ?, '', '', 'published')`
              )
              .run(targetAr, targetEn);
            targetCourseId = Number(cIns.lastInsertRowid);
          }
        }

        const existingTopic = db
          .prepare('SELECT id FROM topics WHERE course_id = ? ORDER BY sort_order ASC, id ASC LIMIT 1')
          .get(targetCourseId) as { id: number } | undefined;
        if (existingTopic) {
          targetTopicId = existingTopic.id;
        } else {
          const createdTopic = db
            .prepare(
              `INSERT INTO topics (course_id, title_ar, title_en, description_ar, description_en, sort_order, status)
               VALUES (?, ?, ?, '', '', 1, 'published')`
            )
            .run(targetCourseId, 'الكتب والمراجع الأساسية', 'Core Books & References');
          targetTopicId = Number(createdTopic.lastInsertRowid);
        }
      }

      const ins = db
        .prepare(
          `INSERT INTO resources (title_ar, title_en, resource_type, language, external_url, content_text, author, license, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          cleanTitleAr,
          cleanTitleEn,
          cleanType,
          ['ar', 'en', 'bilingual'].includes(language) ? language : 'ar',
          externalUrl ? String(externalUrl).trim() : null,
          contentText ? String(contentText).trim() : null,
          author ? String(author).trim() : '',
          license ? String(license).trim() : 'Educational License',
          cleanStatus,
          nowIso,
          nowIso
        );
      const id = Number(ins.lastInsertRowid);
      if (targetTopicId) {
        db.prepare('INSERT OR IGNORE INTO topic_resources (topic_id, resource_id, sort_order) VALUES (?, ?, 1)').run(
          targetTopicId,
          id
        );
      }
      auditLog(db, authReq.authUser!.id, 'resource_created', 'resource', id, {
        titleEn: cleanTitleEn,
        resourceType: cleanType,
        status: cleanStatus,
      });
      return { id, topicId: targetTopicId };
    });

    res.status(201).json(result);
  });

  // Secure Admin File Upload (base64 JSON payload with magic byte validation: PDF <= 25MB, PNG/JPG <= 2MB)
  router.post('/resources/:id/upload', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const resId = Number(req.params.id);
    if (!Number.isInteger(resId) || resId <= 0) {
      res.status(400).json({ error: 'invalid_resource_id' });
      return;
    }
    const existing = db.prepare('SELECT id, file_path FROM resources WHERE id = ?').get(resId) as
      | { id: number; file_path: string | null }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'resource_not_found' });
      return;
    }

    const { fileName, base64Data, targetField } = req.body ?? {};
    if (!fileName || !base64Data) {
      res.status(400).json({ error: 'file_required' });
      return;
    }

    const expectedKind = targetField === 'cover' ? 'image' : 'any';
    const validated = detectAndValidateUpload(String(base64Data), expectedKind);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const uploadsBase = path.resolve(getStorageDir(), 'uploads');
    const randomName = saveValidatedUpload(uploadsBase, validated.buffer, validated.ext);

    if (targetField === 'cover') {
      const coverRow = db.prepare('SELECT cover_path FROM resources WHERE id = ?').get(resId) as { cover_path: string | null } | undefined;
      removeUploadedFile(uploadsBase, coverRow?.cover_path);
      db.prepare('UPDATE resources SET cover_path = ?, updated_at = ? WHERE id = ?').run(
        randomName,
        new Date().toISOString(),
        resId
      );
    } else {
      removeUploadedFile(uploadsBase, existing.file_path);
      db.prepare('UPDATE resources SET file_path = ?, updated_at = ? WHERE id = ?').run(
        randomName,
        new Date().toISOString(),
        resId
      );
    }
    auditLog(db, authReq.authUser!.id, 'resource_file_uploaded', 'resource', resId, {
      ext: validated.ext,
      bytes: validated.buffer.length,
      targetField: targetField === 'cover' ? 'cover' : 'file',
    });
    res.json({ ok: true, fileName: randomName });
  });

  router.patch('/resources/:id/status', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const { status } = req.body ?? {};
    if (!['draft', 'published', 'archived'].includes(status)) {
      res.status(400).json({ error: 'invalid_status' });
      return;
    }
    authReq.db.prepare('UPDATE resources SET status = ?, updated_at = ? WHERE id = ?').run(
      status,
      new Date().toISOString(),
      Number(req.params.id)
    );
    auditLog(authReq.db, authReq.authUser!.id, 'resource_status_changed', 'resource', Number(req.params.id), { status });
    res.json({ ok: true });
  });

  // Independent Library Categories CRUD (decoupled from academic hierarchy)
  router.get('/library-categories', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
    const categories = db
      .prepare(
        `SELECT lc.*,
                (SELECT COUNT(*) FROM resources r WHERE r.category_id = lc.id AND r.resource_type = 'book') AS book_count
         FROM library_categories lc
         ORDER BY lc.sort_order ASC, lc.id ASC`
      )
      .all();
    res.json({ categories });
  });

  router.post('/library-categories', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const cleanAr = String(body.nameAr ?? body.name ?? body.nameEn ?? '').trim().slice(0, 120);
    const cleanEn = String(body.nameEn ?? body.name ?? body.nameAr ?? '').trim().slice(0, 120);
    if (!cleanAr || !cleanEn) {
      res.status(400).json({ error: 'category_name_required' });
      return;
    }

    const dup = db
      .prepare(
        `SELECT id FROM library_categories
         WHERE LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?)`
      )
      .get(cleanAr, cleanEn);
    if (dup) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }

    const maxOrderRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM library_categories').get() as {
      m: number;
    };
    const sortOrder =
      body.sortOrder !== undefined && Number.isInteger(Number(body.sortOrder))
        ? Number(body.sortOrder)
        : maxOrderRow.m + 1;

    const asciiSlug = cleanEn
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const uniqueSlug = `${asciiSlug || 'cat'}-${crypto.randomBytes(3).toString('hex')}`;
    const nowIso = new Date().toISOString();

    const ins = db
      .prepare(
        `INSERT INTO library_categories (slug, name_ar, name_en, sort_order, is_default, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`
      )
      .run(uniqueSlug, cleanAr, cleanEn, sortOrder, nowIso, nowIso);
    const catId = Number(ins.lastInsertRowid);
    auditLog(db, authReq.authUser!.id, 'library_category_created', 'library_category', catId, {
      nameAr: cleanAr,
      nameEn: cleanEn,
    });
    const category = db
      .prepare('SELECT lc.*, 0 AS book_count FROM library_categories lc WHERE lc.id = ?')
      .get(catId);
    res.status(201).json({ category });
  });

  router.put('/library-categories/:id', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const catId = Number(req.params.id);
    if (!Number.isInteger(catId) || catId <= 0) {
      res.status(400).json({ error: 'invalid_category_id' });
      return;
    }
    const existing = db.prepare('SELECT * FROM library_categories WHERE id = ?').get(catId) as
      | { id: number; sort_order: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'category_not_found' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const cleanAr = String(body.nameAr ?? body.name ?? body.nameEn ?? '').trim().slice(0, 120);
    const cleanEn = String(body.nameEn ?? body.name ?? body.nameAr ?? '').trim().slice(0, 120);
    if (!cleanAr || !cleanEn) {
      res.status(400).json({ error: 'category_name_required' });
      return;
    }

    const dup = db
      .prepare(
        `SELECT id FROM library_categories
         WHERE id != ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?))`
      )
      .get(catId, cleanAr, cleanEn);
    if (dup) {
      res.status(409).json({ error: 'duplicate_catalog_entry' });
      return;
    }

    const sortOrder =
      body.sortOrder !== undefined && Number.isInteger(Number(body.sortOrder))
        ? Number(body.sortOrder)
        : existing.sort_order;
    const nowIso = new Date().toISOString();

    db.prepare(
      `UPDATE library_categories
       SET name_ar = ?, name_en = ?, sort_order = ?, updated_at = ?
       WHERE id = ?`
    ).run(cleanAr, cleanEn, sortOrder, nowIso, catId);
    auditLog(db, authReq.authUser!.id, 'library_category_updated', 'library_category', catId, {
      nameAr: cleanAr,
      nameEn: cleanEn,
    });
    const category = db
      .prepare(
        `SELECT lc.*, (SELECT COUNT(*) FROM resources r WHERE r.category_id = lc.id AND r.resource_type = 'book') AS book_count
         FROM library_categories lc WHERE lc.id = ?`
      )
      .get(catId);
    res.json({ category });
  });

  router.delete('/library-categories/:id', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const catId = Number(req.params.id);
    if (!Number.isInteger(catId) || catId <= 0) {
      res.status(400).json({ error: 'invalid_category_id' });
      return;
    }
    const existing = db.prepare('SELECT id, name_en FROM library_categories WHERE id = ?').get(catId) as
      | { id: number; name_en: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'category_not_found' });
      return;
    }

    runInTransaction(db, () => {
      db.prepare('UPDATE resources SET category_id = NULL WHERE category_id = ?').run(catId);
      db.prepare('DELETE FROM library_categories WHERE id = ?').run(catId);
      auditLog(db, authReq.authUser!.id, 'library_category_deleted', 'library_category', catId, {
        nameEn: existing.name_en,
      });
    });

    res.json({ ok: true });
  });

  // Flexible Library Books Management CRUD (independent from mandatory universities/colleges/majors)
  router.get('/books', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const universityId = req.query.universityId ? Number(req.query.universityId) : null;
    const collegeId = req.query.collegeId ? Number(req.query.collegeId) : null;
    const programId = req.query.programId ? Number(req.query.programId) : null;
    const statusFilter = req.query.status ? String(req.query.status) : null;

    const rawBooks = db
      .prepare(
        `SELECT r.id, r.title_ar, r.title_en, r.description_ar, r.description_en,
                r.resource_type, r.language, r.author, r.license, r.status,
                r.file_path, r.cover_path, r.external_url,
                r.category_id, r.custom_audience_label,
                r.scope_type, r.university_id, r.college_id, r.academic_level, r.semester_number,
                r.view_count, r.download_count, r.created_at, r.updated_at,
                lc.slug AS category_slug, lc.name_ar AS category_name_ar, lc.name_en AS category_name_en,
                u.name_ar AS university_name_ar, u.name_en AS university_name_en,
                c.name_ar AS college_name_ar, c.name_en AS college_name_en,
                (SELECT tr.topic_id FROM topic_resources tr WHERE tr.resource_id = r.id LIMIT 1) AS topic_id
         FROM resources r
         LEFT JOIN library_categories lc ON lc.id = r.category_id
         LEFT JOIN universities u ON u.id = r.university_id
         LEFT JOIN colleges c ON c.id = r.college_id
         WHERE r.resource_type = 'book'
         ORDER BY r.id DESC`
      )
      .all() as Array<Record<string, unknown>>;

    const hydrated = hydrateBooksWithTargets(db, rawBooks).filter((book) => {
      if (statusFilter && book.status !== statusFilter) return false;
      if (categoryId && Number(book.category_id) !== categoryId) return false;
      if (universityId && Number(book.university_id) !== universityId) return false;
      if (collegeId) {
        const targetColIds = (book.targetCollegeIds as number[]) ?? [];
        if (Number(book.college_id) !== collegeId && !targetColIds.includes(collegeId)) return false;
      }
      if (programId) {
        const targetIds = (book.targetProgramIds as number[]) ?? [];
        const targetColIds = (book.targetCollegeIds as number[]) ?? [];
        const scope = String(book.scope_type ?? 'all_students');
        const progRow = db.prepare('SELECT college_id FROM programs WHERE id = ?').get(programId) as
          | { college_id: number }
          | undefined;
        const matchesCollegeScope =
          progRow &&
          ((scope === 'college_all_majors' && Number(book.college_id) === progRow.college_id) ||
            (scope === 'selected_colleges' && targetColIds.includes(progRow.college_id)));
        if (!targetIds.includes(programId) && !matchesCollegeScope) return false;
      }
      if (q) {
        const haystack = [
          book.title_ar,
          book.title_en,
          book.description_ar,
          book.description_en,
          book.author,
          book.category_name_ar,
          book.category_name_en,
          book.custom_audience_label,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    res.json({ books: hydrated });
  });

  function validateBookPayload(db: DatabaseSync, body: Record<string, unknown>) {
    const cleanTitleAr = String(body.titleAr ?? body.title ?? body.titleEn ?? '').trim().slice(0, 250);
    const cleanTitleEn = String(body.titleEn ?? body.title ?? body.titleAr ?? '').trim().slice(0, 250);
    if (!cleanTitleAr || !cleanTitleEn) {
      return { ok: false as const, error: 'missing_required_fields' };
    }

    const cleanDescAr = String(body.descriptionAr ?? body.description ?? body.descriptionEn ?? '').trim().slice(0, 2000);
    const cleanDescEn = String(body.descriptionEn ?? body.description ?? body.descriptionAr ?? '').trim().slice(0, 2000);
    const scopeType = normalizeBookScope(body.scopeType);
    if (!scopeType) {
      return { ok: false as const, error: 'invalid_book_scope' };
    }

    let categoryId: number | null = null;
    if (body.categoryId !== null && body.categoryId !== undefined && body.categoryId !== '') {
      const candidateCatId = Number(body.categoryId);
      const cat = db.prepare('SELECT id FROM library_categories WHERE id = ?').get(candidateCatId) as
        | { id: number }
        | undefined;
      if (!cat) {
        return { ok: false as const, error: 'invalid_category' };
      }
      categoryId = cat.id;
    } else {
      const defaultCat = db
        .prepare("SELECT id FROM library_categories ORDER BY is_default DESC, sort_order ASC, id ASC LIMIT 1")
        .get() as { id: number } | undefined;
      categoryId = defaultCat?.id ?? null;
    }

    let universityId: number | null = body.universityId ? Number(body.universityId) : null;
    let collegeId: number | null = body.collegeId ? Number(body.collegeId) : null;
    let collegeIds: number[] = Array.isArray(body.collegeIds)
      ? Array.from(new Set(body.collegeIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)))
      : [];
    let programIds: number[] = Array.isArray(body.programIds)
      ? Array.from(new Set(body.programIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)))
      : [];
    let customAudienceLabel = String(body.customAudienceLabel ?? '').trim().slice(0, 200);

    const rawLevel = body.academicLevel;
    const academicLevel =
      rawLevel !== null && rawLevel !== undefined && rawLevel !== '' ? Number(rawLevel) : null;
    if (academicLevel !== null && (!Number.isInteger(academicLevel) || academicLevel < 1 || academicLevel > 8)) {
      return { ok: false as const, error: 'invalid_academic_level' };
    }

    const rawSem = body.semesterNumber;
    const semesterNumber =
      rawSem !== null && rawSem !== undefined && rawSem !== '' ? Number(rawSem) : null;
    if (semesterNumber !== null && (!Number.isInteger(semesterNumber) || semesterNumber < 1 || semesterNumber > 3)) {
      return { ok: false as const, error: 'invalid_semester_number' };
    }

    if (scopeType === 'all_students') {
      universityId = null;
      collegeId = null;
      collegeIds = [];
      programIds = [];
      customAudienceLabel = '';
    } else if (scopeType === 'university') {
      if (!universityId) return { ok: false as const, error: 'university_required' };
      const uni = db.prepare('SELECT id FROM universities WHERE id = ?').get(universityId);
      if (!uni) return { ok: false as const, error: 'invalid_university' };
      collegeId = null;
      collegeIds = [];
      programIds = [];
      customAudienceLabel = '';
    } else if (scopeType === 'college_all_majors') {
      if (!collegeId) return { ok: false as const, error: 'college_required' };
      const col = db.prepare('SELECT id, university_id FROM colleges WHERE id = ?').get(collegeId) as
        | { id: number; university_id: number }
        | undefined;
      if (!col) return { ok: false as const, error: 'invalid_college' };
      if (universityId && col.university_id !== universityId) {
        return { ok: false as const, error: 'college_university_mismatch' };
      }
      if (!universityId) {
        universityId = col.university_id;
      }
      collegeIds = [];
      programIds = [];
      customAudienceLabel = '';
    } else if (scopeType === 'selected_colleges') {
      if (collegeIds.length === 0 && collegeId) {
        collegeIds = [collegeId];
      }
      if (collegeIds.length === 0) {
        return { ok: false as const, error: 'colleges_required' };
      }
      const placeholders = collegeIds.map(() => '?').join(',');
      const validCols = db
        .prepare(`SELECT id, university_id FROM colleges WHERE id IN (${placeholders})`)
        .all(...collegeIds) as Array<{ id: number; university_id: number }>;
      if (validCols.length !== collegeIds.length) {
        return { ok: false as const, error: 'invalid_college' };
      }
      if (universityId && validCols.some((c) => c.university_id !== universityId)) {
        return { ok: false as const, error: 'college_university_mismatch' };
      }
      collegeId = null;
      programIds = [];
      customAudienceLabel = '';
    } else if (scopeType === 'selected_majors') {
      if (programIds.length === 0) {
        return { ok: false as const, error: 'target_programs_required' };
      }
      const placeholders = programIds.map(() => '?').join(',');
      const validProgs = db
        .prepare(
          `SELECT p.id, p.college_id, c.university_id
           FROM programs p
           JOIN colleges c ON c.id = p.college_id
           WHERE p.id IN (${placeholders})`
        )
        .all(...programIds) as Array<{ id: number; college_id: number; university_id: number }>;
      if (validProgs.length !== programIds.length) {
        return { ok: false as const, error: 'invalid_program' };
      }
      if (collegeId) {
        const col = db.prepare('SELECT id, university_id FROM colleges WHERE id = ?').get(collegeId) as
          | { id: number; university_id: number }
          | undefined;
        if (!col) return { ok: false as const, error: 'invalid_college' };
        if (universityId && col.university_id !== universityId) {
          return { ok: false as const, error: 'college_university_mismatch' };
        }
        if (validProgs.some((p) => p.college_id !== collegeId)) {
          return { ok: false as const, error: 'program_college_mismatch' };
        }
      } else if (universityId) {
        if (validProgs.some((p) => p.university_id !== universityId)) {
          return { ok: false as const, error: 'college_university_mismatch' };
        }
      }
      collegeIds = [];
      customAudienceLabel = '';
    } else if (scopeType === 'custom_group') {
      universityId = null;
      collegeId = null;
      collegeIds = [];
      programIds = [];
      if (!customAudienceLabel && academicLevel === null && semesterNumber === null) {
        return { ok: false as const, error: 'custom_audience_required' };
      }
    }

    const cleanStatus = ['draft', 'published', 'archived'].includes(String(body.status))
      ? String(body.status)
      : 'published';
    const cleanLang = ['ar', 'en', 'bilingual'].includes(String(body.language)) ? String(body.language) : 'ar';
    const cleanAuthor = String(body.author ?? '').trim().slice(0, 180);

    return {
      ok: true as const,
      data: {
        cleanTitleAr,
        cleanTitleEn,
        cleanDescAr,
        cleanDescEn,
        categoryId,
        scopeType,
        universityId,
        collegeId,
        collegeIds,
        programIds,
        customAudienceLabel,
        academicLevel,
        semesterNumber,
        cleanStatus,
        cleanLang,
        cleanAuthor,
        courseId: body.courseId ? Number(body.courseId) : null,
      },
    };
  }

  router.post('/books', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const parsed = validateBookPayload(db, body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    let pdfFileName: string | null = null;
    let coverFileName: string | null = null;
    const uploadsBase = path.resolve(getStorageDir(), 'uploads');

    const pdfUpload = body.pdfUpload as { base64Data?: string } | undefined;
    if (pdfUpload?.base64Data) {
      const checkPdf = detectAndValidateUpload(String(pdfUpload.base64Data), 'pdf');
      if (!checkPdf.ok) {
        res.status(400).json({ error: checkPdf.error });
        return;
      }
      pdfFileName = saveValidatedUpload(uploadsBase, checkPdf.buffer, checkPdf.ext);
    }

    const coverUpload = body.coverUpload as { base64Data?: string } | undefined;
    if (coverUpload?.base64Data) {
      const checkImg = detectAndValidateUpload(String(coverUpload.base64Data), 'image');
      if (!checkImg.ok) {
        removeUploadedFile(uploadsBase, pdfFileName);
        res.status(400).json({ error: checkImg.error });
        return;
      }
      coverFileName = saveValidatedUpload(uploadsBase, checkImg.buffer, checkImg.ext);
    }

    const d = parsed.data;
    const nowIso = new Date().toISOString();

    let createdId = 0;
    try {
      createdId = runInTransaction(db, () => {
        const ins = db
          .prepare(
            `INSERT INTO resources
             (title_ar, title_en, description_ar, description_en, resource_type, language, file_path, cover_path,
              content_text, author, license, status, category_id, custom_audience_label,
              scope_type, university_id, college_id, academic_level, semester_number,
              created_at, updated_at)
             VALUES (?, ?, ?, ?, 'book', ?, ?, ?, ?, ?, 'MASAR Academic Reference', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            d.cleanTitleAr,
            d.cleanTitleEn,
            d.cleanDescAr,
            d.cleanDescEn,
            d.cleanLang,
            pdfFileName,
            coverFileName,
            d.cleanDescAr || d.cleanDescEn,
            d.cleanAuthor,
            d.cleanStatus,
            d.categoryId,
            d.customAudienceLabel,
            d.scopeType,
            d.universityId,
            d.collegeId,
            d.academicLevel,
            d.semesterNumber,
            nowIso,
            nowIso
          );
        const bookId = Number(ins.lastInsertRowid);

        if (d.scopeType === 'selected_colleges' && d.collegeIds.length > 0) {
          const stmt = db.prepare('INSERT OR IGNORE INTO resource_target_colleges (resource_id, college_id) VALUES (?, ?)');
          for (const cid of d.collegeIds) {
            stmt.run(bookId, cid);
          }
        }

        if (d.scopeType === 'selected_majors' && d.programIds.length > 0) {
          const stmt = db.prepare('INSERT OR IGNORE INTO resource_target_programs (resource_id, program_id) VALUES (?, ?)');
          for (const pid of d.programIds) {
            stmt.run(bookId, pid);
          }
        }

        if (d.courseId) {
          const topicRow = db
            .prepare('SELECT id FROM topics WHERE course_id = ? ORDER BY sort_order ASC, id ASC LIMIT 1')
            .get(d.courseId) as { id: number } | undefined;
          if (topicRow) {
            db.prepare('INSERT OR IGNORE INTO topic_resources (topic_id, resource_id, sort_order) VALUES (?, ?, 1)').run(
              topicRow.id,
              bookId
            );
          }
        }

        auditLog(db, authReq.authUser!.id, 'book_created', 'resource', bookId, {
          titleEn: d.cleanTitleEn,
          categoryId: d.categoryId,
          scopeType: d.scopeType,
          universityId: d.universityId,
          collegeId: d.collegeId,
          collegeCount: d.collegeIds.length,
          programCount: d.programIds.length,
          status: d.cleanStatus,
        });
        return bookId;
      });
    } catch (err) {
      removeUploadedFile(uploadsBase, pdfFileName);
      removeUploadedFile(uploadsBase, coverFileName);
      throw err;
    }

    const createdRow = db
      .prepare(
        `SELECT r.*,
                lc.slug AS category_slug, lc.name_ar AS category_name_ar, lc.name_en AS category_name_en,
                u.name_ar AS university_name_ar, u.name_en AS university_name_en,
                c.name_ar AS college_name_ar, c.name_en AS college_name_en
         FROM resources r
         LEFT JOIN library_categories lc ON lc.id = r.category_id
         LEFT JOIN universities u ON u.id = r.university_id
         LEFT JOIN colleges c ON c.id = r.college_id
         WHERE r.id = ?`
      )
      .get(createdId) as Record<string, unknown>;

    res.status(201).json({ book: hydrateBooksWithTargets(db, [createdRow])[0] });
  });

  router.put('/books/:id', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const bookId = Number(req.params.id);
    if (!Number.isInteger(bookId) || bookId <= 0) {
      res.status(400).json({ error: 'invalid_book_id' });
      return;
    }
    const existing = db
      .prepare("SELECT id, file_path, cover_path FROM resources WHERE id = ? AND resource_type = 'book'")
      .get(bookId) as { id: number; file_path: string | null; cover_path: string | null } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'book_not_found' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const parsed = validateBookPayload(db, body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const uploadsBase = path.resolve(getStorageDir(), 'uploads');
    let nextFilePath = existing.file_path;
    let nextCoverPath = existing.cover_path;
    let uploadedPdf: string | null = null;
    let uploadedCover: string | null = null;

    const pdfUpload = body.pdfUpload as { base64Data?: string } | undefined;
    if (pdfUpload?.base64Data) {
      const checkPdf = detectAndValidateUpload(String(pdfUpload.base64Data), 'pdf');
      if (!checkPdf.ok) {
        res.status(400).json({ error: checkPdf.error });
        return;
      }
      uploadedPdf = saveValidatedUpload(uploadsBase, checkPdf.buffer, checkPdf.ext);
      nextFilePath = uploadedPdf;
    }

    const coverUpload = body.coverUpload as { base64Data?: string } | undefined;
    if (coverUpload?.base64Data) {
      const checkImg = detectAndValidateUpload(String(coverUpload.base64Data), 'image');
      if (!checkImg.ok) {
        removeUploadedFile(uploadsBase, uploadedPdf);
        res.status(400).json({ error: checkImg.error });
        return;
      }
      uploadedCover = saveValidatedUpload(uploadsBase, checkImg.buffer, checkImg.ext);
      nextCoverPath = uploadedCover;
    } else if (body.removeCover) {
      nextCoverPath = null;
    }

    const d = parsed.data;
    const nowIso = new Date().toISOString();

    try {
      runInTransaction(db, () => {
        db.prepare(
          `UPDATE resources
           SET title_ar = ?, title_en = ?, description_ar = ?, description_en = ?,
               language = ?, file_path = ?, cover_path = ?, content_text = ?, author = ?, status = ?,
               category_id = ?, custom_audience_label = ?,
               scope_type = ?, university_id = ?, college_id = ?, academic_level = ?, semester_number = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          d.cleanTitleAr,
          d.cleanTitleEn,
          d.cleanDescAr,
          d.cleanDescEn,
          d.cleanLang,
          nextFilePath,
          nextCoverPath,
          d.cleanDescAr || d.cleanDescEn,
          d.cleanAuthor,
          d.cleanStatus,
          d.categoryId,
          d.customAudienceLabel,
          d.scopeType,
          d.universityId,
          d.collegeId,
          d.academicLevel,
          d.semesterNumber,
          nowIso,
          bookId
        );

        db.prepare('DELETE FROM resource_target_colleges WHERE resource_id = ?').run(bookId);
        if (d.scopeType === 'selected_colleges' && d.collegeIds.length > 0) {
          const stmt = db.prepare('INSERT OR IGNORE INTO resource_target_colleges (resource_id, college_id) VALUES (?, ?)');
          for (const cid of d.collegeIds) {
            stmt.run(bookId, cid);
          }
        }

        db.prepare('DELETE FROM resource_target_programs WHERE resource_id = ?').run(bookId);
        if (d.scopeType === 'selected_majors' && d.programIds.length > 0) {
          const stmt = db.prepare('INSERT OR IGNORE INTO resource_target_programs (resource_id, program_id) VALUES (?, ?)');
          for (const pid of d.programIds) {
            stmt.run(bookId, pid);
          }
        }

        auditLog(db, authReq.authUser!.id, 'book_updated', 'resource', bookId, {
          titleEn: d.cleanTitleEn,
          categoryId: d.categoryId,
          scopeType: d.scopeType,
          status: d.cleanStatus,
        });
      });

      if (uploadedPdf && existing.file_path) {
        removeUploadedFile(uploadsBase, existing.file_path);
      }
      if ((uploadedCover || body.removeCover) && existing.cover_path) {
        removeUploadedFile(uploadsBase, existing.cover_path);
      }
    } catch (err) {
      removeUploadedFile(uploadsBase, uploadedPdf);
      removeUploadedFile(uploadsBase, uploadedCover);
      throw err;
    }

    const updatedRow = db
      .prepare(
        `SELECT r.*,
                lc.slug AS category_slug, lc.name_ar AS category_name_ar, lc.name_en AS category_name_en,
                u.name_ar AS university_name_ar, u.name_en AS university_name_en,
                c.name_ar AS college_name_ar, c.name_en AS college_name_en
         FROM resources r
         LEFT JOIN library_categories lc ON lc.id = r.category_id
         LEFT JOIN universities u ON u.id = r.university_id
         LEFT JOIN colleges c ON c.id = r.college_id
         WHERE r.id = ?`
      )
      .get(bookId) as Record<string, unknown>;

    res.json({ book: hydrateBooksWithTargets(db, [updatedRow])[0] });
  });

  router.delete('/books/:id', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const bookId = Number(req.params.id);
    if (!Number.isInteger(bookId) || bookId <= 0) {
      res.status(400).json({ error: 'invalid_book_id' });
      return;
    }
    const existing = db
      .prepare("SELECT id, title_en, file_path, cover_path FROM resources WHERE id = ? AND resource_type = 'book'")
      .get(bookId) as { id: number; title_en: string; file_path: string | null; cover_path: string | null } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'book_not_found' });
      return;
    }

    runInTransaction(db, () => {
      db.prepare('DELETE FROM resources WHERE id = ?').run(bookId);
      auditLog(db, authReq.authUser!.id, 'book_deleted', 'resource', bookId, { titleEn: existing.title_en });
    });

    const uploadsBase = path.resolve(getStorageDir(), 'uploads');
    removeUploadedFile(uploadsBase, existing.file_path);
    removeUploadedFile(uploadsBase, existing.cover_path);

    res.json({ ok: true });
  });

  router.get('/books/:id/view', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
    const bookId = Number(req.params.id);
    const row = db
      .prepare("SELECT id, title_ar, title_en, description_ar, description_en, file_path, content_text FROM resources WHERE id = ? AND resource_type = 'book'")
      .get(bookId) as
      | {
          id: number;
          title_ar: string;
          title_en: string;
          description_ar: string;
          description_en: string;
          file_path: string | null;
          content_text: string | null;
        }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'book_not_found' });
      return;
    }
    if (row.file_path) {
      const uploadsBase = path.resolve(getStorageDir(), 'uploads');
      const resolved = path.resolve(uploadsBase, row.file_path);
      if (!resolved.startsWith(uploadsBase + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).json({ error: 'file_not_found' });
        return;
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Disposition', `inline; filename="masar-book-${row.id}${path.extname(resolved).toLowerCase() || '.pdf'}"`);
      res.sendFile(resolved);
      return;
    }
    res.json({
      id: row.id,
      titleAr: row.title_ar,
      titleEn: row.title_en,
      descriptionAr: row.description_ar,
      descriptionEn: row.description_en,
      contentText: row.content_text ?? '',
    });
  });

  router.get('/books/:id/cover', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
    const bookId = Number(req.params.id);
    const row = db
      .prepare("SELECT id, cover_path FROM resources WHERE id = ? AND resource_type = 'book'")
      .get(bookId) as { id: number; cover_path: string | null } | undefined;
    if (!row || !row.cover_path) {
      res.status(404).json({ error: 'cover_not_found' });
      return;
    }
    const uploadsBase = path.resolve(getStorageDir(), 'uploads');
    const resolved = path.resolve(uploadsBase, row.cover_path);
    if (!resolved.startsWith(uploadsBase + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'cover_not_found' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.sendFile(resolved);
  });

  // ADM-07 Explore & Opportunities + ADM-08 Guidance + Question Bank
  router.get('/explore-and-guidance', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
    res.json({
      fields: db.prepare('SELECT * FROM skill_fields ORDER BY id').all(),
      paths: db.prepare('SELECT * FROM learning_paths ORDER BY id').all(),
      opportunities: db.prepare('SELECT * FROM professional_opportunities ORDER BY id DESC LIMIT 60').all(),
      guidance: db.prepare('SELECT * FROM guidance_items ORDER BY id DESC').all(),
      questions: db.prepare('SELECT * FROM question_bank ORDER BY id DESC LIMIT 50').all(),
    });
  });

  router.post('/opportunities', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const { fieldId, pathId, type, titleAr, titleEn, providerName, externalUrl, costType, price, status } = req.body ?? {};
    if (!fieldId || !titleAr || !titleEn || !providerName || !externalUrl || !isSafeExternalUrl(String(externalUrl))) {
      res.status(400).json({ error: 'invalid_opportunity_input' });
      return;
    }
    if (pathId) {
      const p = db.prepare('SELECT field_id FROM learning_paths WHERE id = ?').get(Number(pathId)) as
        | { field_id: number }
        | undefined;
      if (!p || p.field_id !== Number(fieldId)) {
        res.status(400).json({ error: 'path_field_mismatch' });
        return;
      }
    }
    const cleanStatus = ['draft', 'published', 'archived'].includes(status) ? status : 'draft';
    const ins = db
      .prepare(
        `INSERT INTO professional_opportunities
         (field_id, path_id, type, title_ar, title_en, provider_name, external_url, cost_type, price, currency, last_verified_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        Number(fieldId),
        pathId ? Number(pathId) : null,
        type === 'professional_certificate' ? 'professional_certificate' : 'training_course',
        String(titleAr).trim(),
        String(titleEn).trim(),
        String(providerName).trim(),
        String(externalUrl).trim(),
        ['free', 'paid', 'unspecified'].includes(costType) ? costType : 'unspecified',
        price !== null && price !== undefined && price !== '' ? Number(price) : null,
        price ? 'USD' : null,
        new Date().toISOString(),
        cleanStatus
      );
    auditLog(db, authReq.authUser!.id, 'opportunity_created', 'professional_opportunity', Number(ins.lastInsertRowid), { titleEn });
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  // ADM-09 Subscriptions & Transactions
  router.get('/subscriptions', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
    const rows = db
      .prepare(
        `SELECT s.*, u.full_name, u.email
         FROM subscriptions s
         JOIN users u ON u.id = s.user_id
         ORDER BY s.id DESC`
      )
      .all();
    const transactions = db
      .prepare('SELECT * FROM payment_transactions ORDER BY id DESC LIMIT 50')
      .all();
    res.json({ subscriptions: rows, transactions });
  });

  // ADM-10 AI Feature Flags (cannot enable AI flags without configured provider!)
  router.get('/feature-flags', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
    res.json({ flags: db.prepare('SELECT * FROM feature_flags ORDER BY feature_key').all() });
  });

  router.patch('/feature-flags/:key', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const key = String(req.params.key);
    const enabled = Boolean(req.body?.enabled);

    const flag = db.prepare('SELECT * FROM feature_flags WHERE feature_key = ?').get(key) as
      | { feature_key: string; requires_provider: number }
      | undefined;
    if (!flag) {
      res.status(404).json({ error: 'flag_not_found' });
      return;
    }

    if (enabled && flag.requires_provider === 1) {
      res.status(409).json({
        error: 'ai_provider_not_configured',
        message: 'Generative AI feature flags cannot be enabled in v1 without an approved AI provider & budget guardrail.',
      });
      return;
    }

    db.prepare('UPDATE feature_flags SET enabled = ?, updated_at = ? WHERE feature_key = ?').run(
      enabled ? 1 : 0,
      new Date().toISOString(),
      key
    );
    auditLog(db, authReq.authUser!.id, 'feature_flag_updated', 'feature_flag', key, { enabled });
    res.json({ ok: true });
  });

  // ADM-11 User Requests & Reports
  router.get('/requests', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
    const requests = db
      .prepare(
        `SELECT ur.*, u.full_name, u.email
         FROM user_requests ur
         JOIN users u ON u.id = ur.user_id
         ORDER BY ur.id DESC`
      )
      .all();
    res.json({ requests });
  });

  router.patch('/requests/:id', (req, res) => {
    const authReq = req as unknown as AuthenticatedRequest;
    const db = authReq.db;
    const { status, resolutionNote } = req.body ?? {};
    if (!['open', 'in_review', 'resolved', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'invalid_status' });
      return;
    }
    db.prepare('UPDATE user_requests SET status = ?, resolution_note = ?, updated_at = ? WHERE id = ?').run(
      status,
      resolutionNote ? String(resolutionNote).trim() : null,
      new Date().toISOString(),
      Number(req.params.id)
    );
    auditLog(db, authReq.authUser!.id, 'user_request_updated', 'user_request', Number(req.params.id), { status });
    res.json({ ok: true });
  });

  // ADM-13 Audit Logs
  router.get('/audit-logs', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
    const logs = db
      .prepare(
        `SELECT al.*, u.email AS actor_email
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.actor_user_id
         ORDER BY al.id DESC LIMIT 100`
      )
      .all();
    res.json({ logs });
  });

  return router;
}
