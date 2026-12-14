import crypto from 'node:crypto';
import { Router } from 'express';
import { runInTransaction } from '../db.ts';
import {
  auditLog,
  checkRateLimit,
  hashPassword,
  requireAuth,
  requireStudent,
  resetRateLimit,
  validateNewPassword,
  verifyPassword,
  type AuthenticatedRequest,
} from '../security.ts';
import {
  getCurrentAcademicProfile,
  getLocalDateString,
  getUserSubscriptionSummary,
  processDueScheduledJobs,
} from '../services/activityService.ts';
import {
  getResourceTargetCollegesMap,
  getResourceTargetProgramsMap,
  getStudentInterests,
} from './learning.ts';
import {
  buildCurrentTermCreditDistribution,
  buildGpaTrendSummary,
  calculateAcademicProgress,
  isBookEligibleForStudent,
  MONTHLY_PRICE_USD,
  summarizeDailyMasar,
  type GradingScale,
  type XpActivityType,
} from '../../src/shared/academicMath.ts';

export function createAccountRouter(): Router {
  const router = Router();

  // M03 Student Dashboard (reads directly from source modules, never invents 0 for unknown GPA)
  router.get('/dashboard', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    processDueScheduledJobs(db);

    const profile = getCurrentAcademicProfile(db, user.id);
    const subscription = getUserSubscriptionSummary(db, user.id);

    // Academic Progress, last reliable GPA, GPA trend & current term credit distribution
    let progressSummary = null;
    let lastReliableGpa: { value: number; scale: GradingScale; sourceLabel: string } | null = null;
    let currentTermLoad = buildCurrentTermCreditDistribution({ courses: [] });
    let settings:
      | {
          target_credits: number | null;
          initial_completed_credits: number | null;
          initial_gpa: number | null;
          grading_scale: GradingScale;
          baseline_year: number | null;
          baseline_term: string | null;
        }
      | undefined;
    let terms: Array<{
      id: number;
      academic_year: number;
      term_code: string;
      tracking_state: 'open' | 'closed';
      registered_credits: number | null;
      completed_credits: number | null;
      cumulative_gpa: number | null;
      semester_gpa: number | null;
      grading_scale: GradingScale;
    }> = [];

    if (profile) {
      settings = db
        .prepare('SELECT * FROM academic_progress_settings WHERE academic_profile_id = ?')
        .get(profile.id) as typeof settings;

      terms = db
        .prepare('SELECT * FROM academic_terms WHERE academic_profile_id = ? ORDER BY academic_year ASC, id ASC')
        .all(profile.id) as unknown as typeof terms;

      progressSummary = calculateAcademicProgress({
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

      const termsNewestFirst = [...terms].reverse();
      const termWithGpa = termsNewestFirst.find((t) => t.cumulative_gpa !== null || t.semester_gpa !== null);
      if (termWithGpa) {
        lastReliableGpa = {
          value: (termWithGpa.cumulative_gpa ?? termWithGpa.semester_gpa)!,
          scale: termWithGpa.grading_scale,
          sourceLabel: `${termWithGpa.academic_year} · ${termWithGpa.term_code}`,
        };
      } else if (settings?.initial_gpa !== null && settings?.initial_gpa !== undefined) {
        lastReliableGpa = {
          value: settings.initial_gpa,
          scale: settings.grading_scale,
          sourceLabel: 'baseline',
        };
      }

      const activeTermRecord =
        termsNewestFirst.find((t) => t.tracking_state === 'open') ?? termsNewestFirst[0] ?? null;

      const plan = db
        .prepare('SELECT id FROM personal_plans WHERE academic_profile_id = ? LIMIT 1')
        .get(profile.id) as { id: number } | undefined;

      let currentPlanTerm:
        | { id: number; year_number: number; term_number: number; title: string | null }
        | undefined;
      if (plan) {
        if (profile.currentLevel && profile.currentTerm) {
          currentPlanTerm = db
            .prepare(
              `SELECT id, year_number, term_number, title
               FROM personal_plan_terms
               WHERE personal_plan_id = ? AND year_number = ? AND term_number = ?
               LIMIT 1`
            )
            .get(plan.id, profile.currentLevel, profile.currentTerm) as typeof currentPlanTerm;
        }
        if (!currentPlanTerm) {
          currentPlanTerm = db
            .prepare(
              `SELECT id, year_number, term_number, title
               FROM personal_plan_terms
               WHERE personal_plan_id = ?
               ORDER BY year_number DESC, term_number DESC, sort_order DESC
               LIMIT 1`
            )
            .get(plan.id) as typeof currentPlanTerm;
        }
      }

      const currentTermCourses = currentPlanTerm
        ? (db
            .prepare(
              `SELECT id, course_name, credits
               FROM personal_courses
               WHERE personal_plan_term_id = ?
               ORDER BY sort_order ASC, id ASC`
            )
            .all(currentPlanTerm.id) as unknown as Array<{
            id: number;
            course_name: string;
            credits: number;
          }>)
        : [];

      currentTermLoad = buildCurrentTermCreditDistribution({
        termLabel: currentPlanTerm?.title ?? null,
        yearNumber: currentPlanTerm?.year_number ?? null,
        termNumber: currentPlanTerm?.term_number ?? null,
        trackingState: activeTermRecord?.tracking_state ?? null,
        registeredCredits: activeTermRecord?.registered_credits ?? null,
        completedCredits: activeTermRecord?.completed_credits ?? null,
        courses: currentTermCourses.map((c) => ({
          id: c.id,
          courseName: c.course_name,
          credits: c.credits,
        })),
      });
    }

    const gpaCalcRows = db
      .prepare(
        `SELECT id, label, semester_result, cumulative_result, grading_scale, is_estimated
         FROM gpa_calculations
         WHERE user_id = ? AND (? IS NULL OR academic_profile_id IS NULL OR academic_profile_id = ?)
         ORDER BY created_at ASC, id ASC
         LIMIT 8`
      )
      .all(user.id, profile?.id ?? null, profile?.id ?? null) as unknown as Array<{
      id: number;
      label: string | null;
      semester_result: number;
      cumulative_result: number;
      grading_scale: GradingScale;
      is_estimated: number;
    }>;

    const gpaTrend = buildGpaTrendSummary({
      baseline: settings
        ? {
            gpa: settings.initial_gpa,
            year: settings.baseline_year,
            termCode: settings.baseline_term,
            scale: settings.grading_scale,
          }
        : null,
      terms: terms.map((t) => ({
        id: t.id,
        academicYear: t.academic_year,
        termCode: t.term_code,
        semesterGpa: t.semester_gpa,
        cumulativeGpa: t.cumulative_gpa,
        gradingScale: t.grading_scale,
      })),
      calculations: gpaCalcRows.map((c) => ({
        id: c.id,
        label: c.label,
        semesterResult: c.semester_result,
        cumulativeResult: c.cumulative_result,
        gradingScale: c.grading_scale,
        isEstimated: Boolean(c.is_estimated),
      })),
    });

    // Upcoming events (next 5 incomplete)
    const upcomingEvents = db
      .prepare(
        `SELECT id, title, event_type, start_at, due_at, local_date, priority
         FROM calendar_events
         WHERE user_id = ? AND completed_at IS NULL
         ORDER BY COALESCE(start_at, due_at, local_date) ASC, id ASC
         LIMIT 5`
      )
      .all(user.id) as Array<{ id: number; event_type: string; local_date: string | null }>;

    // Daily MASAR
    const todayDate = getLocalDateString(user.timezone);
    const logs = db
      .prepare('SELECT activity_type, source_key, activity_date, xp_awarded FROM activity_log WHERE user_id = ?')
      .all(user.id) as Array<{
      activity_type: XpActivityType;
      source_key: string;
      activity_date: string;
      xp_awarded: number;
    }>;
    const goalRows = db
      .prepare('SELECT goal_date, target_activities FROM daily_goals WHERE user_id = ?')
      .all(user.id) as Array<{ goal_date: string; target_activities: number }>;
    const goalsMap: Record<string, number> = {};
    for (const g of goalRows) goalsMap[g.goal_date] = g.target_activities;
    const dailySummary = summarizeDailyMasar(
      logs.map((l) => ({
        activityType: l.activity_type,
        sourceKey: l.source_key,
        activityDate: l.activity_date,
        xpAwarded: l.xp_awarded,
      })),
      goalsMap,
      todayDate,
      3
    );

    // Contextual Mascot state
    const hasExamSoon = upcomingEvents.some((e) => e.event_type === 'exam');
    let mascotMood: 'welcome' | 'streak' | 'exam_soon' | 'trial_ending' = 'welcome';
    if (subscription?.accessState === 'active_trial' && subscription.remainingDays <= 3) {
      mascotMood = 'trial_ending';
    } else if (hasExamSoon) {
      mascotMood = 'exam_soon';
    } else if (dailySummary.currentStreak > 0) {
      mascotMood = 'streak';
    }

    // Quick recommendations (published and eligible for the student's academic context)
    const rawRecs = db
      .prepare(
        `SELECT r.id, r.title_ar, r.title_en, r.resource_type, r.status,
                r.scope_type, r.university_id, r.college_id, r.custom_audience_label,
                r.academic_level, r.semester_number
         FROM resources r
         WHERE r.status = 'published'
         ORDER BY r.id ASC LIMIT 60`
      )
      .all() as Array<{
      id: number;
      title_ar: string;
      title_en: string;
      resource_type: string;
      status: string;
      scope_type: string;
      university_id: number | null;
      college_id: number | null;
      custom_audience_label: string;
      academic_level: number | null;
      semester_number: number | null;
    }>;
    const recIds = rawRecs.map((r) => r.id);
    const targetProgMap = getResourceTargetProgramsMap(db, recIds);
    const targetColMap = getResourceTargetCollegesMap(db, recIds);
    const studentInterests = getStudentInterests(db, user.id);
    const studentContext = profile ? { ...profile, interests: studentInterests } : null;

    const quickRecommendations = rawRecs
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
      .slice(0, 3)
      .map((r) => ({ id: r.id, title_ar: r.title_ar, title_en: r.title_en, resource_type: r.resource_type }));

    res.json({
      profile,
      subscription,
      progressSummary,
      lastReliableGpa,
      gpaTrend,
      currentTermLoad,
      upcomingEvents,
      dailySummary,
      mascotMood,
      quickRecommendations,
    });
  });

  // M14 User Profile & Privacy
  router.put('/profile', requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const { fullName, locale, timezone, notifyReminders, notifyDailyGoal, notifySubscription, interests } = req.body ?? {};

    const cleanName = fullName !== undefined ? String(fullName).trim() : user.fullName;
    const cleanLocale = locale === 'en' ? 'en' : locale === 'ar' ? 'ar' : user.locale;
    let cleanTz = timezone ? String(timezone).trim().slice(0, 64) : user.timezone;
    try {
      Intl.DateTimeFormat(undefined, { timeZone: cleanTz });
    } catch {
      cleanTz = user.timezone;
    }
    if (!cleanName || cleanName.length < 2 || cleanName.length > 150) {
      res.status(400).json({ error: 'invalid_full_name' });
      return;
    }

    const nowIso = new Date().toISOString();
    runInTransaction(db, () => {
      db.prepare('UPDATE users SET full_name = ?, locale = ?, timezone = ?, updated_at = ? WHERE id = ?').run(
        cleanName,
        cleanLocale,
        cleanTz,
        nowIso,
        user.id
      );
      if (user.role === 'student') {
        const cleanInterests = Array.isArray(interests)
          ? interests.slice(0, 20).map((x) => String(x).trim().slice(0, 60)).filter(Boolean)
          : undefined;
        const existing = db.prepare('SELECT * FROM user_preferences WHERE user_id = ?').get(user.id) as
          | { notify_reminders: number; notify_daily_goal: number; notify_subscription: number; interests_json: string }
          | undefined;
        db.prepare(
          `INSERT INTO user_preferences (user_id, notify_reminders, notify_daily_goal, notify_subscription, interests_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id) DO UPDATE SET
             notify_reminders = excluded.notify_reminders,
             notify_daily_goal = excluded.notify_daily_goal,
             notify_subscription = excluded.notify_subscription,
             interests_json = excluded.interests_json,
             updated_at = excluded.updated_at`
        ).run(
          user.id,
          notifyReminders !== undefined ? (notifyReminders ? 1 : 0) : existing?.notify_reminders ?? 1,
          notifyDailyGoal !== undefined ? (notifyDailyGoal ? 1 : 0) : existing?.notify_daily_goal ?? 1,
          notifySubscription !== undefined ? (notifySubscription ? 1 : 0) : existing?.notify_subscription ?? 1,
          cleanInterests !== undefined ? JSON.stringify(cleanInterests) : existing?.interests_json ?? '[]',
          nowIso
        );
      }
    });

    res.json({ ok: true });
  });

  router.post('/profile/change-password', requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const rl = checkRateLimit(db, `pwchange:${user.id}`, 'change_password', 8, 300);
    if (!rl.allowed) {
      res.status(429).json({ error: 'rate_limited', retryAfterSec: rl.retryAfterSec });
      return;
    }
    const { currentPassword, newPassword, confirmPassword } = req.body ?? {};

    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as { password_hash: string };
    if (!verifyPassword(String(currentPassword ?? ''), row.password_hash)) {
      res.status(401).json({ error: 'invalid_current_password' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'password_mismatch' });
      return;
    }
    const check = validateNewPassword(String(newPassword ?? ''));
    if (!check.valid) {
      res.status(400).json({ error: check.reason });
      return;
    }
    if (verifyPassword(String(newPassword), row.password_hash)) {
      res.status(400).json({ error: 'same_password_not_allowed' });
      return;
    }

    resetRateLimit(db, `pwchange:${user.id}`, 'change_password');
    const nowIso = new Date().toISOString();
    runInTransaction(db, () => {
      db.prepare(
        `UPDATE users
         SET password_hash = ?, must_change_password = 0, password_changed_at = ?,
             session_version = session_version + 1, updated_at = ?
         WHERE id = ?`
      ).run(hashPassword(String(newPassword)), nowIso, nowIso, user.id);
      // Keep current session alive on new version, revoke all other sessions
      db.prepare('UPDATE sessions SET session_version = session_version + 1 WHERE id = ?').run(user.sessionId);
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(user.id, user.sessionId);
      auditLog(db, user.id, 'password_changed', 'user', user.id, {});
    });

    res.json({ ok: true, mustChangePassword: false });
  });

  // Always available even when subscription expired (Section 5 M15)
  router.get('/profile/export', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const userId = authReq.authUser!.id;

    const userRow = db
      .prepare('SELECT id, full_name, email, locale, timezone, terms_version, terms_accepted_at, created_at FROM users WHERE id = ?')
      .get(userId);
    const profiles = db.prepare('SELECT * FROM academic_profiles WHERE user_id = ?').all(userId);
    const terms = db
      .prepare(
        `SELECT at.* FROM academic_terms at
         JOIN academic_profiles ap ON ap.id = at.academic_profile_id
         WHERE ap.user_id = ?`
      )
      .all(userId);
    const gpaHistory = db.prepare('SELECT * FROM gpa_calculations WHERE user_id = ?').all(userId);
    const calendarEvents = db.prepare('SELECT * FROM calendar_events WHERE user_id = ?').all(userId);
    const activityLog = db.prepare('SELECT * FROM activity_log WHERE user_id = ?').all(userId);
    const subscription = getUserSubscriptionSummary(db, userId);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="masar-export-user-${userId}.json"`);
    res.send(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          user: userRow,
          academicProfiles: profiles,
          academicTerms: terms,
          gpaCalculations: gpaHistory,
          calendarEvents,
          activityLog,
          subscription,
        },
        null,
        2
      )
    );
  });

  // User requests (support, missing content, broken resource, export, deletion) — allowed even if expired
  router.get('/requests', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const items = authReq.db
      .prepare('SELECT * FROM user_requests WHERE user_id = ? ORDER BY id DESC')
      .all(authReq.authUser!.id);
    res.json({ requests: items });
  });

  router.post('/requests', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const { requestType, subject, description } = req.body ?? {};
    const validTypes = new Set(['missing_content', 'broken_resource', 'support', 'data_export', 'account_deletion']);
    const cleanType = validTypes.has(String(requestType)) ? String(requestType) : 'support';
    const cleanSubj = String(subject ?? '').trim();
    const cleanDesc = String(description ?? '').trim();
    if (!cleanSubj || !cleanDesc) {
      res.status(400).json({ error: 'subject_and_description_required' });
      return;
    }
    const nowIso = new Date().toISOString();
    const ins = db
      .prepare(
        `INSERT INTO user_requests (user_id, request_type, subject, description, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'open', ?, ?)`
      )
      .run(authReq.authUser!.id, cleanType, cleanSubj, cleanDesc, nowIso, nowIso);
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  // M15 Subscription & Simulated Test Checkout
  router.get('/subscription', requireStudent, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const summary = getUserSubscriptionSummary(db, authReq.authUser!.id);
    const transactions = summary
      ? db
          .prepare('SELECT * FROM payment_transactions WHERE subscription_id = ? ORDER BY id DESC')
          .all(summary.subscriptionId)
      : [];
    const simEnabledSetting = db
      .prepare("SELECT setting_value FROM platform_settings WHERE setting_key = 'simulated_payment_enabled'")
      .get() as { setting_value: string } | undefined;

    res.json({
      subscription: summary,
      monthlyPriceUsd: MONTHLY_PRICE_USD,
      transactions,
      simulatedCheckoutAvailable: process.env.NODE_ENV !== 'production' && simEnabledSetting?.setting_value === 'true',
    });
  });

  router.post('/subscription/simulated-checkout', requireStudent, (req, res) => {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({ error: 'simulated_payment_forbidden_in_production' });
      return;
    }

    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const userId = authReq.authUser!.id;
    const { idempotencyKey, amount, currency, simulateOutcome, explicitConsent } = req.body ?? {};

    if (!explicitConsent) {
      res.status(400).json({ error: 'explicit_payment_consent_required' });
      return;
    }
    if (Number(amount) !== MONTHLY_PRICE_USD || String(currency).toUpperCase() !== 'USD') {
      res.status(400).json({ error: 'invalid_amount_or_currency' });
      return;
    }

    const cleanKey = String(idempotencyKey ?? '').trim() || `sim-${userId}-${crypto.randomUUID()}`;
    const sub = db.prepare('SELECT * FROM subscriptions WHERE user_id = ?').get(userId) as
      | { id: number; trial_ends_at: string; paid_until: string | null }
      | undefined;
    if (!sub) {
      res.status(404).json({ error: 'subscription_not_found' });
      return;
    }

    const dup = db
      .prepare('SELECT * FROM payment_transactions WHERE idempotency_key = ?')
      .get(cleanKey) as { id: number; status: string } | undefined;
    if (dup) {
      res.json({ ok: dup.status === 'succeeded', deduplicated: true, transaction: dup });
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const outcome = simulateOutcome === 'fail' ? 'failed' : 'succeeded';

    const txId = runInTransaction(db, () => {
      const ins = db
        .prepare(
          `INSERT INTO payment_transactions
           (subscription_id, provider, provider_transaction_id, idempotency_key, transaction_type, amount, currency, status, is_simulated, paid_at, created_at)
           VALUES (?, 'simulated_demo', ?, ?, 'charge', ?, 'USD', ?, 1, ?, ?)`
        )
        .run(
          sub.id,
          `SIM-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
          cleanKey,
          MONTHLY_PRICE_USD,
          outcome,
          outcome === 'succeeded' ? nowIso : null,
          nowIso
        );

      if (outcome === 'succeeded') {
        const baseMs = Math.max(
          now.getTime(),
          sub.paid_until ? Date.parse(sub.paid_until) : 0,
          Date.parse(sub.trial_ends_at)
        );
        const newPaidUntil = new Date(baseMs + 30 * 24 * 3600 * 1000).toISOString();
        db.prepare('UPDATE subscriptions SET paid_until = ?, updated_at = ? WHERE id = ?').run(newPaidUntil, nowIso, sub.id);
        db.prepare(
          `INSERT OR IGNORE INTO notifications
           (user_id, notification_type, title_ar, title_en, message_ar, message_en, action_url, deduplication_key, created_at)
           VALUES (?, 'subscription', 'تم تفعيل التجديد التجريبي المحاكى', 'Simulated Subscription Renewed', 'تم تمديد اشتراك مسار 30 يومًا في وضع المحاكاة الاختبارية.', 'Your MASAR workspace has been extended for 30 days (Simulated Test Checkout).', '/subscription', ?, ?)`
        ).run(userId, `sub-renew-${cleanKey}`, nowIso);
      }

      auditLog(db, userId, `simulated_checkout_${outcome}`, 'subscription', sub.id, { amount: MONTHLY_PRICE_USD, currency: 'USD' });
      return Number(ins.lastInsertRowid);
    });

    res.status(outcome === 'succeeded' ? 200 : 402).json({
      ok: outcome === 'succeeded',
      transactionId: txId,
      subscription: getUserSubscriptionSummary(db, userId),
    });
  });

  return router;
}
