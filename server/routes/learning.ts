import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { getStorageDir } from '../db.ts';
import {
  requireActiveSubscription,
  requireStudent,
  type AuthenticatedRequest,
} from '../security.ts';
import { awardXpActivity, getCurrentAcademicProfile } from '../services/activityService.ts';
import {
  isBookEligibleForStudent,
  isBookRelevantToStudent,
  sortLibraryBooks,
  type LibrarySortOption,
} from '../../src/shared/academicMath.ts';

export function getResourceTargetProgramsMap(db: DatabaseSync, resourceIds: number[]): Map<number, number[]> {
  const map = new Map<number, number[]>();
  if (resourceIds.length === 0) return map;
  const placeholders = resourceIds.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT resource_id, program_id FROM resource_target_programs WHERE resource_id IN (${placeholders})`)
    .all(...resourceIds) as Array<{ resource_id: number; program_id: number }>;
  for (const row of rows) {
    const arr = map.get(row.resource_id) ?? [];
    arr.push(row.program_id);
    map.set(row.resource_id, arr);
  }
  return map;
}

export function getResourceTargetCollegesMap(db: DatabaseSync, resourceIds: number[]): Map<number, number[]> {
  const map = new Map<number, number[]>();
  if (resourceIds.length === 0) return map;
  const placeholders = resourceIds.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT resource_id, college_id FROM resource_target_colleges WHERE resource_id IN (${placeholders})`)
    .all(...resourceIds) as Array<{ resource_id: number; college_id: number }>;
  for (const row of rows) {
    const arr = map.get(row.resource_id) ?? [];
    arr.push(row.college_id);
    map.set(row.resource_id, arr);
  }
  return map;
}

export function getStudentInterests(db: DatabaseSync, userId: number): string[] {
  const row = db
    .prepare('SELECT interests_json FROM user_preferences WHERE user_id = ?')
    .get(userId) as { interests_json: string | null } | undefined;
  if (!row?.interests_json) return [];
  try {
    const parsed = JSON.parse(row.interests_json);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function loadAndAuthorizeStudentResource(db: DatabaseSync, userId: number, resourceId: number) {
  if (!Number.isInteger(resourceId) || resourceId <= 0) {
    return { ok: false as const, status: 400, error: 'invalid_resource_id' };
  }
  const row = db
    .prepare(
      `SELECT id, title_ar, title_en, description_ar, description_en, resource_type,
              file_path, cover_path, content_text, external_url, status,
              category_id, custom_audience_label,
              scope_type, university_id, college_id, academic_level, semester_number
       FROM resources WHERE id = ?`
    )
    .get(resourceId) as
    | {
        id: number;
        title_ar: string;
        title_en: string;
        description_ar: string;
        description_en: string;
        resource_type: string;
        file_path: string | null;
        cover_path: string | null;
        content_text: string | null;
        external_url: string | null;
        status: string;
        category_id: number | null;
        custom_audience_label: string;
        scope_type: string;
        university_id: number | null;
        college_id: number | null;
        academic_level: number | null;
        semester_number: number | null;
      }
    | undefined;

  if (!row || row.status !== 'published') {
    return { ok: false as const, status: 404, error: 'resource_not_found' };
  }

  const targetProgramIds = (
    db.prepare('SELECT program_id FROM resource_target_programs WHERE resource_id = ?').all(row.id) as Array<{
      program_id: number;
    }>
  ).map((p) => p.program_id);

  const targetCollegeIds = (
    db.prepare('SELECT college_id FROM resource_target_colleges WHERE resource_id = ?').all(row.id) as Array<{
      college_id: number;
    }>
  ).map((c) => c.college_id);

  const profile = getCurrentAcademicProfile(db, userId);
  const interests = getStudentInterests(db, userId);
  const studentContext = profile ? { ...profile, interests } : null;

  const eligible = isBookEligibleForStudent(
    {
      status: row.status,
      scopeType: row.scope_type,
      universityId: row.university_id,
      collegeId: row.college_id,
      targetCollegeIds,
      targetProgramIds,
      customAudienceLabel: row.custom_audience_label,
      academicLevel: row.academic_level,
      semesterNumber: row.semester_number,
    },
    studentContext
  );

  if (!eligible) {
    return { ok: false as const, status: 403, error: 'book_access_forbidden' };
  }

  return { ok: true as const, row };
}

export function createLearningRouter(): Router {
  const router = Router();

  // M05 Library (Supports independent public library + optional university/college/major/custom targeting)
  router.get('/library', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const userId = authReq.authUser!.id;
    const profile = getCurrentAcademicProfile(db, userId);
    const interests = getStudentInterests(db, userId);
    const studentContext = profile ? { ...profile, interests } : null;

    const q = String(req.query.q ?? '').trim().toLowerCase();
    const courseId = req.query.courseId ? Number(req.query.courseId) : null;
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const resourceType = req.query.type ? String(req.query.type) : null;
    const language = req.query.language ? String(req.query.language) : null;
    const favoritesOnly = req.query.favorites === '1';
    const relevantOnly = req.query.relevantOnly === '1';
    const rawSort = String(req.query.sort ?? 'relevant');
    const sortBy: LibrarySortOption =
      rawSort === 'newest' || rawSort === 'popular' || rawSort === 'title_asc' ? rawSort : 'relevant';
    const reqLocale = req.query.locale === 'en' ? 'en' : 'ar';

    const categories = db
      .prepare('SELECT id, slug, name_ar, name_en, sort_order, is_default FROM library_categories ORDER BY sort_order ASC, id ASC')
      .all() as Array<{
      id: number;
      slug: string;
      name_ar: string;
      name_en: string;
      sort_order: number;
      is_default: number;
    }>;

    const myPlanCourseRows = profile?.id
      ? (db
          .prepare(
            `SELECT DISTINCT pc.course_id
             FROM personal_courses pc
             JOIN personal_plan_terms ppt ON ppt.id = pc.personal_plan_term_id
             JOIN personal_plans pp ON pp.id = ppt.personal_plan_id
             WHERE pp.academic_profile_id = ? AND pc.course_id IS NOT NULL`
          )
          .all(profile.id) as Array<{ course_id: number }>)
      : [];
    const myPlanCourseIds = new Set(myPlanCourseRows.map((r) => r.course_id));

    const programCourseIds = new Set<number>();
    if (profile?.programId) {
      const refRows = db
        .prepare(
          `SELECT DISTINCT rpc.course_id
           FROM reference_plan_courses rpc
           JOIN reference_plans rp ON rp.id = rpc.reference_plan_id
           WHERE rp.program_id = ? AND rp.status = 'published'`
        )
        .all(profile.programId) as Array<{ course_id: number }>;
      for (const row of refRows) {
        programCourseIds.add(row.course_id);
      }
    }

    const courses = (
      db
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
      }>
    )
      .map((c) => ({
        ...c,
        isInMyPlan: myPlanCourseIds.has(c.id),
        isProgramCourse: programCourseIds.has(c.id),
      }))
      .sort(
        (a, b) =>
          Number(b.isInMyPlan) - Number(a.isInMyPlan) ||
          Number(b.isProgramCourse) - Number(a.isProgramCourse) ||
          a.id - b.id
      );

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

    const topicToCourseId = new Map<number, number>();
    for (const topic of topics) {
      topicToCourseId.set(topic.id, topic.course_id);
    }

    const allPublishedResources = db
      .prepare(
        `SELECT r.id, r.title_ar, r.title_en, r.description_ar, r.description_en,
                r.resource_type, r.language, r.external_url,
                r.file_path, r.cover_path, r.content_text, r.author, r.license, r.source_metadata,
                r.category_id, r.custom_audience_label,
                r.status, r.scope_type, r.university_id, r.college_id, r.academic_level, r.semester_number,
                r.view_count, r.download_count, r.created_at,
                lc.slug AS category_slug, lc.name_ar AS category_name_ar, lc.name_en AS category_name_en,
                u.name_ar AS university_name_ar, u.name_en AS university_name_en,
                c.name_ar AS college_name_ar, c.name_en AS college_name_en,
                tr.topic_id,
                CASE WHEN uf.resource_id IS NOT NULL THEN 1 ELSE 0 END AS is_favorite
         FROM resources r
         LEFT JOIN topic_resources tr ON tr.resource_id = r.id
         LEFT JOIN library_categories lc ON lc.id = r.category_id
         LEFT JOIN universities u ON u.id = r.university_id
         LEFT JOIN colleges c ON c.id = r.college_id
         LEFT JOIN user_favorites uf ON uf.resource_id = r.id AND uf.user_id = ?
         WHERE r.status = 'published'
         ORDER BY CASE WHEN r.scope_type != 'all_students' THEN 0 ELSE 1 END,
                  r.id DESC,
                  COALESCE(tr.sort_order, 999999)`
      )
      .all(userId) as Array<{
      id: number;
      title_ar: string;
      title_en: string;
      description_ar: string;
      description_en: string;
      resource_type: string;
      language: string;
      external_url: string | null;
      file_path: string | null;
      cover_path: string | null;
      content_text: string | null;
      author: string;
      license: string;
      source_metadata: string;
      category_id: number | null;
      custom_audience_label: string;
      status: string;
      scope_type: string;
      university_id: number | null;
      college_id: number | null;
      academic_level: number | null;
      semester_number: number | null;
      view_count: number;
      download_count: number;
      created_at: string;
      category_slug: string | null;
      category_name_ar: string | null;
      category_name_en: string | null;
      university_name_ar: string | null;
      university_name_en: string | null;
      college_name_ar: string | null;
      college_name_en: string | null;
      topic_id: number | null;
      is_favorite: number;
    }>;

    const allIds = Array.from(new Set(allPublishedResources.map((r) => r.id)));
    const targetMap = getResourceTargetProgramsMap(db, allIds);
    const targetCollegeMap = getResourceTargetCollegesMap(db, allIds);

    const eligibleRows = allPublishedResources.filter((r) =>
      isBookEligibleForStudent(
        {
          status: r.status,
          scopeType: r.scope_type,
          universityId: r.university_id,
          collegeId: r.college_id,
          targetCollegeIds: targetCollegeMap.get(r.id) ?? [],
          targetProgramIds: targetMap.get(r.id) ?? [],
          customAudienceLabel: r.custom_audience_label,
          academicLevel: r.academic_level,
          semesterNumber: r.semester_number,
        },
        studentContext
      )
    );

    const computeResourceRelevance = (r: (typeof eligibleRows)[number]) => {
      const linkedCourseId = r.topic_id ? topicToCourseId.get(r.topic_id) : undefined;
      const matchesCourse =
        linkedCourseId !== undefined &&
        (myPlanCourseIds.has(linkedCourseId) || programCourseIds.has(linkedCourseId));
      return (
        matchesCourse ||
        isBookRelevantToStudent(
          {
            status: r.status,
            scopeType: r.scope_type,
            universityId: r.university_id,
            collegeId: r.college_id,
            targetCollegeIds: targetCollegeMap.get(r.id) ?? [],
            targetProgramIds: targetMap.get(r.id) ?? [],
            customAudienceLabel: r.custom_audience_label,
            academicLevel: r.academic_level,
            semesterNumber: r.semester_number,
            titleAr: r.title_ar,
            titleEn: r.title_en,
            descriptionAr: r.description_ar,
            descriptionEn: r.description_en,
          },
          studentContext
        )
      );
    };

    // Summary stats & per-category eligible counts computed over distinct eligible entries
    const distinctEligibleBooks = new Map<number, (typeof eligibleRows)[number]>();
    const distinctFavoriteIds = new Set<number>();
    for (const r of eligibleRows) {
      if (r.is_favorite) distinctFavoriteIds.add(r.id);
      if (r.resource_type === 'book' && !distinctEligibleBooks.has(r.id)) {
        distinctEligibleBooks.set(r.id, r);
      }
    }

    const categoryBookCount = new Map<number, number>();
    let totalRelevantBooks = 0;
    for (const b of distinctEligibleBooks.values()) {
      if (b.category_id) {
        categoryBookCount.set(b.category_id, (categoryBookCount.get(b.category_id) ?? 0) + 1);
      }
      if (computeResourceRelevance(b)) {
        totalRelevantBooks += 1;
      }
    }

    const enrichedCategories = categories.map((cat) => ({
      ...cat,
      book_count: categoryBookCount.get(cat.id) ?? 0,
    }));

    const applySearchAndFilters = (r: (typeof eligibleRows)[number]) => {
      if (resourceType && r.resource_type !== resourceType) return false;
      if (categoryId && Number(r.category_id) !== categoryId) return false;
      if (language && r.language !== language) return false;
      if (favoritesOnly && !r.is_favorite) return false;
      if (q) {
        const matchesRes =
          r.title_ar.toLowerCase().includes(q) ||
          r.title_en.toLowerCase().includes(q) ||
          r.description_ar.toLowerCase().includes(q) ||
          r.description_en.toLowerCase().includes(q) ||
          r.author.toLowerCase().includes(q) ||
          (r.category_name_ar ?? '').toLowerCase().includes(q) ||
          (r.category_name_en ?? '').toLowerCase().includes(q);
        const parentTopic = r.topic_id ? topics.find((t) => t.id === r.topic_id) : undefined;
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
    };

    const filteredAll = eligibleRows.filter(applySearchAndFilters);

    const seenBookIds = new Set<number>();
    const unsortedBooks = filteredAll
      .filter((r) => r.resource_type === 'book')
      .filter((r) => {
        if (seenBookIds.has(r.id)) return false;
        seenBookIds.add(r.id);
        return true;
      })
      .map((r) => {
        const isRelevant = computeResourceRelevance(r);
        return {
          id: r.id,
          title_ar: r.title_ar,
          title_en: r.title_en,
          description_ar: r.description_ar,
          description_en: r.description_en,
          resource_type: r.resource_type,
          language: r.language,
          author: r.author,
          license: r.license,
          external_url: r.external_url,
          content_text: r.content_text,
          category_id: r.category_id,
          category_slug: r.category_slug,
          category_name_ar: r.category_name_ar,
          category_name_en: r.category_name_en,
          custom_audience_label: r.custom_audience_label,
          scope_type: r.scope_type,
          university_id: r.university_id,
          college_id: r.college_id,
          university_name_ar: r.university_name_ar,
          university_name_en: r.university_name_en,
          college_name_ar: r.college_name_ar,
          college_name_en: r.college_name_en,
          academic_level: r.academic_level,
          semester_number: r.semester_number,
          view_count: r.view_count,
          download_count: r.download_count,
          created_at: r.created_at,
          topic_id: r.topic_id,
          is_favorite: r.is_favorite,
          is_relevant: isRelevant ? 1 : 0,
          hasFile: Boolean(r.file_path),
          hasCover: Boolean(r.cover_path),
        };
      })
      .filter((b) => !relevantOnly || b.is_relevant === 1);

    const books = sortLibraryBooks(unsortedBooks, sortBy, reqLocale);

    const topicLinkedResources = filteredAll.filter((r) => r.topic_id !== null);

    const filteredCourses = courseId
      ? courses.filter((c) => c.id === courseId)
      : q || resourceType || categoryId || language || favoritesOnly
      ? courses.filter((c) => {
          const cTopicIds = new Set(topics.filter((t) => t.course_id === c.id).map((t) => t.id));
          return (
            topicLinkedResources.some((r) => r.topic_id !== null && cTopicIds.has(r.topic_id)) ||
            (q &&
              !resourceType &&
              !categoryId &&
              !language &&
              !favoritesOnly &&
              (c.title_ar.toLowerCase().includes(q) ||
                c.title_en.toLowerCase().includes(q) ||
                (c.code ?? '').toLowerCase().includes(q)))
          );
        })
      : courses;

    const completedTopicsCount = topics.filter((t) => Number(t.completed) === 1).length;

    res.json({
      studentProfile: profile,
      categories: enrichedCategories,
      courses: filteredCourses,
      topics: topics.filter((t) => filteredCourses.some((c) => c.id === t.course_id)),
      resources: topicLinkedResources.map((r) => ({
        ...r,
        hasFile: Boolean(r.file_path),
        hasCover: Boolean(r.cover_path),
        file_path: undefined,
        cover_path: undefined,
      })),
      books,
      stats: {
        totalEligibleBooks: distinctEligibleBooks.size,
        relevantBooksCount: totalRelevantBooks,
        favoritesCount: distinctFavoriteIds.size,
        completedTopicsCount,
        totalTopicsCount: topics.length,
        totalCoursesCount: courses.length,
        myPlanCoursesCount: courses.filter((c) => c.isInMyPlan || c.isProgramCourse).length,
      },
    });
  });

  router.post('/library/favorites/:resourceId', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const resId = Number(req.params.resourceId);
    const authz = loadAndAuthorizeStudentResource(db, authReq.authUser!.id, resId);
    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error });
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

  router.get('/library/resources/:id/view', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const authz = loadAndAuthorizeStudentResource(db, authReq.authUser!.id, Number(req.params.id));
    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error });
      return;
    }

    const row = authz.row;
    db.prepare('UPDATE resources SET view_count = view_count + 1 WHERE id = ?').run(row.id);

    if (row.file_path) {
      const uploadsBase = path.resolve(getStorageDir(), 'uploads');
      const resolved = path.resolve(uploadsBase, row.file_path);
      if (!resolved.startsWith(uploadsBase + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).json({ error: 'file_not_found' });
        return;
      }
      const ext = path.extname(resolved).toLowerCase() || '.pdf';
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Disposition', `inline; filename="masar-resource-${row.id}${ext}"`);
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
      externalUrl: row.external_url,
    });
  });

  router.get('/library/resources/:id/cover', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const authz = loadAndAuthorizeStudentResource(db, authReq.authUser!.id, Number(req.params.id));
    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error });
      return;
    }

    const row = authz.row;
    if (!row.cover_path) {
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

  router.get('/library/resources/:id/download', requireStudent, requireActiveSubscription, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const authz = loadAndAuthorizeStudentResource(db, authReq.authUser!.id, Number(req.params.id));
    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error });
      return;
    }

    const row = authz.row;
    db.prepare('UPDATE resources SET download_count = download_count + 1 WHERE id = ?').run(row.id);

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
    res.send(`${row.title_en}\n\n${row.description_en || ''}\n\n${row.content_text ?? ''}`);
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
