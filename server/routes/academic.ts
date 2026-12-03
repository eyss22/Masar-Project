import { Router } from 'express';
import { runInTransaction } from '../db.ts';
import {
  requireActiveSubscription,
  requireAuth,
  requireStudent,
  type AuthenticatedRequest,
} from '../security.ts';
import { getCurrentAcademicProfile } from '../services/activityService.ts';
import {
  calculateAcademicProgress,
  calculateGpa,
  type GradingScale,
  type GpaCourseInput,
} from '../../src/shared/academicMath.ts';

export function createAcademicRouter(): Router {
  const router = Router();

  // Directory catalog (published items only; safe for onboarding)
  router.get('/directory/catalog', requireAuth, (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const countries = db.prepare("SELECT id, code, name_ar, name_en FROM countries WHERE status = 'published'").all();
    const universities = db.prepare("SELECT id, country_id, name_ar, name_en FROM universities WHERE status = 'published'").all();
    const colleges = db.prepare("SELECT id, university_id, name_ar, name_en FROM colleges WHERE status = 'published'").all();
    const degrees = db.prepare('SELECT id, code, name_ar, name_en FROM academic_degrees ORDER BY id').all();
    const programs = db.prepare("SELECT id, college_id, degree_id, name_ar, name_en FROM programs WHERE status = 'published'").all();
    res.json({ countries, universities, colleges, degrees, programs });
  });

  // Save / Resume / Switch Academic Context (M02)
  router.get('/onboarding/profiles', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const profiles = authReq.db
      .prepare(
        `SELECT ap.*, d.code AS degree_code, d.name_ar AS degree_name_ar, d.name_en AS degree_name_en,
                p.name_ar AS program_name_ar, p.name_en AS program_name_en,
                c.name_ar AS college_name_ar, c.name_en AS college_name_en,
                u.name_ar AS university_name_ar, u.name_en AS university_name_en
         FROM academic_profiles ap
         LEFT JOIN academic_degrees d ON d.id = ap.degree_id
         LEFT JOIN programs p ON p.id = ap.program_id
         LEFT JOIN colleges c ON c.id = p.college_id
         LEFT JOIN universities u ON u.id = c.university_id
         WHERE ap.user_id = ?
         ORDER BY ap.id DESC`
      )
      .all(authReq.authUser!.id);
    res.json({ profiles });
  });

  router.post('/onboarding/skip', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    authReq.db
      .prepare('UPDATE user_preferences SET onboarding_skipped = 1, updated_at = ? WHERE user_id = ?')
      .run(new Date().toISOString(), authReq.authUser!.id);
    res.json({ ok: true });
  });

  router.post('/onboarding/profile', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const userId = authReq.authUser!.id;
    const {
      programId,
      degreeId,
      universityCustom,
      collegeCustom,
      majorCustom,
      admissionYear,
      currentLevel,
      currentTerm,
      switchContext,
    } = req.body ?? {};

    const cleanProgramId = programId ? Number(programId) : null;
    let resolvedDegreeId = degreeId ? Number(degreeId) : null;

    if (cleanProgramId) {
      const prog = db
        .prepare("SELECT id, degree_id FROM programs WHERE id = ? AND status = 'published'")
        .get(cleanProgramId) as { id: number; degree_id: number } | undefined;
      if (!prog) {
        res.status(400).json({ error: 'invalid_program' });
        return;
      }
      // Do not allow conflicting degree when reference program already defines degree
      resolvedDegreeId = prog.degree_id;
    } else if (!majorCustom || String(majorCustom).trim().length < 2) {
      res.status(400).json({ error: 'program_or_custom_major_required' });
      return;
    }

    const nowIso = new Date().toISOString();
    const profileId = runInTransaction(db, () => {
      const existing = getCurrentAcademicProfile(db, userId);
      if (existing && !switchContext) {
        db.prepare(
          `UPDATE academic_profiles
           SET program_id = ?, degree_id = ?, university_custom = ?, college_custom = ?, major_custom = ?,
               admission_year = ?, current_level = ?, current_term = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`
        ).run(
          cleanProgramId,
          resolvedDegreeId,
          cleanProgramId ? null : (universityCustom ? String(universityCustom).trim() : null),
          cleanProgramId ? null : (collegeCustom ? String(collegeCustom).trim() : null),
          cleanProgramId ? null : (majorCustom ? String(majorCustom).trim() : null),
          admissionYear ? Number(admissionYear) : null,
          currentLevel ? Number(currentLevel) : null,
          currentTerm ? Number(currentTerm) : null,
          nowIso,
          existing.id,
          userId
        );
        db.prepare('UPDATE user_preferences SET onboarding_skipped = 0, updated_at = ? WHERE user_id = ?').run(nowIso, userId);
        return existing.id;
      }

      // Archive previous contexts without carrying over credits/GPA to avoid cross-major mixing
      db.prepare("UPDATE academic_profiles SET status = 'archived', updated_at = ? WHERE user_id = ? AND status = 'current'").run(
        nowIso,
        userId
      );

      const ins = db
        .prepare(
          `INSERT INTO academic_profiles
           (user_id, program_id, degree_id, university_custom, college_custom, major_custom, admission_year, current_level, current_term, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'current', ?, ?)`
        )
        .run(
          userId,
          cleanProgramId,
          resolvedDegreeId,
          cleanProgramId ? null : (universityCustom ? String(universityCustom).trim() : null),
          cleanProgramId ? null : (collegeCustom ? String(collegeCustom).trim() : null),
          cleanProgramId ? null : (majorCustom ? String(majorCustom).trim() : null),
          admissionYear ? Number(admissionYear) : null,
          currentLevel ? Number(currentLevel) : null,
          currentTerm ? Number(currentTerm) : null,
          nowIso,
          nowIso
        );
      db.prepare('UPDATE user_preferences SET onboarding_skipped = 0, updated_at = ? WHERE user_id = ?').run(nowIso, userId);
      return Number(ins.lastInsertRowid);
    });

    res.status(201).json({ profile: getCurrentAcademicProfile(db, userId), profileId });
  });

  // M04 Academic Plan
  router.get('/plans', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const profile = getCurrentAcademicProfile(db, authReq.authUser!.id);

    if (!profile) {
      res.json({ profile: null, referencePlan: null, referenceCourses: [], personalPlan: null, terms: [], courses: [], libraryCourses: [] });
      return;
    }

    // Match reference plan by program & effective_year <= admission_year (or latest published)
    let referencePlan: Record<string, unknown> | null = null;
    let referenceCourses: unknown[] = [];
    if (profile.programId) {
      const targetYear = profile.admissionYear ?? 2026;
      referencePlan =
        (db
          .prepare(
            `SELECT * FROM reference_plans
             WHERE program_id = ? AND status = 'published' AND effective_year <= ?
             ORDER BY effective_year DESC, id DESC LIMIT 1`
          )
          .get(profile.programId, targetYear) as Record<string, unknown> | undefined) ??
        (db
          .prepare(
            `SELECT * FROM reference_plans
             WHERE program_id = ? AND status = 'published'
             ORDER BY effective_year DESC, id DESC LIMIT 1`
          )
          .get(profile.programId) as Record<string, unknown> | undefined) ??
        null;

      if (referencePlan) {
        referenceCourses = db
          .prepare(
            `SELECT rpc.id, rpc.course_id, rpc.year_number, rpc.term_number, rpc.credits, rpc.sort_order,
                    c.code, c.title_ar, c.title_en
             FROM reference_plan_courses rpc
             JOIN courses c ON c.id = rpc.course_id
             WHERE rpc.reference_plan_id = ?
             ORDER BY rpc.year_number, rpc.term_number, rpc.sort_order`
          )
          .all(referencePlan.id as number);
      }
    }

    const personalPlan = db
      .prepare('SELECT * FROM personal_plans WHERE academic_profile_id = ?')
      .get(profile.id) as { id: number; title: string; reference_plan_id: number | null } | undefined;

    const terms = personalPlan
      ? db
          .prepare('SELECT * FROM personal_plan_terms WHERE personal_plan_id = ? ORDER BY year_number, term_number, sort_order')
          .all(personalPlan.id)
      : [];

    const courses = personalPlan
      ? db
          .prepare(
            `SELECT pc.*, c.code AS library_code, c.title_ar AS library_title_ar, c.title_en AS library_title_en
             FROM personal_courses pc
             JOIN personal_plan_terms ppt ON ppt.id = pc.personal_plan_term_id
             LEFT JOIN courses c ON c.id = pc.course_id
             WHERE ppt.personal_plan_id = ?
             ORDER BY ppt.year_number, ppt.term_number, pc.sort_order, pc.id`
          )
          .all(personalPlan.id)
      : [];

    const libraryCourses = db
      .prepare("SELECT id, code, title_ar, title_en FROM courses WHERE status = 'published' ORDER BY title_ar")
      .all();

    res.json({ profile, referencePlan, referenceCourses, personalPlan: personalPlan ?? null, terms, courses, libraryCourses });
  });

  router.post('/plans/clone-reference', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const profile = getCurrentAcademicProfile(db, authReq.authUser!.id);
    if (!profile) {
      res.status(400).json({ error: 'academic_profile_required' });
      return;
    }

    const { referencePlanId, manualTitle } = req.body ?? {};
    const refPlanIdNum = referencePlanId ? Number(referencePlanId) : null;
    if (refPlanIdNum !== null) {
      const refExists = db
        .prepare("SELECT id FROM reference_plans WHERE id = ? AND status = 'published'")
        .get(refPlanIdNum);
      if (!refExists) {
        res.status(404).json({ error: 'reference_plan_not_found' });
        return;
      }
    }
    const nowIso = new Date().toISOString();

    const planId = runInTransaction(db, () => {
      const existing = db
        .prepare('SELECT id FROM personal_plans WHERE academic_profile_id = ?')
        .get(profile.id) as { id: number } | undefined;

      if (existing) {
        db.prepare('DELETE FROM personal_plan_terms WHERE personal_plan_id = ?').run(existing.id);
        db.prepare('UPDATE personal_plans SET reference_plan_id = ?, title = ?, updated_at = ? WHERE id = ?').run(
          referencePlanId ? Number(referencePlanId) : null,
          String(manualTitle ?? 'خطتي الدراسية الشخصية').trim(),
          nowIso,
          existing.id
        );
      } else {
        db.prepare(
          'INSERT INTO personal_plans (academic_profile_id, reference_plan_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
        ).run(
          profile.id,
          referencePlanId ? Number(referencePlanId) : null,
          String(manualTitle ?? 'خطتي الدراسية الشخصية').trim(),
          nowIso,
          nowIso
        );
      }

      const plan = db
        .prepare('SELECT id FROM personal_plans WHERE academic_profile_id = ?')
        .get(profile.id) as { id: number };

      if (referencePlanId) {
        const refCourses = db
          .prepare(
            `SELECT rpc.course_id, rpc.year_number, rpc.term_number, rpc.credits, rpc.sort_order, c.title_ar, c.title_en
             FROM reference_plan_courses rpc
             JOIN courses c ON c.id = rpc.course_id
             WHERE rpc.reference_plan_id = ?`
          )
          .all(Number(referencePlanId)) as Array<{
          course_id: number;
          year_number: number;
          term_number: number;
          credits: number;
          sort_order: number;
          title_ar: string;
          title_en: string;
        }>;

        const termCache = new Map<string, number>();
        for (const rc of refCourses) {
          const key = `${rc.year_number}-${rc.term_number}`;
          let termId = termCache.get(key);
          if (!termId) {
            const tr = db
              .prepare(
                'INSERT INTO personal_plan_terms (personal_plan_id, year_number, term_number, title, sort_order) VALUES (?, ?, ?, ?, ?)'
              )
              .run(plan.id, rc.year_number, rc.term_number, `السنة ${rc.year_number} · الفصل ${rc.term_number}`, rc.year_number * 10 + rc.term_number);
            termId = Number(tr.lastInsertRowid);
            termCache.set(key, termId);
          }
          db.prepare(
            `INSERT INTO personal_courses (personal_plan_term_id, course_id, course_name, credits, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).run(termId, rc.course_id, rc.title_ar, rc.credits, rc.sort_order, nowIso, nowIso);
        }
      } else {
        // Manual empty plan starts with Term 1
        db.prepare(
          "INSERT INTO personal_plan_terms (personal_plan_id, year_number, term_number, title, sort_order) VALUES (?, 1, 1, 'السنة 1 · الفصل 1', 11)"
        ).run(plan.id);
      }
      return plan.id;
    });

    res.status(201).json({ personalPlanId: planId });
  });

  router.post('/plans/terms', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const profile = getCurrentAcademicProfile(db, authReq.authUser!.id);
    if (!profile) {
      res.status(400).json({ error: 'academic_profile_required' });
      return;
    }
    const { yearNumber, termNumber, title } = req.body ?? {};
    const yNum = Number(yearNumber);
    const tNum = Number(termNumber);
    if (!Number.isInteger(yNum) || yNum < 1 || yNum > 10 || !Number.isInteger(tNum) || tNum < 1 || tNum > 4) {
      res.status(400).json({ error: 'invalid_term_numbers' });
      return;
    }

    const nowIso = new Date().toISOString();
    let plan = db.prepare('SELECT id FROM personal_plans WHERE academic_profile_id = ?').get(profile.id) as
      | { id: number }
      | undefined;
    if (!plan) {
      const pRes = db
        .prepare("INSERT INTO personal_plans (academic_profile_id, reference_plan_id, title, created_at, updated_at) VALUES (?, NULL, 'خطتي الدراسية', ?, ?)")
        .run(profile.id, nowIso, nowIso);
      plan = { id: Number(pRes.lastInsertRowid) };
    }

    const dup = db
      .prepare('SELECT id FROM personal_plan_terms WHERE personal_plan_id = ? AND year_number = ? AND term_number = ?')
      .get(plan.id, yNum, tNum);
    if (dup) {
      res.status(409).json({ error: 'term_already_exists' });
      return;
    }

    const tr = db
      .prepare('INSERT INTO personal_plan_terms (personal_plan_id, year_number, term_number, title, sort_order) VALUES (?, ?, ?, ?, ?)')
      .run(plan.id, yNum, tNum, title ? String(title).trim() : `السنة ${yNum} · الفصل ${tNum}`, yNum * 10 + tNum);
    res.status(201).json({ id: Number(tr.lastInsertRowid) });
  });

  router.post('/plans/courses', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const { termId, courseName, credits, courseId } = req.body ?? {};
    const termRow = db
      .prepare(
        `SELECT ppt.id FROM personal_plan_terms ppt
         JOIN personal_plans pp ON pp.id = ppt.personal_plan_id
         JOIN academic_profiles ap ON ap.id = pp.academic_profile_id
         WHERE ppt.id = ? AND ap.user_id = ?`
      )
      .get(Number(termId), authReq.authUser!.id);
    if (!termRow) {
      res.status(403).json({ error: 'term_not_found_or_forbidden' });
      return;
    }

    const cleanName = String(courseName ?? '').trim().slice(0, 200);
    const numCredits = Number(credits);
    if (!cleanName || !Number.isFinite(numCredits) || numCredits < 0 || numCredits > 30) {
      res.status(400).json({ error: 'invalid_course_input' });
      return;
    }

    let resolvedCourseId: number | null = null;
    if (courseId !== null && courseId !== undefined && courseId !== '') {
      const cIdNum = Number(courseId);
      const validCourse = Number.isInteger(cIdNum) && cIdNum > 0
        ? db.prepare("SELECT id FROM courses WHERE id = ? AND status = 'published'").get(cIdNum)
        : undefined;
      if (!validCourse) {
        res.status(400).json({ error: 'invalid_course' });
        return;
      }
      resolvedCourseId = cIdNum;
    }

    const nowIso = new Date().toISOString();
    const ins = db
      .prepare(
        `INSERT INTO personal_courses (personal_plan_term_id, course_id, course_name, credits, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`
      )
      .run(Number(termId), resolvedCourseId, cleanName, numCredits, nowIso, nowIso);
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  router.patch('/plans/courses/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const courseRow = db
      .prepare(
        `SELECT pc.id FROM personal_courses pc
         JOIN personal_plan_terms ppt ON ppt.id = pc.personal_plan_term_id
         JOIN personal_plans pp ON pp.id = ppt.personal_plan_id
         JOIN academic_profiles ap ON ap.id = pp.academic_profile_id
         WHERE pc.id = ? AND ap.user_id = ?`
      )
      .get(Number(req.params.id), authReq.authUser!.id);
    if (!courseRow) {
      res.status(403).json({ error: 'course_not_found_or_forbidden' });
      return;
    }

    const { termId, courseName, credits, courseId } = req.body ?? {};
    if (termId !== undefined) {
      const targetTerm = db
        .prepare(
          `SELECT ppt.id FROM personal_plan_terms ppt
           JOIN personal_plans pp ON pp.id = ppt.personal_plan_id
           JOIN academic_profiles ap ON ap.id = pp.academic_profile_id
           WHERE ppt.id = ? AND ap.user_id = ?`
        )
        .get(Number(termId), authReq.authUser!.id);
      if (!targetTerm) {
        res.status(403).json({ error: 'target_term_forbidden' });
        return;
      }
      db.prepare('UPDATE personal_courses SET personal_plan_term_id = ?, updated_at = ? WHERE id = ?').run(
        Number(termId),
        new Date().toISOString(),
        Number(req.params.id)
      );
    }
    if (courseName !== undefined || credits !== undefined || courseId !== undefined) {
      const existing = db.prepare('SELECT course_name, credits, course_id FROM personal_courses WHERE id = ?').get(
        Number(req.params.id)
      ) as { course_name: string; credits: number; course_id: number | null };
      const newName = courseName !== undefined ? String(courseName).trim().slice(0, 200) : existing.course_name;
      const newCredits = credits !== undefined ? Number(credits) : existing.credits;
      if (!newName || !Number.isFinite(newCredits) || newCredits < 0 || newCredits > 30) {
        res.status(400).json({ error: 'invalid_course_input' });
        return;
      }
      let nextCourseId = existing.course_id;
      if (courseId !== undefined) {
        if (!courseId) {
          nextCourseId = null;
        } else {
          const cIdNum = Number(courseId);
          const validCourse = Number.isInteger(cIdNum) && cIdNum > 0
            ? db.prepare("SELECT id FROM courses WHERE id = ? AND status = 'published'").get(cIdNum)
            : undefined;
          if (!validCourse) {
            res.status(400).json({ error: 'invalid_course' });
            return;
          }
          nextCourseId = cIdNum;
        }
      }
      db.prepare('UPDATE personal_courses SET course_name = ?, credits = ?, course_id = ?, updated_at = ? WHERE id = ?').run(
        newName,
        newCredits,
        nextCourseId,
        new Date().toISOString(),
        Number(req.params.id)
      );
    }
    res.json({ ok: true });
  });

  router.delete('/plans/courses/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const courseRow = db
      .prepare(
        `SELECT pc.id FROM personal_courses pc
         JOIN personal_plan_terms ppt ON ppt.id = pc.personal_plan_term_id
         JOIN personal_plans pp ON pp.id = ppt.personal_plan_id
         JOIN academic_profiles ap ON ap.id = pp.academic_profile_id
         WHERE pc.id = ? AND ap.user_id = ?`
      )
      .get(Number(req.params.id), authReq.authUser!.id);
    if (!courseRow) {
      res.status(403).json({ error: 'course_not_found_or_forbidden' });
      return;
    }
    db.prepare('DELETE FROM personal_courses WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // M08 Academic Progress
  router.get('/progress', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const profile = getCurrentAcademicProfile(db, authReq.authUser!.id);
    if (!profile) {
      res.json({ profile: null, settings: null, terms: [], summary: null });
      return;
    }

    const settings = db
      .prepare('SELECT * FROM academic_progress_settings WHERE academic_profile_id = ?')
      .get(profile.id) as
      | {
          target_credits: number | null;
          initial_completed_credits: number | null;
          initial_gpa: number | null;
          initial_gpa_credits: number | null;
          grading_scale: GradingScale;
          baseline_year: number | null;
          baseline_term: string | null;
        }
      | undefined;

    const terms = db
      .prepare('SELECT * FROM academic_terms WHERE academic_profile_id = ? ORDER BY academic_year ASC, id ASC')
      .all(profile.id) as Array<{
      id: number;
      academic_year: number;
      term_code: string;
      tracking_state: 'open' | 'closed';
      registered_credits: number | null;
      completed_credits: number | null;
      semester_gpa: number | null;
      cumulative_gpa: number | null;
      gpa_credits: number | null;
      grading_scale: GradingScale;
    }>;

    const summary = calculateAcademicProgress({
      targetCredits: settings?.target_credits ?? null,
      baselineCompletedCredits: settings?.initial_completed_credits ?? 0,
      terms: terms.map((t) => ({
        academicYear: t.academic_year,
        termCode: t.term_code,
        trackingState: t.tracking_state,
        registeredCredits: t.registered_credits,
        completedCredits: t.completed_credits,
      })),
    });

    res.json({ profile, settings: settings ?? null, terms, summary });
  });

  router.put('/progress/settings', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const profile = getCurrentAcademicProfile(db, authReq.authUser!.id);
    if (!profile) {
      res.status(400).json({ error: 'academic_profile_required' });
      return;
    }

    const {
      targetCredits,
      initialCompletedCredits,
      initialGpa,
      initialGpaCredits,
      gradingScale,
      baselineYear,
      baselineTerm,
    } = req.body ?? {};

    const numTarget = targetCredits !== null && targetCredits !== '' && targetCredits !== undefined ? Number(targetCredits) : null;
    const numInitialComp =
      initialCompletedCredits !== null && initialCompletedCredits !== '' && initialCompletedCredits !== undefined
        ? Number(initialCompletedCredits)
        : null;
    const numInitGpa = initialGpa !== null && initialGpa !== '' && initialGpa !== undefined ? Number(initialGpa) : null;
    const numInitGpaCreds =
      initialGpaCredits !== null && initialGpaCredits !== '' && initialGpaCredits !== undefined ? Number(initialGpaCredits) : null;
    const scale: GradingScale = gradingScale === 'gpa4' ? 'gpa4' : 'percentage';

    if ((numTarget !== null && numTarget <= 0) || (numInitialComp !== null && numInitialComp < 0)) {
      res.status(400).json({ error: 'invalid_credits_value' });
      return;
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO academic_progress_settings
       (academic_profile_id, target_credits, initial_completed_credits, initial_gpa, initial_gpa_credits, grading_scale, baseline_year, baseline_term, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (academic_profile_id) DO UPDATE SET
         target_credits = excluded.target_credits,
         initial_completed_credits = excluded.initial_completed_credits,
         initial_gpa = excluded.initial_gpa,
         initial_gpa_credits = excluded.initial_gpa_credits,
         grading_scale = excluded.grading_scale,
         baseline_year = excluded.baseline_year,
         baseline_term = excluded.baseline_term,
         updated_at = excluded.updated_at`
    ).run(
      profile.id,
      numTarget,
      numInitialComp,
      numInitGpa,
      numInitGpaCreds,
      scale,
      baselineYear ? Number(baselineYear) : null,
      baselineTerm ? String(baselineTerm).trim() : null,
      nowIso
    );

    res.json({ ok: true });
  });

  router.post('/progress/terms', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const profile = getCurrentAcademicProfile(db, authReq.authUser!.id);
    if (!profile) {
      res.status(400).json({ error: 'academic_profile_required' });
      return;
    }

    const {
      academicYear,
      termCode,
      trackingState,
      registeredCredits,
      completedCredits,
      semesterGpa,
      cumulativeGpa,
      gpaCredits,
      gradingScale,
    } = req.body ?? {};

    const y = Number(academicYear);
    const tc = String(termCode ?? '').trim();
    const state = trackingState === 'closed' ? 'closed' : 'open';
    const reg = registeredCredits !== null && registeredCredits !== '' && registeredCredits !== undefined ? Number(registeredCredits) : null;
    const comp = completedCredits !== null && completedCredits !== '' && completedCredits !== undefined ? Number(completedCredits) : null;

    if (!Number.isInteger(y) || y < 2000 || y > 2100 || !tc) {
      res.status(400).json({ error: 'invalid_term_identifier' });
      return;
    }
    if ((reg !== null && reg < 0) || (comp !== null && comp < 0)) {
      res.status(400).json({ error: 'negative_credits_forbidden' });
      return;
    }
    if (reg !== null && comp !== null && comp > reg) {
      res.status(400).json({ error: 'completed_exceeds_registered' });
      return;
    }

    const dup = db
      .prepare('SELECT id FROM academic_terms WHERE academic_profile_id = ? AND academic_year = ? AND term_code = ?')
      .get(profile.id, y, tc);
    if (dup) {
      res.status(409).json({ error: 'duplicate_academic_term' });
      return;
    }

    const nowIso = new Date().toISOString();
    const ins = db
      .prepare(
        `INSERT INTO academic_terms
         (academic_profile_id, academic_year, term_code, tracking_state, registered_credits, completed_credits, semester_gpa, cumulative_gpa, gpa_credits, grading_scale, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        profile.id,
        y,
        tc,
        state,
        reg,
        comp,
        semesterGpa !== null && semesterGpa !== '' && semesterGpa !== undefined ? Number(semesterGpa) : null,
        cumulativeGpa !== null && cumulativeGpa !== '' && cumulativeGpa !== undefined ? Number(cumulativeGpa) : null,
        gpaCredits !== null && gpaCredits !== '' && gpaCredits !== undefined ? Number(gpaCredits) : null,
        gradingScale === 'gpa4' ? 'gpa4' : 'percentage',
        nowIso,
        nowIso
      );

    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  router.patch('/progress/terms/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const termRow = db
      .prepare(
        `SELECT at.* FROM academic_terms at
         JOIN academic_profiles ap ON ap.id = at.academic_profile_id
         WHERE at.id = ? AND ap.user_id = ?`
      )
      .get(Number(req.params.id), authReq.authUser!.id) as
      | {
          id: number;
          tracking_state: 'open' | 'closed';
          registered_credits: number | null;
          completed_credits: number | null;
          semester_gpa: number | null;
          cumulative_gpa: number | null;
          gpa_credits: number | null;
        }
      | undefined;

    if (!termRow) {
      res.status(403).json({ error: 'term_not_found_or_forbidden' });
      return;
    }

    const body = req.body ?? {};
    const state = body.trackingState === 'closed' ? 'closed' : body.trackingState === 'open' ? 'open' : termRow.tracking_state;
    const reg =
      body.registeredCredits !== undefined
        ? body.registeredCredits === null || body.registeredCredits === ''
          ? null
          : Number(body.registeredCredits)
        : termRow.registered_credits;
    const comp =
      body.completedCredits !== undefined
        ? body.completedCredits === null || body.completedCredits === ''
          ? null
          : Number(body.completedCredits)
        : termRow.completed_credits;

    if ((reg !== null && reg < 0) || (comp !== null && comp < 0)) {
      res.status(400).json({ error: 'negative_credits_forbidden' });
      return;
    }
    if (reg !== null && comp !== null && comp > reg) {
      res.status(400).json({ error: 'completed_exceeds_registered' });
      return;
    }

    db.prepare(
      `UPDATE academic_terms
       SET tracking_state = ?, registered_credits = ?, completed_credits = ?,
           semester_gpa = ?, cumulative_gpa = ?, gpa_credits = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      state,
      reg,
      comp,
      body.semesterGpa !== undefined ? (body.semesterGpa === null || body.semesterGpa === '' ? null : Number(body.semesterGpa)) : termRow.semester_gpa,
      body.cumulativeGpa !== undefined ? (body.cumulativeGpa === null || body.cumulativeGpa === '' ? null : Number(body.cumulativeGpa)) : termRow.cumulative_gpa,
      body.gpaCredits !== undefined ? (body.gpaCredits === null || body.gpaCredits === '' ? null : Number(body.gpaCredits)) : termRow.gpa_credits,
      new Date().toISOString(),
      termRow.id
    );

    res.json({ ok: true });
  });

  router.delete('/progress/terms/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const termRow = db
      .prepare(
        `SELECT at.id FROM academic_terms at
         JOIN academic_profiles ap ON ap.id = at.academic_profile_id
         WHERE at.id = ? AND ap.user_id = ?`
      )
      .get(Number(req.params.id), authReq.authUser!.id);
    if (!termRow) {
      res.status(403).json({ error: 'term_not_found_or_forbidden' });
      return;
    }
    db.prepare('DELETE FROM academic_terms WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // M07 GPA Calculator
  router.get('/gpa/history', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const rows = db
      .prepare('SELECT * FROM gpa_calculations WHERE user_id = ? ORDER BY id DESC LIMIT 20')
      .all(authReq.authUser!.id) as Array<{ id: number }>;

    const itemsStmt = db.prepare('SELECT * FROM gpa_calculation_items WHERE calculation_id = ? ORDER BY id ASC');
    const history = rows.map((r) => ({
      ...r,
      items: itemsStmt.all(r.id),
    }));
    res.json({ history });
  });

  router.post('/gpa/calculate', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const userId = authReq.authUser!.id;
    const {
      scale,
      previousGpa,
      previousCredits,
      expectedSemesterCredits,
      courses,
      saveToHistory,
      label,
      applyToTermId,
    } = req.body ?? {};

    const cleanScale: GradingScale = scale === 'gpa4' ? 'gpa4' : 'percentage';
    const parsedCourses: GpaCourseInput[] = Array.isArray(courses)
      ? courses.map((c: Record<string, unknown>) => ({
          courseName: String(c.courseName ?? '').trim() || 'مقرر',
          credits: c.credits === null || c.credits === '' || c.credits === undefined ? null : Number(c.credits),
          grade: c.grade === null || c.grade === '' || c.grade === undefined ? null : Number(c.grade),
        }))
      : [];

    const result = calculateGpa({
      scale: cleanScale,
      previousGpa: previousGpa === null || previousGpa === '' || previousGpa === undefined ? null : Number(previousGpa),
      previousCredits: previousCredits === null || previousCredits === '' || previousCredits === undefined ? null : Number(previousCredits),
      expectedSemesterCredits:
        expectedSemesterCredits === null || expectedSemesterCredits === '' || expectedSemesterCredits === undefined
          ? null
          : Number(expectedSemesterCredits),
      courses: parsedCourses,
    });

    if (!result.valid) {
      res.status(400).json({ error: result.errors[0], errors: result.errors, result });
      return;
    }

    const profile = getCurrentAcademicProfile(db, userId);
    let savedId: number | null = null;

    if (saveToHistory) {
      const nowIso = new Date().toISOString();
      savedId = runInTransaction(db, () => {
        const ins = db
          .prepare(
            `INSERT INTO gpa_calculations
             (user_id, academic_profile_id, grading_scale, previous_gpa, previous_credits, expected_credits, semester_result, cumulative_result, is_estimated, label, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            userId,
            profile?.id ?? null,
            cleanScale,
            previousGpa === null || previousGpa === '' || previousGpa === undefined ? null : Number(previousGpa),
            previousCredits === null || previousCredits === '' || previousCredits === undefined ? null : Number(previousCredits),
            expectedSemesterCredits === null || expectedSemesterCredits === '' || expectedSemesterCredits === undefined
              ? null
              : Number(expectedSemesterCredits),
            result.semesterGpa!,
            result.cumulativeGpa!,
            result.isEstimated ? 1 : 0,
            label ? String(label).trim() : null,
            nowIso
          );
        const calcId = Number(ins.lastInsertRowid);
        const itemStmt = db.prepare(
          'INSERT INTO gpa_calculation_items (calculation_id, course_name, credits, grade) VALUES (?, ?, ?, ?)'
        );
        for (const c of parsedCourses) {
          itemStmt.run(calcId, c.courseName, c.credits ?? 0, c.grade);
        }
        return calcId;
      });
    }

    // Explicit opt-in transfer to a personal academic term record
    if (applyToTermId) {
      const termRow = db
        .prepare(
          `SELECT at.id FROM academic_terms at
           JOIN academic_profiles ap ON ap.id = at.academic_profile_id
           WHERE at.id = ? AND ap.user_id = ?`
        )
        .get(Number(applyToTermId), userId);
      if (!termRow) {
        res.status(403).json({ error: 'term_not_found_or_forbidden' });
        return;
      }
      db.prepare(
        `UPDATE academic_terms
         SET semester_gpa = ?, cumulative_gpa = ?, gpa_credits = ?, grading_scale = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        result.semesterGpa,
        result.cumulativeGpa,
        result.includedCredits,
        cleanScale,
        new Date().toISOString(),
        Number(applyToTermId)
      );
    }

    res.json({ result, savedId });
  });

  return router;
}
