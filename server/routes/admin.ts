import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { getStorageDir, runInTransaction } from '../db.ts';
import {
  auditLog,
  isSafeExternalUrl,
  requireAdmin,
  type AuthenticatedRequest,
} from '../security.ts';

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

  // ADM-02 User Accounts (status management only; role cannot be changed via generic fields)
  router.get('/users', (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const users = db
      .prepare(
        `SELECT u.id, u.full_name, u.email, u.role, u.status, u.email_verified_at, u.locale, u.created_at,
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

  // ADM-03..06 Directory, Reference Plans, Library CRUD
  router.get('/catalog', (req, res) => {
    const db = (req as unknown as AuthenticatedRequest).db;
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
                  r.status, r.file_path, r.external_url, r.created_at,
                  (SELECT tr.topic_id FROM topic_resources tr WHERE tr.resource_id = r.id LIMIT 1) AS topic_id
           FROM resources r
           ORDER BY r.id DESC
           LIMIT 200`
        )
        .all(),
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
    const cleanStatus = ['draft', 'published', 'archived'].includes(status) ? status : 'draft';
    const ins = db
      .prepare('INSERT INTO universities (country_id, name_ar, name_en, source_note, status) VALUES (?, ?, ?, ?, ?)')
      .run(Number(countryId), String(nameAr).trim(), String(nameEn).trim(), sourceNote ? String(sourceNote).trim() : null, cleanStatus);
    auditLog(db, authReq.authUser!.id, 'university_created', 'university', Number(ins.lastInsertRowid), { nameEn, status: cleanStatus });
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

    const { fileName, base64Data } = req.body ?? {};
    if (!fileName || !base64Data) {
      res.status(400).json({ error: 'file_required' });
      return;
    }

    const rawBase64 = String(base64Data).replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(rawBase64, 'base64');

    // Magic bytes check
    const isPdf = buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

    if (!isPdf && !isPng && !isJpg) {
      res.status(400).json({ error: 'unsupported_or_unsafe_file_type' });
      return;
    }
    if (isPdf && buffer.length > 25 * 1024 * 1024) {
      res.status(400).json({ error: 'pdf_too_large' });
      return;
    }
    if ((isPng || isJpg) && buffer.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'image_too_large' });
      return;
    }

    const ext = isPdf ? '.pdf' : isPng ? '.png' : '.jpg';
    const randomName = `${crypto.randomUUID()}${ext}`;
    const uploadsBase = path.resolve(getStorageDir(), 'uploads');
    const targetPath = path.resolve(uploadsBase, randomName);
    if (!targetPath.startsWith(uploadsBase + path.sep)) {
      res.status(400).json({ error: 'invalid_storage_path' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    if (existing.file_path) {
      const oldPath = path.resolve(uploadsBase, existing.file_path);
      if (oldPath.startsWith(uploadsBase + path.sep) && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // non-fatal cleanup
        }
      }
    }
    db.prepare('UPDATE resources SET file_path = ?, updated_at = ? WHERE id = ?').run(
      randomName,
      new Date().toISOString(),
      resId
    );
    auditLog(db, authReq.authUser!.id, 'resource_file_uploaded', 'resource', resId, { ext, bytes: buffer.length });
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
