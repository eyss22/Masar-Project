import { Router } from 'express';
import { runInTransaction } from '../db.ts';
import {
  requireActiveSubscription,
  requireStudent,
  type AuthenticatedRequest,
} from '../security.ts';
import {
  awardXpActivity,
  getCurrentAcademicProfile,
  getLocalDateAndHour,
  getLocalDateString,
  processDueScheduledJobs,
  zonedWallClockToUtcIso,
} from '../services/activityService.ts';
import {
  getResourceTargetCollegesMap,
  getResourceTargetProgramsMap,
} from './learning.ts';
import {
  analyzeQuizPerformance,
  computeLocalRecommendations,
  generateLocalStudyPlan,
  isBookEligibleForStudent,
  summarizeDailyMasar,
  type XpActivityType,
} from '../../src/shared/academicMath.ts';

export function createProductivityRouter(): Router {
  const router = Router();

  // M06 Calendar & Personal Schedule
  router.get('/calendar', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const events = db
      .prepare(
        `SELECT ce.*, pc.course_name AS linked_course_name
         FROM calendar_events ce
         LEFT JOIN personal_courses pc ON pc.id = ce.personal_course_id
         WHERE ce.user_id = ?
         ORDER BY COALESCE(ce.start_at, ce.due_at, ce.local_date) ASC, ce.id ASC`
      )
      .all(authReq.authUser!.id) as Array<{ id: number }>;

    const remStmt = db.prepare('SELECT id, offset_minutes, channel, enabled FROM event_reminders WHERE event_id = ?');
    const enriched = events.map((ev) => ({
      ...ev,
      reminders: remStmt.all(ev.id),
    }));

    res.json({ events: enriched });
  });

  router.post('/calendar', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const {
      title,
      description,
      eventType,
      startAt,
      endAt,
      dueAt,
      allDay,
      localDate,
      priority,
      recurrenceRule,
      personalCourseId,
      reminderMinutes,
    } = req.body ?? {};

    const cleanTitle = String(title ?? '').trim();
    if (!cleanTitle) {
      res.status(400).json({ error: 'title_required' });
      return;
    }

    if (startAt && endAt && Date.parse(endAt) < Date.parse(startAt)) {
      res.status(400).json({ error: 'end_before_start' });
      return;
    }

    if (personalCourseId) {
      const ownedCourse = db
        .prepare(
          `SELECT pc.id FROM personal_courses pc
           JOIN personal_plan_terms ppt ON ppt.id = pc.personal_plan_term_id
           JOIN personal_plans pp ON pp.id = ppt.personal_plan_id
           JOIN academic_profiles ap ON ap.id = pp.academic_profile_id
           WHERE pc.id = ? AND ap.user_id = ?`
        )
        .get(Number(personalCourseId), user.id);
      if (!ownedCourse) {
        res.status(403).json({ error: 'personal_course_forbidden' });
        return;
      }
    }

    // Conflict alert (warning, never hard block)
    let conflictDetected = false;
    if (startAt && endAt) {
      const overlapping = db
        .prepare(
          `SELECT id FROM calendar_events
           WHERE user_id = ? AND start_at IS NOT NULL AND end_at IS NOT NULL
             AND start_at < ? AND end_at > ?`
        )
        .get(user.id, endAt, startAt);
      conflictDetected = Boolean(overlapping);
    }

    const nowIso = new Date().toISOString();
    const validTypes = new Set(['lecture', 'exam', 'assignment', 'review_session', 'study_task', 'personal']);
    const cleanType = validTypes.has(String(eventType)) ? String(eventType) : 'study_task';
    const validPrio = new Set(['low', 'medium', 'high']);
    const cleanPrio = validPrio.has(String(priority)) ? String(priority) : 'medium';
    const validRec = new Set(['none', 'daily', 'weekly', 'monthly']);
    const cleanRec = validRec.has(String(recurrenceRule)) ? String(recurrenceRule) : 'none';
    const derivedDate = localDate && /^\d{4}-\d{2}-\d{2}$/.test(String(localDate))
      ? String(localDate)
      : startAt
      ? getLocalDateString(user.timezone, new Date(String(startAt)))
      : dueAt
      ? getLocalDateString(user.timezone, new Date(String(dueAt)))
      : getLocalDateString(user.timezone);

    const eventId = runInTransaction(db, () => {
      const ins = db
        .prepare(
          `INSERT INTO calendar_events
           (user_id, personal_course_id, title, description, event_type, start_at, end_at, due_at, all_day, local_date, timezone, priority, recurrence_rule, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          user.id,
          personalCourseId ? Number(personalCourseId) : null,
          cleanTitle,
          String(description ?? '').trim(),
          cleanType,
          startAt || null,
          endAt || null,
          dueAt || null,
          allDay ? 1 : 0,
          derivedDate,
          user.timezone,
          cleanPrio,
          cleanRec,
          nowIso,
          nowIso
        );
      const id = Number(ins.lastInsertRowid);

      const offset = reminderMinutes !== undefined && reminderMinutes !== null ? Number(reminderMinutes) : 30;
      const targetRefTime = startAt || dueAt;
      if (Number.isFinite(offset) && offset >= 0 && targetRefTime) {
        db.prepare("INSERT OR IGNORE INTO event_reminders (event_id, offset_minutes, channel, enabled) VALUES (?, ?, 'in_app', 1)").run(
          id,
          offset
        );
        const schedMs = Date.parse(targetRefTime) - offset * 60_000;
        if (!Number.isNaN(schedMs)) {
          const dedupKey = `rem:ev:${id}:off:${offset}`;
          db.prepare(
            `INSERT OR REPLACE INTO scheduled_jobs (job_type, payload_json, deduplication_key, scheduled_at, status)
             VALUES ('event_reminder', ?, ?, ?, 'pending')`
          ).run(JSON.stringify({ userId: user.id, eventId: id }), dedupKey, new Date(schedMs).toISOString());
        }
      }
      return id;
    });

    res.status(201).json({ id: eventId, conflictDetected });
  });

  router.patch('/calendar/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const eventId = Number(req.params.id);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      res.status(400).json({ error: 'invalid_event_id' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM calendar_events WHERE id = ? AND user_id = ?')
      .get(eventId, user.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'event_not_found' });
      return;
    }

    const body = req.body ?? {};
    const validTypes = new Set(['lecture', 'exam', 'assignment', 'review_session', 'study_task', 'personal']);
    const validPrio = new Set(['low', 'medium', 'high']);
    const validRec = new Set(['none', 'daily', 'weekly', 'monthly']);

    const title = body.title !== undefined ? String(body.title).trim() : (existing.title as string);
    const description = body.description !== undefined ? String(body.description).trim() : (existing.description as string);
    const eventType =
      body.eventType !== undefined
        ? validTypes.has(String(body.eventType))
          ? String(body.eventType)
          : null
        : (existing.event_type as string);
    const startAt = body.startAt !== undefined ? body.startAt : existing.start_at;
    const endAt = body.endAt !== undefined ? body.endAt : existing.end_at;
    const dueAt = body.dueAt !== undefined ? body.dueAt : existing.due_at;
    const priority =
      body.priority !== undefined
        ? validPrio.has(String(body.priority))
          ? String(body.priority)
          : null
        : (existing.priority as string);
    const recurrenceRule =
      body.recurrenceRule !== undefined
        ? validRec.has(String(body.recurrenceRule))
          ? String(body.recurrenceRule)
          : null
        : (existing.recurrence_rule as string);
    const allDay = body.allDay !== undefined ? (body.allDay ? 1 : 0) : Number(existing.all_day ?? 0);

    if (!title) {
      res.status(400).json({ error: 'title_required' });
      return;
    }
    if (!eventType || !priority || !recurrenceRule) {
      res.status(400).json({ error: 'invalid_calendar_enum' });
      return;
    }
    if (startAt && Number.isNaN(Date.parse(String(startAt)))) {
      res.status(400).json({ error: 'invalid_date_value' });
      return;
    }
    if (endAt && Number.isNaN(Date.parse(String(endAt)))) {
      res.status(400).json({ error: 'invalid_date_value' });
      return;
    }
    if (dueAt && Number.isNaN(Date.parse(String(dueAt)))) {
      res.status(400).json({ error: 'invalid_date_value' });
      return;
    }
    if (startAt && endAt && Date.parse(String(endAt)) < Date.parse(String(startAt))) {
      res.status(400).json({ error: 'end_before_start' });
      return;
    }

    let personalCourseId = existing.personal_course_id as number | null;
    if (body.personalCourseId !== undefined) {
      if (!body.personalCourseId) {
        personalCourseId = null;
      } else {
        const pcId = Number(body.personalCourseId);
        const ownedCourse = Number.isInteger(pcId) && pcId > 0
          ? db
              .prepare(
                `SELECT pc.id FROM personal_courses pc
                 JOIN personal_plan_terms ppt ON ppt.id = pc.personal_plan_term_id
                 JOIN personal_plans pp ON pp.id = ppt.personal_plan_id
                 JOIN academic_profiles ap ON ap.id = pp.academic_profile_id
                 WHERE pc.id = ? AND ap.user_id = ?`
              )
              .get(pcId, user.id)
          : undefined;
        if (!ownedCourse) {
          res.status(403).json({ error: 'personal_course_forbidden' });
          return;
        }
        personalCourseId = pcId;
      }
    }

    const nextLocalDate =
      body.localDate && /^\d{4}-\d{2}-\d{2}$/.test(String(body.localDate))
        ? String(body.localDate)
        : startAt
        ? getLocalDateString(user.timezone, new Date(String(startAt)))
        : dueAt
        ? getLocalDateString(user.timezone, new Date(String(dueAt)))
        : (existing.local_date as string | null);

    let conflictDetected = false;
    if (startAt && endAt) {
      const overlapping = db
        .prepare(
          `SELECT id FROM calendar_events
           WHERE user_id = ? AND id != ? AND start_at IS NOT NULL AND end_at IS NOT NULL
             AND start_at < ? AND end_at > ?`
        )
        .get(user.id, eventId, String(endAt), String(startAt));
      conflictDetected = Boolean(overlapping);
    }

    runInTransaction(db, () => {
      db.prepare(
        `UPDATE calendar_events
         SET personal_course_id = ?, title = ?, description = ?, event_type = ?, start_at = ?, end_at = ?, due_at = ?, all_day = ?, local_date = ?, priority = ?, recurrence_rule = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        personalCourseId,
        title,
        description,
        eventType,
        startAt || null,
        endAt || null,
        dueAt || null,
        allDay,
        nextLocalDate,
        priority,
        recurrenceRule,
        new Date().toISOString(),
        eventId,
        user.id
      );

      // Cancel old pending reminders and reschedule cleanly if needed
      db.prepare("UPDATE scheduled_jobs SET status = 'cancelled' WHERE deduplication_key LIKE ? AND status = 'pending'").run(
        `rem:ev:${eventId}:%`
      );
      if (body.reminderMinutes !== undefined) {
        db.prepare('DELETE FROM event_reminders WHERE event_id = ?').run(eventId);
      }
      const targetRefTime = startAt || dueAt;
      if (targetRefTime) {
        const offset = body.reminderMinutes !== undefined ? Number(body.reminderMinutes) : 30;
        if (Number.isFinite(offset) && offset >= 0) {
          if (body.reminderMinutes !== undefined) {
            db.prepare("INSERT OR IGNORE INTO event_reminders (event_id, offset_minutes, channel, enabled) VALUES (?, ?, 'in_app', 1)").run(
              eventId,
              offset
            );
          }
          const schedMs = Date.parse(String(targetRefTime)) - offset * 60_000;
          if (!Number.isNaN(schedMs)) {
            const dedupKey = `rem:ev:${eventId}:off:${offset}`;
            db.prepare(
              `INSERT OR REPLACE INTO scheduled_jobs (job_type, payload_json, deduplication_key, scheduled_at, status)
               VALUES ('event_reminder', ?, ?, ?, 'pending')`
            ).run(
              JSON.stringify({ userId: user.id, eventId }),
              dedupKey,
              new Date(schedMs).toISOString()
            );
          }
        }
      }
    });

    res.json({ ok: true, conflictDetected });
  });

  router.delete('/calendar/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const eventId = Number(req.params.id);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      res.status(400).json({ error: 'invalid_event_id' });
      return;
    }
    const ev = db
      .prepare('SELECT id FROM calendar_events WHERE id = ? AND user_id = ?')
      .get(eventId, authReq.authUser!.id);
    if (!ev) {
      res.status(404).json({ error: 'event_not_found' });
      return;
    }
    runInTransaction(db, () => {
      db.prepare("UPDATE scheduled_jobs SET status = 'cancelled' WHERE deduplication_key LIKE ? AND status = 'pending'").run(
        `rem:ev:${eventId}:%`
      );
      db.prepare('DELETE FROM calendar_events WHERE id = ? AND user_id = ?').run(
        eventId,
        authReq.authUser!.id
      );
    });
    res.json({ ok: true });
  });

  router.post('/calendar/:id/complete', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const ev = db
      .prepare('SELECT id, completed_at FROM calendar_events WHERE id = ? AND user_id = ?')
      .get(Number(req.params.id), user.id) as { id: number; completed_at: string | null } | undefined;

    if (!ev) {
      res.status(404).json({ error: 'event_not_found' });
      return;
    }

    const nowIso = new Date().toISOString();
    if (!ev.completed_at) {
      db.prepare('UPDATE calendar_events SET completed_at = ?, updated_at = ? WHERE id = ?').run(nowIso, nowIso, ev.id);
    }
    const xpRes = awardXpActivity(db, user.id, 'task_completed', `task:${ev.id}`, user.timezone);
    res.json({ ok: true, ...xpRes });
  });

  // M09 Daily MASAR
  router.get('/daily', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const todayDate = getLocalDateString(user.timezone);

    const logs = db
      .prepare(
        'SELECT activity_type, source_key, activity_date, xp_awarded, created_at FROM activity_log WHERE user_id = ? ORDER BY id DESC'
      )
      .all(user.id) as Array<{
      activity_type: XpActivityType;
      source_key: string;
      activity_date: string;
      xp_awarded: number;
      created_at: string;
    }>;

    const goalRows = db
      .prepare('SELECT goal_date, target_activities FROM daily_goals WHERE user_id = ?')
      .all(user.id) as Array<{ goal_date: string; target_activities: number }>;

    const goalsByDate: Record<string, number> = {};
    for (const g of goalRows) goalsByDate[g.goal_date] = g.target_activities;

    const summary = summarizeDailyMasar(
      logs.map((l) => ({
        activityType: l.activity_type,
        sourceKey: l.source_key,
        activityDate: l.activity_date,
        xpAwarded: l.xp_awarded,
      })),
      goalsByDate,
      todayDate,
      3
    );

    // 7-day weekly breakdown
    const last7Days: Array<{ date: string; xp: number; activities: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(Date.now() - i * 24 * 3600 * 1000);
      const dStr = getLocalDateString(user.timezone, dt);
      const dayLogs = logs.filter((l) => l.activity_date === dStr);
      last7Days.push({
        date: dStr,
        xp: dayLogs.reduce((a, b) => a + b.xp_awarded, 0),
        activities: dayLogs.filter((l) => l.activity_type !== 'daily_goal_bonus').length,
      });
    }

    res.json({
      todayDate,
      summary,
      weeklyChart: last7Days,
      recentActivity: logs.slice(0, 20),
    });
  });

  router.put('/daily/goal', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const target = Number(req.body?.targetActivities);
    if (!Number.isInteger(target) || target < 1 || target > 20) {
      res.status(400).json({ error: 'invalid_daily_goal' });
      return;
    }
    const todayDate = getLocalDateString(user.timezone);
    db.prepare(
      `INSERT INTO daily_goals (user_id, goal_date, target_activities, timezone)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, goal_date) DO UPDATE SET target_activities = excluded.target_activities`
    ).run(user.id, todayDate, target, user.timezone);
    res.json({ ok: true, goalDate: todayDate, targetActivities: target });
  });

  // M11 Local Intelligence + Study Planner + Traditional Question Bank
  router.get('/intelligence/overview', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const userId = authReq.authUser!.id;
    const profile = getCurrentAcademicProfile(db, userId);

    const prefs = db
      .prepare('SELECT interests_json FROM user_preferences WHERE user_id = ?')
      .get(userId) as { interests_json: string } | undefined;
    const interests: string[] = prefs ? JSON.parse(prefs.interests_json || '[]') : [];

    // Courses in student's personal plan or reference plan
    const personalCourses = profile
      ? (db
          .prepare(
            `SELECT DISTINCT pc.course_id, pc.course_name
             FROM personal_courses pc
             JOIN personal_plan_terms ppt ON ppt.id = pc.personal_plan_term_id
             JOIN personal_plans pp ON pp.id = ppt.personal_plan_id
             WHERE pp.academic_profile_id = ?`
          )
          .all(profile.id) as Array<{ course_id: number | null; course_name: string }>)
      : [];
    const personalCourseIds = new Set(personalCourses.map((c) => c.course_id).filter(Boolean) as number[]);

    const programCourseIds = new Set<number>();
    if (profile?.programId) {
      const refCourses = db
        .prepare(
          `SELECT rpc.course_id FROM reference_plan_courses rpc
           JOIN reference_plans rp ON rp.id = rpc.reference_plan_id
           WHERE rp.program_id = ? AND rp.status = 'published'`
        )
        .all(profile.programId) as Array<{ course_id: number }>;
      for (const rc of refCourses) programCourseIds.add(rc.course_id);
    }

    // Quiz performance analytics by topic
    const topicQuizRows = db
      .prepare(
        `SELECT qb.topic_id, t.title_ar AS topic_title_ar, t.title_en AS topic_title_en,
                COUNT(*) AS answered_count,
                SUM(CASE WHEN qaa.is_correct = 1 THEN 1 ELSE 0 END) AS correct_count
         FROM quiz_attempt_answers qaa
         JOIN quiz_attempts qa ON qa.id = qaa.attempt_id
         JOIN question_bank qb ON qb.id = qaa.question_id
         JOIN topics t ON t.id = qb.topic_id
         WHERE qa.user_id = ? AND qa.status = 'submitted' AND qb.topic_id IS NOT NULL
         GROUP BY qb.topic_id`
      )
      .all(userId) as Array<{
      topic_id: number;
      topic_title_ar: string;
      topic_title_en: string;
      answered_count: number;
      correct_count: number;
    }>;

    const performance = analyzeQuizPerformance(
      topicQuizRows.map((r) => ({
        topicId: r.topic_id,
        topicTitleAr: r.topic_title_ar,
        topicTitleEn: r.topic_title_en,
        answeredCount: r.answered_count,
        correctCount: r.correct_count,
      }))
    );

    const priorityTopicIds = new Set(
      performance.filter((p) => p.status === 'priority_review' || p.status === 'needs_review').map((p) => p.topicId)
    );

    // Local content-based recommendations across resources & paths
    const rawSampleResources = db
      .prepare(
        `SELECT r.id, r.title_ar, r.title_en, r.status, r.scope_type, r.university_id, r.college_id,
                r.custom_audience_label, r.academic_level, r.semester_number, t.id AS topic_id, t.course_id
         FROM resources r
         JOIN topic_resources tr ON tr.resource_id = r.id
         JOIN topics t ON t.id = tr.topic_id
         WHERE r.status = 'published' AND t.status = 'published'
         LIMIT 60`
      )
      .all() as Array<{
      id: number;
      title_ar: string;
      title_en: string;
      status: string;
      scope_type: string;
      university_id: number | null;
      college_id: number | null;
      custom_audience_label: string;
      academic_level: number | null;
      semester_number: number | null;
      topic_id: number;
      course_id: number;
    }>;

    const sampleResIds = Array.from(new Set(rawSampleResources.map((r) => r.id)));
    const targetProgMap = getResourceTargetProgramsMap(db, sampleResIds);
    const targetColMap = getResourceTargetCollegesMap(db, sampleResIds);
    const studentContext = profile ? { ...profile, interests } : null;

    const sampleResources = rawSampleResources
      .filter((r) =>
        isBookEligibleForStudent(
          {
            status: r.status,
            scopeType: r.scope_type,
            universityId: r.university_id,
            collegeId: r.college_id,
            targetCollegeIds: targetColMap.get(r.id) ?? [],
            targetProgramIds: targetProgMap.get(r.id) ?? [],
            customAudienceLabel: r.custom_audience_label,
            academicLevel: r.academic_level,
            semesterNumber: r.semester_number,
          },
          studentContext
        )
      )
      .slice(0, 40);

    const samplePaths = db
      .prepare(
        `SELECT lp.id, lp.title_ar, lp.title_en, sf.title_ar AS field_ar, sf.title_en AS field_en
         FROM learning_paths lp
         JOIN skill_fields sf ON sf.id = lp.field_id
         WHERE lp.status = 'published'`
      )
      .all() as Array<{ id: number; title_ar: string; title_en: string; field_ar: string; field_en: string }>;

    const candidates = [
      ...sampleResources.map((r) => ({
        id: r.id,
        type: 'resource' as const,
        titleAr: r.title_ar,
        titleEn: r.title_en,
        matchesMajor: programCourseIds.has(r.course_id),
        matchesCurrentCourses: personalCourseIds.has(r.course_id),
        matchesLevelNeed: priorityTopicIds.has(r.topic_id),
        matchesInterests: interests.some((i) => r.title_ar.includes(i) || r.title_en.toLowerCase().includes(i.toLowerCase())),
        hasQualitySignal: true,
      })),
      ...samplePaths.map((p) => ({
        id: p.id,
        type: 'path' as const,
        titleAr: p.title_ar,
        titleEn: p.title_en,
        matchesMajor: false,
        matchesCurrentCourses: false,
        matchesLevelNeed: false,
        matchesInterests: interests.some(
          (i) =>
            p.title_ar.includes(i) ||
            p.field_ar.includes(i) ||
            p.title_en.toLowerCase().includes(i.toLowerCase())
        ),
        hasQualitySignal: true,
      })),
    ];

    const recommendations = computeLocalRecommendations(candidates, {
      hasMajor: programCourseIds.size > 0,
      hasCurrentCourses: personalCourseIds.size > 0,
      hasLevelNeed: priorityTopicIds.size > 0,
      hasInterests: interests.length > 0,
      hasQualitySignals: true,
    }).slice(0, 8);

    const flags = db.prepare('SELECT feature_key, enabled FROM feature_flags').all() as Array<{
      feature_key: string;
      enabled: number;
    }>;

    // Available topics for study planner and quizzes
    const availableTopics = db
      .prepare(
        `SELECT t.id, t.title_ar, t.title_en, c.title_ar AS course_title_ar, c.title_en AS course_title_en,
                (SELECT COUNT(*) FROM question_bank qb WHERE qb.topic_id = t.id AND qb.status = 'published') AS question_count
         FROM topics t
         JOIN courses c ON c.id = t.course_id
         WHERE t.status = 'published'
         ORDER BY question_count DESC, t.id ASC
         LIMIT 60`
      )
      .all();

    res.json({
      recommendations,
      performance,
      availableTopics,
      generativeAiFeatures: flags.map((f) => ({ key: f.feature_key, enabled: Boolean(f.enabled) })),
    });
  });

  // Explicit server block if anyone tries calling disabled generative AI endpoints
  router.post('/intelligence/generative/*', requireStudent, (_req, res) => {
    res.status(503).json({
      error: 'generative_ai_disabled',
      message: 'Generative AI features are deferred and disabled in this release.',
    });
  });

  router.post('/intelligence/study-plan/preview', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const { examDate, dailyMinutes, topicIds } = req.body ?? {};

    const cleanTopicIds: number[] = Array.isArray(topicIds) ? topicIds.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
    if (cleanTopicIds.length === 0) {
      res.status(400).json({ error: 'no_topics_selected' });
      return;
    }

    const placeholders = cleanTopicIds.map(() => '?').join(',');
    const topicRows = db
      .prepare(`SELECT id, title_ar, title_en FROM topics WHERE id IN (${placeholders}) AND status = 'published'`)
      .all(...cleanTopicIds) as Array<{ id: number; title_ar: string; title_en: string }>;

    const perfRows = db
      .prepare(
        `SELECT qb.topic_id, COUNT(*) AS cnt, SUM(CASE WHEN qaa.is_correct = 1 THEN 1 ELSE 0 END) AS ok
         FROM quiz_attempt_answers qaa
         JOIN quiz_attempts qa ON qa.id = qaa.attempt_id
         JOIN question_bank qb ON qb.id = qaa.question_id
         WHERE qa.user_id = ? AND qa.status = 'submitted' AND qb.topic_id IN (${placeholders})
         GROUP BY qb.topic_id`
      )
      .all(user.id, ...cleanTopicIds) as Array<{ topic_id: number; cnt: number; ok: number }>;

    const perfMap = new Map<number, number | null>();
    for (const p of perfRows) {
      perfMap.set(p.topic_id, p.cnt >= 3 ? (p.ok / p.cnt) * 100 : null);
    }

    // Collect existing calendar events to flag conflicts
    const existingEvents = db
      .prepare('SELECT local_date, start_at, end_at FROM calendar_events WHERE user_id = ? AND start_at IS NOT NULL AND end_at IS NOT NULL')
      .all(user.id) as Array<{ local_date: string | null; start_at: string; end_at: string }>;

    const busyDates: Record<string, Array<{ startHour: number; endHour: number }>> = {};
    for (const ev of existingEvents) {
      const startLocal = getLocalDateAndHour(user.timezone, ev.start_at);
      const endLocal = getLocalDateAndHour(user.timezone, ev.end_at);
      if (!startLocal || !endLocal) continue;
      const d = ev.local_date || startLocal.date;
      if (!busyDates[d]) busyDates[d] = [];
      busyDates[d].push({ startHour: startLocal.hourFloat, endHour: endLocal.hourFloat });
    }

    const proposal = generateLocalStudyPlan({
      todayDate: getLocalDateString(user.timezone),
      examDate: String(examDate ?? ''),
      dailyMinutes: Number(dailyMinutes ?? 60),
      busyDates,
      topics: topicRows.map((t) => ({
        topicId: t.id,
        titleAr: t.title_ar,
        titleEn: t.title_en,
        estimatedMinutes: 60,
        accuracyPercent: perfMap.get(t.id) ?? null,
      })),
    });

    if (!proposal.valid) {
      res.status(400).json({ error: proposal.error, proposal });
      return;
    }
    res.json({ proposal });
  });

  router.post('/intelligence/study-plan/commit', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const { sessions, approved } = req.body ?? {};
    if (!approved || !Array.isArray(sessions) || sessions.length === 0 || sessions.length > 60) {
      res.status(400).json({ error: 'explicit_approval_required' });
      return;
    }

    const nowIso = new Date().toISOString();
    const inserted = runInTransaction(db, () => {
      let count = 0;
      for (const s of sessions) {
        if (!s || typeof s !== 'object') continue;
        const dateStr = String(s.date ?? '');
        const startStr = String(s.startTime ?? '');
        const endStr = String(s.endTime ?? '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(startStr) || !/^\d{2}:\d{2}$/.test(endStr)) {
          continue;
        }
        const dedupKey = `studyplan:${user.id}:${Number(s.topicId) || 0}:${dateStr}:${startStr}`;
        const existing = db
          .prepare('SELECT id FROM calendar_events WHERE user_id = ? AND dedup_key = ?')
          .get(user.id, dedupKey);
        if (existing) continue;

        db.prepare(
          `INSERT INTO calendar_events
           (user_id, title, description, event_type, start_at, end_at, local_date, timezone, priority, recurrence_rule, dedup_key, created_at, updated_at)
           VALUES (?, ?, 'جلسة مراجعة مجدولة عبر مخطط مسار المحلي', 'review_session', ?, ?, ?, ?, ?, 'none', ?, ?, ?)`
        ).run(
          user.id,
          `مراجعة: ${String(s.titleAr || s.titleEn || 'موضوع دراسي').slice(0, 180)}`,
          zonedWallClockToUtcIso(dateStr, startStr, user.timezone),
          zonedWallClockToUtcIso(dateStr, endStr, user.timezone),
          dateStr,
          user.timezone,
          s.priority === 'high' ? 'high' : 'medium',
          dedupKey,
          nowIso,
          nowIso
        );
        count++;
      }
      return count;
    });

    res.status(201).json({ ok: true, savedSessionsCount: inserted });
  });

  // Traditional Question Bank Quizzes (M11)
  router.get('/intelligence/quizzes', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const attempts = db
      .prepare('SELECT * FROM quiz_attempts WHERE user_id = ? ORDER BY id DESC LIMIT 20')
      .all(authReq.authUser!.id);
    res.json({ attempts });
  });

  router.post('/intelligence/quizzes/start', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const userId = authReq.authUser!.id;
    const { topicId, lessonId, count } = req.body ?? {};
    const requestedCount = Math.min(20, Math.max(1, Number(count ?? 5)));

    let questions: Array<{
      id: number;
      question_type: string;
      question_text_ar: string;
      question_text_en: string;
      difficulty: string;
      explanation_ar: string;
      explanation_en: string;
    }> = [];

    if (topicId) {
      questions = db
        .prepare("SELECT * FROM question_bank WHERE topic_id = ? AND status = 'published' ORDER BY RANDOM() LIMIT ?")
        .all(Number(topicId), requestedCount) as typeof questions;
    } else if (lessonId) {
      questions = db
        .prepare("SELECT * FROM question_bank WHERE lesson_id = ? AND status = 'published' ORDER BY RANDOM() LIMIT ?")
        .all(Number(lessonId), requestedCount) as typeof questions;
    } else {
      questions = db
        .prepare("SELECT * FROM question_bank WHERE status = 'published' ORDER BY RANDOM() LIMIT ?")
        .all(requestedCount) as typeof questions;
    }

    if (questions.length === 0) {
      res.status(404).json({ error: 'question_bank_empty', availableCount: 0 });
      return;
    }

    const optStmt = db.prepare(
      'SELECT id, option_text_ar, option_text_en, is_correct, sort_order FROM question_options WHERE question_id = ? ORDER BY sort_order'
    );

    const nowIso = new Date().toISOString();
    const { attemptId, clientQuestions } = runInTransaction(db, () => {
      const aRes = db
        .prepare(
          `INSERT INTO quiz_attempts (user_id, context_label, topic_id, lesson_id, started_at, total_questions, status)
           VALUES (?, ?, ?, ?, ?, ?, 'in_progress')`
        )
        .run(
          userId,
          topicId ? `Topic #${topicId}` : lessonId ? `Lesson #${lessonId}` : 'General Practice',
          topicId ? Number(topicId) : null,
          lessonId ? Number(lessonId) : null,
          nowIso,
          questions.length
        );
      const id = Number(aRes.lastInsertRowid);

      const safeClientQuestions = [];
      for (const q of questions) {
        const opts = optStmt.all(q.id) as Array<{
          id: number;
          option_text_ar: string;
          option_text_en: string;
          is_correct: number;
          sort_order: number;
        }>;
        const snapshot = {
          questionTextAr: q.question_text_ar,
          questionTextEn: q.question_text_en,
          difficulty: q.difficulty,
          explanationAr: q.explanation_ar,
          explanationEn: q.explanation_en,
          options: opts,
        };
        db.prepare(
          'INSERT INTO quiz_attempt_answers (attempt_id, question_id, snapshot_json) VALUES (?, ?, ?)'
        ).run(id, q.id, JSON.stringify(snapshot));

        // IMPORTANT: Do NOT send is_correct or explanation to client before submission!
        safeClientQuestions.push({
          questionId: q.id,
          questionType: q.question_type,
          questionTextAr: q.question_text_ar,
          questionTextEn: q.question_text_en,
          difficulty: q.difficulty,
          options: opts.map((o) => ({
            id: o.id,
            optionTextAr: o.option_text_ar,
            optionTextEn: o.option_text_en,
          })),
        });
      }

      return { attemptId: id, clientQuestions: safeClientQuestions };
    });

    res.status(201).json({
      attemptId,
      requestedCount,
      availableCount: questions.length,
      questions: clientQuestions,
    });
  });

  router.post('/intelligence/quizzes/:attemptId/submit', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const attemptId = Number(req.params.attemptId);

    const attempt = db
      .prepare('SELECT * FROM quiz_attempts WHERE id = ? AND user_id = ?')
      .get(attemptId, user.id) as { id: number; status: string; total_questions: number } | undefined;

    if (!attempt) {
      res.status(404).json({ error: 'attempt_not_found' });
      return;
    }
    if (attempt.status === 'submitted') {
      res.status(409).json({ error: 'attempt_already_submitted' });
      return;
    }

    const rawAnswers = req.body?.answers;
    const answersMap: Record<number, number> =
      rawAnswers && typeof rawAnswers === 'object' && !Array.isArray(rawAnswers) ? rawAnswers : {};
    const rows = db
      .prepare('SELECT id, question_id, snapshot_json FROM quiz_attempt_answers WHERE attempt_id = ?')
      .all(attemptId) as Array<{ id: number; question_id: number; snapshot_json: string }>;

    const nowIso = new Date().toISOString();
    const { score, correctCount, review } = runInTransaction(db, () => {
      let correct = 0;
      const reviewItems = [];
      for (const r of rows) {
        const snap = JSON.parse(r.snapshot_json) as {
          questionTextAr: string;
          questionTextEn: string;
          explanationAr: string;
          explanationEn: string;
          options: Array<{ id: number; option_text_ar: string; option_text_en: string; is_correct: number }>;
        };
        const rawSel = Object.prototype.hasOwnProperty.call(answersMap, r.question_id)
          ? answersMap[r.question_id]
          : null;
        const selectedOptId = rawSel && Number.isInteger(Number(rawSel)) ? Number(rawSel) : null;
        const correctOpt = snap.options.find((o) => o.is_correct === 1);
        const isCorr = Boolean(selectedOptId && correctOpt && selectedOptId === correctOpt.id);
        if (isCorr) correct++;

        db.prepare('UPDATE quiz_attempt_answers SET selected_option_id = ?, is_correct = ? WHERE id = ?').run(
          selectedOptId,
          isCorr ? 1 : 0,
          r.id
        );

        reviewItems.push({
          questionId: r.question_id,
          questionTextAr: snap.questionTextAr,
          questionTextEn: snap.questionTextEn,
          selectedOptionId: selectedOptId,
          correctOptionId: correctOpt?.id ?? null,
          isCorrect: isCorr,
          explanationAr: snap.explanationAr,
          explanationEn: snap.explanationEn,
          options: snap.options.map((o) => ({
            id: o.id,
            optionTextAr: o.option_text_ar,
            optionTextEn: o.option_text_en,
            isCorrect: Boolean(o.is_correct),
          })),
        });
      }

      const finalScore = rows.length > 0 ? Math.round((correct / rows.length) * 10000) / 100 : 0;
      db.prepare(
        "UPDATE quiz_attempts SET status = 'submitted', completed_at = ?, score = ?, correct_answers = ? WHERE id = ?"
      ).run(nowIso, finalScore, correct, attemptId);

      return { score: finalScore, correctCount: correct, review: reviewItems };
    });

    const xpRes = awardXpActivity(db, user.id, 'quiz_completed', `quiz:${attemptId}`, user.timezone);
    res.json({
      attemptId,
      score,
      correctCount,
      totalQuestions: rows.length,
      review,
      ...xpRes,
    });
  });

  // M13 Notifications
  router.get('/notifications', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    processDueScheduledJobs(authReq.db);
    const items = authReq.db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50')
      .all(authReq.authUser!.id);
    res.json({ notifications: items });
  });

  router.post('/notifications/:id/read', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    authReq.db
      .prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL')
      .run(new Date().toISOString(), Number(req.params.id), authReq.authUser!.id);
    res.json({ ok: true });
  });

  router.post('/notifications/read-all', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    authReq.db
      .prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL')
      .run(new Date().toISOString(), authReq.authUser!.id);
    res.json({ ok: true });
  });

  return router;
}
