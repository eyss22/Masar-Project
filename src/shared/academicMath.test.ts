import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeQuizPerformance,
  buildCurrentTermCreditDistribution,
  buildGpaTrendSummary,
  calculateAcademicProgress,
  calculateGpa,
  computeLocalRecommendations,
  evaluatePasswordStrength,
  evaluateSubscriptionStatus,
  generateLocalStudyPlan,
  isBookEligibleForStudent,
  isBookRelevantToStudent,
  isMedicalProgram,
  sortLibraryBooks,
  summarizeCourseLibraryProgress,
  summarizeDailyMasar,
  XP_POLICY,
} from './academicMath';

test('GPA-01 reference weighted percentage calculation (82% on 60h + 9h @ 90/85/95 => 90.00% sem, 83.04% cum)', () => {
  const res = calculateGpa({
    scale: 'percentage',
    previousGpa: 82,
    previousCredits: 60,
    courses: [
      { courseName: 'C1', credits: 3, grade: 90 },
      { courseName: 'C2', credits: 3, grade: 85 },
      { courseName: 'C3', credits: 3, grade: 95 },
    ],
  });
  assert.equal(res.valid, true);
  assert.equal(res.semesterGpa, 90);
  assert.equal(res.cumulativeGpa, 83.04);
  assert.equal(res.includedCredits, 9);
  assert.equal(res.totalCumulativeCredits, 69);
  assert.equal(res.isEstimated, false);
});

test('GPA-07 weighted difference (3h @ 90 + 1h @ 70 => 85%, not 80%)', () => {
  const res = calculateGpa({
    scale: 'percentage',
    previousGpa: null,
    previousCredits: 0,
    courses: [
      { courseName: 'Major', credits: 3, grade: 90 },
      { courseName: 'Lab', credits: 1, grade: 70 },
    ],
  });
  assert.equal(res.valid, true);
  assert.equal(res.semesterGpa, 85);
  assert.equal(res.cumulativeGpa, 85);
});

test('GPA-06 missing grade is unknown (excluded, marks estimated) and never treated as 0', () => {
  const res = calculateGpa({
    scale: 'gpa4',
    previousGpa: 3.5,
    previousCredits: 30,
    expectedSemesterCredits: 9,
    courses: [
      { courseName: 'Algo', credits: 3, grade: 3.8 },
      { courseName: 'OS', credits: 3, grade: null },
    ],
  });
  assert.equal(res.valid, true);
  assert.equal(res.semesterGpa, 3.8);
  assert.equal(res.includedCredits, 3);
  assert.equal(res.isEstimated, true);
  assert.equal(res.excludedCoursesCount, 1);
});

test('GPA validation rejects negative credits, out-of-range grades, and zero denominator', () => {
  const neg = calculateGpa({
    scale: 'gpa4',
    previousGpa: 3.0,
    previousCredits: 10,
    courses: [{ courseName: 'Bad', credits: -3, grade: 3.5 }],
  });
  assert.equal(neg.valid, false);
  assert.ok(neg.errors.includes('course_credits_negative'));

  const outOfRange = calculateGpa({
    scale: 'gpa4',
    previousGpa: 3.0,
    previousCredits: 10,
    courses: [{ courseName: 'TooHigh', credits: 3, grade: 4.5 }],
  });
  assert.equal(outOfRange.valid, false);
  assert.ok(outOfRange.errors.includes('course_grade_out_of_range'));

  const zeroDenom = calculateGpa({
    scale: 'percentage',
    previousGpa: null,
    previousCredits: 0,
    courses: [{ courseName: 'Pending', credits: 3, grade: null }],
  });
  assert.equal(zeroDenom.valid, false);
  assert.ok(zeroDenom.errors.includes('zero_included_credits'));
});

test('PROG reference scenario: baseline 60, open term reg 18 comp 15, target 130 => Actual 75, Projected 78, Remaining 55', () => {
  const openSummary = calculateAcademicProgress({
    targetCredits: 130,
    baselineCompletedCredits: 60,
    terms: [
      {
        academicYear: 2026,
        termCode: 'fall',
        trackingState: 'open',
        registeredCredits: 18,
        completedCredits: 15,
      },
    ],
  });
  assert.equal(openSummary.actualCompletedCredits, 75);
  assert.equal(openSummary.projectedCredits, 78);
  assert.equal(openSummary.remainingCredits, 55);
  assert.equal(openSummary.actualPercent, 57.69);
  assert.equal(openSummary.projectedPercent, 60);

  // Closing the term with 15 completed removes the 3 projected credits
  const closedSummary = calculateAcademicProgress({
    targetCredits: 130,
    baselineCompletedCredits: 60,
    terms: [
      {
        academicYear: 2026,
        termCode: 'fall',
        trackingState: 'closed',
        registeredCredits: 18,
        completedCredits: 15,
      },
    ],
  });
  assert.equal(closedSummary.actualCompletedCredits, 75);
  assert.equal(closedSummary.projectedCredits, 75);
});

test('SUB-03 trial end boundary is exclusive at exact 504h UTC timestamp', () => {
  const sub = {
    trialStartedAt: '2026-11-01T00:00:00.000Z',
    trialEndsAt: '2026-11-22T00:00:00.000Z',
    paidUntil: null,
    autoRenew: false,
  };
  const oneSecondBefore = Date.parse('2026-11-21T23:59:59.000Z');
  const exactEnd = Date.parse('2026-11-22T00:00:00.000Z');
  assert.equal(evaluateSubscriptionStatus(sub, oneSecondBefore).accessState, 'active_trial');
  assert.equal(evaluateSubscriptionStatus(sub, oneSecondBefore).hasToolAccess, true);
  assert.equal(evaluateSubscriptionStatus(sub, exactEnd).accessState, 'expired');
  assert.equal(evaluateSubscriptionStatus(sub, exactEnd).hasToolAccess, false);
});

test('DAILY XP policy: 10+15+10+25=60 XP, bonus does not count toward goal count, past streak unaffected by today goal change', () => {
  const entries = [
    { activityType: 'topic_completed' as const, sourceKey: 'topic:1', activityDate: '2026-11-30', xpAwarded: XP_POLICY.topic_completed },
    { activityType: 'lesson_completed' as const, sourceKey: 'lesson:1', activityDate: '2026-11-30', xpAwarded: XP_POLICY.lesson_completed },
    { activityType: 'task_completed' as const, sourceKey: 'task:1', activityDate: '2026-11-30', xpAwarded: XP_POLICY.task_completed },
    { activityType: 'daily_goal_bonus' as const, sourceKey: 'bonus:2026-11-30', activityDate: '2026-11-30', xpAwarded: XP_POLICY.daily_goal_bonus },
  ];
  const summary = summarizeDailyMasar(entries, { '2026-11-30': 3 }, '2026-11-30', 3);
  assert.equal(summary.totalXp, 60);
  assert.equal(summary.todayQualifyingActivities, 3);
  assert.equal(summary.todayGoalMet, true);
  assert.equal(summary.currentStreak, 1);
});

test('INTEL performance analysis enforces minimum evidence threshold and study planner warns on insufficient time', () => {
  const perf = analyzeQuizPerformance([
    { topicId: 1, topicTitleAr: 'تراكيب', topicTitleEn: 'DS', answeredCount: 2, correctCount: 0 },
    { topicId: 2, topicTitleAr: 'قواعد', topicTitleEn: 'DB', answeredCount: 5, correctCount: 4 },
    { topicId: 3, topicTitleAr: 'شبكات', topicTitleEn: 'Net', answeredCount: 4, correctCount: 1 },
  ]);
  assert.equal(perf[0].status, 'insufficient_evidence');
  assert.equal(perf[1].status, 'good');
  assert.equal(perf[2].status, 'priority_review');

  const plan = generateLocalStudyPlan({
    todayDate: '2026-12-01',
    examDate: '2026-12-03', // 2 days = 120 mins
    dailyMinutes: 60,
    topics: [
      { topicId: 1, titleAr: 'موضوع 1', titleEn: 'T1', estimatedMinutes: 90, accuracyPercent: 50 },
      { topicId: 2, titleAr: 'موضوع 2', titleEn: 'T2', estimatedMinutes: 60, accuracyPercent: 85 },
    ],
  });
  assert.equal(plan.valid, true);
  assert.equal(plan.insufficientTime, true);
  assert.ok(plan.sessions.length >= 2);
});

test('INTEL recommendation re-normalizes missing signals and medical dictionary eligibility checks program accurately', () => {
  const recs = computeLocalRecommendations(
    [
      { id: 1, type: 'resource', titleAr: 'A', titleEn: 'A', matchesMajor: true, matchesCurrentCourses: false, matchesLevelNeed: false, matchesInterests: false, hasQualitySignal: false },
      { id: 2, type: 'resource', titleAr: 'B', titleEn: 'B', matchesMajor: true, matchesCurrentCourses: true, matchesLevelNeed: false, matchesInterests: false, hasQualitySignal: false },
    ],
    { hasMajor: true, hasCurrentCourses: true, hasLevelNeed: false, hasInterests: false, hasQualitySignals: false }
  );
  assert.equal(recs[0].id, 2);
  assert.equal(recs[0].score, 100);
  assert.equal(isMedicalProgram('التمريض', 'Nursing', null), true);
  assert.equal(isMedicalProgram('نظم المعلومات الإدارية', 'MIS', null), false);
});

test('Book eligibility enforces publish status, university/college/major scopes, and optional level/semester', () => {
  const misStudent = { universityId: 1, collegeId: 2, programId: 10, currentLevel: 3, currentTerm: 1 };
  const seStudent = { universityId: 1, collegeId: 2, programId: 11, currentLevel: 3, currentTerm: 1 };
  const engStudent = { universityId: 1, collegeId: 3, programId: 20, currentLevel: 2, currentTerm: 2 };
  const otherUniStudent = { universityId: 2, collegeId: 5, programId: 30, currentLevel: 3, currentTerm: 1 };

  // Draft book never visible
  assert.equal(isBookEligibleForStudent({ status: 'draft', scopeType: 'all_students' }, misStudent), false);

  // All students
  assert.equal(isBookEligibleForStudent({ status: 'published', scopeType: 'all_students' }, misStudent), true);
  assert.equal(isBookEligibleForStudent({ status: 'published', scopeType: 'all_students' }, null), true);

  // Entire university
  assert.equal(isBookEligibleForStudent({ status: 'published', scopeType: 'university', universityId: 1 }, seStudent), true);
  assert.equal(isBookEligibleForStudent({ status: 'published', scopeType: 'university', universityId: 1 }, otherUniStudent), false);

  // Entire college (all majors inside college)
  assert.equal(isBookEligibleForStudent({ status: 'published', scopeType: 'college_all_majors', universityId: 1, collegeId: 2 }, misStudent), true);
  assert.equal(isBookEligibleForStudent({ status: 'published', scopeType: 'college_all_majors', universityId: 1, collegeId: 2 }, seStudent), true);
  assert.equal(isBookEligibleForStudent({ status: 'published', scopeType: 'college_all_majors', universityId: 1, collegeId: 2 }, engStudent), false);

  // Specific selected majors + optional level/semester
  const targetedBook = {
    status: 'published',
    scopeType: 'selected_majors',
    universityId: 1,
    collegeId: 2,
    targetProgramIds: [10],
    academicLevel: 3,
    semesterNumber: 1,
  };
  assert.equal(isBookEligibleForStudent(targetedBook, misStudent), true);
  assert.equal(isBookEligibleForStudent(targetedBook, seStudent), false);
  assert.equal(isBookEligibleForStudent(targetedBook, { ...misStudent, currentLevel: 4 }), false);
  assert.equal(isBookEligibleForStudent(targetedBook, { ...misStudent, currentTerm: 2 }), false);
  assert.equal(isBookEligibleForStudent(targetedBook, null), false);

  // Flexible independent scopes: selected_colleges, cross-college selected_majors, and custom_group
  const multiCollegeBook = {
    status: 'published',
    scopeType: 'selected_colleges',
    targetCollegeIds: [2, 3],
  };
  assert.equal(isBookEligibleForStudent(multiCollegeBook, misStudent), true);
  assert.equal(isBookEligibleForStudent(multiCollegeBook, engStudent), true);
  assert.equal(isBookEligibleForStudent(multiCollegeBook, otherUniStudent), false);

  const crossCollegeMajorsBook = {
    status: 'published',
    scopeType: 'selected_majors',
    targetProgramIds: [10, 20],
  };
  assert.equal(isBookEligibleForStudent(crossCollegeMajorsBook, misStudent), true);
  assert.equal(isBookEligibleForStudent(crossCollegeMajorsBook, engStudent), true);
  assert.equal(isBookEligibleForStudent(crossCollegeMajorsBook, seStudent), false);

  const customStudent = { majorCustom: 'الذكاء الاصطناعي', currentLevel: 2, currentTerm: 1 };
  const customGroupBook = {
    status: 'published',
    scopeType: 'custom_group',
    customAudienceLabel: 'الذكاء الاصطناعي, هندسة البيانات',
    academicLevel: 2,
  };
  assert.equal(isBookEligibleForStudent(customGroupBook, customStudent), true);
  assert.equal(isBookEligibleForStudent(customGroupBook, { ...customStudent, currentLevel: 4 }), false);
  assert.equal(isBookEligibleForStudent(customGroupBook, null), false);

  assert.equal(
    isBookRelevantToStudent(
      {
        status: 'published',
        scopeType: 'all_students',
        titleAr: 'دليل الذكاء الاصطناعي التطبيقي',
        titleEn: 'Applied AI',
      },
      customStudent
    ),
    true
  );
  assert.equal(
    isBookRelevantToStudent(
      {
        status: 'published',
        scopeType: 'all_students',
        titleAr: 'دليل المهارات العامة',
        titleEn: 'General Skills',
      },
      customStudent
    ),
    false
  );
});

test('Password strength evaluator enforces 8+ char policy, blocks common passwords, and rates complexity', () => {
  const shortPw = evaluatePasswordStrength('Ab@1234');
  assert.equal(shortPw.meetsPolicy, false);
  assert.equal(shortPw.checks.minLength, false);

  const commonPw = evaluatePasswordStrength('password123');
  assert.equal(commonPw.meetsPolicy, false);
  assert.equal(commonPw.checks.notCommon, false);
  assert.equal(commonPw.label, 'weak');

  const eightCharPw = evaluatePasswordStrength('Masar@26');
  assert.equal(eightCharPw.meetsPolicy, true);
  assert.equal(eightCharPw.checks.minLength, true);
  assert.equal(eightCharPw.label, 'strong');

  const strongPw = evaluatePasswordStrength('Masar!Uni#2026Sec');
  assert.equal(strongPw.meetsPolicy, true);
  assert.equal(strongPw.label, 'strong');
  assert.equal(strongPw.score, 4);
  assert.equal(strongPw.checks.hasUppercase, true);
  assert.equal(strongPw.checks.hasLowercase, true);
  assert.equal(strongPw.checks.hasDigit, true);
  assert.equal(strongPw.checks.hasSymbol, true);
});

test('GPA trend summary computes chronological delta, skips unknown GPA, and keeps matching scale', () => {
  const emptyTrend = buildGpaTrendSummary({ baseline: null, terms: [], calculations: [] });
  assert.equal(emptyTrend.points.length, 0);
  assert.equal(emptyTrend.latestGpa, null);
  assert.equal(emptyTrend.delta, null);
  assert.equal(emptyTrend.direction, 'insufficient');

  const trend = buildGpaTrendSummary({
    baseline: { gpa: 83.1, year: 2025, termCode: 'spring', scale: 'percentage' },
    terms: [
      { id: 1, academicYear: 2025, termCode: 'fall', semesterGpa: 84.4, cumulativeGpa: 84.1, gradingScale: 'percentage' },
      { id: 2, academicYear: 2026, termCode: 'spring', semesterGpa: null, cumulativeGpa: null, gradingScale: 'percentage' },
      { id: 3, academicYear: 2026, termCode: 'fall', semesterGpa: 86.5, cumulativeGpa: 85.2, gradingScale: 'percentage' },
    ],
  });
  assert.equal(trend.scale, 'percentage');
  assert.equal(trend.points.length, 3);
  assert.equal(trend.latestGpa, 85.2);
  assert.equal(trend.previousGpa, 84.1);
  assert.equal(trend.delta, 1.1);
  assert.equal(trend.direction, 'up');
  assert.equal(trend.minValue, 83.1);
  assert.equal(trend.maxValue, 85.2);
});

test('Current term credit distribution calculates exact course shares, completion balance, and load band', () => {
  const dist = buildCurrentTermCreditDistribution({
    termLabel: 'الفصل الحالي',
    yearNumber: 3,
    termNumber: 1,
    trackingState: 'open',
    registeredCredits: 15,
    completedCredits: 12,
    courses: [
      { id: 1, courseName: 'Algorithms', credits: 3 },
      { id: 2, courseName: 'Operating Systems', credits: 4 },
      { id: 3, courseName: 'Databases', credits: 3 },
      { id: 4, courseName: 'Technical Writing', credits: 2 },
      { id: 5, courseName: 'Seminar', credits: 0 },
    ],
  });
  assert.equal(dist.totalCourseCredits, 12);
  assert.equal(dist.zeroCreditCourseCount, 1);
  assert.equal(dist.items[0].courseName, 'Operating Systems');
  assert.equal(dist.items[0].sharePercent, 33.3);
  assert.equal(dist.items[3].sharePercent, 16.7);
  assert.equal(dist.inProgressCredits, 3);
  assert.equal(dist.completionPercent, 80);
  assert.equal(dist.loadBand, 'balanced');

  const emptyDist = buildCurrentTermCreditDistribution({ courses: [] });
  assert.equal(emptyDist.loadBand, 'empty');
  assert.equal(emptyDist.totalCourseCredits, 0);
});

test('Library sorting ranks relevant, popular, newest, and alphabetical entries deterministically', () => {
  const sample = [
    { id: 1, title_ar: 'كتاب البرمجة', title_en: 'Programming Book', is_relevant: 0, view_count: 20, download_count: 10, created_at: '2026-01-01T00:00:00Z' },
    { id: 2, title_ar: 'الذكاء الاصطناعي', title_en: 'AI Guide', is_relevant: 1, view_count: 3, download_count: 1, created_at: '2026-02-01T00:00:00Z' },
    { id: 3, title_ar: 'تحليل البيانات', title_en: 'Data Analysis', is_relevant: 1, view_count: 15, download_count: 5, created_at: '2026-03-01T00:00:00Z' },
  ];

  assert.deepEqual(
    sortLibraryBooks(sample, 'relevant').map((b) => b.id),
    [3, 2, 1]
  );
  assert.deepEqual(
    sortLibraryBooks(sample, 'popular').map((b) => b.id),
    [1, 3, 2]
  );
  assert.deepEqual(
    sortLibraryBooks(sample, 'newest').map((b) => b.id),
    [3, 2, 1]
  );
  assert.deepEqual(
    sortLibraryBooks(sample, 'title_asc', 'en').map((b) => b.id),
    [2, 3, 1]
  );
});

test('Course library progress summary computes per-course and overall completion without zero division', () => {
  const emptySummary = summarizeCourseLibraryProgress([10], []);
  assert.equal(emptySummary.overallPercent, 0);
  assert.equal(emptySummary.byCourse[10].progressPercent, 0);

  const summary = summarizeCourseLibraryProgress(
    [1, 2],
    [
      { course_id: 1, completed: 1 },
      { course_id: 1, completed: 1 },
      { course_id: 1, completed: 0 },
      { course_id: 2, completed: 0 },
    ]
  );
  assert.equal(summary.totalTopics, 4);
  assert.equal(summary.completedTopics, 2);
  assert.equal(summary.overallPercent, 50);
  assert.equal(summary.byCourse[1].progressPercent, 67);
  assert.equal(summary.byCourse[2].progressPercent, 0);
});


