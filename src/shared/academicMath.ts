export type GradingScale = 'percentage' | 'gpa4';

export interface GpaCourseInput {
  courseName: string;
  credits: number | null;
  grade: number | null;
}

export interface GpaCalculationInput {
  scale: GradingScale;
  previousGpa: number | null;
  previousCredits: number | null;
  expectedSemesterCredits?: number | null;
  courses: GpaCourseInput[];
}

export interface GpaCalculationResult {
  valid: boolean;
  errors: string[];
  semesterGpa: number | null;
  cumulativeGpa: number | null;
  includedCredits: number;
  totalCumulativeCredits: number;
  isEstimated: boolean;
  excludedCoursesCount: number;
}

export function roundToDecimals(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function getScaleMax(scale: GradingScale): number {
  return scale === 'gpa4' ? 4.0 : 100.0;
}

export function calculateGpa(input: GpaCalculationInput): GpaCalculationResult {
  const errors: string[] = [];
  const maxGrade = getScaleMax(input.scale);

  if (input.previousCredits !== null && input.previousCredits < 0) {
    errors.push('previous_credits_negative');
  }
  if (input.previousGpa !== null) {
    if (input.previousGpa < 0 || input.previousGpa > maxGrade) {
      errors.push('previous_gpa_out_of_range');
    }
    if ((input.previousCredits === null || input.previousCredits === 0) && input.previousGpa > 0) {
      errors.push('previous_gpa_without_credits');
    }
  }
  if (input.expectedSemesterCredits !== undefined && input.expectedSemesterCredits !== null && input.expectedSemesterCredits < 0) {
    errors.push('expected_credits_negative');
  }

  let weightedSum = 0;
  let includedCredits = 0;
  let excludedCoursesCount = 0;

  for (const row of input.courses) {
    if (row.credits === null || Number.isNaN(row.credits)) {
      if (row.grade !== null) {
        errors.push('grade_without_credits');
      } else {
        excludedCoursesCount++;
      }
      continue;
    }
    if (row.credits < 0) {
      errors.push('course_credits_negative');
      continue;
    }
    if (row.credits === 0) {
      if (row.grade !== null) {
        excludedCoursesCount++;
      }
      continue;
    }
    if (row.grade === null || Number.isNaN(row.grade)) {
      // Missing grade is unknown, NEVER treated as 0
      excludedCoursesCount++;
      continue;
    }
    if (row.grade < 0 || row.grade > maxGrade) {
      errors.push('course_grade_out_of_range');
      continue;
    }
    weightedSum += row.grade * row.credits;
    includedCredits += row.credits;
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors: Array.from(new Set(errors)),
      semesterGpa: null,
      cumulativeGpa: null,
      includedCredits: 0,
      totalCumulativeCredits: 0,
      isEstimated: false,
      excludedCoursesCount,
    };
  }

  if (includedCredits <= 0) {
    return {
      valid: false,
      errors: ['zero_included_credits'],
      semesterGpa: null,
      cumulativeGpa: null,
      includedCredits: 0,
      totalCumulativeCredits: 0,
      isEstimated: excludedCoursesCount > 0,
      excludedCoursesCount,
    };
  }

  const rawSemester = weightedSum / includedCredits;
  const prevCreds = input.previousCredits ?? 0;
  const prevGpa = input.previousGpa ?? 0;
  const totalCumulativeCredits = prevCreds + includedCredits;

  let rawCumulative = rawSemester;
  if (prevCreds > 0 && input.previousGpa !== null) {
    rawCumulative = (prevGpa * prevCreds + rawSemester * includedCredits) / totalCumulativeCredits;
  }

  const expectedCreds = input.expectedSemesterCredits ?? null;
  const isEstimated =
    excludedCoursesCount > 0 ||
    (expectedCreds !== null && expectedCreds > includedCredits);

  return {
    valid: true,
    errors: [],
    semesterGpa: roundToDecimals(rawSemester, 2),
    cumulativeGpa: roundToDecimals(rawCumulative, 2),
    includedCredits: roundToDecimals(includedCredits, 2),
    totalCumulativeCredits: roundToDecimals(totalCumulativeCredits, 2),
    isEstimated,
    excludedCoursesCount,
  };
}

export interface AcademicTermProgressInput {
  academicYear: number;
  termCode: string;
  trackingState: 'open' | 'closed';
  registeredCredits: number | null;
  completedCredits: number | null;
}

export interface AcademicProgressInput {
  targetCredits: number | null;
  baselineCompletedCredits: number | null;
  terms: AcademicTermProgressInput[];
}

export interface AcademicProgressSummary {
  targetCredits: number | null;
  baselineCompletedCredits: number;
  termCompletedCredits: number;
  actualCompletedCredits: number;
  openPendingCredits: number;
  projectedCredits: number;
  remainingCredits: number | null;
  actualPercent: number | null;
  projectedPercent: number | null;
  visualBarPercent: number;
  exceedsTarget: boolean;
  hasMissingTermData: boolean;
}

export function calculateAcademicProgress(input: AcademicProgressInput): AcademicProgressSummary {
  const baseline = Math.max(0, input.baselineCompletedCredits ?? 0);
  let termCompleted = 0;
  let openPending = 0;
  let hasMissingTermData = false;

  for (const term of input.terms) {
    if (term.completedCredits === null || term.registeredCredits === null) {
      hasMissingTermData = true;
    }
    const completed = Math.max(0, term.completedCredits ?? 0);
    const registered = Math.max(0, term.registeredCredits ?? 0);
    termCompleted += completed;

    // Only OPEN personal tracking terms contribute remaining registered credits to projection
    if (term.trackingState === 'open') {
      openPending += Math.max(registered - completed, 0);
    }
  }

  const actualCompletedCredits = roundToDecimals(baseline + termCompleted, 2);
  const projectedCredits = roundToDecimals(actualCompletedCredits + openPending, 2);
  const target = input.targetCredits !== null && input.targetCredits > 0 ? input.targetCredits : null;

  const remainingCredits = target !== null ? roundToDecimals(Math.max(target - actualCompletedCredits, 0), 2) : null;
  const actualPercent = target !== null ? roundToDecimals((actualCompletedCredits / target) * 100, 2) : null;
  const projectedPercent = target !== null ? roundToDecimals((projectedCredits / target) * 100, 2) : null;
  const exceedsTarget = target !== null && actualCompletedCredits > target;
  const visualBarPercent = actualPercent !== null ? Math.min(100, Math.max(0, actualPercent)) : 0;

  return {
    targetCredits: target,
    baselineCompletedCredits: roundToDecimals(baseline, 2),
    termCompletedCredits: roundToDecimals(termCompleted, 2),
    actualCompletedCredits,
    openPendingCredits: roundToDecimals(openPending, 2),
    projectedCredits,
    remainingCredits,
    actualPercent,
    projectedPercent,
    visualBarPercent,
    exceedsTarget,
    hasMissingTermData,
  };
}

export const TRIAL_DURATION_HOURS = 21 * 24; // 504 hours
export const MONTHLY_PRICE_USD = 6.0;

export interface SubscriptionSnapshot {
  trialStartedAt: string;
  trialEndsAt: string;
  paidUntil: string | null;
  autoRenew: boolean;
}

export interface SubscriptionAccessStatus {
  accessState: 'active_paid' | 'active_trial' | 'expired';
  hasToolAccess: boolean;
  isSimulatedPaid: boolean;
  remainingMs: number;
  remainingDays: number;
  remainingHours: number;
  activeUntil: string;
}

export function evaluateSubscriptionStatus(
  sub: SubscriptionSnapshot,
  nowMs: number = Date.now(),
  hasSimulatedTransaction = false
): SubscriptionAccessStatus {
  const trialEndMs = Date.parse(sub.trialEndsAt);
  const paidEndMs = sub.paidUntil ? Date.parse(sub.paidUntil) : 0;

  // Exclusive end boundary: active strictly while nowMs < endMs
  if (paidEndMs > nowMs) {
    const remainingMs = paidEndMs - nowMs;
    return {
      accessState: 'active_paid',
      hasToolAccess: true,
      isSimulatedPaid: hasSimulatedTransaction,
      remainingMs,
      remainingDays: Math.floor(remainingMs / (24 * 3600 * 1000)),
      remainingHours: Math.ceil(remainingMs / (3600 * 1000)),
      activeUntil: sub.paidUntil!,
    };
  }

  if (trialEndMs > nowMs) {
    const remainingMs = trialEndMs - nowMs;
    return {
      accessState: 'active_trial',
      hasToolAccess: true,
      isSimulatedPaid: false,
      remainingMs,
      remainingDays: Math.floor(remainingMs / (24 * 3600 * 1000)),
      remainingHours: Math.ceil(remainingMs / (3600 * 1000)),
      activeUntil: sub.trialEndsAt,
    };
  }

  return {
    accessState: 'expired',
    hasToolAccess: false,
    isSimulatedPaid: false,
    remainingMs: 0,
    remainingDays: 0,
    remainingHours: 0,
    activeUntil: paidEndMs > trialEndMs && sub.paidUntil ? sub.paidUntil : sub.trialEndsAt,
  };
}

export const XP_POLICY = {
  topic_completed: 10,
  lesson_completed: 15,
  task_completed: 10,
  quiz_completed: 20,
  daily_goal_bonus: 25,
} as const;

export type XpActivityType = keyof typeof XP_POLICY;

export interface ActivityEntry {
  activityType: XpActivityType;
  sourceKey: string;
  activityDate: string; // YYYY-MM-DD in local timezone at creation time
  xpAwarded: number;
}

export interface DailyGoalRecord {
  goalDate: string; // YYYY-MM-DD
  targetActivities: number;
}

export interface DailyProgressSummary {
  totalXp: number;
  todayXp: number;
  todayQualifyingActivities: number;
  todayTargetActivities: number;
  todayGoalMet: boolean;
  currentStreak: number;
}

export function summarizeDailyMasar(
  entries: ActivityEntry[],
  goalsByDate: Record<string, number>,
  todayDate: string,
  defaultGoal = 3
): DailyProgressSummary {
  let totalXp = 0;
  let todayXp = 0;
  let todayQualifyingActivities = 0;
  const qualifyingCountByDate: Record<string, number> = {};

  for (const e of entries) {
    totalXp += e.xpAwarded;
    if (e.activityDate === todayDate) {
      todayXp += e.xpAwarded;
    }
    // Daily goal bonus NEVER counts as a qualifying activity toward the goal itself
    if (e.activityType !== 'daily_goal_bonus') {
      qualifyingCountByDate[e.activityDate] = (qualifyingCountByDate[e.activityDate] ?? 0) + 1;
      if (e.activityDate === todayDate) {
        todayQualifyingActivities += 1;
      }
    }
  }

  const todayTargetActivities = Math.max(1, goalsByDate[todayDate] ?? defaultGoal);
  const todayGoalMet = todayQualifyingActivities >= todayTargetActivities;

  // Compute streak backward from today (if today met) or yesterday (if today still in progress)
  const addDays = (isoDate: string, delta: number): string => {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    return dt.toISOString().slice(0, 10);
  };

  let streak = 0;
  let cursor = todayGoalMet ? todayDate : addDays(todayDate, -1);
  while (true) {
    const target = Math.max(1, goalsByDate[cursor] ?? defaultGoal);
    const count = qualifyingCountByDate[cursor] ?? 0;
    if (count >= target) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  return {
    totalXp,
    todayXp,
    todayQualifyingActivities,
    todayTargetActivities,
    todayGoalMet,
    currentStreak: streak,
  };
}

export interface TopicQuizStats {
  topicId: number;
  topicTitleAr: string;
  topicTitleEn: string;
  answeredCount: number;
  correctCount: number;
}

export interface TopicPerformanceAnalysis {
  topicId: number;
  topicTitleAr: string;
  topicTitleEn: string;
  answeredCount: number;
  correctCount: number;
  accuracyPercent: number;
  status: 'insufficient_evidence' | 'good' | 'needs_review' | 'priority_review';
}

export const MIN_EVIDENCE_QUESTIONS = 3;

export function analyzeQuizPerformance(stats: TopicQuizStats[]): TopicPerformanceAnalysis[] {
  return stats.map((s) => {
    const accuracyPercent = s.answeredCount > 0 ? roundToDecimals((s.correctCount / s.answeredCount) * 100, 1) : 0;
    let status: TopicPerformanceAnalysis['status'] = 'insufficient_evidence';
    if (s.answeredCount >= MIN_EVIDENCE_QUESTIONS) {
      if (accuracyPercent >= 80) status = 'good';
      else if (accuracyPercent >= 60) status = 'needs_review';
      else status = 'priority_review';
    }
    return {
      ...s,
      accuracyPercent,
      status,
    };
  });
}

export interface RecommendationCandidate {
  id: number;
  type: 'resource' | 'path';
  titleAr: string;
  titleEn: string;
  matchesMajor: boolean;
  matchesCurrentCourses: boolean;
  matchesLevelNeed: boolean;
  matchesInterests: boolean;
  hasQualitySignal: boolean;
}

export interface RankedRecommendation extends RecommendationCandidate {
  reasonCodes: string[];
  score: number;
}

export function computeLocalRecommendations(
  candidates: RecommendationCandidate[],
  availableSignals: {
    hasMajor: boolean;
    hasCurrentCourses: boolean;
    hasLevelNeed: boolean;
    hasInterests: boolean;
    hasQualitySignals: boolean;
  }
): RankedRecommendation[] {
  const rawWeights = {
    major: availableSignals.hasMajor ? 35 : 0,
    courses: availableSignals.hasCurrentCourses ? 30 : 0,
    level: availableSignals.hasLevelNeed ? 15 : 0,
    interests: availableSignals.hasInterests ? 15 : 0,
    quality: availableSignals.hasQualitySignals ? 5 : 0,
  };
  const weightSum = rawWeights.major + rawWeights.courses + rawWeights.level + rawWeights.interests + rawWeights.quality;

  if (weightSum === 0) {
    return candidates.map((c) => ({
      ...c,
      reasonCodes: ['general_published'],
      score: 0,
    }));
  }

  const results = candidates.map((c) => {
    let earned = 0;
    const reasonCodes: string[] = [];
    if (rawWeights.major > 0 && c.matchesMajor) {
      earned += rawWeights.major;
      reasonCodes.push('major_match');
    }
    if (rawWeights.courses > 0 && c.matchesCurrentCourses) {
      earned += rawWeights.courses;
      reasonCodes.push('current_course_match');
    }
    if (rawWeights.level > 0 && c.matchesLevelNeed) {
      earned += rawWeights.level;
      reasonCodes.push('level_need_match');
    }
    if (rawWeights.interests > 0 && c.matchesInterests) {
      earned += rawWeights.interests;
      reasonCodes.push('interest_match');
    }
    if (rawWeights.quality > 0 && c.hasQualitySignal) {
      earned += rawWeights.quality;
      reasonCodes.push('verified_quality');
    }
    const normalizedScore = roundToDecimals((earned / weightSum) * 100, 1);
    return {
      ...c,
      reasonCodes: reasonCodes.length > 0 ? reasonCodes : ['general_published'],
      score: normalizedScore,
    };
  });

  return results.sort((a, b) => b.score - a.score || a.id - b.id);
}

export interface StudyPlannerTopic {
  topicId: number;
  titleAr: string;
  titleEn: string;
  estimatedMinutes: number;
  accuracyPercent: number | null; // null if no sufficient evidence
}

export interface StudySessionProposal {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  topicId: number;
  titleAr: string;
  titleEn: string;
  durationMinutes: number;
  priority: 'high' | 'medium' | 'normal';
  hasConflict: boolean;
}

export interface StudyPlanProposalResult {
  valid: boolean;
  error?: string;
  insufficientTime: boolean;
  totalRequiredMinutes: number;
  totalAvailableMinutes: number;
  sessions: StudySessionProposal[];
}

export function generateLocalStudyPlan(params: {
  todayDate: string;
  examDate: string;
  dailyMinutes: number;
  preferredStartHour?: number;
  busyDates?: Record<string, Array<{ startHour: number; endHour: number }>>;
  topics: StudyPlannerTopic[];
}): StudyPlanProposalResult {
  if (params.dailyMinutes <= 0) {
    return { valid: false, error: 'invalid_daily_minutes', insufficientTime: false, totalRequiredMinutes: 0, totalAvailableMinutes: 0, sessions: [] };
  }
  if (params.topics.length === 0) {
    return { valid: false, error: 'no_topics_selected', insufficientTime: false, totalRequiredMinutes: 0, totalAvailableMinutes: 0, sessions: [] };
  }
  const todayMs = Date.parse(params.todayDate + 'T00:00:00Z');
  const examMs = Date.parse(params.examDate + 'T00:00:00Z');
  if (Number.isNaN(todayMs) || Number.isNaN(examMs) || examMs <= todayMs) {
    return { valid: false, error: 'invalid_exam_date', insufficientTime: false, totalRequiredMinutes: 0, totalAvailableMinutes: 0, sessions: [] };
  }

  const daysUntilExam = Math.max(1, Math.floor((examMs - todayMs) / (24 * 3600 * 1000)));
  const totalAvailableMinutes = daysUntilExam * params.dailyMinutes;
  const totalRequiredMinutes = params.topics.reduce((acc, t) => acc + Math.max(20, t.estimatedMinutes), 0);

  // Prioritize lowest accuracy first, then unknown, then highest accuracy
  const prioritized = [...params.topics].sort((a, b) => {
    const scoreA = a.accuracyPercent === null ? 65 : a.accuracyPercent;
    const scoreB = b.accuracyPercent === null ? 65 : b.accuracyPercent;
    return scoreA - scoreB;
  });

  const sessions: StudySessionProposal[] = [];
  const remainingMinutesPerDay: number[] = Array(daysUntilExam).fill(params.dailyMinutes);
  const startBaseHour = params.preferredStartHour ?? 17;

  const formatDate = (offsetDays: number): string => {
    const dt = new Date(todayMs + offsetDays * 24 * 3600 * 1000);
    return dt.toISOString().slice(0, 10);
  };

  const toHHMM = (totalMinsFromMidnight: number): string => {
    const h = Math.floor(totalMinsFromMidnight / 60) % 24;
    const m = totalMinsFromMidnight % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  // Distribute topics using spaced slots across available days
  let dayCursor = 0;
  for (const topic of prioritized) {
    let minsLeft = Math.max(20, topic.estimatedMinutes);
    const priority: StudySessionProposal['priority'] =
      topic.accuracyPercent !== null && topic.accuracyPercent < 60
        ? 'high'
        : topic.accuracyPercent !== null && topic.accuracyPercent < 80
        ? 'medium'
        : 'normal';

    let guard = 0;
    while (minsLeft > 0 && guard < daysUntilExam * 2) {
      guard++;
      const dIdx = dayCursor % daysUntilExam;
      dayCursor++;
      const cap = remainingMinutesPerDay[dIdx];
      if (cap <= 0) continue;

      const chunk = Math.min(minsLeft, cap, 60);
      const usedToday = params.dailyMinutes - cap;
      const startMins = startBaseHour * 60 + usedToday;
      const endMins = startMins + chunk;
      const dateStr = formatDate(dIdx);

      const busySlots = params.busyDates?.[dateStr] ?? [];
      const sHour = startMins / 60;
      const eHour = endMins / 60;
      const hasConflict = busySlots.some((b) => sHour < b.endHour && eHour > b.startHour);

      sessions.push({
        date: dateStr,
        startTime: toHHMM(startMins),
        endTime: toHHMM(endMins),
        topicId: topic.topicId,
        titleAr: topic.titleAr,
        titleEn: topic.titleEn,
        durationMinutes: chunk,
        priority,
        hasConflict,
      });

      remainingMinutesPerDay[dIdx] -= chunk;
      minsLeft -= chunk;
    }
  }

  return {
    valid: true,
    insufficientTime: totalRequiredMinutes > totalAvailableMinutes,
    totalRequiredMinutes,
    totalAvailableMinutes,
    sessions: sessions.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)),
  };
}

export function isMedicalProgram(programNameAr?: string | null, programNameEn?: string | null, customMajor?: string | null): boolean {
  const combined = `${programNameAr ?? ''} ${programNameEn ?? ''} ${customMajor ?? ''}`.toLowerCase();
  const medicalKeywords = ['طب', 'تمريض', 'صيدلة', 'medicine', 'nursing', 'pharmacy', 'medical'];
  return medicalKeywords.some((kw) => combined.includes(kw));
}

export type BookScopeType =
  | 'all_students'
  | 'university'
  | 'college'
  | 'college_all_majors'
  | 'selected_colleges'
  | 'selected_majors'
  | 'custom_group';

export interface BookEligibilityRule {
  status?: 'draft' | 'published' | 'archived' | string;
  scopeType?: BookScopeType | string | null;
  universityId?: number | null;
  collegeId?: number | null;
  targetCollegeIds?: number[];
  targetProgramIds?: number[];
  customAudienceLabel?: string | null;
  academicLevel?: number | null;
  semesterNumber?: number | null;
}

export interface StudentEligibilityProfile {
  universityId?: number | null;
  collegeId?: number | null;
  programId?: number | null;
  universityNameAr?: string | null;
  universityNameEn?: string | null;
  collegeNameAr?: string | null;
  collegeNameEn?: string | null;
  programNameAr?: string | null;
  programNameEn?: string | null;
  universityCustom?: string | null;
  collegeCustom?: string | null;
  majorCustom?: string | null;
  currentLevel?: number | null;
  currentTerm?: number | null;
  interests?: string[] | null;
}

export function isBookEligibleForStudent(
  book: BookEligibilityRule,
  student: StudentEligibilityProfile | null | undefined
): boolean {
  if (book.status && book.status !== 'published') {
    return false;
  }

  const scope = (book.scopeType || 'all_students') as string;
  if (scope === 'all_students') {
    // Matches any student (including those without an academic profile) unless narrowed by optional level/semester below
  } else if (scope === 'university') {
    if (!book.universityId || !student?.universityId || student.universityId !== book.universityId) {
      return false;
    }
  } else if (scope === 'college' || scope === 'college_all_majors') {
    if (!book.collegeId || !student?.collegeId || student.collegeId !== book.collegeId) {
      return false;
    }
    if (book.universityId && student.universityId !== book.universityId) {
      return false;
    }
  } else if (scope === 'selected_colleges') {
    const allowedColleges = Array.isArray(book.targetCollegeIds) ? book.targetCollegeIds : [];
    if (allowedColleges.length === 0 || !student?.collegeId || !allowedColleges.includes(student.collegeId)) {
      return false;
    }
    if (book.universityId && student.universityId !== book.universityId) {
      return false;
    }
  } else if (scope === 'selected_majors') {
    const allowedPrograms = Array.isArray(book.targetProgramIds) ? book.targetProgramIds : [];
    if (allowedPrograms.length === 0 || !student?.programId || !allowedPrograms.includes(student.programId)) {
      return false;
    }
    if (book.collegeId && student.collegeId !== book.collegeId) {
      return false;
    }
    if (book.universityId && student.universityId !== book.universityId) {
      return false;
    }
  } else if (scope === 'custom_group') {
    const label = (book.customAudienceLabel ?? '').trim().toLowerCase();
    const hasLevelOrTermFilter =
      (book.academicLevel !== null && book.academicLevel !== undefined) ||
      (book.semesterNumber !== null && book.semesterNumber !== undefined);

    if (!student) {
      return false;
    }

    if (label) {
      const tokens = label
        .split(/[,،;|/]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const haystack = [
        student.programNameAr,
        student.programNameEn,
        student.collegeNameAr,
        student.collegeNameEn,
        student.universityNameAr,
        student.universityNameEn,
        student.majorCustom,
        student.collegeCustom,
        student.universityCustom,
        ...(Array.isArray(student.interests) ? student.interests : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (tokens.length === 0 || !tokens.some((t) => haystack.includes(t))) {
        return false;
      }
    } else if (!hasLevelOrTermFilter) {
      return false;
    }
  } else {
    return false;
  }

  if (book.academicLevel !== null && book.academicLevel !== undefined) {
    if (!student?.currentLevel || student.currentLevel !== book.academicLevel) {
      return false;
    }
  }

  if (book.semesterNumber !== null && book.semesterNumber !== undefined) {
    if (!student?.currentTerm || student.currentTerm !== book.semesterNumber) {
      return false;
    }
  }

  return true;
}

export function isBookRelevantToStudent(
  book: BookEligibilityRule & {
    titleAr?: string | null;
    titleEn?: string | null;
    descriptionAr?: string | null;
    descriptionEn?: string | null;
  },
  student: StudentEligibilityProfile | null | undefined
): boolean {
  if (!student || !isBookEligibleForStudent(book, student)) {
    return false;
  }
  const scope = (book.scopeType || 'all_students') as string;
  if (scope !== 'all_students') {
    return true;
  }

  const academicTokens = [
    student.programNameAr,
    student.programNameEn,
    student.majorCustom,
    student.collegeNameAr,
    student.collegeNameEn,
    student.collegeCustom,
  ]
    .filter((v): v is string => Boolean(v && v.trim().length >= 3))
    .map((v) => v.trim().toLowerCase());

  if (academicTokens.length === 0) {
    return false;
  }

  const combinedText = `${book.titleAr ?? ''} ${book.titleEn ?? ''} ${book.descriptionAr ?? ''} ${book.descriptionEn ?? ''}`.toLowerCase();
  return academicTokens.some((token) => combinedText.includes(token));
}

export const MIN_PASSWORD_LENGTH = 8;

export const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password123',
  'qwerty123',
  'qwertyuiop',
  'admin123',
  'admin1234',
  'letmein1',
  'welcome1',
  '00000000',
  '11111111',
  'aaaaaaaa',
  '123456789012345',
  'password1234567',
  'qwertyuiop12345',
  'masar1234567890',
  'admin1234567890',
  'letmein12345678',
  'welcome12345678',
  '000000000000000',
  '111111111111111',
  'aaaaaaaaaaaaaaa',
]);

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'weak' | 'fair' | 'good' | 'strong';
  meetsPolicy: boolean;
  checks: {
    minLength: boolean;
    hasLowercase: boolean;
    hasUppercase: boolean;
    hasDigit: boolean;
    hasSymbol: boolean;
    notCommon: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const pwd = typeof password === 'string' ? password : '';
  const minLength = pwd.length >= MIN_PASSWORD_LENGTH;
  const maxLength = pwd.length <= 256;
  const hasLowercase = /[a-z]/.test(pwd);
  const hasUppercase = /[A-Z]/.test(pwd);
  const hasDigit = /\d/.test(pwd);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(pwd);
  const notCommon = pwd.length > 0 && !COMMON_PASSWORDS.has(pwd.toLowerCase().trim());

  const variety = [hasLowercase, hasUppercase, hasDigit, hasSymbol].filter(Boolean).length;
  const meetsPolicy = minLength && maxLength && notCommon;

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (!pwd || !notCommon || pwd.length < 6) {
    score = 0;
  } else if (!minLength) {
    score = 1;
  } else if (variety >= 3 && (pwd.length >= 12 || variety === 4)) {
    score = 4;
  } else if (variety >= 2 || pwd.length >= 12) {
    score = 3;
  } else {
    score = 2;
  }

  const label: PasswordStrengthResult['label'] =
    score === 4 ? 'strong' : score === 3 ? 'good' : score === 2 ? 'fair' : 'weak';

  return {
    score,
    label,
    meetsPolicy,
    checks: {
      minLength,
      hasLowercase,
      hasUppercase,
      hasDigit,
      hasSymbol,
      notCommon,
    },
  };
}

export interface GpaTrendPointInput {
  id: string;
  labelKind: 'baseline' | 'term' | 'calculation';
  academicYear: number | null;
  termCode: string | null;
  customLabel: string | null;
  cumulativeGpa: number | null;
  semesterGpa: number | null;
  gradingScale: GradingScale;
  isEstimated?: boolean;
}

export interface GpaTrendSummary {
  scale: GradingScale;
  points: Array<{
    id: string;
    labelKind: 'baseline' | 'term' | 'calculation';
    academicYear: number | null;
    termCode: string | null;
    customLabel: string | null;
    value: number;
    semesterValue: number | null;
    isEstimated: boolean;
  }>;
  latestGpa: number | null;
  previousGpa: number | null;
  delta: number | null;
  direction: 'up' | 'down' | 'flat' | 'insufficient';
  minValue: number | null;
  maxValue: number | null;
}

export function buildGpaTrendSummary(params: {
  baseline?: {
    gpa: number | null;
    year: number | null;
    termCode: string | null;
    scale: GradingScale;
  } | null;
  terms: Array<{
    id: number;
    academicYear: number;
    termCode: string;
    semesterGpa: number | null;
    cumulativeGpa: number | null;
    gradingScale: GradingScale;
  }>;
  calculations?: Array<{
    id: number;
    label: string | null;
    semesterResult: number;
    cumulativeResult: number;
    gradingScale: GradingScale;
    isEstimated: boolean;
  }>;
  maxPoints?: number;
}): GpaTrendSummary {
  const maxPoints = Math.max(2, params.maxPoints ?? 8);
  const termsWithGpa = params.terms.filter(
    (t) => t.cumulativeGpa !== null || t.semesterGpa !== null
  );

  const primaryScale: GradingScale =
    termsWithGpa.length > 0
      ? termsWithGpa[termsWithGpa.length - 1].gradingScale
      : params.baseline?.gpa !== null && params.baseline?.gpa !== undefined
      ? params.baseline.scale
      : params.calculations && params.calculations.length > 0
      ? params.calculations[params.calculations.length - 1].gradingScale
      : 'percentage';

  const rawPoints: GpaTrendPointInput[] = [];

  if (
    params.baseline &&
    params.baseline.gpa !== null &&
    params.baseline.gpa !== undefined &&
    params.baseline.scale === primaryScale
  ) {
    rawPoints.push({
      id: 'baseline',
      labelKind: 'baseline',
      academicYear: params.baseline.year,
      termCode: params.baseline.termCode,
      customLabel: null,
      cumulativeGpa: params.baseline.gpa,
      semesterGpa: null,
      gradingScale: primaryScale,
      isEstimated: false,
    });
  }

  for (const tm of termsWithGpa) {
    if (tm.gradingScale !== primaryScale) continue;
    rawPoints.push({
      id: `term-${tm.id}`,
      labelKind: 'term',
      academicYear: tm.academicYear,
      termCode: tm.termCode,
      customLabel: null,
      cumulativeGpa: tm.cumulativeGpa ?? tm.semesterGpa,
      semesterGpa: tm.semesterGpa,
      gradingScale: tm.gradingScale,
      isEstimated: false,
    });
  }

  if (rawPoints.length < 2 && params.calculations && params.calculations.length > 0) {
    for (const calc of params.calculations) {
      if (calc.gradingScale !== primaryScale) continue;
      rawPoints.push({
        id: `calc-${calc.id}`,
        labelKind: 'calculation',
        academicYear: null,
        termCode: null,
        customLabel: calc.label,
        cumulativeGpa: calc.cumulativeResult,
        semesterGpa: calc.semesterResult,
        gradingScale: calc.gradingScale,
        isEstimated: calc.isEstimated,
      });
    }
  }

  const normalized = rawPoints
    .filter((p) => p.cumulativeGpa !== null && Number.isFinite(p.cumulativeGpa))
    .slice(-maxPoints)
    .map((p) => ({
      id: p.id,
      labelKind: p.labelKind,
      academicYear: p.academicYear,
      termCode: p.termCode,
      customLabel: p.customLabel,
      value: roundToDecimals(p.cumulativeGpa!, 2),
      semesterValue: p.semesterGpa !== null && Number.isFinite(p.semesterGpa) ? roundToDecimals(p.semesterGpa, 2) : null,
      isEstimated: Boolean(p.isEstimated),
    }));

  if (normalized.length === 0) {
    return {
      scale: primaryScale,
      points: [],
      latestGpa: null,
      previousGpa: null,
      delta: null,
      direction: 'insufficient',
      minValue: null,
      maxValue: null,
    };
  }

  const latestGpa = normalized[normalized.length - 1].value;
  const previousGpa = normalized.length >= 2 ? normalized[normalized.length - 2].value : null;
  const delta = previousGpa !== null ? roundToDecimals(latestGpa - previousGpa, 2) : null;
  const flatThreshold = primaryScale === 'gpa4' ? 0.01 : 0.05;
  const direction: GpaTrendSummary['direction'] =
    delta === null
      ? 'insufficient'
      : delta >= flatThreshold
      ? 'up'
      : delta <= -flatThreshold
      ? 'down'
      : 'flat';

  const values = normalized.map((p) => p.value);
  return {
    scale: primaryScale,
    points: normalized,
    latestGpa,
    previousGpa,
    delta,
    direction,
    minValue: Math.min(...values),
    maxValue: Math.max(...values),
  };
}

export interface CurrentTermCourseInput {
  id: number;
  courseName: string;
  credits: number;
}

export interface CurrentTermCreditItem {
  id: number;
  courseName: string;
  credits: number;
  sharePercent: number;
}

export interface CurrentTermCreditDistribution {
  termLabel: string | null;
  yearNumber: number | null;
  termNumber: number | null;
  trackingState: 'open' | 'closed' | null;
  totalCourseCredits: number;
  courseCount: number;
  zeroCreditCourseCount: number;
  items: CurrentTermCreditItem[];
  registeredCredits: number | null;
  completedCredits: number | null;
  inProgressCredits: number | null;
  completionPercent: number | null;
  effectiveLoadCredits: number;
  loadBand: 'empty' | 'light' | 'balanced' | 'heavy';
}

export function buildCurrentTermCreditDistribution(params: {
  termLabel?: string | null;
  yearNumber?: number | null;
  termNumber?: number | null;
  trackingState?: 'open' | 'closed' | null;
  registeredCredits?: number | null;
  completedCredits?: number | null;
  courses: CurrentTermCourseInput[];
}): CurrentTermCreditDistribution {
  const positiveCourses = params.courses
    .filter((c) => Number.isFinite(c.credits) && c.credits > 0)
    .sort((a, b) => b.credits - a.credits || a.id - b.id);
  const zeroCreditCourseCount = params.courses.filter(
    (c) => Number.isFinite(c.credits) && c.credits === 0
  ).length;

  const totalCourseCredits = roundToDecimals(
    positiveCourses.reduce((sum, c) => sum + c.credits, 0),
    2
  );

  const items: CurrentTermCreditItem[] = positiveCourses.map((c) => ({
    id: c.id,
    courseName: c.courseName,
    credits: roundToDecimals(c.credits, 2),
    sharePercent: totalCourseCredits > 0 ? roundToDecimals((c.credits / totalCourseCredits) * 100, 1) : 0,
  }));

  const reg =
    params.registeredCredits !== undefined &&
    params.registeredCredits !== null &&
    Number.isFinite(params.registeredCredits)
      ? roundToDecimals(Math.max(0, params.registeredCredits), 2)
      : null;
  const comp =
    params.completedCredits !== undefined &&
    params.completedCredits !== null &&
    Number.isFinite(params.completedCredits)
      ? roundToDecimals(Math.max(0, params.completedCredits), 2)
      : null;

  const inProgressCredits =
    reg !== null ? roundToDecimals(Math.max(reg - (comp ?? 0), 0), 2) : null;
  const completionPercent =
    reg !== null && reg > 0 && comp !== null
      ? roundToDecimals(Math.min(100, (comp / reg) * 100), 1)
      : null;

  const effectiveLoadCredits = totalCourseCredits > 0 ? totalCourseCredits : reg ?? 0;
  const loadBand: CurrentTermCreditDistribution['loadBand'] =
    effectiveLoadCredits <= 0
      ? 'empty'
      : effectiveLoadCredits < 12
      ? 'light'
      : effectiveLoadCredits <= 18
      ? 'balanced'
      : 'heavy';

  return {
    termLabel: params.termLabel ?? null,
    yearNumber: params.yearNumber ?? null,
    termNumber: params.termNumber ?? null,
    trackingState: params.trackingState ?? null,
    totalCourseCredits,
    courseCount: params.courses.length,
    zeroCreditCourseCount,
    items,
    registeredCredits: reg,
    completedCredits: comp,
    inProgressCredits,
    completionPercent,
    effectiveLoadCredits,
    loadBand,
  };
}

export type LibrarySortOption = 'relevant' | 'newest' | 'popular' | 'title_asc';

export interface LibrarySortableResource {
  id: number;
  title_ar: string;
  title_en: string;
  is_relevant?: number | boolean;
  view_count?: number;
  download_count?: number;
  created_at?: string | null;
}

export function sortLibraryBooks<T extends LibrarySortableResource>(
  items: T[],
  sortBy: LibrarySortOption = 'relevant',
  locale: 'ar' | 'en' = 'ar'
): T[] {
  const copy = [...items];
  const engagement = (item: T) => (item.view_count ?? 0) + (item.download_count ?? 0) * 2;
  const relevantScore = (item: T) => (Number(item.is_relevant) ? 1 : 0);

  if (sortBy === 'newest') {
    return copy.sort((a, b) => {
      const timeA = a.created_at ? Date.parse(a.created_at) : 0;
      const timeB = b.created_at ? Date.parse(b.created_at) : 0;
      if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeB !== timeA) {
        return timeB - timeA;
      }
      return b.id - a.id;
    });
  }

  if (sortBy === 'popular') {
    return copy.sort(
      (a, b) =>
        engagement(b) - engagement(a) ||
        relevantScore(b) - relevantScore(a) ||
        b.id - a.id
    );
  }

  if (sortBy === 'title_asc') {
    return copy.sort((a, b) => {
      const titleA = (locale === 'ar' ? a.title_ar : a.title_en) || a.title_en || a.title_ar;
      const titleB = (locale === 'ar' ? b.title_ar : b.title_en) || b.title_en || b.title_ar;
      return titleA.localeCompare(titleB, locale === 'ar' ? 'ar' : 'en') || a.id - b.id;
    });
  }

  return copy.sort(
    (a, b) =>
      relevantScore(b) - relevantScore(a) ||
      engagement(b) - engagement(a) ||
      b.id - a.id
  );
}

export interface CourseTopicProgressSummary {
  courseId: number;
  totalTopics: number;
  completedTopics: number;
  progressPercent: number;
}

export function summarizeCourseLibraryProgress(
  courseIds: number[],
  topics: Array<{ course_id: number; completed: number | boolean }>
): {
  byCourse: Record<number, CourseTopicProgressSummary>;
  totalTopics: number;
  completedTopics: number;
  overallPercent: number;
} {
  const byCourse: Record<number, CourseTopicProgressSummary> = {};
  for (const cid of courseIds) {
    byCourse[cid] = { courseId: cid, totalTopics: 0, completedTopics: 0, progressPercent: 0 };
  }

  let totalTopics = 0;
  let completedTopics = 0;

  for (const t of topics) {
    const bucket = byCourse[t.course_id];
    const done = Number(t.completed) === 1;
    totalTopics += 1;
    if (done) completedTopics += 1;
    if (bucket) {
      bucket.totalTopics += 1;
      if (done) bucket.completedTopics += 1;
    }
  }

  for (const summary of Object.values(byCourse)) {
    summary.progressPercent =
      summary.totalTopics > 0
        ? Math.round((summary.completedTopics / summary.totalTopics) * 100)
        : 0;
  }

  const overallPercent = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;
  return { byCourse, totalTopics, completedTopics, overallPercent };
}

