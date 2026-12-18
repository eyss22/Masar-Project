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

  // Directory catalog (verified & published items only; safe for onboarding)
  router.get('/directory/catalog', requireAuth, (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const countries = db.prepare("SELECT id, code, name_ar, name_en FROM countries WHERE status = 'published'").all();
    const universities = db
      .prepare(
        `SELECT id, country_id, name_ar, name_en, region, city, governorate_ar, governorate_en
         FROM universities
         WHERE status = 'published' AND COALESCE(is_active, 1) = 1 AND COALESCE(verification_status, 'verified') = 'verified'`
      )
      .all();
    const colleges = db
      .prepare(
        `SELECT c.id, c.university_id, c.name_ar, c.name_en
         FROM colleges c
         JOIN universities u ON u.id = c.university_id
         LEFT JOIN faculties f ON f.legacy_college_id = c.id
         WHERE c.status = 'published'
           AND u.status = 'published' AND COALESCE(u.is_active, 1) = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'
           AND (f.id IS NULL OR (f.is_active = 1 AND f.status = 'published' AND COALESCE(f.verification_status, 'verified') = 'verified'))`
      )
      .all();
    const degrees = db.prepare('SELECT id, code, name_ar, name_en FROM academic_degrees ORDER BY id').all();
    const programs = db
      .prepare(
        `SELECT p.id, p.college_id, p.degree_id, p.name_ar, p.name_en
         FROM programs p
         JOIN colleges c ON c.id = p.college_id
         JOIN universities u ON u.id = c.university_id
         LEFT JOIN academic_programs ap ON ap.legacy_program_id = p.id
         WHERE p.status = 'published'
           AND u.status = 'published' AND COALESCE(u.is_active, 1) = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'
           AND (ap.id IS NULL OR (ap.is_active = 1 AND ap.status = 'published' AND COALESCE(ap.verification_status, 'verified') = 'verified'))`
      )
      .all();
    res.json({ countries, universities, colleges, degrees, programs });
  });

  // Save / Resume / Switch Academic Context (M02)
  router.get('/onboarding/profiles', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const profiles = authReq.db
      .prepare(
        `SELECT ap.*, d.code AS degree_code, d.name_ar AS degree_name_ar, d.name_en AS degree_name_en,
                p.name_ar AS program_name_ar, p.name_en AS program_name_en,
                m.name_ar AS major_name_ar, m.name_en AS major_name_en,
                dept.name_ar AS department_name_ar, dept.name_en AS department_name_en,
                f.name_ar AS faculty_name_ar, f.name_en AS faculty_name_en,
                c.name_ar AS college_name_ar, c.name_en AS college_name_en,
                COALESCE(u_direct.name_ar, u.name_ar) AS university_name_ar,
                COALESCE(u_direct.name_en, u.name_en) AS university_name_en
         FROM academic_profiles ap
         LEFT JOIN academic_degrees d ON d.id = ap.degree_id
         LEFT JOIN programs p ON p.id = ap.program_id
         LEFT JOIN colleges c ON c.id = p.college_id
         LEFT JOIN universities u ON u.id = c.university_id
         LEFT JOIN majors m ON m.id = ap.major_id
         LEFT JOIN departments dept ON dept.id = ap.department_id
         LEFT JOIN faculties f ON f.id = ap.faculty_id
         LEFT JOIN universities u_direct ON u_direct.id = ap.university_id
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
      academicProgramId,
      universityId,
      facultyId,
      departmentId,
      majorId,
      degreeId,
      universityCustom,
      collegeCustom,
      majorCustom,
      admissionYear,
      currentLevel,
      currentTerm,
      switchContext,
    } = req.body ?? {};

    let cleanProgramId = programId ? Number(programId) : null;
    let resolvedAcademicProgramId = academicProgramId ? Number(academicProgramId) : null;
    let resolvedUniversityId = universityId ? Number(universityId) : null;
    let resolvedFacultyId = facultyId ? Number(facultyId) : null;
    let resolvedDepartmentId = departmentId ? Number(departmentId) : null;
    let resolvedMajorId = majorId ? Number(majorId) : null;
    let resolvedDegreeId = degreeId ? Number(degreeId) : null;

    const usesV1Hierarchy = Boolean(
      resolvedAcademicProgramId || resolvedMajorId || resolvedDepartmentId || resolvedFacultyId || resolvedUniversityId
    );

    if (usesV1Hierarchy && !majorCustom) {
      // Strict relational & verification guard for Palestinian Academic Hierarchy
      if (resolvedAcademicProgramId) {
        const acadProg = db
          .prepare(
            `SELECT ap.id, ap.university_id, ap.major_id, ap.academic_degree_id, ap.legacy_program_id, ap.is_active, ap.status,
                    m.department_id, dept.faculty_id, f.university_id AS faculty_uni_id
             FROM academic_programs ap
             JOIN majors m ON m.id = ap.major_id
             JOIN departments dept ON dept.id = m.department_id
             JOIN faculties f ON f.id = dept.faculty_id
             JOIN universities u ON u.id = ap.university_id
             WHERE ap.id = ?
               AND ap.status = 'published' AND ap.is_active = 1 AND COALESCE(ap.verification_status, 'verified') = 'verified'
               AND m.status = 'published' AND m.is_active = 1 AND COALESCE(m.verification_status, 'verified') = 'verified'
               AND dept.status = 'published' AND dept.is_active = 1 AND COALESCE(dept.verification_status, 'verified') = 'verified'
               AND f.status = 'published' AND f.is_active = 1 AND COALESCE(f.verification_status, 'verified') = 'verified'
               AND u.status = 'published' AND u.is_active = 1 AND COALESCE(u.verification_status, 'verified') = 'verified'`
          )
          .get(resolvedAcademicProgramId) as
          | {
              id: number;
              university_id: number;
              major_id: number;
              academic_degree_id: number;
              legacy_program_id: number | null;
              department_id: number;
              faculty_id: number;
              faculty_uni_id: number;
            }
          | undefined;

        if (!acadProg) {
          res.status(400).json({ error: 'invalid_program' });
          return;
        }
        if (
          (resolvedUniversityId && resolvedUniversityId !== acadProg.university_id) ||
          (resolvedFacultyId && resolvedFacultyId !== acadProg.faculty_id) ||
          (resolvedDepartmentId && resolvedDepartmentId !== acadProg.department_id) ||
          (resolvedMajorId && resolvedMajorId !== acadProg.major_id) ||
          (resolvedDegreeId && resolvedDegreeId !== acadProg.academic_degree_id)
        ) {
          res.status(422).json({ error: 'academic_hierarchy_mismatch' });
          return;
        }
        resolvedUniversityId = acadProg.university_id;
        resolvedFacultyId = acadProg.faculty_id;
        resolvedDepartmentId = acadProg.department_id;
        resolvedMajorId = acadProg.major_id;
        resolvedDegreeId = acadProg.academic_degree_id;
        if (!cleanProgramId && acadProg.legacy_program_id) {
          cleanProgramId = acadProg.legacy_program_id;
        }
      } else {
        if (!resolvedUniversityId || !resolvedFacultyId || !resolvedMajorId) {
          res.status(400).json({ error: 'program_or_custom_major_required' });
          return;
        }
        const uniRow = db
          .prepare("SELECT id FROM universities WHERE id = ? AND status = 'published' AND is_active = 1 AND COALESCE(verification_status, 'verified') = 'verified'")
          .get(resolvedUniversityId);
        if (!uniRow) {
          res.status(400).json({ error: 'invalid_university' });
          return;
        }
        const facRow = db
          .prepare("SELECT id, university_id FROM faculties WHERE id = ? AND status = 'published' AND is_active = 1 AND COALESCE(verification_status, 'verified') = 'verified'")
          .get(resolvedFacultyId) as { id: number; university_id: number } | undefined;
        if (!facRow) {
          res.status(400).json({ error: 'invalid_faculty' });
          return;
        }
        if (facRow.university_id !== resolvedUniversityId) {
          res.status(422).json({ error: 'academic_hierarchy_mismatch' });
          return;
        }
        const majorRow = db
          .prepare("SELECT id, department_id FROM majors WHERE id = ? AND status = 'published' AND is_active = 1 AND COALESCE(verification_status, 'verified') = 'verified'")
          .get(resolvedMajorId) as { id: number; department_id: number } | undefined;
        if (!majorRow) {
          res.status(400).json({ error: 'invalid_major' });
          return;
        }
        if (!resolvedDepartmentId) {
          resolvedDepartmentId = majorRow.department_id;
        } else if (majorRow.department_id !== resolvedDepartmentId) {
          res.status(422).json({ error: 'academic_hierarchy_mismatch' });
          return;
        }
        const deptRow = db
          .prepare("SELECT id, faculty_id FROM departments WHERE id = ? AND status = 'published' AND is_active = 1 AND COALESCE(verification_status, 'verified') = 'verified'")
          .get(resolvedDepartmentId) as { id: number; faculty_id: number } | undefined;
        if (!deptRow) {
          res.status(400).json({ error: 'invalid_department' });
          return;
        }
        if (deptRow.faculty_id !== resolvedFacultyId) {
          res.status(422).json({ error: 'academic_hierarchy_mismatch' });
          return;
        }

        const matchedAcadProg = (resolvedDegreeId
          ? db
              .prepare(
                `SELECT id, academic_degree_id, legacy_program_id
                 FROM academic_programs
                 WHERE university_id = ? AND major_id = ? AND academic_degree_id = ?
                   AND status = 'published' AND is_active = 1 AND COALESCE(verification_status, 'verified') = 'verified'
                 LIMIT 1`
              )
              .get(resolvedUniversityId, resolvedMajorId, resolvedDegreeId)
          : db
              .prepare(
                `SELECT id, academic_degree_id, legacy_program_id
                 FROM academic_programs
                 WHERE university_id = ? AND major_id = ?
                   AND status = 'published' AND is_active = 1 AND COALESCE(verification_status, 'verified') = 'verified'
                 ORDER BY id ASC LIMIT 1`
              )
              .get(resolvedUniversityId, resolvedMajorId)) as
          | { id: number; academic_degree_id: number; legacy_program_id: number | null }
          | undefined;

        if (!matchedAcadProg) {
          res.status(422).json({ error: 'academic_hierarchy_mismatch' });
          return;
        }
        resolvedAcademicProgramId = matchedAcadProg.id;
        resolvedDegreeId = matchedAcadProg.academic_degree_id;
        if (!cleanProgramId && matchedAcadProg.legacy_program_id) {
          cleanProgramId = matchedAcadProg.legacy_program_id;
        }
      }
    } else if (cleanProgramId) {
      const prog = db
        .prepare(
          `SELECT p.id, p.degree_id, c.university_id
           FROM programs p
           JOIN colleges c ON c.id = p.college_id
           WHERE p.id = ? AND p.status = 'published'`
        )
        .get(cleanProgramId) as { id: number; degree_id: number; university_id: number } | undefined;
      if (!prog) {
        res.status(400).json({ error: 'invalid_program' });
        return;
      }
      // Do not allow conflicting degree when reference program already defines degree
      resolvedDegreeId = prog.degree_id;
      resolvedUniversityId = prog.university_id;
      const linkedV1 = db
        .prepare(
          `SELECT ap.id AS academic_program_id, ap.major_id, m.department_id, dept.faculty_id
           FROM academic_programs ap
           JOIN majors m ON m.id = ap.major_id
           JOIN departments dept ON dept.id = m.department_id
           WHERE ap.legacy_program_id = ?
           LIMIT 1`
        )
        .get(cleanProgramId) as
        | { academic_program_id: number; major_id: number; department_id: number; faculty_id: number }
        | undefined;
      if (linkedV1) {
        resolvedAcademicProgramId = linkedV1.academic_program_id;
        resolvedMajorId = linkedV1.major_id;
        resolvedDepartmentId = linkedV1.department_id;
        resolvedFacultyId = linkedV1.faculty_id;
      }
    } else if (!majorCustom || String(majorCustom).trim().length < 2) {
      res.status(400).json({ error: 'program_or_custom_major_required' });
      return;
    }

    const isCatalogMode = Boolean(cleanProgramId || resolvedAcademicProgramId);
    const nowIso = new Date().toISOString();
    const profileId = runInTransaction(db, () => {
      const existing = getCurrentAcademicProfile(db, userId);
      if (existing && !switchContext) {
        db.prepare(
          `UPDATE academic_profiles
           SET program_id = ?, university_id = ?, faculty_id = ?, department_id = ?, major_id = ?, academic_program_id = ?,
               degree_id = ?, university_custom = ?, college_custom = ?, major_custom = ?,
               admission_year = ?, current_level = ?, current_term = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`
        ).run(
          cleanProgramId,
          isCatalogMode ? resolvedUniversityId : null,
          isCatalogMode ? resolvedFacultyId : null,
          isCatalogMode ? resolvedDepartmentId : null,
          isCatalogMode ? resolvedMajorId : null,
          isCatalogMode ? resolvedAcademicProgramId : null,
          resolvedDegreeId,
          isCatalogMode ? null : (universityCustom ? String(universityCustom).trim() : null),
          isCatalogMode ? null : (collegeCustom ? String(collegeCustom).trim() : null),
          isCatalogMode ? null : (majorCustom ? String(majorCustom).trim() : null),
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
           (user_id, program_id, university_id, faculty_id, department_id, major_id, academic_program_id, degree_id, university_custom, college_custom, major_custom, admission_year, current_level, current_term, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'current', ?, ?)`
        )
        .run(
          userId,
          cleanProgramId,
          isCatalogMode ? resolvedUniversityId : null,
          isCatalogMode ? resolvedFacultyId : null,
          isCatalogMode ? resolvedDepartmentId : null,
          isCatalogMode ? resolvedMajorId : null,
          isCatalogMode ? resolvedAcademicProgramId : null,
          resolvedDegreeId,
          isCatalogMode ? null : (universityCustom ? String(universityCustom).trim() : null),
          isCatalogMode ? null : (collegeCustom ? String(collegeCustom).trim() : null),
          isCatalogMode ? null : (majorCustom ? String(majorCustom).trim() : null),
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
      .run(plan.id, yNum, tNum, title ? String(title).trim().slice(0, 120) : `السنة ${yNum} · الفصل ${tNum}`, yNum * 10 + tNum);
    res.status(201).json({ id: Number(tr.lastInsertRowid) });
  });

  router.patch('/plans/terms/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const termId = Number(req.params.id);
    if (!Number.isInteger(termId) || termId <= 0) {
      res.status(400).json({ error: 'invalid_term_id' });
      return;
    }

    const existing = db
      .prepare(
        `SELECT ppt.id, ppt.personal_plan_id, ppt.year_number, ppt.term_number, ppt.title
         FROM personal_plan_terms ppt
         JOIN personal_plans pp ON pp.id = ppt.personal_plan_id
         JOIN academic_profiles ap ON ap.id = pp.academic_profile_id
         WHERE ppt.id = ? AND ap.user_id = ?`
      )
      .get(termId, authReq.authUser!.id) as
      | { id: number; personal_plan_id: number; year_number: number; term_number: number; title: string | null }
      | undefined;

    if (!existing) {
      res.status(403).json({ error: 'term_not_found_or_forbidden' });
      return;
    }

    const { yearNumber, termNumber, title } = req.body ?? {};
    const yNum = yearNumber !== undefined ? Number(yearNumber) : existing.year_number;
    const tNum = termNumber !== undefined ? Number(termNumber) : existing.term_number;
    if (!Number.isInteger(yNum) || yNum < 1 || yNum > 10 || !Number.isInteger(tNum) || tNum < 1 || tNum > 4) {
      res.status(400).json({ error: 'invalid_term_numbers' });
      return;
    }

    if (yNum !== existing.year_number || tNum !== existing.term_number) {
      const dup = db
        .prepare('SELECT id FROM personal_plan_terms WHERE personal_plan_id = ? AND year_number = ? AND term_number = ? AND id != ?')
        .get(existing.personal_plan_id, yNum, tNum, termId);
      if (dup) {
        res.status(409).json({ error: 'term_already_exists' });
        return;
      }
    }

    const nextTitle =
      title !== undefined
        ? String(title ?? '').trim().slice(0, 120) || `السنة ${yNum} · الفصل ${tNum}`
        : existing.title;

    db.prepare(
      'UPDATE personal_plan_terms SET year_number = ?, term_number = ?, title = ?, sort_order = ? WHERE id = ?'
    ).run(yNum, tNum, nextTitle, yNum * 10 + tNum, termId);
    res.json({ ok: true });
  });

  router.delete('/plans/terms/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const termId = Number(req.params.id);
    if (!Number.isInteger(termId) || termId <= 0) {
      res.status(400).json({ error: 'invalid_term_id' });
      return;
    }
    const existing = db
      .prepare(
        `SELECT ppt.id
         FROM personal_plan_terms ppt
         JOIN personal_plans pp ON pp.id = ppt.personal_plan_id
         JOIN academic_profiles ap ON ap.id = pp.academic_profile_id
         WHERE ppt.id = ? AND ap.user_id = ?`
      )
      .get(termId, authReq.authUser!.id);
    if (!existing) {
      res.status(403).json({ error: 'term_not_found_or_forbidden' });
      return;
    }
    db.prepare('DELETE FROM personal_plan_terms WHERE id = ?').run(termId);
    res.json({ ok: true });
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

    const parseOptNum = (v: unknown) => (v !== null && v !== '' && v !== undefined ? Number(v) : null);
    const numTarget = parseOptNum(targetCredits);
    const numInitialComp = parseOptNum(initialCompletedCredits);
    const numInitGpa = parseOptNum(initialGpa);
    const numInitGpaCreds = parseOptNum(initialGpaCredits);
    const numBaseYear = parseOptNum(baselineYear);
    const scale: GradingScale = gradingScale === 'gpa4' ? 'gpa4' : 'percentage';
    const maxGpa = scale === 'gpa4' ? 4 : 100;

    if (
      (numTarget !== null && (!Number.isFinite(numTarget) || numTarget <= 0 || numTarget > 400)) ||
      (numInitialComp !== null && (!Number.isFinite(numInitialComp) || numInitialComp < 0 || numInitialComp > 400)) ||
      (numInitGpaCreds !== null && (!Number.isFinite(numInitGpaCreds) || numInitGpaCreds < 0 || numInitGpaCreds > 400))
    ) {
      res.status(400).json({ error: 'invalid_credits_value' });
      return;
    }
    if (numInitGpa !== null && (!Number.isFinite(numInitGpa) || numInitGpa < 0 || numInitGpa > maxGpa)) {
      res.status(400).json({ error: 'invalid_gpa_range' });
      return;
    }
    if (numBaseYear !== null && (!Number.isInteger(numBaseYear) || numBaseYear < 2000 || numBaseYear > 2100)) {
      res.status(400).json({ error: 'invalid_term_identifier' });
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
      numBaseYear,
      baselineTerm ? String(baselineTerm).trim().slice(0, 40) : null,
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
    const tc = String(termCode ?? '').trim().slice(0, 40);
    const state = trackingState === 'closed' ? 'closed' : 'open';
    const parseOptNum = (v: unknown) => (v !== null && v !== '' && v !== undefined ? Number(v) : null);
    const reg = parseOptNum(registeredCredits);
    const comp = parseOptNum(completedCredits);
    const semGpa = parseOptNum(semesterGpa);
    const cumGpa = parseOptNum(cumulativeGpa);
    const gpaCreds = parseOptNum(gpaCredits);
    const cleanScale: GradingScale = gradingScale === 'gpa4' ? 'gpa4' : 'percentage';
    const maxGpa = cleanScale === 'gpa4' ? 4 : 100;

    if (!Number.isInteger(y) || y < 2000 || y > 2100 || !tc) {
      res.status(400).json({ error: 'invalid_term_identifier' });
      return;
    }
    if (
      (reg !== null && (!Number.isFinite(reg) || reg < 0 || reg > 400)) ||
      (comp !== null && (!Number.isFinite(comp) || comp < 0 || comp > 400)) ||
      (gpaCreds !== null && (!Number.isFinite(gpaCreds) || gpaCreds < 0 || gpaCreds > 400))
    ) {
      res.status(400).json({ error: 'negative_credits_forbidden' });
      return;
    }
    if (reg !== null && comp !== null && comp > reg) {
      res.status(400).json({ error: 'completed_exceeds_registered' });
      return;
    }
    if (
      (semGpa !== null && (!Number.isFinite(semGpa) || semGpa < 0 || semGpa > maxGpa)) ||
      (cumGpa !== null && (!Number.isFinite(cumGpa) || cumGpa < 0 || cumGpa > maxGpa))
    ) {
      res.status(400).json({ error: 'invalid_gpa_range' });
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
        semGpa,
        cumGpa,
        gpaCreds,
        cleanScale,
        nowIso,
        nowIso
      );

    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  router.patch('/progress/terms/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const termId = Number(req.params.id);
    if (!Number.isInteger(termId) || termId <= 0) {
      res.status(400).json({ error: 'invalid_term_id' });
      return;
    }
    const termRow = db
      .prepare(
        `SELECT at.* FROM academic_terms at
         JOIN academic_profiles ap ON ap.id = at.academic_profile_id
         WHERE at.id = ? AND ap.user_id = ?`
      )
      .get(termId, authReq.authUser!.id) as
      | {
          id: number;
          tracking_state: 'open' | 'closed';
          registered_credits: number | null;
          completed_credits: number | null;
          semester_gpa: number | null;
          cumulative_gpa: number | null;
          gpa_credits: number | null;
          grading_scale: GradingScale;
        }
      | undefined;

    if (!termRow) {
      res.status(403).json({ error: 'term_not_found_or_forbidden' });
      return;
    }

    const body = req.body ?? {};
    const state = body.trackingState === 'closed' ? 'closed' : body.trackingState === 'open' ? 'open' : termRow.tracking_state;
    const nextField = (field: unknown, fallback: number | null) =>
      field !== undefined ? (field === null || field === '' ? null : Number(field)) : fallback;

    const reg = nextField(body.registeredCredits, termRow.registered_credits);
    const comp = nextField(body.completedCredits, termRow.completed_credits);
    const semGpa = nextField(body.semesterGpa, termRow.semester_gpa);
    const cumGpa = nextField(body.cumulativeGpa, termRow.cumulative_gpa);
    const gpaCreds = nextField(body.gpaCredits, termRow.gpa_credits);
    const scale: GradingScale = body.gradingScale === 'gpa4' ? 'gpa4' : body.gradingScale === 'percentage' ? 'percentage' : termRow.grading_scale;
    const maxGpa = scale === 'gpa4' ? 4 : 100;

    if (
      (reg !== null && (!Number.isFinite(reg) || reg < 0 || reg > 400)) ||
      (comp !== null && (!Number.isFinite(comp) || comp < 0 || comp > 400)) ||
      (gpaCreds !== null && (!Number.isFinite(gpaCreds) || gpaCreds < 0 || gpaCreds > 400))
    ) {
      res.status(400).json({ error: 'negative_credits_forbidden' });
      return;
    }
    if (reg !== null && comp !== null && comp > reg) {
      res.status(400).json({ error: 'completed_exceeds_registered' });
      return;
    }
    if (
      (semGpa !== null && (!Number.isFinite(semGpa) || semGpa < 0 || semGpa > maxGpa)) ||
      (cumGpa !== null && (!Number.isFinite(cumGpa) || cumGpa < 0 || cumGpa > maxGpa))
    ) {
      res.status(400).json({ error: 'invalid_gpa_range' });
      return;
    }

    db.prepare(
      `UPDATE academic_terms
       SET tracking_state = ?, registered_credits = ?, completed_credits = ?,
           semester_gpa = ?, cumulative_gpa = ?, gpa_credits = ?, grading_scale = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      state,
      reg,
      comp,
      semGpa,
      cumGpa,
      gpaCreds,
      scale,
      new Date().toISOString(),
      termRow.id
    );

    res.json({ ok: true });
  });

  router.delete('/progress/terms/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const termId = Number(req.params.id);
    if (!Number.isInteger(termId) || termId <= 0) {
      res.status(400).json({ error: 'invalid_term_id' });
      return;
    }
    const termRow = db
      .prepare(
        `SELECT at.id FROM academic_terms at
         JOIN academic_profiles ap ON ap.id = at.academic_profile_id
         WHERE at.id = ? AND ap.user_id = ?`
      )
      .get(termId, authReq.authUser!.id);
    if (!termRow) {
      res.status(403).json({ error: 'term_not_found_or_forbidden' });
      return;
    }
    db.prepare('DELETE FROM academic_terms WHERE id = ?').run(termId);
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

  router.delete('/gpa/history/:id', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const calcId = Number(req.params.id);
    if (!Number.isInteger(calcId) || calcId <= 0) {
      res.status(400).json({ error: 'invalid_calculation_id' });
      return;
    }
    const del = authReq.db
      .prepare('DELETE FROM gpa_calculations WHERE id = ? AND user_id = ?')
      .run(calcId, authReq.authUser!.id);
    if (del.changes === 0) {
      res.status(404).json({ error: 'calculation_not_found' });
      return;
    }
    res.json({ ok: true });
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
