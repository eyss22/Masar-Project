import type { DatabaseSync } from 'node:sqlite';
import { runInTransaction } from '../db.ts';
import {
  evaluateSubscriptionStatus,
  isMedicalProgram,
  XP_POLICY,
  type XpActivityType,
} from '../../src/shared/academicMath.ts';

export function getLocalDateString(timezone: string, date = new Date()): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Asia/Gaza',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const formatted = fmt.format(date);
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted;
  } catch {
    // fallback to UTC date
  }
  return date.toISOString().slice(0, 10);
}

export function awardXpActivity(
  db: DatabaseSync,
  userId: number,
  activityType: Exclude<XpActivityType, 'daily_goal_bonus'>,
  sourceKey: string,
  timezone: string
): { awarded: boolean; xpAwarded: number; bonusAwarded: boolean } {
  const todayDate = getLocalDateString(timezone);
  const xp = XP_POLICY[activityType];
  const nowIso = new Date().toISOString();

  return runInTransaction(db, () => {
    const existing = db
      .prepare('SELECT id FROM activity_log WHERE user_id = ? AND activity_type = ? AND source_key = ?')
      .get(userId, activityType, sourceKey);
    if (existing) {
      return { awarded: false, xpAwarded: 0, bonusAwarded: false };
    }

    db.prepare(
      `INSERT INTO activity_log (user_id, activity_type, source_key, activity_date, xp_awarded, timezone, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(userId, activityType, sourceKey, todayDate, xp, timezone, nowIso);

    // Check daily goal achievement
    const goalRow = db
      .prepare('SELECT target_activities FROM daily_goals WHERE user_id = ? AND goal_date = ?')
      .get(userId, todayDate) as { target_activities: number } | undefined;
    const target = goalRow?.target_activities ?? 3;

    const countRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM activity_log
         WHERE user_id = ? AND activity_date = ? AND activity_type != 'daily_goal_bonus'`
      )
      .get(userId, todayDate) as { cnt: number };

    let bonusAwarded = false;
    if (countRow.cnt >= target) {
      const bonusKey = `bonus:${todayDate}`;
      const existingBonus = db
        .prepare("SELECT id FROM activity_log WHERE user_id = ? AND activity_type = 'daily_goal_bonus' AND source_key = ?")
        .get(userId, bonusKey);
      if (!existingBonus) {
        db.prepare(
          `INSERT INTO activity_log (user_id, activity_type, source_key, activity_date, xp_awarded, timezone, created_at)
           VALUES (?, 'daily_goal_bonus', ?, ?, ?, ?, ?)`
        ).run(userId, bonusKey, todayDate, XP_POLICY.daily_goal_bonus, timezone, nowIso);
        bonusAwarded = true;
      }
    }

    return { awarded: true, xpAwarded: xp, bonusAwarded };
  });
}

export interface StudentProfileDetails {
  id: number;
  userId: number;
  programId: number | null;
  collegeId: number | null;
  universityId: number | null;
  degreeId: number | null;
  degreeCode: string | null;
  degreeNameAr: string | null;
  degreeNameEn: string | null;
  programNameAr: string | null;
  programNameEn: string | null;
  collegeNameAr: string | null;
  collegeNameEn: string | null;
  universityNameAr: string | null;
  universityNameEn: string | null;
  universityCustom: string | null;
  collegeCustom: string | null;
  majorCustom: string | null;
  admissionYear: number | null;
  currentLevel: number | null;
  currentTerm: number | null;
  isMedical: boolean;
}

export function getCurrentAcademicProfile(db: DatabaseSync, userId: number): StudentProfileDetails | null {
  const row = db
    .prepare(
      `SELECT ap.id, ap.user_id, ap.program_id, ap.degree_id, ap.university_custom, ap.college_custom, ap.major_custom,
              ap.admission_year, ap.current_level, ap.current_term,
              d.code AS degree_code, d.name_ar AS degree_name_ar, d.name_en AS degree_name_en,
              p.name_ar AS program_name_ar, p.name_en AS program_name_en,
              c.id AS college_id, c.name_ar AS college_name_ar, c.name_en AS college_name_en,
              u.id AS university_id, u.name_ar AS university_name_ar, u.name_en AS university_name_en
       FROM academic_profiles ap
       LEFT JOIN academic_degrees d ON d.id = ap.degree_id
       LEFT JOIN programs p ON p.id = ap.program_id
       LEFT JOIN colleges c ON c.id = p.college_id
       LEFT JOIN universities u ON u.id = c.university_id
       WHERE ap.user_id = ? AND ap.status = 'current'
       ORDER BY ap.id DESC LIMIT 1`
    )
    .get(userId) as
    | {
        id: number;
        user_id: number;
        program_id: number | null;
        college_id: number | null;
        university_id: number | null;
        degree_id: number | null;
        university_custom: string | null;
        college_custom: string | null;
        major_custom: string | null;
        admission_year: number | null;
        current_level: number | null;
        current_term: number | null;
        degree_code: string | null;
        degree_name_ar: string | null;
        degree_name_en: string | null;
        program_name_ar: string | null;
        program_name_en: string | null;
        college_name_ar: string | null;
        college_name_en: string | null;
        university_name_ar: string | null;
        university_name_en: string | null;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    programId: row.program_id,
    collegeId: row.college_id,
    universityId: row.university_id,
    degreeId: row.degree_id,
    degreeCode: row.degree_code,
    degreeNameAr: row.degree_name_ar,
    degreeNameEn: row.degree_name_en,
    programNameAr: row.program_name_ar,
    programNameEn: row.program_name_en,
    collegeNameAr: row.college_name_ar,
    collegeNameEn: row.college_name_en,
    universityNameAr: row.university_name_ar,
    universityNameEn: row.university_name_en,
    universityCustom: row.university_custom,
    collegeCustom: row.college_custom,
    majorCustom: row.major_custom,
    admissionYear: row.admission_year,
    currentLevel: row.current_level,
    currentTerm: row.current_term,
    isMedical: isMedicalProgram(row.program_name_ar, row.program_name_en, row.major_custom),
  };
}

export function getUserSubscriptionSummary(db: DatabaseSync, userId: number) {
  const sub = db
    .prepare('SELECT id, trial_started_at, trial_ends_at, paid_until, auto_renew FROM subscriptions WHERE user_id = ?')
    .get(userId) as
    | { id: number; trial_started_at: string; trial_ends_at: string; paid_until: string | null; auto_renew: number }
    | undefined;

  if (!sub) return null;

  const txRow = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM payment_transactions WHERE subscription_id = ? AND status = 'succeeded' AND is_simulated = 1"
    )
    .get(sub.id) as { cnt: number };

  const evalRes = evaluateSubscriptionStatus(
    {
      trialStartedAt: sub.trial_started_at,
      trialEndsAt: sub.trial_ends_at,
      paidUntil: sub.paid_until,
      autoRenew: Boolean(sub.auto_renew),
    },
    Date.now(),
    txRow.cnt > 0
  );

  return {
    subscriptionId: sub.id,
    trialStartedAt: sub.trial_started_at,
    trialEndsAt: sub.trial_ends_at,
    paidUntil: sub.paid_until,
    autoRenew: Boolean(sub.auto_renew),
    ...evalRes,
  };
}

export function processDueScheduledJobs(db: DatabaseSync): number {
  const nowIso = new Date().toISOString();
  const dueJobs = db
    .prepare(
      `SELECT id, job_type, payload_json, deduplication_key
       FROM scheduled_jobs
       WHERE status = 'pending' AND scheduled_at <= ?
       ORDER BY scheduled_at ASC LIMIT 25`
    )
    .all(nowIso) as Array<{ id: number; job_type: string; payload_json: string; deduplication_key: string }>;

  let processed = 0;
  for (const job of dueJobs) {
    try {
      const payload = JSON.parse(job.payload_json) as { userId: number; eventId?: number };
      if (job.job_type === 'event_reminder' && payload.eventId) {
        const ev = db
          .prepare('SELECT id, user_id, title, start_at, due_at, completed_at FROM calendar_events WHERE id = ?')
          .get(payload.eventId) as
          | { id: number; user_id: number; title: string; start_at: string | null; due_at: string | null; completed_at: string | null }
          | undefined;
        if (ev && !ev.completed_at) {
          db.prepare(
            `INSERT OR IGNORE INTO notifications (user_id, notification_type, title_ar, title_en, message_ar, message_en, action_url, deduplication_key, created_at)
             VALUES (?, 'reminder', ?, ?, ?, ?, '/calendar', ?, ?)`
          ).run(
            ev.user_id,
            `تذكير: ${ev.title}`,
            `Reminder: ${ev.title}`,
            `لديك موعد قادم في التقويم: ${ev.title}`,
            `Upcoming calendar event: ${ev.title}`,
            job.deduplication_key,
            nowIso
          );
        }
      }
      db.prepare("UPDATE scheduled_jobs SET status = 'completed', completed_at = ? WHERE id = ?").run(nowIso, job.id);
      processed++;
    } catch (err) {
      db.prepare("UPDATE scheduled_jobs SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE id = ?").run(
        String(err),
        job.id
      );
    }
  }
  return processed;
}
