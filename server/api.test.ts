import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { createMasarApp } from '../server.ts';
import { computeTotpAtStep, isSafeExternalUrl } from './security.ts';
import { DEMO_ADMIN_TOTP_SECRET } from './seed.ts';

function createTestServer() {
  const tmpDb = path.join(os.tmpdir(), `masar-test-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  const { app, db } = createMasarApp(tmpDb);
  const server = http.createServer(app);
  return new Promise<{
    baseUrl: string;
    db: typeof db;
    close: () => Promise<void>;
  }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        db,
        close: async () => {
          await new Promise<void>((r) => server.close(() => r()));
          db.close();
          if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
          if (fs.existsSync(`${tmpDb}-wal`)) fs.unlinkSync(`${tmpDb}-wal`);
          if (fs.existsSync(`${tmpDb}-shm`)) fs.unlinkSync(`${tmpDb}-shm`);
        },
      });
    });
  });
}

async function apiReq(
  baseUrl: string,
  urlPath: string,
  options: { method?: string; body?: unknown; cookie?: string } = {}
) {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.cookie) {
    headers['Cookie'] = options.cookie;
  }
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  const cookieVal = setCookie ? setCookie.split(';')[0] : options.cookie;
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    // non-json
  }
  return { status: res.status, json, text, cookie: cookieVal };
}

test('Demo seed volumes match exact Section 12.3 specification', async () => {
  const srv = await createTestServer();
  try {
    const count = (tbl: string, where = '') =>
      (srv.db.prepare(`SELECT COUNT(*) AS c FROM ${tbl} ${where}`).get() as { c: number }).c;

    assert.equal(count('universities'), 3);
    assert.equal(count('colleges'), 8);
    assert.equal(count('programs'), 8);
    assert.equal(count('reference_plans'), 8);
    assert.equal(count('courses'), 60);
    assert.equal(count('topics'), 180);
    assert.equal(count('resources'), 300);
    assert.equal(count('learning_paths'), 10);
    assert.equal(count('professional_opportunities', "WHERE type = 'training_course'"), 30);
    assert.equal(count('professional_opportunities', "WHERE type = 'professional_certificate'"), 20);
    assert.equal(count('question_bank'), 200);
    assert.equal(count('guidance_items'), 30);
    assert.equal(count('users', "WHERE role = 'student'"), 8);
    assert.equal(count('users', "WHERE role = 'super_admin'"), 1);
  } finally {
    await srv.close();
  }
});

test('Auth, MFA, RBAC, Medical Dictionary gating, Subscription expiry, and Idempotency', async () => {
  const srv = await createTestServer();
  try {
    // 1. Suspended student8 blocked from login
    const sus = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student8@masar.test', password: 'Masar@Student2026!' },
    });
    assert.equal(sus.status, 403);
    assert.equal(sus.json.error, 'account_suspended');

    // 2. Active MIS student1 logs in
    const st1 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student1@masar.test', password: 'Masar@Student2026!' },
    });
    assert.equal(st1.status, 200);
    assert.ok(st1.cookie);

    // Student1 cannot access admin API (403)
    const st1Admin = await apiReq(srv.baseUrl, '/api/admin/reports', { cookie: st1.cookie });
    assert.equal(st1Admin.status, 403);

    // Student1 (MIS) does NOT get Medical Dictionary items
    const st1Guidance = await apiReq(srv.baseUrl, '/api/guidance', { cookie: st1.cookie });
    assert.equal(st1Guidance.status, 200);
    assert.equal(st1Guidance.json.isMedicalEligible, false);
    assert.equal((st1Guidance.json.medicalDictionary as unknown[]).length, 0);

    // 3. Nursing student3 DOES get Medical Dictionary items
    const st3 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student3@masar.test', password: 'Masar@Student2026!' },
    });
    const st3Guidance = await apiReq(srv.baseUrl, '/api/guidance', { cookie: st3.cookie });
    assert.equal(st3Guidance.status, 200);
    assert.equal(st3Guidance.json.isMedicalEligible, true);
    assert.equal((st3Guidance.json.medicalDictionary as unknown[]).length, 10);

    // 4. Expired trial student5 blocked from paid tools (402) but allowed export & subscription
    const st5 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student5@masar.test', password: 'Masar@Student2026!' },
    });
    const st5Plans = await apiReq(srv.baseUrl, '/api/plans', { cookie: st5.cookie });
    assert.equal(st5Plans.status, 402);
    const st5Export = await apiReq(srv.baseUrl, '/api/profile/export', { cookie: st5.cookie });
    assert.equal(st5Export.status, 200);

    // Simulated checkout renews student5 & prevents duplicate transaction via idempotency key
    const idemKey = 'test-idem-key-1';
    const renew1 = await apiReq(srv.baseUrl, '/api/subscription/simulated-checkout', {
      method: 'POST',
      cookie: st5.cookie,
      body: { idempotencyKey: idemKey, amount: 6, currency: 'USD', explicitConsent: true },
    });
    assert.equal(renew1.status, 200);
    const renew2 = await apiReq(srv.baseUrl, '/api/subscription/simulated-checkout', {
      method: 'POST',
      cookie: st5.cookie,
      body: { idempotencyKey: idemKey, amount: 6, currency: 'USD', explicitConsent: true },
    });
    assert.equal(renew2.status, 200);
    assert.equal(renew2.json.deduplicated, true);

    const st5PlansAfter = await apiReq(srv.baseUrl, '/api/plans', { cookie: st5.cookie });
    assert.equal(st5PlansAfter.status, 200);

    // 5. Super Admin requires TOTP MFA & cannot enable AI flags without provider
    const adm = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@masar.test', password: 'Masar@Admin#2026!Dev' },
    });
    assert.equal(adm.status, 200);
    assert.equal(adm.json.requiresMfa, true);

    // Before MFA verification, /api/admin/reports returns 403 mfa_required
    const admBeforeMfa = await apiReq(srv.baseUrl, '/api/admin/reports', { cookie: adm.cookie });
    assert.equal(admBeforeMfa.status, 403);
    assert.equal(admBeforeMfa.json.error, 'mfa_required');

    const totpCode = computeTotpAtStep(DEMO_ADMIN_TOTP_SECRET, Math.floor(Date.now() / 30_000));
    const admMfa = await apiReq(srv.baseUrl, '/api/auth/admin-mfa', {
      method: 'POST',
      cookie: adm.cookie,
      body: { code: totpCode },
    });
    assert.equal(admMfa.status, 200);

    const admReports = await apiReq(srv.baseUrl, '/api/admin/reports', { cookie: adm.cookie });
    assert.equal(admReports.status, 200);

    // Enabling AI feature flag must be blocked server-side
    const flagRes = await apiReq(srv.baseUrl, '/api/admin/feature-flags/ai_summary', {
      method: 'PATCH',
      cookie: adm.cookie,
      body: { enabled: true },
    });
    assert.equal(flagRes.status, 409);
    assert.equal(flagRes.json.error, 'ai_provider_not_configured');
  } finally {
    await srv.close();
  }
});

test('Security hardening blocks SSRF URLs, unpublished/invalid plan references, and auth token abuse', async () => {
  assert.equal(isSafeExternalUrl('https://coursera.org/learn/ml'), true);
  assert.equal(isSafeExternalUrl('http://[::1]/admin'), false);
  assert.equal(isSafeExternalUrl('http://127.0.0.2/secret'), false);
  assert.equal(isSafeExternalUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeExternalUrl('http://metadata.internal/'), false);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);

  const srv = await createTestServer();
  try {
    const st1 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student1@masar.test', password: 'Masar@Student2026!' },
    });
    assert.equal(st1.status, 200);

    // Unpublished/missing reference plan must return 404 instead of silent empty clone
    const badClone = await apiReq(srv.baseUrl, '/api/plans/clone-reference', {
      method: 'POST',
      cookie: st1.cookie,
      body: { referencePlanId: 999999 },
    });
    assert.equal(badClone.status, 404);
    assert.equal(badClone.json.error, 'reference_plan_not_found');

    // Invalid courseId in personal course creation must return 400 rather than 500 FK error
    const plansRes = await apiReq(srv.baseUrl, '/api/plans', { cookie: st1.cookie });
    const termId = ((plansRes.json.terms as Array<{ id: number }>) ?? [])[0]?.id;
    assert.ok(termId);
    const badCourse = await apiReq(srv.baseUrl, '/api/plans/courses', {
      method: 'POST',
      cookie: st1.cookie,
      body: { termId, courseName: 'Security Probe', credits: 3, courseId: 999999 },
    });
    assert.equal(badCourse.status, 400);
    assert.equal(badCourse.json.error, 'invalid_course');

    // Verify-email rate limiter triggers after max attempts
    for (let i = 0; i < 20; i++) {
      await apiReq(srv.baseUrl, '/api/auth/verify-email', {
        method: 'POST',
        body: { token: `bad-token-${i}` },
      });
    }
    const rlBlocked = await apiReq(srv.baseUrl, '/api/auth/verify-email', {
      method: 'POST',
      body: { token: 'bad-token-21' },
    });
    assert.equal(rlBlocked.status, 429);
    assert.equal(rlBlocked.json.error, 'rate_limited');
  } finally {
    await srv.close();
  }
});
