import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { getStorageDir } from '../db.ts';
import {
  requireActiveSubscription,
  requireStudent,
  type AuthenticatedRequest,
} from '../security.ts';
import { awardXpActivity, getCurrentAcademicProfile } from '../services/activityService.ts';

export function createLearningRouter(): Router {
  const router = Router();

  // M05 Library
  router.get('/library', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const userId = authReq.authUser!.id;
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const courseId = req.query.courseId ? Number(req.query.courseId) : null;
    const resourceType = req.query.type ? String(req.query.type) : null;
    const language = req.query.language ? String(req.query.language) : null;
    const favoritesOnly = req.query.favorites === '1';

    const courses = db
      .prepare(
        `SELECT c.id, c.code, c.title_ar, c.title_en, c.description_ar, c.description_en
         FROM courses c
         WHERE c.status = 'published'
         ORDER BY c.id ASC`
      )
      .all() as Array<{
      id: number;
      code: string | null;
      title_ar: string;
      title_en: string;
      description_ar: string;
      description_en: string;
    }>;

    const topics = db
      .prepare(
        `SELECT t.*, CASE WHEN utp.topic_id IS NOT NULL THEN 1 ELSE 0 END AS completed
         FROM topics t
         LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
         WHERE t.status = 'published'
         ORDER BY t.course_id, t.sort_order`
      )
      .all(userId) as Array<{
      id: number;
      course_id: number;
      title_ar: string;
      title_en: string;
      description_ar: string;
      description_en: string;
      sort_order: number;
      completed: number;
    }>;

    const resources = db
      .prepare(
        `SELECT r.id, r.title_ar, r.title_en, r.resource_type, r.language, r.external_url,
                r.file_path, r.content_text, r.author, r.license, r.source_metadata,
                tr.topic_id,
                CASE WHEN uf.resource_id IS NOT NULL THEN 1 ELSE 0 END AS is_favorite
         FROM resources r
         JOIN topic_resources tr ON tr.resource_id = r.id
         LEFT JOIN user_favorites uf ON uf.resource_id = r.id AND uf.user_id = ?
         WHERE r.status = 'published'
         ORDER BY tr.sort_order, r.id`
      )
      .all(userId) as Array<{
      id: number;
      title_ar: string;
      title_en: string;
      resource_type: string;
      language: string;
      external_url: string | null;
      file_path: string | null;
      content_text: string | null;
      author: string;
      license: string;
      source_metadata: string;
      topic_id: number;
      is_favorite: number;
    }>;

    const filteredResources = resources.filter((r) => {
      if (resourceType && r.resource_type !== resourceType) return false;
      if (language && r.language !== language) return false;
      if (favoritesOnly && !r.is_favorite) return false;
      if (q) {
        const matchesRes =
          r.title_ar.toLowerCase().includes(q) ||
          r.title_en.toLowerCase().includes(q) ||
          r.author.toLowerCase().includes(q);
        const parentTopic = topics.find((t) => t.id === r.topic_id);
        const parentCourse = parentTopic ? courses.find((c) => c.id === parentTopic.course_id) : undefined;
        const matchesTopic =
          parentTopic &&
          (parentTopic.title_ar.toLowerCase().includes(q) || parentTopic.title_en.toLowerCase().includes(q));
        const matchesCourse =
          parentCourse &&
          (parentCourse.title_ar.toLowerCase().includes(q) ||
            parentCourse.title_en.toLowerCase().includes(q) ||
            (parentCourse.code ?? '').toLowerCase().includes(q));
        if (!matchesRes && !matchesTopic && !matchesCourse) return false;
      }
      return true;
    });

    const filteredCourses = courseId
      ? courses.filter((c) => c.id === courseId)
      : q || resourceType || language || favoritesOnly
      ? courses.filter((c) => {
          const cTopicIds = new Set(topics.filter((t) => t.course_id === c.id).map((t) => t.id));
          return (
            filteredResources.some((r) => cTopicIds.has(r.topic_id)) ||
            (q &&
              !resourceType &&
              !language &&
              !favoritesOnly &&
              (c.title_ar.toLowerCase().includes(q) ||
                c.title_en.toLowerCase().includes(q) ||
                (c.code ?? '').toLowerCase().includes(q)))
          );
        })
      : courses;

    res.json({
      courses: filteredCourses,
      topics: topics.filter((t) => filteredCourses.some((c) => c.id === t.course_id)),
      resources: filteredResources.map((r) => ({
        ...r,
        hasFile: Boolean(r.file_path),
        file_path: undefined,
      })),
    });
  });

  router.post('/library/favorites/:resourceId', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const resId = Number(req.params.resourceId);
    const exists = db.prepare("SELECT id FROM resources WHERE id = ? AND status = 'published'").get(resId);
    if (!exists) {
      res.status(404).json({ error: 'resource_not_found' });
      return;
    }
    db.prepare('INSERT OR IGNORE INTO user_favorites (user_id, resource_id, created_at) VALUES (?, ?, ?)').run(
      authReq.authUser!.id,
      resId,
      new Date().toISOString()
    );
    res.json({ ok: true });
  });

  router.delete('/library/favorites/:resourceId', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    authReq.db
      .prepare('DELETE FROM user_favorites WHERE user_id = ? AND resource_id = ?')
      .run(authReq.authUser!.id, Number(req.params.resourceId));
    res.json({ ok: true });
  });

  router.post('/library/topics/:topicId/complete', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const topicId = Number(req.params.topicId);

    const topic = db.prepare("SELECT id FROM topics WHERE id = ? AND status = 'published'").get(topicId);
    if (!topic) {
      res.status(404).json({ error: 'topic_not_found' });
      return;
    }

    db.prepare('INSERT OR IGNORE INTO user_topic_progress (user_id, topic_id, completed_at) VALUES (?, ?, ?)').run(
      user.id,
      topicId,
      new Date().toISOString()
    );

    const xpRes = awardXpActivity(db, user.id, 'topic_completed', `topic:${topicId}`, user.timezone);
    res.json({ ok: true, ...xpRes });
  });

  router.get('/library/resources/:id/download', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const row = db
      .prepare("SELECT id, title_en, file_path, content_text FROM resources WHERE id = ? AND status = 'published'")
      .get(Number(req.params.id)) as
      | { id: number; title_en: string; file_path: string | null; content_text: string | null }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'resource_not_found' });
      return;
    }

    if (row.file_path) {
      const uploadsBase = path.resolve(getStorageDir(), 'uploads');
      const resolved = path.resolve(uploadsBase, row.file_path);
      if (!resolved.startsWith(uploadsBase + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).json({ error: 'file_not_found' });
        return;
      }
      const ext = path.extname(resolved).toLowerCase() || '.pdf';
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.download(resolved, `masar-resource-${row.id}${ext}`);
      return;
    }

    // Safe text study note export for non-file resources
    const safeName = `masar-resource-${row.id}.txt`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.send(`${row.title_en}\n\n${row.content_text ?? ''}`);
  });

  // M10 Explore Your Path
  router.get('/explore', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const userId = authReq.authUser!.id;

    const fields = db.prepare("SELECT * FROM skill_fields WHERE status = 'published' ORDER BY id").all();
    const paths = db
      .prepare(
        `SELECT lp.*,
                CASE WHEN pe.id IS NOT NULL THEN 1 ELSE 0 END AS enrolled,
                pe.enrolled_at
         FROM learning_paths lp
         LEFT JOIN path_enrollments pe ON pe.path_id = lp.id AND pe.user_id = ?
         WHERE lp.status = 'published'
         ORDER BY lp.id`
      )
      .all(userId) as Array<{ id: number; enrolled: number }>;

    const levels = db.prepare('SELECT * FROM path_levels ORDER BY path_id, sort_order').all();
    const stages = db.prepare('SELECT * FROM path_stages ORDER BY level_id, sort_order').all();
    const lessons = db
      .prepare(
        `SELECT pl.*,
                ps.level_id,
                plv.path_id,
                CASE WHEN ulp.lesson_id IS NOT NULL THEN 1 ELSE 0 END AS completed
         FROM path_lessons pl
         JOIN path_stages ps ON ps.id = pl.stage_id
         JOIN path_levels plv ON plv.id = ps.level_id
         LEFT JOIN user_lesson_progress ulp ON ulp.lesson_id = pl.id AND ulp.user_id = ?
         WHERE pl.status = 'published'
         ORDER BY pl.sort_order`
      )
      .all(userId) as Array<{ id: number; path_id: number; required: number; completed: number }>;

    const opportunities = db
      .prepare("SELECT * FROM professional_opportunities WHERE status = 'published' ORDER BY id")
      .all();

    // Compute progress per path without division by zero
    const progressByPath: Record<number, { completedRequired: number; totalRequired: number; percent: number }> = {};
    for (const p of paths) {
      const pLessons = lessons.filter((l) => l.path_id === p.id && l.required === 1);
      const totalRequired = pLessons.length;
      const completedRequired = pLessons.filter((l) => l.completed === 1).length;
      progressByPath[p.id] = {
        completedRequired,
        totalRequired,
        percent: totalRequired > 0 ? Math.round((completedRequired / totalRequired) * 100) : 0,
      };
    }

    res.json({ fields, paths, levels, stages, lessons, opportunities, progressByPath });
  });

  router.post('/explore/paths/:pathId/enroll', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const pathId = Number(req.params.pathId);
    const exists = db.prepare("SELECT id FROM learning_paths WHERE id = ? AND status = 'published'").get(pathId);
    if (!exists) {
      res.status(404).json({ error: 'path_not_found' });
      return;
    }
    db.prepare('INSERT OR IGNORE INTO path_enrollments (user_id, path_id, enrolled_at) VALUES (?, ?, ?)').run(
      authReq.authUser!.id,
      pathId,
      new Date().toISOString()
    );
    res.json({ ok: true });
  });

  router.post('/explore/lessons/:lessonId/complete', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const lessonId = Number(req.params.lessonId);

    const lesson = db
      .prepare(
        `SELECT pl.id, plv.path_id
         FROM path_lessons pl
         JOIN path_stages ps ON ps.id = pl.stage_id
         JOIN path_levels plv ON plv.id = ps.level_id
         WHERE pl.id = ? AND pl.status = 'published'`
      )
      .get(lessonId) as { id: number; path_id: number } | undefined;

    if (!lesson) {
      res.status(404).json({ error: 'lesson_not_found' });
      return;
    }

    const enrollment = db
      .prepare('SELECT id FROM path_enrollments WHERE user_id = ? AND path_id = ?')
      .get(user.id, lesson.path_id);
    if (!enrollment) {
      res.status(400).json({ error: 'path_enrollment_required' });
      return;
    }

    db.prepare('INSERT OR IGNORE INTO user_lesson_progress (user_id, lesson_id, completed_at) VALUES (?, ?, ?)').run(
      user.id,
      lessonId,
      new Date().toISOString()
    );

    const xpRes = awardXpActivity(db, user.id, 'lesson_completed', `lesson:${lessonId}`, user.timezone);
    res.json({ ok: true, ...xpRes });
  });

  // M12 Student Guidance (Medical Dictionary strictly gated to Medicine/Nursing programs!)
  router.get('/guidance', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const profile = getCurrentAcademicProfile(db, authReq.authUser!.id);
    const isMedical = profile?.isMedical ?? false;

    const generalItems = db
      .prepare(
        `SELECT DISTINCT gi.*
         FROM guidance_items gi
         LEFT JOIN guidance_programs gp ON gp.guidance_id = gi.id
         WHERE gi.status = 'published'
           AND gi.guidance_type != 'medical_term'
           AND (gi.audience_scope = 'general' OR (gi.audience_scope = 'program_specific' AND gp.program_id = ?))
         ORDER BY gi.id ASC`
      )
      .all(profile?.programId ?? -1);

    const medicalDictionary = isMedical
      ? db
          .prepare(
            `SELECT DISTINCT gi.*
             FROM guidance_items gi
             LEFT JOIN guidance_programs gp ON gp.guidance_id = gi.id
             WHERE gi.status = 'published'
               AND gi.guidance_type = 'medical_term'
               AND (gp.program_id IS NULL OR gp.program_id = ? OR gi.audience_scope = 'medical_only')
             ORDER BY gi.title_en ASC`
          )
          .all(profile?.programId ?? -1)
      : [];

    res.json({
      isMedicalEligible: isMedical,
      items: generalItems,
      medicalDictionary,
    });
  });

  return router;
}
