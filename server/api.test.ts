import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { createMasarApp } from '../server.ts';
import { isSafeExternalUrl } from './security.ts';
import { deliverTransactionalEmail } from './services/mailService.ts';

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

    assert.ok(count('universities') >= 13);
    assert.ok(count('colleges') >= 100);
    assert.ok(count('programs') >= 200);
    assert.equal(count('reference_plans'), 8);
    assert.equal(count('universities', "WHERE name_ar LIKE '%افتراضية%'"), 0);
    assert.ok(count('universities', "WHERE name_en = 'Islamic University of Gaza'") === 1);
    assert.ok(count('universities', "WHERE name_en = 'An-Najah National University'") === 1);
    assert.ok(count('universities', "WHERE name_en = 'Birzeit University'") === 1);
    assert.ok(count('universities', "WHERE name_en = 'Al-Aqsa University - Gaza'") === 1);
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
    assert.equal((adm.json.user as { role: string }).role, 'super_admin');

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

test('Phase 2: Plan terms CRUD, GPA history delete & bounds, Calendar edit & study planner, Dashboard targeting, and ID guards', async () => {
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
    });
    assert.equal(st1.status, 200);

    // 1. Plan terms POST -> PATCH -> DELETE
    const addTerm = await apiReq(srv.baseUrl, '/api/plans/terms', {
      method: 'POST',
      cookie: st1.cookie,
      body: { yearNumber: 5, termNumber: 1, title: 'فصل اختياري' },
    });
    assert.equal(addTerm.status, 201);
    const termId = Number(addTerm.json.id);

    const editTerm = await apiReq(srv.baseUrl, `/api/plans/terms/${termId}`, {
      method: 'PATCH',
      cookie: st1.cookie,
      body: { yearNumber: 5, termNumber: 2, title: 'فصل صيفي معدل' },
    });
    assert.equal(editTerm.status, 200);

    const badTermId = await apiReq(srv.baseUrl, '/api/plans/terms/not-an-id', {
      method: 'PATCH',
      cookie: st1.cookie,
      body: { title: 'bad' },
    });
    assert.equal(badTermId.status, 400);
    assert.equal(badTermId.json.error, 'invalid_term_id');

    const delTerm = await apiReq(srv.baseUrl, `/api/plans/terms/${termId}`, {
      method: 'DELETE',
      cookie: st1.cookie,
    });
    assert.equal(delTerm.status, 200);

    // 2. Progress GPA bounds validation & GPA history save/delete
    const badSettingsGpa = await apiReq(srv.baseUrl, '/api/progress/settings', {
      method: 'PUT',
      cookie: st1.cookie,
      body: { gradingScale: 'gpa4', initialGpa: 4.9, targetCredits: 130 },
    });
    assert.equal(badSettingsGpa.status, 400);
    assert.equal(badSettingsGpa.json.error, 'invalid_gpa_range');

    const badTermGpa = await apiReq(srv.baseUrl, '/api/progress/terms', {
      method: 'POST',
      cookie: st1.cookie,
      body: { academicYear: 2026, termCode: 'summer', gradingScale: 'gpa4', semesterGpa: 4.5, registeredCredits: 6 },
    });
    assert.equal(badTermGpa.status, 400);
    assert.equal(badTermGpa.json.error, 'invalid_gpa_range');

    const calcSave = await apiReq(srv.baseUrl, '/api/gpa/calculate', {
      method: 'POST',
      cookie: st1.cookie,
      body: {
        scale: 'percentage',
        courses: [{ courseName: 'تطوير الويب', credits: 3, grade: 91 }],
        saveToHistory: true,
        label: 'Test Snapshot',
      },
    });
    assert.equal(calcSave.status, 200);
    const calcId = Number(calcSave.json.savedId);
    assert.ok(calcId > 0);

    const delCalc = await apiReq(srv.baseUrl, `/api/gpa/history/${calcId}`, {
      method: 'DELETE',
      cookie: st1.cookie,
    });
    assert.equal(delCalc.status, 200);
    const delCalcMissing = await apiReq(srv.baseUrl, `/api/gpa/history/${calcId}`, {
      method: 'DELETE',
      cookie: st1.cookie,
    });
    assert.equal(delCalcMissing.status, 404);

    // 3. Calendar POST -> PATCH with conflict detection & study-plan timezone preview/commit
    const ev1 = await apiReq(srv.baseUrl, '/api/calendar', {
      method: 'POST',
      cookie: st1.cookie,
      body: {
        title: 'محاضرة صباحية',
        eventType: 'lecture',
        startAt: '2026-12-20T08:00:00.000Z',
        endAt: '2026-12-20T09:30:00.000Z',
        priority: 'medium',
      },
    });
    assert.equal(ev1.status, 201);

    const ev2 = await apiReq(srv.baseUrl, '/api/calendar', {
      method: 'POST',
      cookie: st1.cookie,
      body: {
        title: 'جلسة مراجعة مسائية',
        eventType: 'review_session',
        startAt: '2026-12-20T12:00:00.000Z',
        endAt: '2026-12-20T13:00:00.000Z',
        priority: 'medium',
      },
    });
    assert.equal(ev2.status, 201);
    const ev2Id = Number(ev2.json.id);

    const patchEv2 = await apiReq(srv.baseUrl, `/api/calendar/${ev2Id}`, {
      method: 'PATCH',
      cookie: st1.cookie,
      body: {
        title: 'جلسة مراجعة متداخلة',
        startAt: '2026-12-20T08:30:00.000Z',
        endAt: '2026-12-20T09:00:00.000Z',
        priority: 'high',
        reminderMinutes: 15,
      },
    });
    assert.equal(patchEv2.status, 200);
    assert.equal(patchEv2.json.conflictDetected, true);

    const badEvPatch = await apiReq(srv.baseUrl, '/api/calendar/abc', {
      method: 'PATCH',
      cookie: st1.cookie,
      body: { title: 'invalid id check' },
    });
    assert.equal(badEvPatch.status, 400);
    assert.equal(badEvPatch.json.error, 'invalid_event_id');

    const topicsRes = await apiReq(srv.baseUrl, '/api/intelligence/overview', { cookie: st1.cookie });
    const firstTopicId = ((topicsRes.json.availableTopics as Array<{ id: number }>) ?? [])[0]?.id;
    assert.ok(firstTopicId);
    const tomorrowStr = new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const previewPlan = await apiReq(srv.baseUrl, '/api/intelligence/study-plan/preview', {
      method: 'POST',
      cookie: st1.cookie,
      body: { examDate: tomorrowStr, dailyMinutes: 60, topicIds: [firstTopicId] },
    });
    assert.equal(previewPlan.status, 200);
    const sessions = (previewPlan.json.proposal as { sessions: Array<Record<string, unknown>> }).sessions;
    assert.ok(sessions.length > 0);
    const commitPlan = await apiReq(srv.baseUrl, '/api/intelligence/study-plan/commit', {
      method: 'POST',
      cookie: st1.cookie,
      body: { approved: true, sessions },
    });
    assert.equal(commitPlan.status, 201);

    // 4. Dashboard quickRecommendations enforces targeted college / major scoping
    const st1DashBefore = await apiReq(srv.baseUrl, '/api/dashboard', { cookie: st1.cookie });
    assert.equal(st1DashBefore.status, 200);
    const st3 = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student3@masar.test', password: 'Masar@Student2026!' },
    });
    const st1Profile = (await apiReq(srv.baseUrl, '/api/auth/me', { cookie: st1.cookie })).json.academicProfile as { collegeId: number };
    const st3Profile = (await apiReq(srv.baseUrl, '/api/auth/me', { cookie: st3.cookie })).json.academicProfile as { collegeId: number };

    // Remove existing all_students seeded resource interference check by ensuring Nursing-only book does not appear in st1 dashboard
    const nursingOnly = await apiReq(srv.baseUrl, '/api/admin/books', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        title: 'Clinical Nursing Restricted',
        scopeType: 'selected_colleges',
        collegeIds: [st3Profile.collegeId],
        status: 'published',
      },
    });
    assert.equal(nursingOnly.status, 201);
    const nursingBookId = (nursingOnly.json.book as { id: number }).id;

    const st1DashAfter = await apiReq(srv.baseUrl, '/api/dashboard', { cookie: st1.cookie });
    const st1RecIds = (st1DashAfter.json.quickRecommendations as Array<{ id: number }>).map((r) => r.id);
    assert.ok(!st1RecIds.includes(nursingBookId));
    assert.ok(st1Profile.collegeId !== st3Profile.collegeId);

    // 5. Invalid admin ID guards
    const badStatusId = await apiReq(srv.baseUrl, '/api/admin/universities/xyz/status', {
      method: 'PATCH',
      cookie: adm.cookie,
      body: { status: 'published' },
    });
    assert.equal(badStatusId.status, 400);
    assert.equal(badStatusId.json.error, 'invalid_university_id');

    const badBookView = await apiReq(srv.baseUrl, '/api/admin/books/xyz/view', { cookie: adm.cookie });
    assert.equal(badBookView.status, 400);
    assert.equal(badBookView.json.error, 'invalid_book_id');
  } finally {
    await srv.close();
  }
});

test('Phase 2: Admin manual subscription extend/expire, permanent user deletion, deletion request execution, and mail CRLF sanitization', async () => {
  const srv = await createTestServer();
  try {
    const adm = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@masar.test', password: 'Masar@Admin#2026!Dev' },
    });
    assert.equal(adm.status, 200);

    // Register a disposable student
    const targetEmail = 'disposable-student@masar.test';
    const reg = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Disposable Student',
        email: targetEmail,
        password: 'Masar!User2026',
        confirmPassword: 'Masar!User2026',
      },
    });
    assert.equal(reg.status, 201);
    const userId = (reg.json.user as { id: number }).id;

    // 1. Admin expires student subscription -> tools return 402
    const expireRes = await apiReq(srv.baseUrl, `/api/admin/users/${userId}/subscription`, {
      method: 'POST',
      cookie: adm.cookie,
      body: { action: 'expire', note: 'Test expiry' },
    });
    assert.equal(expireRes.status, 200);

    const blockedPlan = await apiReq(srv.baseUrl, '/api/plans', { cookie: reg.cookie });
    assert.equal(blockedPlan.status, 402);

    // 2. Admin extends student subscription -> notification created + tools return 200
    const extendRes = await apiReq(srv.baseUrl, `/api/admin/users/${userId}/subscription`, {
      method: 'POST',
      cookie: adm.cookie,
      body: { action: 'extend', days: 45, note: 'Bank transfer receipt #101' },
    });
    assert.equal(extendRes.status, 200);

    const allowedPlan = await apiReq(srv.baseUrl, '/api/plans', { cookie: reg.cookie });
    assert.equal(allowedPlan.status, 200);

    const notifs = await apiReq(srv.baseUrl, '/api/notifications', { cookie: reg.cookie });
    assert.ok((notifs.json.notifications as Array<{ notification_type: string }>).some((n) => n.notification_type === 'subscription'));

    // 3. Student submits account_deletion request -> Admin resolves with executeAccountDeletion: true
    const reqCreate = await apiReq(srv.baseUrl, '/api/requests', {
      method: 'POST',
      cookie: reg.cookie,
      body: { requestType: 'account_deletion', subject: 'Delete my account', description: 'Please remove my data.' },
    });
    assert.equal(reqCreate.status, 201);
    const reqId = Number(reqCreate.json.id);

    const execDel = await apiReq(srv.baseUrl, `/api/admin/requests/${reqId}`, {
      method: 'PATCH',
      cookie: adm.cookie,
      body: { status: 'resolved', resolutionNote: 'Completed', executeAccountDeletion: true },
    });
    assert.equal(execDel.status, 200);
    assert.equal(execDel.json.accountDeleted, true);

    // Session invalidated and user removed
    const meAfter = await apiReq(srv.baseUrl, '/api/auth/me', { cookie: reg.cookie });
    assert.equal(meAfter.json.authenticated, false);
    const userRow = srv.db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
    assert.equal(userRow, undefined);

    // Audit log preserves anonymized event without target email PII
    const auditLogs = await apiReq(srv.baseUrl, '/api/admin/audit-logs', { cookie: adm.cookie });
    const delAudit = (auditLogs.json.logs as Array<{ action: string; changes_json: string }>).find(
      (l) => l.action === 'user_deleted'
    );
    assert.ok(delAudit);
    assert.ok(delAudit.changes_json.includes('erasedPii'));
    assert.ok(!delAudit.changes_json.includes(targetEmail));

    // 4. Direct DELETE /api/admin/users/:id works and blocks self-delete
    const admMe = await apiReq(srv.baseUrl, '/api/auth/me', { cookie: adm.cookie });
    const admId = (admMe.json.user as { id: number }).id;
    const selfDel = await apiReq(srv.baseUrl, `/api/admin/users/${admId}`, { method: 'DELETE', cookie: adm.cookie });
    assert.equal(selfDel.status, 400);
    assert.equal(selfDel.json.error, 'cannot_delete_self');

    const reg2 = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Disposable Two',
        email: 'disposable2@masar.test',
        password: 'Masar!User2026',
        confirmPassword: 'Masar!User2026',
      },
    });
    const uid2 = (reg2.json.user as { id: number }).id;
    const directDel = await apiReq(srv.baseUrl, `/api/admin/users/${uid2}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(directDel.status, 200);

    // 5. Mail service sanitizes CRLF headers and writes clean entry to test_mailbox
    const mailRes = await deliverTransactionalEmail({
      db: srv.db,
      recipientEmail: 'crlf\r\nBcc:evil@example.com',
      purpose: 'email_verify',
      subject: 'Hello\r\nX-Injected: bad',
      bodyText: 'Verification token body',
      actionToken: 'tok-123',
    });
    assert.equal(mailRes.delivered, true);
    assert.equal(mailRes.channel, 'test_mailbox');
    const mailRow = srv.db
      .prepare('SELECT recipient_email, subject FROM test_mailbox ORDER BY id DESC LIMIT 1')
      .get() as { recipient_email: string; subject: string };
    assert.ok(!/[\r\n]/.test(mailRow.recipient_email));
    assert.ok(!/[\r\n]/.test(mailRow.subject));
  } finally {
    await srv.close();
  }
});

test('Admin query and deletion operations across users, universities, courses, opportunities, requests, and audit logs', async () => {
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
    });
    assert.equal(st1.status, 200);

    // 1. Users query (by q, status, subscription, and LIKE wildcard safety)
    const uQuery = await apiReq(srv.baseUrl, '/api/admin/users?q=student1@masar.test&status=active', { cookie: adm.cookie });
    assert.equal(uQuery.status, 200);
    assert.equal((uQuery.json.users as Array<{ email: string }>).length, 1);
    assert.equal((uQuery.json.users as Array<{ email: string }>)[0].email, 'student1@masar.test');

    const uWildcard = await apiReq(srv.baseUrl, '/api/admin/users?q=%25', { cookie: adm.cookie });
    assert.equal(uWildcard.status, 200);
    assert.equal((uWildcard.json.users as unknown[]).length, 0);

    // 2. University query + deletion (enrolled university blocked with 409, fresh university deleted with 200)
    const catalog = await apiReq(srv.baseUrl, '/api/admin/catalog', { cookie: adm.cookie });
    const firstUniId = ((catalog.json.universities as Array<{ id: number }>)[0]).id;
    const delEnrolledUni = await apiReq(srv.baseUrl, `/api/admin/universities/${firstUniId}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(delEnrolledUni.status, 409);
    assert.equal(delEnrolledUni.json.error, 'university_has_enrolled_students');

    const uniAdd = await apiReq(srv.baseUrl, '/api/admin/universities', {
      method: 'POST',
      cookie: adm.cookie,
      body: { countryId: 1, nameAr: 'جامعة الاستعلام التجريبية', nameEn: 'Query Test University', status: 'published' },
    });
    assert.equal(uniAdd.status, 201);
    const createdUniId = Number(uniAdd.json.id);

    const uniQuery = await apiReq(srv.baseUrl, '/api/admin/universities?q=Query%20Test', { cookie: adm.cookie });
    assert.equal(uniQuery.status, 200);
    assert.ok((uniQuery.json.universities as Array<{ id: number }>).some((u) => u.id === createdUniId));

    const uniDel = await apiReq(srv.baseUrl, `/api/admin/universities/${createdUniId}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(uniDel.status, 200);
    const uniDelMissing = await apiReq(srv.baseUrl, `/api/admin/universities/${createdUniId}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(uniDelMissing.status, 404);

    // 3. Course query + deletion
    const courseAdd = await apiReq(srv.baseUrl, '/api/admin/courses', {
      method: 'POST',
      cookie: adm.cookie,
      body: { code: 'QRY901', titleAr: 'مقرر استعلام تجريبي', titleEn: 'Query Demo Course', status: 'published' },
    });
    assert.equal(courseAdd.status, 201);
    const createdCourseId = Number(courseAdd.json.id);

    const courseQuery = await apiReq(srv.baseUrl, '/api/admin/courses?q=QRY901', { cookie: adm.cookie });
    assert.equal(courseQuery.status, 200);
    assert.ok((courseQuery.json.courses as Array<{ id: number }>).some((c) => c.id === createdCourseId));

    const courseDel = await apiReq(srv.baseUrl, `/api/admin/courses/${createdCourseId}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(courseDel.status, 200);

    // 4. Explore opportunity query + deletion
    const expInitial = await apiReq(srv.baseUrl, '/api/admin/explore-and-guidance', { cookie: adm.cookie });
    const firstFieldId = ((expInitial.json.fields as Array<{ id: number }>)[0]).id;
    const oppAdd = await apiReq(srv.baseUrl, '/api/admin/opportunities', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        fieldId: firstFieldId,
        type: 'training_course',
        titleAr: 'دورة استعلام مهنية',
        titleEn: 'Query Career Course',
        providerName: 'MASAR QA',
        externalUrl: 'https://example.org/course',
        status: 'published',
      },
    });
    assert.equal(oppAdd.status, 201);
    const oppId = Number(oppAdd.json.id);

    const oppQuery = await apiReq(srv.baseUrl, '/api/admin/explore-and-guidance?q=Query%20Career&type=training_course', {
      cookie: adm.cookie,
    });
    assert.equal(oppQuery.status, 200);
    assert.ok((oppQuery.json.opportunities as Array<{ id: number }>).some((o) => o.id === oppId));

    const oppDel = await apiReq(srv.baseUrl, `/api/admin/opportunities/${oppId}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(oppDel.status, 200);

    // 5. User requests query + deletion
    const reqCreate = await apiReq(srv.baseUrl, '/api/requests', {
      method: 'POST',
      cookie: st1.cookie,
      body: { requestType: 'support', subject: 'Unique Query Ticket 991', description: 'Testing admin request query and delete.' },
    });
    assert.equal(reqCreate.status, 201);
    const reqId = Number(reqCreate.json.id);

    const reqQuery = await apiReq(srv.baseUrl, '/api/admin/requests?q=Unique%20Query%20Ticket%20991&status=open&type=support', {
      cookie: adm.cookie,
    });
    assert.equal(reqQuery.status, 200);
    assert.equal((reqQuery.json.requests as Array<{ id: number }>).length, 1);

    const reqDel = await apiReq(srv.baseUrl, `/api/admin/requests/${reqId}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(reqDel.status, 200);

    // 6. Audit logs query verifies deletion entries and entity_type filtering
    const auditUniDel = await apiReq(srv.baseUrl, '/api/admin/audit-logs?q=university_deleted&entityType=university', {
      cookie: adm.cookie,
    });
    assert.equal(auditUniDel.status, 200);
    assert.ok((auditUniDel.json.logs as Array<{ action: string; entity_type: string }>).some(
      (l) => l.action === 'university_deleted' && l.entity_type === 'university'
    ));

    // 7. Whitespace & invalid country guards on POST /api/admin/universities, plus auto-provisioning default country if empty
    const blankUni = await apiReq(srv.baseUrl, '/api/admin/universities', {
      method: 'POST',
      cookie: adm.cookie,
      body: { countryId: 1, nameAr: '   ', nameEn: '   ', status: 'published' },
    });
    assert.equal(blankUni.status, 400);
    assert.equal(blankUni.json.error, 'missing_required_fields');

    const badCountryUni = await apiReq(srv.baseUrl, '/api/admin/universities', {
      method: 'POST',
      cookie: adm.cookie,
      body: { countryId: 99999, nameAr: 'جامعة اختبار دولة', nameEn: 'Invalid Country Uni', status: 'published' },
    });
    assert.equal(badCountryUni.status, 400);
    assert.equal(badCountryUni.json.error, 'invalid_country');

    const omittedCountryUni = await apiReq(srv.baseUrl, '/api/admin/universities', {
      method: 'POST',
      cookie: adm.cookie,
      body: { nameAr: 'جامعة بدون رقم دولة', nameEn: 'Auto Country University', status: 'published' },
    });
    assert.equal(omittedCountryUni.status, 201);
    const autoUniDel = await apiReq(srv.baseUrl, `/api/admin/universities/${Number(omittedCountryUni.json.id)}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(autoUniDel.status, 200);

    // 8. Deleting a user who has refund payment_transactions referencing original_transaction_id succeeds cleanly
    const refundUserReg = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Refund User',
        email: 'refund-delete-test@masar.test',
        password: 'Masar!User2026',
        confirmPassword: 'Masar!User2026',
      },
    });
    assert.equal(refundUserReg.status, 201);
    const refundUid = Number((refundUserReg.json.user as { id: number }).id);
    const subRow = srv.db.prepare('SELECT id FROM subscriptions WHERE user_id = ?').get(refundUid) as { id: number };
    const nowIso = new Date().toISOString();
    const chargeIns = srv.db
      .prepare(
        `INSERT INTO payment_transactions
         (subscription_id, provider, provider_transaction_id, idempotency_key, transaction_type, amount, currency, status, is_simulated, paid_at, created_at)
         VALUES (?, 'admin_manual', 'CHG-1', 'idem-chg-1', 'charge', 6, 'USD', 'succeeded', 1, ?, ?)`
      )
      .run(subRow.id, nowIso, nowIso);
    srv.db
      .prepare(
        `INSERT INTO payment_transactions
         (subscription_id, provider, provider_transaction_id, idempotency_key, transaction_type, original_transaction_id, amount, currency, status, is_simulated, paid_at, created_at)
         VALUES (?, 'admin_manual', 'RFD-1', 'idem-rfd-1', 'refund', ?, 6, 'USD', 'refunded', 1, ?, ?)`
      )
      .run(subRow.id, Number(chargeIns.lastInsertRowid), nowIso, nowIso);

    const delRefundUser = await apiReq(srv.baseUrl, `/api/admin/users/${refundUid}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(delRefundUser.status, 200);
  } finally {
    await srv.close();
  }
});

test('Palestinian colleges CRUD, enrolled-student deletion guard, and production Palestine catalog sync', async () => {
  const srv = await createTestServer();
  try {
    const adm = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@masar.test', password: 'Masar@Admin#2026!Dev' },
    });
    assert.equal(adm.status, 200);

    // Filter colleges by universityId and query string
    const birzeit = srv.db.prepare("SELECT id FROM universities WHERE name_en = 'Birzeit University' LIMIT 1").get() as {
      id: number;
    };
    assert.ok(birzeit?.id);
    const bzCols = await apiReq(srv.baseUrl, `/api/admin/colleges?universityId=${birzeit.id}`, { cookie: adm.cookie });
    assert.equal(bzCols.status, 200);
    const bzList = bzCols.json.colleges as Array<{ id: number; university_id: number; name_ar: string }>;
    assert.ok(bzList.length >= 9);
    assert.ok(bzList.every((c) => c.university_id === birzeit.id));

    const searchCol = await apiReq(srv.baseUrl, '/api/admin/colleges?q=%D8%A7%D9%84%D8%B5%D9%8A%D8%AF%D9%84%D8%A9', {
      cookie: adm.cookie,
    });
    assert.equal(searchCol.status, 200);
    assert.ok((searchCol.json.colleges as Array<{ name_ar: string }>).some((c) => c.name_ar.includes('الصيدلة')));

    // Enrolled college deletion returns 409 college_has_enrolled_students
    const enrolledCol = srv.db
      .prepare(
        `SELECT DISTINCT p.college_id AS id FROM academic_profiles ap
         JOIN programs p ON p.id = ap.program_id LIMIT 1`
      )
      .get() as { id: number };
    const blockedDel = await apiReq(srv.baseUrl, `/api/admin/colleges/${enrolledCol.id}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(blockedDel.status, 409);
    assert.equal(blockedDel.json.error, 'college_has_enrolled_students');

    // Whitespace guard + create + duplicate guard + clean delete
    const blankCol = await apiReq(srv.baseUrl, '/api/admin/colleges', {
      method: 'POST',
      cookie: adm.cookie,
      body: { universityId: birzeit.id, nameAr: '   ', nameEn: 'Valid EN' },
    });
    assert.equal(blankCol.status, 400);
    assert.equal(blankCol.json.error, 'missing_required_fields');

    const createCol = await apiReq(srv.baseUrl, '/api/admin/colleges', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        universityId: birzeit.id,
        nameAr: 'كلية الدراسات البحرية التجريبية',
        nameEn: 'Experimental Maritime Studies College',
        status: 'published',
      },
    });
    assert.equal(createCol.status, 201);
    const createdColId = Number(createCol.json.id);

    const dupCol = await apiReq(srv.baseUrl, '/api/admin/colleges', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        universityId: birzeit.id,
        nameAr: 'كلية الدراسات البحرية التجريبية',
        nameEn: 'Another Name',
      },
    });
    assert.equal(dupCol.status, 409);
    assert.equal(dupCol.json.error, 'duplicate_catalog_entry');

    const delCol = await apiReq(srv.baseUrl, `/api/admin/colleges/${createdColId}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(delCol.status, 200);
  } finally {
    await srv.close();
  }

  // Production DB starts with 0 universities/colleges, then Admin syncs Palestine catalog cleanly
  const prevEnv = process.env.NODE_ENV;
  const prevAllow = process.env.ALLOW_DEMO_SEED;
  process.env.NODE_ENV = 'production';
  process.env.ALLOW_DEMO_SEED = 'false';
  const prodSrv = await createTestServer();
  try {
    assert.equal((prodSrv.db.prepare('SELECT COUNT(*) AS c FROM colleges').get() as { c: number }).c, 0);
    const boot = await apiReq(prodSrv.baseUrl, '/api/auth/bootstrap-admin', {
      method: 'POST',
      body: {
        fullName: 'Palestine Admin',
        email: 'ps-admin@masar.example',
        password: 'PsAdmin#2026',
        confirmPassword: 'PsAdmin#2026',
      },
    });
    assert.equal(boot.status, 201);

    const syncRes = await apiReq(prodSrv.baseUrl, '/api/admin/catalog/seed-palestine', {
      method: 'POST',
      cookie: boot.cookie,
    });
    assert.equal(syncRes.status, 200);
    assert.ok(Number(syncRes.json.universitiesInserted) >= 13);
    assert.ok(Number(syncRes.json.collegesInserted) >= 100);

    // Calling sync a second time is strictly idempotent (+0 duplicates)
    const syncAgain = await apiReq(prodSrv.baseUrl, '/api/admin/catalog/seed-palestine', {
      method: 'POST',
      cookie: boot.cookie,
    });
    assert.equal(syncAgain.status, 200);
    assert.equal(syncAgain.json.universitiesInserted, 0);
    assert.equal(syncAgain.json.collegesInserted, 0);
  } finally {
    await prodSrv.close();
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevAllow === undefined) delete process.env.ALLOW_DEMO_SEED;
    else process.env.ALLOW_DEMO_SEED = prevAllow;
  }
});

test('Versioned /api/v1 Palestinian Academic Hierarchy: Gaza Strip cascade, student 422 hierarchy guard, admin CRUD, duplicate scan, sources & import', async () => {
  const srv = await createTestServer();
  try {
    const adm = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@masar.test', password: 'Masar@Admin#2026!Dev' },
    });
    assert.equal(adm.status, 200);

    const regStudent = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Gaza Engineering Student',
        email: 'gaza-student@masar.test',
        password: 'Masar@Student2026!',
        confirmPassword: 'Masar@Student2026!',
      },
    });
    assert.equal(regStudent.status, 201);
    const stCookie = regStudent.cookie;

    // 1. Gaza universities priority filter
    const gazaUnis = await apiReq(srv.baseUrl, '/api/v1/universities?region=gaza', { cookie: stCookie });
    assert.equal(gazaUnis.status, 200);
    const uniList = gazaUnis.json.data as Array<{ id: number; name_en: string; region: string; official_website: string }>;
    assert.ok(uniList.length >= 5);
    assert.ok(uniList.every((u) => u.region === 'gaza'));
    const iug = uniList.find((u) => u.name_en.includes('Islamic University of Gaza'))!;
    assert.ok(iug);
    assert.ok(iug.official_website.startsWith('https://'));

    // 2. Cascading Faculties -> Departments -> Majors -> Programs & Degrees
    const uniShow = await apiReq(srv.baseUrl, `/api/v1/universities/${iug.id}`, { cookie: stCookie });
    assert.equal(uniShow.status, 200);

    const facsRes = await apiReq(srv.baseUrl, `/api/v1/universities/${iug.id}/faculties`, { cookie: stCookie });
    assert.equal(facsRes.status, 200);
    const iugFacs = facsRes.json.data as Array<{ id: number; name_en: string; university_id: number }>;
    assert.ok(iugFacs.length >= 6);
    assert.ok(iugFacs.every((f) => f.university_id === iug.id));
    const itFaculty = iugFacs[0];

    const deptsRes = await apiReq(srv.baseUrl, `/api/v1/faculties/${itFaculty.id}/departments`, { cookie: stCookie });
    assert.equal(deptsRes.status, 200);
    const depts = deptsRes.json.data as Array<{ id: number; faculty_id: number }>;
    assert.ok(depts.length >= 1);
    const firstDept = depts[0];

    const majorsRes = await apiReq(srv.baseUrl, `/api/v1/departments/${firstDept.id}/majors`, { cookie: stCookie });
    assert.equal(majorsRes.status, 200);
    const majors = majorsRes.json.data as Array<{
      id: number;
      department_id: number;
      programs: Array<{ id: number; academic_degree_id: number; legacy_program_id: number | null }>;
    }>;
    assert.ok(majors.length >= 1);
    const firstMajor = majors[0];
    assert.ok(firstMajor.programs.length >= 1);
    const validProg = firstMajor.programs[0];

    const degreesRes = await apiReq(srv.baseUrl, '/api/v1/academic-degrees', { cookie: stCookie });
    assert.equal(degreesRes.status, 200);
    assert.ok((degreesRes.json.data as Array<{ id: number }>).length >= 3);

    // 3. Cross-university hierarchy mismatch rejected with 422
    const wbUnis = await apiReq(srv.baseUrl, '/api/v1/universities?region=west_bank', { cookie: stCookie });
    const otherUni = (wbUnis.json.data as Array<{ id: number }>)[0];
    const otherFac = ((await apiReq(srv.baseUrl, `/api/v1/universities/${otherUni.id}/faculties`, { cookie: stCookie })).json.data as Array<{ id: number }>)[0];

    const mismatchSave = await apiReq(srv.baseUrl, '/api/onboarding/profile', {
      method: 'POST',
      cookie: stCookie,
      body: {
        universityId: iug.id,
        facultyId: otherFac.id,
        departmentId: firstDept.id,
        majorId: firstMajor.id,
        academicProgramId: validProg.id,
        degreeId: validProg.academic_degree_id,
      },
    });
    assert.equal(mismatchSave.status, 422);
    assert.equal(mismatchSave.json.error, 'academic_hierarchy_mismatch');

    // Valid Gaza cascade succeeds and populates full hierarchy on /api/auth/me
    const validSave = await apiReq(srv.baseUrl, '/api/onboarding/profile', {
      method: 'POST',
      cookie: stCookie,
      body: {
        universityId: iug.id,
        facultyId: itFaculty.id,
        departmentId: firstDept.id,
        majorId: firstMajor.id,
        academicProgramId: validProg.id,
        degreeId: validProg.academic_degree_id,
        studyYear: 2,
      },
    });
    assert.equal(validSave.status, 201);

    const meAfter = await apiReq(srv.baseUrl, '/api/auth/me', { cookie: stCookie });
    const prof = meAfter.json.academicProfile as {
      universityId: number;
      facultyId: number;
      departmentId: number;
      majorId: number;
      academicProgramId: number;
    };
    assert.equal(prof.universityId, iug.id);
    assert.equal(prof.facultyId, itFaculty.id);
    assert.equal(prof.departmentId, firstDept.id);
    assert.equal(prof.majorId, firstMajor.id);
    assert.equal(prof.academicProgramId, validProg.id);

    // 4. Non-admin student blocked (403) from /api/v1/admin/*
    const stAdminCheck = await apiReq(srv.baseUrl, '/api/v1/admin/overview', { cookie: stCookie });
    assert.equal(stAdminCheck.status, 403);

    // 5. Super Admin hierarchy CRUD, normalized Arabic duplicate guard, toggle & sources SSRF check
    const overview = await apiReq(srv.baseUrl, '/api/v1/admin/overview', { cookie: adm.cookie });
    assert.equal(overview.status, 200);
    assert.ok((overview.json.data as { universities: number }).universities >= 14);

    const newFac = await apiReq(srv.baseUrl, '/api/v1/admin/faculties', {
      method: 'POST',
      cookie: adm.cookie,
      body: { universityId: iug.id, nameAr: 'كلية الدراسات البحرية التجريبية', nameEn: 'Marine Test Faculty' },
    });
    assert.equal(newFac.status, 201);
    const newFacId = Number(newFac.json.id);

    const newDept = await apiReq(srv.baseUrl, '/api/v1/admin/departments', {
      method: 'POST',
      cookie: adm.cookie,
      body: { facultyId: newFacId, nameAr: 'قسم الملاحة الذكية', nameEn: 'Smart Navigation Dept' },
    });
    assert.equal(newDept.status, 201);
    const newDeptId = Number(newDept.json.id);

    const newMajor = await apiReq(srv.baseUrl, '/api/v1/admin/majors', {
      method: 'POST',
      cookie: adm.cookie,
      body: { departmentId: newDeptId, nameAr: 'إدارة الموانئ الذكية', nameEn: 'Smart Port Management' },
    });
    assert.equal(newMajor.status, 201);
    const newMajorId = Number(newMajor.json.id);

    // Normalized Arabic duplicate check (ا vs إ and ه vs ة)
    const dupMajor = await apiReq(srv.baseUrl, '/api/v1/admin/majors', {
      method: 'POST',
      cookie: adm.cookie,
      body: { departmentId: newDeptId, nameAr: 'اداره الموانئ الذكيه', nameEn: 'Another English Title' },
    });
    assert.equal(dupMajor.status, 409);
    assert.equal(dupMajor.json.error, 'duplicate_major_entry');

    const newProg = await apiReq(srv.baseUrl, '/api/v1/admin/academic-programs', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        universityId: iug.id,
        majorId: newMajorId,
        academicDegreeId: validProg.academic_degree_id,
        totalCredits: 132,
        studyYears: 4,
        sourceName: 'IUG Official Catalog',
        sourceUrl: 'https://www.iugaza.edu.ps/catalog',
      },
    });
    assert.equal(newProg.status, 201);
    const newProgId = Number(newProg.json.id);

    // Toggle inactive hides from active-only public list, toggle back restores it
    const toggleOff = await apiReq(srv.baseUrl, `/api/v1/admin/academic-programs/${newProgId}/toggle`, {
      method: 'PATCH',
      cookie: adm.cookie,
    });
    assert.equal(toggleOff.status, 200);
    assert.equal(toggleOff.json.is_active, 0);

    const activeSearch = await apiReq(srv.baseUrl, '/api/v1/academic-programs?q=Smart%20Port%20Management', {
      cookie: stCookie,
    });
    assert.equal((activeSearch.json.data as unknown[]).length, 0);

    const toggleOn = await apiReq(srv.baseUrl, `/api/v1/admin/academic-programs/${newProgId}/toggle`, {
      method: 'PATCH',
      cookie: adm.cookie,
    });
    assert.equal(toggleOn.status, 200);
    assert.equal(toggleOn.json.is_active, 1);

    // Unsafe javascript: source URL blocked
    const badSrc = await apiReq(srv.baseUrl, '/api/v1/admin/sources', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        academicProgramId: newProgId,
        sourceName: 'XSS Test',
        sourceUrl: 'javascript:alert(1)',
      },
    });
    assert.equal(badSrc.status, 400);
    assert.equal(badSrc.json.error, 'invalid_source_url');

    // Duplicate scanner works
    const dupScan = await apiReq(srv.baseUrl, '/api/v1/admin/majors/duplicates', { cookie: adm.cookie });
    assert.equal(dupScan.status, 200);
    assert.ok((dupScan.json.data as { totalMajorsScanned: number }).totalMajorsScanned > 20);

    // 6. CSV & JSON catalog import creates new program cleanly and skips duplicates
    const csvPayload = [
      'university_ar,university_en,region,faculty_ar,faculty_en,department_ar,department_en,major_ar,major_en,degree_code,credits,study_years,source_name,source_url',
      'الجامعة الإسلامية بغزة,Islamic University of Gaza,gaza,كلية الدراسات البحرية التجريبية,Marine Test Faculty,قسم الملاحة الذكية,Smart Navigation Dept,لوجستيات البحر الذكية,Smart Maritime Logistics,bachelor,134,4,IUG Marine Guide,https://www.iugaza.edu.ps/marine',
    ].join('\n');

    const csvImport = await apiReq(srv.baseUrl, '/api/v1/admin/catalog/import', {
      method: 'POST',
      cookie: adm.cookie,
      body: { format: 'csv', payload: csvPayload },
    });
    assert.equal(csvImport.status, 201);
    assert.equal((csvImport.json.data as { createdPrograms: number }).createdPrograms, 1);

    const jsonDupImport = await apiReq(srv.baseUrl, '/api/v1/admin/catalog/import', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        format: 'json',
        payload: [
          {
            university_ar: 'الجامعة الإسلامية بغزة',
            university_en: 'Islamic University of Gaza',
            region: 'gaza',
            faculty_ar: 'كلية الدراسات البحرية التجريبية',
            faculty_en: 'Marine Test Faculty',
            department_ar: 'قسم الملاحة الذكية',
            department_en: 'Smart Navigation Dept',
            major_ar: 'لوجستيات البحر الذكية',
            major_en: 'Smart Maritime Logistics',
            degree_code: 'bachelor',
          },
        ],
      },
    });
    assert.equal(jsonDupImport.status, 201);
    assert.equal((jsonDupImport.json.data as { skippedDuplicates: number }).skippedDuplicates, 1);

    // Clean up newly created faculty cascade (has no enrolled students)
    const delFac = await apiReq(srv.baseUrl, `/api/v1/admin/faculties/${newFacId}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(delFac.status, 200);
  } finally {
    await srv.close();
  }
});

test('Registration allows skipping email step, assigns automatic login identifier, and skips email verification gate', async () => {
  const srv = await createTestServer();
  try {
    // 1. Register with skipEmail: true (empty email)
    const skipReg = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'طالب بدون بريد',
        email: '',
        skipEmail: true,
        password: 'Masar@Student2026!',
        confirmPassword: 'Masar@Student2026!',
      },
    });
    assert.equal(skipReg.status, 201);
    const createdUser = skipReg.json.user as { email: string; emailVerified: boolean; emailSkipped: boolean };
    assert.equal(createdUser.emailVerified, true);
    assert.equal(createdUser.emailSkipped, true);
    assert.ok(createdUser.email.endsWith('@masar.local'));

    // Immediately authenticated for academic catalog / onboarding
    const unisRes = await apiReq(srv.baseUrl, '/api/v1/universities?region=gaza', { cookie: skipReg.cookie });
    assert.equal(unisRes.status, 200);

    // Can also log back in using generated login alias
    const relogin = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: createdUser.email, password: 'Masar@Student2026!' },
    });
    assert.equal(relogin.status, 200);

    // 2. Malformed non-empty email still returns 400 invalid_email
    const badReg = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Bad Email Format',
        email: 'not-an-email',
        password: 'Masar@Student2026!',
        confirmPassword: 'Masar@Student2026!',
      },
    });
    assert.equal(badReg.status, 400);
    assert.equal(badReg.json.error, 'invalid_email');
  } finally {
    await srv.close();
  }
});

test('Dashboard quick analytics summary returns historical GPA trend and current term credit load distribution', async () => {
  const srv = await createTestServer();
  try {
    const loginRes = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student1@masar.test', password: 'Masar@Student2026!' },
    });
    assert.equal(loginRes.status, 200);

    const dashRes = await apiReq(srv.baseUrl, '/api/dashboard', { cookie: loginRes.cookie });
    assert.equal(dashRes.status, 200);

    const progressSummary = dashRes.json.progressSummary as { actualCompletedCredits: number };
    assert.equal(progressSummary.actualCompletedCredits, 65);

    const lastReliableGpa = dashRes.json.lastReliableGpa as { value: number };
    assert.equal(lastReliableGpa.value, 85.2);

    const gpaTrend = dashRes.json.gpaTrend as {
      scale: string;
      points: Array<{ value: number }>;
      latestGpa: number;
      delta: number;
      direction: string;
    };
    assert.equal(gpaTrend.scale, 'percentage');
    assert.equal(gpaTrend.points.length, 3);
    assert.equal(gpaTrend.latestGpa, 85.2);
    assert.ok(gpaTrend.delta > 0);
    assert.equal(gpaTrend.direction, 'up');

    const currentTermLoad = dashRes.json.currentTermLoad as {
      totalCourseCredits: number;
      courseCount: number;
      items: Array<{ credits: number; sharePercent: number }>;
      registeredCredits: number;
      completedCredits: number;
      inProgressCredits: number;
      loadBand: string;
    };
    assert.ok(currentTermLoad.courseCount >= 1);
    assert.ok(currentTermLoad.totalCourseCredits > 0);
    assert.equal(currentTermLoad.registeredCredits, 15);
    assert.equal(currentTermLoad.completedCredits, 12);
    assert.equal(currentTermLoad.inProgressCredits, 3);
    assert.equal(currentTermLoad.loadBand, 'balanced');
    const shareSum = currentTermLoad.items.reduce((acc, i) => acc + i.sharePercent, 0);
    assert.ok(Math.abs(shareSum - 100) <= 0.5);
  } finally {
    await srv.close();
  }
});

test('Library API provides accurate stats, category eligible counts, sorting, relevantOnly filter, and program course ordering', async () => {
  const srv = await createTestServer();
  try {
    const loginRes = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'student1@masar.test', password: 'Masar@Student2026!' },
    });
    assert.equal(loginRes.status, 200);

    const libRes = await apiReq(srv.baseUrl, '/api/library?sort=relevant', { cookie: loginRes.cookie });
    assert.equal(libRes.status, 200);

    const stats = libRes.json.stats as {
      totalEligibleBooks: number;
      relevantBooksCount: number;
      favoritesCount: number;
      totalTopicsCount: number;
      totalCoursesCount: number;
      myPlanCoursesCount: number;
    };
    assert.ok(stats.totalEligibleBooks > 0);
    assert.ok(stats.relevantBooksCount > 0);
    assert.ok(stats.totalTopicsCount >= 180);
    assert.ok(stats.totalCoursesCount >= 60);
    assert.ok(stats.myPlanCoursesCount >= 1);

    const courses = libRes.json.courses as Array<{ id: number; isInMyPlan: boolean; isProgramCourse: boolean }>;
    assert.ok(courses.length > 0);
    assert.ok(courses[0].isInMyPlan || courses[0].isProgramCourse);

    const relRes = await apiReq(srv.baseUrl, '/api/library?relevantOnly=1', { cookie: loginRes.cookie });
    assert.equal(relRes.status, 200);
    const relBooks = relRes.json.books as Array<{ is_relevant: number }>;
    assert.equal(relBooks.length, stats.relevantBooksCount);
    assert.ok(relBooks.every((b) => b.is_relevant === 1));

    const categories = libRes.json.categories as Array<{ book_count?: number }>;
    assert.ok(categories.some((c) => (c.book_count ?? 0) > 0));
  } finally {
    await srv.close();
  }
});

test('Palestinian Higher Education Catalog covers Gaza, West Bank & Jerusalem, hides incomplete institutions from students, and supports Admin Verification Queue', async () => {
  const srv = await createTestServer();
  try {
    const adm = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@masar.test', password: 'Masar@Admin#2026!Dev' },
    });
    assert.equal(adm.status, 200);

    const st = await apiReq(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Jerusalem & Gaza Verification Student',
        email: 'verify-ps-student@masar.test',
        password: 'Masar@Student2026!',
        confirmPassword: 'Masar@Student2026!',
      },
    });
    assert.equal(st.status, 201);

    // 1. Verify all 4 regional filters return real verified Palestinian institutions
    const [gazaRes, wbRes, jerRes, natRes] = await Promise.all([
      apiReq(srv.baseUrl, '/api/v1/universities?region=gaza&perPage=100', { cookie: st.cookie }),
      apiReq(srv.baseUrl, '/api/v1/universities?region=west_bank&perPage=100', { cookie: st.cookie }),
      apiReq(srv.baseUrl, '/api/v1/universities?region=jerusalem&perPage=100', { cookie: st.cookie }),
      apiReq(srv.baseUrl, '/api/v1/universities?region=national&perPage=100', { cookie: st.cookie }),
    ]);
    assert.equal(gazaRes.status, 200);
    assert.equal(wbRes.status, 200);
    assert.equal(jerRes.status, 200);
    assert.equal(natRes.status, 200);

    const gazaUnis = gazaRes.json.data as Array<{ id: number; name_en: string; verification_status: string }>;
    const wbUnis = wbRes.json.data as Array<{ id: number; name_en: string }>;
    const jerUnis = jerRes.json.data as Array<{ id: number; name_en: string }>;
    const natUnis = natRes.json.data as Array<{ id: number; name_en: string }>;

    // Newly verified Gaza & WB & Jerusalem institutions exist in student view
    assert.ok(gazaUnis.some((u) => u.name_en === 'University of Gaza'));
    assert.ok(gazaUnis.some((u) => u.name_en.includes('Palestine Technical College')));
    assert.ok(wbUnis.some((u) => u.name_en === 'Al-Istiqlal University'));
    assert.ok(wbUnis.some((u) => u.name_en === 'Dar al-Kalima University'));
    assert.ok(jerUnis.some((u) => u.name_en === 'Al-Quds University'));
    assert.ok(jerUnis.some((u) => u.name_en.includes('Makassed')));
    assert.ok(natUnis.some((u) => u.name_en === 'Al-Quds Open University'));

    // 2. Incomplete MOHE institutions are strictly hidden from students (both v1 and legacy directory)
    assert.equal(
      gazaUnis.some((u) => u.name_en.includes('Al-Dawa')),
      false
    );
    const allStudentUnis = await apiReq(srv.baseUrl, '/api/v1/universities?perPage=200', { cookie: st.cookie });
    const allStudentNames = (allStudentUnis.json.data as Array<{ name_en: string }>).map((u) => u.name_en);
    assert.equal(allStudentNames.some((n) => n.includes('Al-Dawa') || n.includes('Rawdah') || n.includes('Wajdi')), false);

    // Legacy /api/directory/catalog also excludes incomplete universities
    const legacyDir = await apiReq(srv.baseUrl, '/api/directory/catalog', { cookie: st.cookie });
    assert.equal(legacyDir.status, 200);
    const legacyUniNames = (legacyDir.json.universities as Array<{ name_en: string }>).map((u) => u.name_en);
    assert.equal(legacyUniNames.some((n) => n.includes('Al-Dawa') || n.includes('Rawdah')), false);

    // 3. Admin Verification Report exposes incomplete institutions cleanly
    const verReport = await apiReq(srv.baseUrl, '/api/v1/admin/verification-report', { cookie: adm.cookie });
    assert.equal(verReport.status, 200);
    const pendingUnis = (verReport.json.data as { pendingUniversities: Array<{ id: number; name_en: string }> })
      .pendingUniversities;
    const alDawa = pendingUnis.find((u) => u.name_en.includes('Al-Dawa'));
    assert.ok(alDawa, 'Al-Dawa should appear in admin verification report');

    // Students cannot see incomplete university detail directly (404)
    const hiddenDetail = await apiReq(srv.baseUrl, `/api/v1/universities/${alDawa.id}`, { cookie: st.cookie });
    assert.equal(hiddenDetail.status, 404);

    // 4. Direct College -> Specialization cascade endpoint returns only majors in that faculty
    const aqsa = gazaUnis.find((u) => u.name_en.includes('Aqsa'))!;
    const aqsaFacsRes = await apiReq(srv.baseUrl, `/api/v1/universities/${aqsa.id}/faculties`, { cookie: st.cookie });
    assert.equal(aqsaFacsRes.status, 200);
    const aqsaAdminFac = (aqsaFacsRes.json.data as Array<{ id: number; name_en: string }>).find((f) =>
      f.name_en.includes('Management') || f.name_en.includes('Administration')
    )!;
    assert.ok(aqsaAdminFac);

    const directMajorsRes = await apiReq(srv.baseUrl, `/api/v1/faculties/${aqsaAdminFac.id}/majors`, {
      cookie: st.cookie,
    });
    assert.equal(directMajorsRes.status, 200);
    const directMajors = directMajorsRes.json.data as Array<{
      id: number;
      department_id: number;
      name_en: string;
      programs: Array<{ id: number; academic_degree_id: number }>;
    }>;
    assert.ok(directMajors.some((m) => m.name_en === 'Accounting'));
    assert.ok(directMajors.some((m) => m.name_en === 'Business Administration'));

    // Student can save profile cleanly using University -> Faculty -> Major without passing departmentId explicitly
    const accountingMaj = directMajors.find((m) => m.name_en === 'Accounting')!;
    const directBind = await apiReq(srv.baseUrl, '/api/onboarding/profile', {
      method: 'POST',
      cookie: st.cookie,
      body: {
        universityId: aqsa.id,
        facultyId: aqsaAdminFac.id,
        majorId: accountingMaj.id,
        academicProgramId: accountingMaj.programs[0].id,
      },
    });
    assert.equal(directBind.status, 201);

    // 5. Admin creates an institution as pending_review -> hidden from student -> approves -> visible
    const createPend = await apiReq(srv.baseUrl, '/api/v1/admin/universities', {
      method: 'POST',
      cookie: adm.cookie,
      body: {
        nameAr: 'كلية اختبار المراجعة',
        nameEn: 'Pending Review Test College',
        region: 'gaza',
        governorateAr: 'محافظة غزة',
        governorateEn: 'Gaza Governorate',
        institutionType: 'university_college',
        verificationStatus: 'pending_review',
      },
    });
    assert.equal(createPend.status, 201);
    const testUniId = Number(createPend.json.id);

    const studentBeforeApprove = await apiReq(srv.baseUrl, `/api/v1/universities/${testUniId}`, { cookie: st.cookie });
    assert.equal(studentBeforeApprove.status, 404);

    const approveRes = await apiReq(srv.baseUrl, '/api/v1/admin/verification/approve', {
      method: 'POST',
      cookie: adm.cookie,
      body: { entityType: 'university', entityId: testUniId, verificationStatus: 'verified' },
    });
    assert.equal(approveRes.status, 200);

    const studentAfterApprove = await apiReq(srv.baseUrl, `/api/v1/universities/${testUniId}`, { cookie: st.cookie });
    assert.equal(studentAfterApprove.status, 200);

    const cleanupDel = await apiReq(srv.baseUrl, `/api/v1/admin/universities/${testUniId}`, {
      method: 'DELETE',
      cookie: adm.cookie,
    });
    assert.equal(cleanupDel.status, 200);
  } finally {
    await srv.close();
  }
});

test('Public /api/v1 discovery, OpenAPI 3.0, interactive /api/docs, CORS, and JSON/CSV export work without login while protecting incomplete & admin data', async () => {
  const srv = await createTestServer();
  try {
    // 1. Public discovery manifest & OpenAPI 3.0 JSON
    const rootRes = await fetch(`${srv.baseUrl}/api/v1`);
    assert.equal(rootRes.status, 200);
    assert.equal(rootRes.headers.get('access-control-allow-origin'), '*');
    const rootJson = (await rootRes.json()) as {
      service: string;
      corsPublicRead: boolean;
      counts: { universities: number; faculties: number; academicPrograms: number };
    };
    assert.equal(rootJson.service, 'masar-palestinian-academic-api');
    assert.equal(rootJson.corsPublicRead, true);
    assert.ok(rootJson.counts.universities >= 30);
    assert.ok(rootJson.counts.faculties >= 150);
    assert.ok(rootJson.counts.academicPrograms >= 350);

    const openApiRes = await fetch(`${srv.baseUrl}/api/v1/openapi.json`);
    assert.equal(openApiRes.status, 200);
    assert.equal(openApiRes.headers.get('access-control-allow-origin'), '*');
    const openApi = (await openApiRes.json()) as { openapi: string; paths: Record<string, unknown> };
    assert.equal(openApi.openapi, '3.0.3');
    assert.ok(openApi.paths['/api/v1/universities']);
    assert.ok(openApi.paths['/api/v1/catalog/export']);

    // 2. Interactive /api/docs HTML page
    const docsRes = await fetch(`${srv.baseUrl}/api/docs`);
    assert.equal(docsRes.status, 200);
    const docsHtml = await docsRes.text();
    assert.ok(docsHtml.includes('MASAR'));
    assert.ok(docsHtml.includes('/api/v1/openapi.json'));

    // 3. Unauthenticated public read + CORS OPTIONS preflight + strict hiding of incomplete institutions even if includeInactive=true is passed
    const optRes = await fetch(`${srv.baseUrl}/api/v1/universities`, { method: 'OPTIONS' });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get('access-control-allow-origin'), '*');

    const pubUnisRes = await fetch(`${srv.baseUrl}/api/v1/universities?perPage=200&includeInactive=true`);
    assert.equal(pubUnisRes.status, 200);
    assert.equal(pubUnisRes.headers.get('access-control-allow-origin'), '*');
    const pubUnis = (await pubUnisRes.json()) as { data: Array<{ id: number; name_en: string }> };
    assert.ok(pubUnis.data.length >= 30);
    assert.equal(
      pubUnis.data.some((u) => u.name_en.includes('Al-Dawa') || u.name_en.includes('Rawdah')),
      false
    );

    const gazaExportJsonRes = await fetch(`${srv.baseUrl}/api/v1/catalog/export?region=gaza&format=json`);
    assert.equal(gazaExportJsonRes.status, 200);
    const gazaExport = (await gazaExportJsonRes.json()) as {
      regionFilter: string;
      totalUniversities: number;
      totalPrograms: number;
    };
    assert.equal(gazaExport.regionFilter, 'gaza');
    assert.ok(gazaExport.totalUniversities >= 10);
    assert.ok(gazaExport.totalPrograms >= 100);

    const csvExportRes = await fetch(`${srv.baseUrl}/api/v1/catalog/export?region=jerusalem&format=csv`);
    assert.equal(csvExportRes.status, 200);
    assert.ok((csvExportRes.headers.get('content-type') || '').includes('text/csv'));
    const csvText = await csvExportRes.text();
    assert.ok(csvText.includes('university_ar,university_en,region'));
    assert.ok(csvText.includes('jerusalem'));

    // 4. Admin routes remain strictly protected (401 + no wildcard CORS)
    const adminBlocked = await fetch(`${srv.baseUrl}/api/v1/admin/overview`);
    assert.equal(adminBlocked.status, 401);
    assert.equal(adminBlocked.headers.get('access-control-allow-origin'), null);
  } finally {
    await srv.close();
  }
});



