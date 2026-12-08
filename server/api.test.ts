import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { createMasarApp } from '../server.ts';
import { isSafeExternalUrl } from './security.ts';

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

    // 5. Super Admin signs in directly without TOTP & cannot enable AI flags without provider
    const adm = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@masar.test', password: 'Masar@Admin#2026!Dev' },
    });
    assert.equal(adm.status, 200);
    assert.equal(adm.json.requiresMfa, false);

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

test('Targeted academic books enforce eligibility, block unauthorized files, reject unsafe uploads, and prevent duplicate catalog entries', async () => {
  const srv = await createTestServer();
  try {
    // Login as super admin
    const adm = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@masar.test', password: 'Masar@Admin#2026!Dev' },
    });
    assert.equal(adm.status, 200);

    const cat = await apiReq(srv.baseUrl, '/api/admin/catalog', { cookie: adm.cookie });
    assert.equal(cat.status, 200);
    const universities = cat.json.universities as Array<{ id: number; name_en: string }>;
    const colleges = cat.json.colleges as Array<{ id: number; university_id: number; name_en: string }>;
    const programs = cat.json.programs as Array<{ id: number; college_id: number; degree_id: number; name_en: string }>;

    // Student1 is MIS (college of IT & Business at uni 1, level 3, term 1)
    // Student2 is Software Engineering (same college, level 3, term 1)
    // Student3 is Nursing (uni 2, medical college, level 3, term 1)
    const st1 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student1@masar.test', password: 'Masar@Student2026!' },
    });
    const st2 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student2@masar.test', password: 'Masar@Student2026!' },
    });
    const st3 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student3@masar.test', password: 'Masar@Student2026!' },
    });

    const st1Me = await apiReq(srv.baseUrl, '/api/auth/me', { cookie: st1.cookie });
    const st1Profile = st1Me.json.academicProfile as { universityId: number; collegeId: number; programId: number; currentLevel: number; currentTerm: number };
    assert.ok(st1Profile.universityId);
    assert.ok(st1Profile.collegeId);
    assert.ok(st1Profile.programId);

    // Duplicate university entry blocked
    const dupUni = await apiReq(srv.baseUrl, '/api/admin/universities', {
      method: 'POST',
      cookie: adm.cookie,
      body: { countryId: 1, nameAr: 'جامعة مكررة', nameEn: universities[0].name_en, status: 'published' },
    });
    assert.equal(dupUni.status, 409);
    assert.equal(dupUni.json.error, 'duplicate_catalog_entry');

    // Reject unsafe fake PDF upload
    const badPdfRes = await apiReq(srv.baseUrl, '/api/admin/books', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        title: 'Unsafe File Probe',
        description: 'Testing magic bytes',
        scopeType: 'all_students',
        status: 'published',
        pdfUpload: {
          fileName: 'evil.pdf',
          base64Data: Buffer.from('<script>alert(1)</script>').toString('base64'),
        },
      },
    });
    assert.equal(badPdfRes.status, 400);
    assert.equal(badPdfRes.json.error, 'unsupported_or_unsafe_file_type');

    // Create valid PDF + PNG cover targeted strictly to student1's programId + level 3 + term 1
    const samplePdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n').toString('base64');
    const samplePngBase64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]).toString('base64');

    const createTargeted = await apiReq(srv.baseUrl, '/api/admin/books', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        titleAr: 'مرجع نظم المعلومات الموجه',
        titleEn: 'Targeted MIS Systems Book',
        descriptionAr: 'كتاب مخصص لطلبة نظم المعلومات',
        descriptionEn: 'Exclusive MIS reference',
        scopeType: 'selected_majors',
        universityId: st1Profile.universityId,
        collegeId: st1Profile.collegeId,
        programIds: [st1Profile.programId],
        academicLevel: st1Profile.currentLevel,
        semesterNumber: st1Profile.currentTerm,
        status: 'published',
        pdfUpload: { fileName: 'mis-ref.pdf', base64Data: samplePdfBase64 },
        coverUpload: { fileName: 'cover.png', base64Data: samplePngBase64 },
      },
    });
    assert.equal(createTargeted.status, 201);
    const targetedId = (createTargeted.json.book as { id: number }).id;

    // Create draft book (hidden from everyone)
    const createDraft = await apiReq(srv.baseUrl, '/api/admin/books', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        title: 'Unpublished Draft Book',
        scopeType: 'all_students',
        status: 'draft',
      },
    });
    assert.equal(createDraft.status, 201);
    const draftId = (createDraft.json.book as { id: number }).id;

    // Create university-wide book for st1's university (visible to both st1 and st2, NOT st3)
    const createUniBook = await apiReq(srv.baseUrl, '/api/admin/books', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        title: 'University Shared Guide',
        scopeType: 'university',
        universityId: st1Profile.universityId,
        status: 'published',
      },
    });
    assert.equal(createUniBook.status, 201);
    const uniBookId = (createUniBook.json.book as { id: number }).id;

    // Create college-wide book for st1's college (visible to st1, NOT st2 in different college, NOT st3)
    const createCollegeBook = await apiReq(srv.baseUrl, '/api/admin/books', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        title: 'College Shared IT Reference',
        scopeType: 'college_all_majors',
        universityId: st1Profile.universityId,
        collegeId: st1Profile.collegeId,
        status: 'published',
      },
    });
    assert.equal(createCollegeBook.status, 201);
    const collegeBookId = (createCollegeBook.json.book as { id: number }).id;

    // Student1 sees targeted book + college book + uni book, NOT draft
    const st1Lib = await apiReq(srv.baseUrl, '/api/library', { cookie: st1.cookie });
    const st1BookIds = (st1Lib.json.books as Array<{ id: number }>).map((b) => b.id);
    assert.ok(st1BookIds.includes(targetedId));
    assert.ok(st1BookIds.includes(collegeBookId));
    assert.ok(st1BookIds.includes(uniBookId));
    assert.ok(!st1BookIds.includes(draftId));
    assert.equal((st1Lib.json.books as Array<{ id: number }>).length >= 63, true); // 60 seeded books preserved + 3 eligible

    // Student2 (same university, different college) sees uniBookId, NOT collegeBookId or targetedId
    const st2Lib = await apiReq(srv.baseUrl, '/api/library', { cookie: st2.cookie });
    const st2BookIds = (st2Lib.json.books as Array<{ id: number }>).map((b) => b.id);
    assert.ok(st2BookIds.includes(uniBookId));
    assert.ok(!st2BookIds.includes(collegeBookId));
    assert.ok(!st2BookIds.includes(targetedId));

    // Student3 (Nursing, uni 2) sees NONE of targetedId, collegeBookId, or uniBookId
    const st3Lib = await apiReq(srv.baseUrl, '/api/library', { cookie: st3.cookie });
    const st3BookIds = (st3Lib.json.books as Array<{ id: number }>).map((b) => b.id);
    assert.ok(!st3BookIds.includes(targetedId));
    assert.ok(!st3BookIds.includes(collegeBookId));
    assert.ok(!st3BookIds.includes(uniBookId));

    // Direct URL blocking: student2 and student3 receive 403 on targeted PDF/cover/download, and 404 on draft
    const st2DirectView = await apiReq(srv.baseUrl, `/api/library/resources/${targetedId}/view`, { cookie: st2.cookie });
    assert.equal(st2DirectView.status, 403);
    assert.equal(st2DirectView.json.error, 'book_access_forbidden');

    const st3DirectDownload = await apiReq(srv.baseUrl, `/api/library/resources/${collegeBookId}/download`, { cookie: st3.cookie });
    assert.equal(st3DirectDownload.status, 403);

    const st1DraftView = await apiReq(srv.baseUrl, `/api/library/resources/${draftId}/view`, { cookie: st1.cookie });
    assert.equal(st1DraftView.status, 404);

    // Authorized Student1 can view cover, view PDF (increments view_count), and download (increments download_count)
    const st1Cover = await apiReq(srv.baseUrl, `/api/library/resources/${targetedId}/cover`, { cookie: st1.cookie });
    assert.equal(st1Cover.status, 200);
    const st1View = await apiReq(srv.baseUrl, `/api/library/resources/${targetedId}/view`, { cookie: st1.cookie });
    assert.equal(st1View.status, 200);
    assert.ok(st1View.text.startsWith('%PDF-1.4'));
    const st1Dl = await apiReq(srv.baseUrl, `/api/library/resources/${targetedId}/download`, { cookie: st1.cookie });
    assert.equal(st1Dl.status, 200);

    // Verify counts incremented in Admin Books table
    const admBooks = await apiReq(srv.baseUrl, `/api/admin/books?collegeId=${st1Profile.collegeId}`, { cookie: adm.cookie });
    const foundTarget = (admBooks.json.books as Array<{ id: number; view_count: number; download_count: number }>).find(
      (b) => b.id === targetedId
    );
    assert.equal(foundTarget?.view_count, 1);
    assert.equal(foundTarget?.download_count, 1);

    // Confirm colleges/programs variables used cleanly
    assert.ok(colleges.length >= 8 && programs.length >= 8);

    // Delete targeted book removes it cleanly
    const delRes = await apiReq(srv.baseUrl, `/api/admin/books/${targetedId}`, { method: 'DELETE', cookie: adm.cookie });
    assert.equal(delRes.status, 200);
  } finally {
    await srv.close();
  }
});

test('Admin user password edit & temp reset enforce role hierarchy, revoke sessions, force change gate, and sanitize audit logs', async () => {
  const srv = await createTestServer();
  try {
    // Student 4 logs in (capture active session cookie before reset)
    const st4Before = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student4@masar.test', password: 'Masar@Student2026!' },
    });
    assert.equal(st4Before.status, 200);

    // Student cannot invoke admin password endpoint
    const st4Attempt = await apiReq(srv.baseUrl, '/api/admin/users/2/password', {
      method: 'POST',
      cookie: st4Before.cookie,
      body: { mode: 'generate' },
    });
    assert.equal(st4Attempt.status, 403);

    // Admin logs in
    const adm = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@masar.test', password: 'Masar@Admin#2026!Dev' },
    });
    assert.equal(adm.status, 200);

    const usersRes = await apiReq(srv.baseUrl, '/api/admin/users', { cookie: adm.cookie });
    const users = usersRes.json.users as Array<{ id: number; email: string; role: string }>;
    const adminUser = users.find((u) => u.role === 'super_admin')!;
    const student4 = users.find((u) => u.email === 'student4@masar.test')!;

    // Role hierarchy guard: cannot modify super_admin via user management password endpoint
    const modifyAdmin = await apiReq(srv.baseUrl, `/api/admin/users/${adminUser.id}/password`, {
      method: 'POST',
      cookie: adm.cookie,
      body: { mode: 'generate' },
    });
    assert.equal(modifyAdmin.status, 403);
    assert.equal(modifyAdmin.json.error, 'cannot_modify_higher_or_equal_role');

    // Admin resets student4 password with generated one-time temporary password & force change
    const resetRes = await apiReq(srv.baseUrl, `/api/admin/users/${student4.id}/password`, {
      method: 'POST',
      cookie: adm.cookie,
      body: { mode: 'generate', forceChangeOnNextLogin: true },
    });
    assert.equal(resetRes.status, 200);
    const tempPassword = String(resetRes.json.temporaryPassword ?? '');
    assert.ok(tempPassword.length >= 16);

    // Old student4 session must now be invalidated!
    const st4OldCheck = await apiReq(srv.baseUrl, '/api/auth/me', { cookie: st4Before.cookie });
    assert.equal(st4OldCheck.json.authenticated, false);

    // Old password rejected
    const st4OldPwLogin = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student4@masar.test', password: 'Masar@Student2026!' },
    });
    assert.equal(st4OldPwLogin.status, 401);

    // Login with generated temporary password succeeds with mustChangePassword = true
    const st4TempLogin = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student4@masar.test', password: tempPassword },
    });
    assert.equal(st4TempLogin.status, 200);
    assert.equal((st4TempLogin.json.user as { mustChangePassword: boolean }).mustChangePassword, true);

    // Student tools are blocked server-side until password is changed!
    const blockedLib = await apiReq(srv.baseUrl, '/api/library', { cookie: st4TempLogin.cookie });
    assert.equal(blockedLib.status, 403);
    assert.equal(blockedLib.json.error, 'password_change_required');

    // Student changes password to a new personal password (cannot reuse tempPassword)
    const reuseAttempt = await apiReq(srv.baseUrl, '/api/profile/change-password', {
      method: 'POST',
      cookie: st4TempLogin.cookie,
      body: { currentPassword: tempPassword, newPassword: tempPassword, confirmPassword: tempPassword },
    });
    assert.equal(reuseAttempt.status, 400);
    assert.equal(reuseAttempt.json.error, 'same_password_not_allowed');

    const newPersonalPw = 'Masar!StudentNew#2026';
    const changePw = await apiReq(srv.baseUrl, '/api/profile/change-password', {
      method: 'POST',
      cookie: st4TempLogin.cookie,
      body: { currentPassword: tempPassword, newPassword: newPersonalPw, confirmPassword: newPersonalPw },
    });
    assert.equal(changePw.status, 200);
    assert.equal(changePw.json.mustChangePassword, false);

    // Student tools now unlock cleanly!
    const unlockedLib = await apiReq(srv.baseUrl, '/api/library', { cookie: st4TempLogin.cookie });
    assert.equal(unlockedLib.status, 200);

    // Audit log contains event without plaintext passwords
    const logsRes = await apiReq(srv.baseUrl, '/api/admin/audit-logs', { cookie: adm.cookie });
    const logsJson = JSON.stringify(logsRes.json.logs);
    assert.ok(!logsJson.includes(tempPassword));
    assert.ok(!logsJson.includes(newPersonalPw));
    assert.ok(logsJson.includes('admin_password_reset_generated'));

    // Registration password policy: rejects < 8 chars and common passwords, accepts valid 8-char password
    const shortReg = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Short Pass User', email: 'shortpass@masar.test', password: 'Ab@1234', confirmPassword: 'Ab@1234' },
    });
    assert.equal(shortReg.status, 400);
    assert.equal(shortReg.json.error, 'password_too_short');

    const commonReg = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Common Pass User', email: 'commonpass@masar.test', password: 'password123', confirmPassword: 'password123' },
    });
    assert.equal(commonReg.status, 400);
    assert.equal(commonReg.json.error, 'password_too_common');

    const validEightReg = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Eight Char Student', email: 'eightchar@masar.test', password: 'Masar@26', confirmPassword: 'Masar@26' },
    });
    assert.equal(validEightReg.status, 201);
  } finally {
    await srv.close();
  }
});

test('Production mode seeds reference degrees and locks first-run Super Admin bootstrap once initialized', async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevAllow = process.env.ALLOW_DEMO_SEED;
  process.env.NODE_ENV = 'production';
  process.env.ALLOW_DEMO_SEED = 'false';

  const srv = await createTestServer();
  try {
    const degCount = (srv.db.prepare('SELECT COUNT(*) AS c FROM academic_degrees').get() as { c: number }).c;
    assert.equal(degCount, 3);

    const userCount = (srv.db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
    assert.equal(userCount, 0);

    const statusBefore = await apiReq(srv.baseUrl, '/api/auth/bootstrap-status');
    assert.equal(statusBefore.status, 200);
    assert.equal(statusBefore.json.needsAdminSetup, true);

    const boot = await apiReq(srv.baseUrl, '/api/auth/bootstrap-admin', {
      method: 'POST',
      body: {
        fullName: 'Production Owner',
        email: 'owner@masar.example',
        password: 'ProdOwner#2026',
        confirmPassword: 'ProdOwner#2026',
      },
    });
    assert.equal(boot.status, 201);
    assert.equal((boot.json.user as { role: string }).role, 'super_admin');

    const statusAfter = await apiReq(srv.baseUrl, '/api/auth/bootstrap-status');
    assert.equal(statusAfter.status, 200);
    assert.equal(statusAfter.json.needsAdminSetup, false);

    const secondBoot = await apiReq(srv.baseUrl, '/api/auth/bootstrap-admin', {
      method: 'POST',
      body: {
        fullName: 'Attacker Admin',
        email: 'attacker@masar.example',
        password: 'Attacker#2026',
        confirmPassword: 'Attacker#2026',
      },
    });
    assert.equal(secondBoot.status, 403);
    assert.equal(secondBoot.json.error, 'admin_already_initialized');
  } finally {
    await srv.close();
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevAllow === undefined) delete process.env.ALLOW_DEMO_SEED;
    else process.env.ALLOW_DEMO_SEED = prevAllow;
  }
});

test('Flexible Library works with ZERO universities/colleges/majors, supports independent category CRUD, and exposes general books to students without university profile', async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevAllow = process.env.ALLOW_DEMO_SEED;
  process.env.NODE_ENV = 'production';
  process.env.ALLOW_DEMO_SEED = 'false';

  const srv = await createTestServer();
  try {
    // Confirm ZERO universities, colleges, and programs exist in DB
    assert.equal((srv.db.prepare('SELECT COUNT(*) AS c FROM universities').get() as { c: number }).c, 0);
    assert.equal((srv.db.prepare('SELECT COUNT(*) AS c FROM colleges').get() as { c: number }).c, 0);
    assert.equal((srv.db.prepare('SELECT COUNT(*) AS c FROM programs').get() as { c: number }).c, 0);

    // Bootstrap first-run Super Admin & log in
    const boot = await apiReq(srv.baseUrl, '/api/auth/bootstrap-admin', {
      method: 'POST',
      body: {
        fullName: 'Library Admin',
        email: 'libadmin@masar.example',
        password: 'LibAdmin#2026',
        confirmPassword: 'LibAdmin#2026',
      },
    });
    assert.equal(boot.status, 201);
    const admCookie = boot.cookie;

    // 6 default independent categories are automatically seeded
    const catsRes = await apiReq(srv.baseUrl, '/api/admin/library-categories', { cookie: admCookie });
    assert.equal(catsRes.status, 200);
    const defaultCats = catsRes.json.categories as Array<{ id: number; slug: string; name_ar: string }>;
    assert.equal(defaultCats.length, 6);

    // Admin creates a custom category, edits it, then adds a book with ZERO university/college/program
    const createCat = await apiReq(srv.baseUrl, '/api/admin/library-categories', {
      method: 'POST',
      cookie: admCookie,
      body: { nameAr: 'أدلة البحث العلمي', nameEn: 'Research Guides' },
    });
    assert.equal(createCat.status, 201);
    const customCatId = (createCat.json.category as { id: number }).id;

    const editCat = await apiReq(srv.baseUrl, `/api/admin/library-categories/${customCatId}`, {
      method: 'PUT',
      cookie: admCookie,
      body: { nameAr: 'أدلة ومناهج البحث', nameEn: 'Research Methodologies' },
    });
    assert.equal(editCat.status, 200);
    assert.equal((editCat.json.category as { name_ar: string }).name_ar, 'أدلة ومناهج البحث');

    const samplePdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n').toString('base64');
    const createBook = await apiReq(srv.baseUrl, '/api/admin/books', {
      method: 'POST',
      cookie: admCookie,
      body: {
        title: 'دليل كتابة البحث الأكاديمي',
        description: 'كتاب مستقل لا يتطلب أي هيكل جامعي',
        author: 'د. سلمى نصر',
        categoryId: customCatId,
        status: 'published',
        pdfUpload: { fileName: 'research.pdf', base64Data: samplePdfBase64 },
      },
    });
    assert.equal(createBook.status, 201);
    const createdBook = createBook.json.book as {
      id: number;
      scope_type: string;
      category_id: number;
      university_id: number | null;
      college_id: number | null;
      hasFile: boolean;
    };
    assert.equal(createdBook.scope_type, 'all_students');
    assert.equal(createdBook.category_id, customCatId);
    assert.equal(createdBook.university_id, null);
    assert.equal(createdBook.college_id, null);
    assert.equal(createdBook.hasFile, true);

    // Student registers with NO university/college profile and immediately accesses general library
    const regStudent = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Independent Student',
        email: 'indep@masar.test',
        password: 'Student#2026!',
        confirmPassword: 'Student#2026!',
      },
    });
    assert.equal(regStudent.status, 201);

    const stLib = await apiReq(srv.baseUrl, `/api/library?categoryId=${customCatId}`, { cookie: regStudent.cookie });
    assert.equal(stLib.status, 200);
    assert.equal(stLib.json.studentProfile, null);
    const stBooks = stLib.json.books as Array<{ id: number; category_name_ar: string }>;
    assert.equal(stBooks.length, 1);
    assert.equal(stBooks[0].id, createdBook.id);
    assert.equal(stBooks[0].category_name_ar, 'أدلة ومناهج البحث');

    const stPdf = await apiReq(srv.baseUrl, `/api/library/resources/${createdBook.id}/view`, {
      cookie: regStudent.cookie,
    });
    assert.equal(stPdf.status, 200);
    assert.ok(stPdf.text.startsWith('%PDF-1.4'));

    // Deleting the category preserves the book & its PDF safely (category_id becomes null)
    const delCat = await apiReq(srv.baseUrl, `/api/admin/library-categories/${customCatId}`, {
      method: 'DELETE',
      cookie: admCookie,
    });
    assert.equal(delCat.status, 200);

    const stLibAfterDel = await apiReq(srv.baseUrl, '/api/library', { cookie: regStudent.cookie });
    assert.equal(stLibAfterDel.status, 200);
    const booksAfter = stLibAfterDel.json.books as Array<{ id: number; category_id: number | null }>;
    assert.ok(booksAfter.some((b) => b.id === createdBook.id && b.category_id === null));
  } finally {
    await srv.close();
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevAllow === undefined) delete process.env.ALLOW_DEMO_SEED;
    else process.env.ALLOW_DEMO_SEED = prevAllow;
  }
});

test('Flexible Library enforces selected_colleges, cross-college selected_majors, custom_group, and relevance matching', async () => {
  const srv = await createTestServer();
  try {
    const adm = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@masar.test', password: 'Masar@Admin#2026!Dev' },
    });
    assert.equal(adm.status, 200);

    const st1 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student1@masar.test', password: 'Masar@Student2026!' },
    }); // MIS (uni 1, college 2, prog 2)
    const st2 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student2@masar.test', password: 'Masar@Student2026!' },
    }); // SE (uni 1, college 1, prog 1)
    const st3 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student3@masar.test', password: 'Masar@Student2026!' },
    }); // Nursing (uni 2, college 4, prog 4)
    const st4 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student4@masar.test', password: 'Masar@Student2026!' },
    }); // Medicine (uni 2, college 3, prog 3)

    const p1 = (await apiReq(srv.baseUrl, '/api/auth/me', { cookie: st1.cookie })).json.academicProfile as {
      collegeId: number;
      programId: number;
    };
    const p2 = (await apiReq(srv.baseUrl, '/api/auth/me', { cookie: st2.cookie })).json.academicProfile as {
      collegeId: number;
      programId: number;
    };
    const p3 = (await apiReq(srv.baseUrl, '/api/auth/me', { cookie: st3.cookie })).json.academicProfile as {
      collegeId: number;
      programId: number;
    };

    // 1) Multi-college book (st1's college + st3's college, excludes st2 & st4)
    const multiColBook = await apiReq(srv.baseUrl, '/api/admin/books', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        title: 'كتاب مشترك بين كليتي نظم الأعمال والتمريض',
        scopeType: 'selected_colleges',
        collegeIds: [p1.collegeId, p3.collegeId],
        status: 'published',
      },
    });
    assert.equal(multiColBook.status, 201);
    const multiColId = (multiColBook.json.book as { id: number }).id;

    // 2) Cross-college multi-major book without requiring single university or college (st2 + st3 only)
    const multiProgBook = await apiReq(srv.baseUrl, '/api/admin/books', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        title: 'مرجع مشترك لهندسة البرمجيات والتمريض',
        scopeType: 'selected_majors',
        programIds: [p2.programId, p3.programId],
        status: 'published',
      },
    });
    assert.equal(multiProgBook.status, 201);
    const multiProgId = (multiProgBook.json.book as { id: number }).id;

    // 3) Custom group targeting students matching Nursing / التمريض
    const customGroupBook = await apiReq(srv.baseUrl, '/api/admin/books', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        title: 'دليل التدريب الميداني للفئة المخصصة',
        scopeType: 'custom_group',
        customAudienceLabel: 'التمريض, Nursing',
        status: 'published',
      },
    });
    assert.equal(customGroupBook.status, 201);
    const customId = (customGroupBook.json.book as { id: number }).id;

    const lib1 = ((await apiReq(srv.baseUrl, '/api/library', { cookie: st1.cookie })).json.books as Array<{ id: number; is_relevant: number }>);
    const lib2 = ((await apiReq(srv.baseUrl, '/api/library', { cookie: st2.cookie })).json.books as Array<{ id: number; is_relevant: number }>);
    const lib3 = ((await apiReq(srv.baseUrl, '/api/library', { cookie: st3.cookie })).json.books as Array<{ id: number; is_relevant: number }>);
    const lib4 = ((await apiReq(srv.baseUrl, '/api/library', { cookie: st4.cookie })).json.books as Array<{ id: number; is_relevant: number }>);

    assert.ok(lib1.some((b) => b.id === multiColId && b.is_relevant === 1));
    assert.ok(!lib1.some((b) => b.id === multiProgId));
    assert.ok(!lib1.some((b) => b.id === customId));

    assert.ok(!lib2.some((b) => b.id === multiColId));
    assert.ok(lib2.some((b) => b.id === multiProgId && b.is_relevant === 1));
    assert.ok(!lib2.some((b) => b.id === customId));

    assert.ok(lib3.some((b) => b.id === multiColId && b.is_relevant === 1));
    assert.ok(lib3.some((b) => b.id === multiProgId && b.is_relevant === 1));
    assert.ok(lib3.some((b) => b.id === customId && b.is_relevant === 1));

    assert.ok(!lib4.some((b) => b.id === multiColId));
    assert.ok(!lib4.some((b) => b.id === multiProgId));
    assert.ok(!lib4.some((b) => b.id === customId));
  } finally {
    await srv.close();
  }
});
