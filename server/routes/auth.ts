import crypto from 'node:crypto';
import { Router } from 'express';
import { runInTransaction } from '../db.ts';
import {
  auditLog,
  checkRateLimit,
  clearSessionCookie,
  hashPassword,
  requireAuth,
  resetRateLimit,
  setSessionCookie,
  sha256Hex,
  validateNewPassword,
  verifyPassword,
  type AuthenticatedRequest,
} from '../security.ts';
import { getCurrentAcademicProfile, getUserSubscriptionSummary, processDueScheduledJobs } from '../services/activityService.ts';
import { deliverTransactionalEmail, isMailProviderConfigured } from '../services/mailService.ts';

export function createAuthRouter(): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const { fullName, email, password, confirmPassword, locale } = req.body ?? {};
    const cleanName = String(fullName ?? '').trim();
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const cleanLocale = locale === 'en' ? 'en' : 'ar';

    if (!cleanName || cleanName.length < 2 || cleanName.length > 150) {
      res.status(400).json({ error: 'invalid_full_name' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 254) {
      res.status(400).json({ error: 'invalid_email' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'password_mismatch' });
      return;
    }
    const pwPolicy = validateNewPassword(String(password ?? ''));
    if (!pwPolicy.valid) {
      res.status(400).json({ error: pwPolicy.reason });
      return;
    }

    const rl = checkRateLimit(db, `${req.ip}:${cleanEmail}`, 'register', 10, 300);
    if (!rl.allowed) {
      res.status(429).json({ error: 'rate_limited', retryAfterSec: rl.retryAfterSec });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'email_already_exists' });
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const trialEndsIso = new Date(now.getTime() + 21 * 24 * 3600 * 1000).toISOString();
    const passwordHash = hashPassword(String(password));
    const rawVerifyToken = crypto.randomBytes(24).toString('hex');
    const rawSessionToken = crypto.randomBytes(32).toString('hex');

    const userId = runInTransaction(db, () => {
      const uRes = db
        .prepare(
          `INSERT INTO users (full_name, email, password_hash, role, status, email_verified_at, locale, timezone, session_version, terms_version, terms_accepted_at, created_at, updated_at)
           VALUES (?, ?, ?, 'student', 'active', NULL, ?, 'Asia/Gaza', 1, '1.0', ?, ?, ?)`
        )
        .run(cleanName, cleanEmail, passwordHash, cleanLocale, nowIso, nowIso, nowIso);
      const newId = Number(uRes.lastInsertRowid);

      db.prepare('INSERT INTO user_preferences (user_id, updated_at) VALUES (?, ?)').run(newId, nowIso);

      // Atomic 21-day free trial created at account creation
      db.prepare(
        `INSERT INTO subscriptions (user_id, trial_started_at, trial_ends_at, paid_until, auto_renew, created_at, updated_at)
         VALUES (?, ?, ?, NULL, 0, ?, ?)`
      ).run(newId, nowIso, trialEndsIso, nowIso, nowIso);

      db.prepare(
        `INSERT INTO account_tokens (user_id, purpose, token_hash, expires_at, created_at)
         VALUES (?, 'email_verify', ?, ?, ?)`
      ).run(newId, sha256Hex(rawVerifyToken), new Date(now.getTime() + 24 * 3600 * 1000).toISOString(), nowIso);

      const sessExpires = new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString();
      db.prepare(
        `INSERT INTO sessions (user_id, token_hash, session_version, mfa_verified, expires_at, created_at, last_seen_at)
         VALUES (?, ?, 1, 1, ?, ?, ?)`
      ).run(newId, sha256Hex(rawSessionToken), sessExpires, nowIso, nowIso);

      db.prepare(
        `INSERT INTO notifications (user_id, notification_type, title_ar, title_en, message_ar, message_en, action_url, deduplication_key, created_at)
         VALUES (?, 'welcome', 'مرحبًا بك في مسار', 'Welcome to MASAR', 'حسابك جاهز الآن. أكمل التخصيص الأكاديمي للانطلاق في تنظيم خطتك ومقرراتك.', 'Your learning workspace is ready. Complete your academic setup to begin.', '/onboarding', ?, ?)`
      ).run(newId, `welcome-${newId}`, nowIso);

      auditLog(db, newId, 'user_registered', 'user', newId, { locale: cleanLocale });
      return newId;
    });

    try {
      await deliverTransactionalEmail({
        db,
        recipientEmail: cleanEmail,
        recipientName: cleanName,
        purpose: 'email_verify',
        subject: 'Verify your MASAR email',
        bodyText: `Welcome ${cleanName}. Use verification token: ${rawVerifyToken}`,
        actionToken: rawVerifyToken,
      });
    } catch {
      // Email failure must not roll back committed account creation
    }

    setSessionCookie(req, res, rawSessionToken);
    res.status(201).json({
      user: {
        id: userId,
        fullName: cleanName,
        email: cleanEmail,
        role: 'student',
        locale: cleanLocale,
        timezone: 'Asia/Gaza',
        emailVerified: false,
      },
      mailConfigured: isMailProviderConfigured(),
    });
  });

  router.post('/login', (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const { email, password } = req.body ?? {};
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const rawPassword = String(password ?? '');

    if (!cleanEmail || !rawPassword) {
      res.status(400).json({ error: 'missing_credentials' });
      return;
    }

    const rl = checkRateLimit(db, `${req.ip}:${cleanEmail}`, 'login', 10, 300);
    if (!rl.allowed) {
      res.status(429).json({ error: 'rate_limited', retryAfterSec: rl.retryAfterSec });
      return;
    }

    const user = db
      .prepare(
        `SELECT id, full_name, email, password_hash, role, status, email_verified_at, locale, timezone, session_version, must_change_password
         FROM users WHERE email = ?`
      )
      .get(cleanEmail) as
      | {
          id: number;
          full_name: string;
          email: string;
          password_hash: string;
          role: 'student' | 'super_admin';
          status: 'active' | 'suspended';
          email_verified_at: string | null;
          locale: 'ar' | 'en';
          timezone: string;
          session_version: number;
          must_change_password: number;
        }
      | undefined;

    if (!user || !verifyPassword(rawPassword, user.password_hash)) {
      res.status(401).json({ error: 'invalid_credentials' });
      return;
    }

    if (user.status === 'suspended') {
      res.status(403).json({ error: 'account_suspended' });
      return;
    }

    resetRateLimit(db, `${req.ip}:${cleanEmail}`, 'login');

    const now = new Date();
    const nowIso = now.toISOString();
    const rawSessionToken = crypto.randomBytes(32).toString('hex');
    const sessExpires = new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString();
    const mfaVerified = 1;

    db.prepare(
      `INSERT INTO sessions (user_id, token_hash, session_version, mfa_verified, expires_at, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(user.id, sha256Hex(rawSessionToken), user.session_version, mfaVerified, sessExpires, nowIso, nowIso);

    setSessionCookie(req, res, rawSessionToken);
    auditLog(db, user.id, 'user_login', 'user', user.id, { role: user.role, mfaPending: false });

    res.json({
      requiresMfa: false,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        locale: user.locale,
        timezone: user.timezone,
        emailVerified: Boolean(user.email_verified_at),
        mustChangePassword: Boolean(user.must_change_password),
      },
    });
  });

  router.post('/logout', (req, res) => {
    const authReq = req as AuthenticatedRequest;
    if (authReq.authUser) {
      authReq.db.prepare('DELETE FROM sessions WHERE id = ?').run(authReq.authUser.sessionId);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.post('/forgot-password', async (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const cleanEmail = String(req.body?.email ?? '').trim().toLowerCase();
    const rl = checkRateLimit(db, `${req.ip}:${cleanEmail}`, 'forgot_password', 5, 300);
    if (!rl.allowed) {
      res.status(429).json({ error: 'rate_limited', retryAfterSec: rl.retryAfterSec });
      return;
    }

    const user = db.prepare('SELECT id, full_name FROM users WHERE email = ?').get(cleanEmail) as
      | { id: number; full_name: string }
      | undefined;

    if (user) {
      const now = new Date();
      const rawToken = crypto.randomBytes(24).toString('hex');
      const expiresIso = new Date(now.getTime() + 30 * 60 * 1000).toISOString(); // 30 minutes
      db.prepare(
        `INSERT INTO account_tokens (user_id, purpose, token_hash, expires_at, created_at)
         VALUES (?, 'password_reset', ?, ?, ?)`
      ).run(user.id, sha256Hex(rawToken), expiresIso, now.toISOString());

      try {
        await deliverTransactionalEmail({
          db,
          recipientEmail: cleanEmail,
          recipientName: user.full_name,
          purpose: 'password_reset',
          subject: 'MASAR Password Reset',
          bodyText: `Reset token (valid 30 min): ${rawToken}`,
          actionToken: rawToken,
        });
      } catch {
        // Maintain non-enumerating response regardless of mail transport failure
      }
    }

    // Non-enumerating generic response
    res.json({
      ok: true,
      mailConfigured: isMailProviderConfigured(),
      message: 'If an account matches this email, recovery instructions have been issued.',
    });
  });

  router.post('/reset-password', (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const rl = checkRateLimit(db, `${req.ip}`, 'reset_password', 10, 300);
    if (!rl.allowed) {
      res.status(429).json({ error: 'rate_limited', retryAfterSec: rl.retryAfterSec });
      return;
    }
    const { token, newPassword, confirmPassword } = req.body ?? {};
    const rawToken = String(token ?? '').trim();
    if (!rawToken) {
      res.status(400).json({ error: 'invalid_or_expired_token' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'password_mismatch' });
      return;
    }
    const pwCheck = validateNewPassword(String(newPassword ?? ''));
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.reason });
      return;
    }

    const nowIso = new Date().toISOString();
    const tokenRow = db
      .prepare(
        `SELECT id, user_id, expires_at, used_at FROM account_tokens
         WHERE token_hash = ? AND purpose = 'password_reset'`
      )
      .get(sha256Hex(rawToken)) as
      | { id: number; user_id: number; expires_at: string; used_at: string | null }
      | undefined;

    if (!tokenRow || tokenRow.used_at || tokenRow.expires_at <= nowIso) {
      res.status(400).json({ error: 'invalid_or_expired_token' });
      return;
    }

    runInTransaction(db, () => {
      db.prepare('UPDATE account_tokens SET used_at = ? WHERE id = ?').run(nowIso, tokenRow.id);
      db.prepare(
        'UPDATE users SET password_hash = ?, must_change_password = 0, password_changed_at = ?, session_version = session_version + 1, updated_at = ? WHERE id = ?'
      ).run(hashPassword(String(newPassword)), nowIso, nowIso, tokenRow.user_id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(tokenRow.user_id);
      auditLog(db, tokenRow.user_id, 'password_reset_completed', 'user', tokenRow.user_id, {});
    });

    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.post('/verify-email', (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const rl = checkRateLimit(db, `${req.ip}`, 'verify_email', 20, 300);
    if (!rl.allowed) {
      res.status(429).json({ error: 'rate_limited', retryAfterSec: rl.retryAfterSec });
      return;
    }
    const rawToken = String(req.body?.token ?? '').trim();
    if (!rawToken) {
      res.status(400).json({ error: 'invalid_or_expired_token' });
      return;
    }
    const nowIso = new Date().toISOString();
    const tokenRow = db
      .prepare(
        `SELECT id, user_id, expires_at, used_at FROM account_tokens
         WHERE token_hash = ? AND purpose = 'email_verify'`
      )
      .get(sha256Hex(rawToken)) as
      | { id: number; user_id: number; expires_at: string; used_at: string | null }
      | undefined;

    if (!tokenRow || tokenRow.used_at || tokenRow.expires_at <= nowIso) {
      res.status(400).json({ error: 'invalid_or_expired_token' });
      return;
    }

    runInTransaction(db, () => {
      db.prepare('UPDATE account_tokens SET used_at = ? WHERE id = ?').run(nowIso, tokenRow.id);
      db.prepare('UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?').run(
        nowIso,
        nowIso,
        tokenRow.user_id
      );
    });

    res.json({ ok: true });
  });

  router.post('/resend-verification', requireAuth, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;
    const user = authReq.authUser!;
    const rl = checkRateLimit(db, `resend:${user.id}`, 'resend_verify', 5, 300);
    if (!rl.allowed) {
      res.status(429).json({ error: 'rate_limited', retryAfterSec: rl.retryAfterSec });
      return;
    }
    if (user.emailVerifiedAt) {
      res.json({ ok: true, alreadyVerified: true });
      return;
    }
    const now = new Date();
    const rawToken = crypto.randomBytes(24).toString('hex');
    db.prepare(
      `INSERT INTO account_tokens (user_id, purpose, token_hash, expires_at, created_at)
       VALUES (?, 'email_verify', ?, ?, ?)`
    ).run(user.id, sha256Hex(rawToken), new Date(now.getTime() + 24 * 3600 * 1000).toISOString(), now.toISOString());

    let delivered = false;
    try {
      const mailRes = await deliverTransactionalEmail({
        db,
        recipientEmail: user.email,
        recipientName: user.fullName,
        purpose: 'email_verify',
        subject: 'Verify your MASAR email',
        bodyText: `Verification token: ${rawToken}`,
        actionToken: rawToken,
      });
      delivered = mailRes.delivered;
    } catch {
      delivered = false;
    }
    res.json({ ok: true, delivered, mailConfigured: isMailProviderConfigured() });
  });

  // Dev/Test only local mailbox helper (blocked in production)
  router.get('/dev-helpers', (req, res) => {
    if (process.env.NODE_ENV === 'production') {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    const db = (req as AuthenticatedRequest).db;
    const messages = db
      .prepare('SELECT id, recipient_email, purpose, subject, body_text, action_token, created_at FROM test_mailbox ORDER BY id DESC LIMIT 15')
      .all();
    res.json({
      demoMode: true,
      messages,
    });
  });

  router.get('/me', (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const db = authReq.db;

    // Tick due scheduled reminders quietly on authenticated requests
    if (authReq.authUser) {
      processDueScheduledJobs(db);
    }

    const flagsRows = db.prepare('SELECT feature_key, enabled FROM feature_flags').all() as Array<{
      feature_key: string;
      enabled: number;
    }>;
    const featureFlags: Record<string, boolean> = {};
    for (const f of flagsRows) featureFlags[f.feature_key] = Boolean(f.enabled);

    if (!authReq.authUser) {
      res.json({ authenticated: false, featureFlags });
      return;
    }

    const u = authReq.authUser;
    const prefs = db
      .prepare('SELECT notify_reminders, notify_daily_goal, notify_subscription, interests_json, onboarding_skipped FROM user_preferences WHERE user_id = ?')
      .get(u.id) as
      | { notify_reminders: number; notify_daily_goal: number; notify_subscription: number; interests_json: string; onboarding_skipped: number }
      | undefined;

    const profile = u.role === 'student' ? getCurrentAcademicProfile(db, u.id) : null;
    const subscription = u.role === 'student' ? getUserSubscriptionSummary(db, u.id) : null;
    const unreadRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND read_at IS NULL')
      .get(u.id) as { cnt: number };

    res.json({
      authenticated: true,
      user: {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        locale: u.locale,
        timezone: u.timezone,
        emailVerified: Boolean(u.emailVerifiedAt),
        mfaVerified: u.mfaVerified,
        mustChangePassword: u.mustChangePassword,
      },
      preferences: prefs
        ? {
            notifyReminders: Boolean(prefs.notify_reminders),
            notifyDailyGoal: Boolean(prefs.notify_daily_goal),
            notifySubscription: Boolean(prefs.notify_subscription),
            interests: JSON.parse(prefs.interests_json || '[]') as string[],
            onboardingSkipped: Boolean(prefs.onboarding_skipped),
          }
        : null,
      academicProfile: profile,
      subscription,
      unreadNotifications: unreadRow.cnt,
      featureFlags,
    });
  });

  router.get('/bootstrap-status', (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const hasAdmin = Boolean(db.prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1").get());
    const envConfigured = Boolean(process.env.MASAR_ADMIN_EMAIL && process.env.MASAR_ADMIN_PASSWORD);
    res.json({ needsAdminSetup: !hasAdmin && !envConfigured });
  });

  router.post('/bootstrap-admin', (req, res) => {
    const db = (req as AuthenticatedRequest).db;
    const rl = checkRateLimit(db, `${req.ip}`, 'bootstrap_admin', 10, 300);
    if (!rl.allowed) {
      res.status(429).json({ error: 'rate_limited', retryAfterSec: rl.retryAfterSec });
      return;
    }

    const envConfigured = Boolean(process.env.MASAR_ADMIN_EMAIL && process.env.MASAR_ADMIN_PASSWORD);
    if (envConfigured) {
      res.status(403).json({ error: 'admin_already_initialized' });
      return;
    }

    const { fullName, email, password, confirmPassword, locale } = req.body ?? {};
    const cleanName = String(fullName ?? '').trim();
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const cleanLocale = locale === 'en' ? 'en' : 'ar';

    if (!cleanName || cleanName.length < 2 || cleanName.length > 150) {
      res.status(400).json({ error: 'invalid_full_name' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 254) {
      res.status(400).json({ error: 'invalid_email' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'password_mismatch' });
      return;
    }
    const pwPolicy = validateNewPassword(String(password ?? ''));
    if (!pwPolicy.valid) {
      res.status(400).json({ error: pwPolicy.reason });
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const passwordHash = hashPassword(String(password));
    const rawSessionToken = crypto.randomBytes(32).toString('hex');

    let createdId: number | null = null;
    try {
      createdId = runInTransaction(db, () => {
        const hasAdmin = db.prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1").get();
        if (hasAdmin) {
          return null;
        }
        const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
        if (existingEmail) {
          throw new Error('email_already_exists');
        }
        const uRes = db
          .prepare(
            `INSERT INTO users (full_name, email, password_hash, role, status, email_verified_at, locale, timezone, session_version, terms_version, terms_accepted_at, created_at, updated_at)
             VALUES (?, ?, ?, 'super_admin', 'active', ?, ?, 'Asia/Gaza', 1, '1.0', ?, ?, ?)`
          )
          .run(cleanName, cleanEmail, passwordHash, nowIso, cleanLocale, nowIso, nowIso, nowIso);
        const newId = Number(uRes.lastInsertRowid);
        db.prepare(
          'INSERT INTO user_preferences (user_id, notify_reminders, notify_daily_goal, notify_subscription, onboarding_skipped, updated_at) VALUES (?, 0, 0, 0, 1, ?)'
        ).run(newId, nowIso);

        const sessExpires = new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString();
        db.prepare(
          `INSERT INTO sessions (user_id, token_hash, session_version, mfa_verified, expires_at, created_at, last_seen_at)
           VALUES (?, ?, 1, 1, ?, ?, ?)`
        ).run(newId, sha256Hex(rawSessionToken), sessExpires, nowIso, nowIso);

        auditLog(db, newId, 'admin_bootstrapped_first_run', 'user', newId, { email: cleanEmail });
        return newId;
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'email_already_exists') {
        res.status(409).json({ error: 'email_already_exists' });
        return;
      }
      throw err;
    }

    if (createdId === null) {
      res.status(403).json({ error: 'admin_already_initialized' });
      return;
    }

    setSessionCookie(req, res, rawSessionToken);
    res.status(201).json({
      user: {
        id: createdId,
        fullName: cleanName,
        email: cleanEmail,
        role: 'super_admin',
        locale: cleanLocale,
        timezone: 'Asia/Gaza',
        emailVerified: true,
      },
    });
  });

  return router;
}
