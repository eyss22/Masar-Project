import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Request, Response, NextFunction } from 'express';
import { COMMON_PASSWORDS, MIN_PASSWORD_LENGTH, evaluateSubscriptionStatus } from '../src/shared/academicMath.ts';
export { COMMON_PASSWORDS };

function resolveRuntimeSecret(): string {
  if (process.env.MASAR_SESSION_SECRET) {
    return process.env.MASAR_SESSION_SECRET;
  }
  const storageDir = process.env.MASAR_STORAGE_DIR
    ? path.resolve(process.env.MASAR_STORAGE_DIR)
    : path.resolve(process.cwd(), 'storage');
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }
  const secretFile = path.join(storageDir, '.masar-dev-secret');
  if (fs.existsSync(secretFile)) {
    const existing = fs.readFileSync(secretFile, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

const RUNTIME_SECRET = resolveRuntimeSecret();
const ENC_KEY = crypto.createHash('sha256').update(RUNTIME_SECRET).digest();

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  const expected = Buffer.from(hex, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length, { N: 16384, r: 8, p: 1 });
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function validateNewPassword(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return { valid: false, reason: 'password_too_short' };
  }
  if (password.length > 256) {
    return { valid: false, reason: 'password_too_long' };
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase().trim())) {
    return { valid: false, reason: 'password_too_common' };
  }
  return { valid: true };
}

export function generateStrongTemporaryPassword(length = 16): string {
  const targetLen = Math.max(16, Math.min(32, length));
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*?-';
  const all = upper + lower + digits + symbols;

  const chars: string[] = [
    upper[crypto.randomInt(upper.length)],
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)],
    symbols[crypto.randomInt(symbols.length)],
  ];
  while (chars.length < targetLen) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export type ValidatedUpload =
  | {
      ok: true;
      kind: 'pdf' | 'image';
      ext: '.pdf' | '.png' | '.jpg' | '.webp';
      mime: string;
      buffer: Buffer;
    }
  | { ok: false; error: string };

export function detectAndValidateUpload(
  base64Data: string,
  expectedKind: 'pdf' | 'image' | 'any' = 'any'
): ValidatedUpload {
  if (typeof base64Data !== 'string' || !base64Data.trim()) {
    return { ok: false, error: 'file_required' };
  }
  const rawBase64 = base64Data.replace(/^data:[^;]+;base64,/, '').trim();
  if (!rawBase64) {
    return { ok: false, error: 'file_required' };
  }
  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: 'unsupported_or_unsafe_file_type' };
  }

  const isPdf = buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  const isPng =
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (expectedKind === 'pdf' && !isPdf) {
    return { ok: false, error: 'unsupported_or_unsafe_file_type' };
  }
  if (expectedKind === 'image' && !isPng && !isJpg && !isWebp) {
    return { ok: false, error: 'unsupported_or_unsafe_file_type' };
  }
  if (!isPdf && !isPng && !isJpg && !isWebp) {
    return { ok: false, error: 'unsupported_or_unsafe_file_type' };
  }

  if (isPdf) {
    if (buffer.length > 25 * 1024 * 1024) {
      return { ok: false, error: 'pdf_too_large' };
    }
    return { ok: true, kind: 'pdf', ext: '.pdf', mime: 'application/pdf', buffer };
  }

  if (buffer.length > 2 * 1024 * 1024) {
    return { ok: false, error: 'image_too_large' };
  }
  if (isPng) return { ok: true, kind: 'image', ext: '.png', mime: 'image/png', buffer };
  if (isJpg) return { ok: true, kind: 'image', ext: '.jpg', mime: 'image/jpeg', buffer };
  return { ok: true, kind: 'image', ext: '.webp', mime: 'image/webp', buffer };
}

export function saveValidatedUpload(uploadsBase: string, buffer: Buffer, ext: string): string {
  const randomName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(uploadsBase, randomName);
  if (!targetPath.startsWith(uploadsBase + path.sep)) {
    throw new Error('invalid_storage_path');
  }
  fs.writeFileSync(targetPath, buffer);
  return randomName;
}

export function removeUploadedFile(uploadsBase: string, fileName: string | null | undefined): void {
  if (!fileName) return;
  const resolved = path.resolve(uploadsBase, fileName);
  if (resolved.startsWith(uploadsBase + path.sep) && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // ignore non-fatal cleanup error
    }
  }
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENC_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const [ivHex, tagHex, encHex] = payload.split('.');
  if (!ivHex || !tagHex || !encHex) throw new Error('Invalid encrypted secret format');
  const decipher = crypto.createDecipheriv('aes-256-gcm', ENC_KEY, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const plain = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
  return plain.toString('utf8');
}

// Base32 RFC 4648 decode/encode for TOTP
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(bytes = 20): string {
  const buf = crypto.randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function computeTotpAtStep(secretBase32: string, step: number): string {
  const key = decodeBase32(secretBase32);
  const msg = Buffer.alloc(8);
  msg.writeUInt32BE(Math.floor(step / 0x100000000), 0);
  msg.writeUInt32BE(step >>> 0, 4);
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(
  secretBase32: string,
  code: string,
  lastUsedStep: number | null,
  nowMs = Date.now()
): { valid: boolean; step?: number } {
  const normalized = String(code ?? '').trim();
  if (!/^\d{6}$/.test(normalized)) return { valid: false };
  const currentStep = Math.floor(nowMs / 30_000);
  for (const offset of [-1, 0, 1]) {
    const step = currentStep + offset;
    if (lastUsedStep !== null && step <= lastUsedStep) continue;
    const expected = computeTotpAtStep(secretBase32, step);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(normalized))) {
      return { valid: true, step };
    }
  }
  return { valid: false };
}

export function checkRateLimit(
  db: DatabaseSync,
  keyRaw: string,
  action: string,
  maxAttempts: number,
  windowSeconds: number
): { allowed: boolean; retryAfterSec?: number } {
  const keyHash = sha256Hex(keyRaw);
  const now = new Date();
  const nowIso = now.toISOString();
  const row = db
    .prepare('SELECT attempts, window_start, blocked_until FROM rate_limits WHERE key_hash = ? AND action = ?')
    .get(keyHash, action) as { attempts: number; window_start: string; blocked_until: string | null } | undefined;

  if (row?.blocked_until && Date.parse(row.blocked_until) > now.getTime()) {
    return { allowed: false, retryAfterSec: Math.ceil((Date.parse(row.blocked_until) - now.getTime()) / 1000) };
  }

  if (!row || now.getTime() - Date.parse(row.window_start) > windowSeconds * 1000) {
    db.prepare(
      `INSERT INTO rate_limits (key_hash, action, attempts, window_start, blocked_until)
       VALUES (?, ?, 1, ?, NULL)
       ON CONFLICT (key_hash, action) DO UPDATE SET attempts = 1, window_start = excluded.window_start, blocked_until = NULL`
    ).run(keyHash, action, nowIso);
    return { allowed: true };
  }

  const nextAttempts = row.attempts + 1;
  if (nextAttempts > maxAttempts) {
    const blockedUntil = new Date(now.getTime() + windowSeconds * 1000).toISOString();
    db.prepare('UPDATE rate_limits SET attempts = ?, blocked_until = ? WHERE key_hash = ? AND action = ?').run(
      nextAttempts,
      blockedUntil,
      keyHash,
      action
    );
    return { allowed: false, retryAfterSec: windowSeconds };
  }

  db.prepare('UPDATE rate_limits SET attempts = ? WHERE key_hash = ? AND action = ?').run(nextAttempts, keyHash, action);
  return { allowed: true };
}

export function resetRateLimit(db: DatabaseSync, keyRaw: string, action: string): void {
  db.prepare('DELETE FROM rate_limits WHERE key_hash = ? AND action = ?').run(sha256Hex(keyRaw), action);
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (!host) return false;
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '::1' ||
      host === '::' ||
      host === '0:0:0:0:0:0:0:1' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:') ||
      host.startsWith('127.') ||
      host.startsWith('0.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isSafeInternalActionUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  return url.startsWith('/') && !url.startsWith('//') && !url.toLowerCase().includes('javascript:');
}

export function auditLog(
  db: DatabaseSync,
  actorUserId: number | null,
  action: string,
  entityType: string,
  entityId: string | number,
  changes: Record<string, unknown> = {}
): void {
  const sanitized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(changes)) {
    const lk = k.toLowerCase();
    if (lk.includes('password') || lk.includes('secret') || lk.includes('token') || lk.includes('code')) {
      sanitized[k] = '[REDACTED]';
    } else {
      sanitized[k] = v;
    }
  }
  db.prepare(
    'INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, changes_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(actorUserId, action, entityType, String(entityId), JSON.stringify(sanitized), new Date().toISOString());
}

export const SESSION_COOKIE_NAME = 'masar_sid';

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function isRequestHttps(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return req.secure || forwardedProto === 'https';
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const isHttps = isRequestHttps(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=604800',
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = isRequestHttps(req);
  const attrs = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export interface AuthUserContext {
  id: number;
  fullName: string;
  email: string;
  role: 'student' | 'super_admin';
  status: 'active' | 'suspended';
  emailVerifiedAt: string | null;
  locale: 'ar' | 'en';
  timezone: string;
  sessionVersion: number;
  mfaVerified: boolean;
  mustChangePassword: boolean;
  sessionId: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUserContext;
  db: DatabaseSync;
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  const hasHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
  const origin = req.headers.origin;
  const forwardedHost = String(req.headers['x-forwarded-host'] ?? '')
    .split(',')[0]
    .trim();
  const host = forwardedHost || req.headers.host;
  if (!hasHeader) {
    res.status(403).json({ error: 'csrf_header_missing' });
    return;
  }
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        res.status(403).json({ error: 'csrf_origin_mismatch' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'csrf_invalid_origin' });
      return;
    }
  }
  next();
}

export function attachAuth(db: DatabaseSync) {
  return (req: Request, res: Response, next: NextFunction): void => {
    (req as AuthenticatedRequest).db = db;
    const cookies = parseCookies(req.headers.cookie);
    const bearer = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : null;
    const rawToken = cookies[SESSION_COOKIE_NAME] || bearer;
    if (!rawToken) return next();

    const tokenHash = sha256Hex(rawToken);
    const nowIso = new Date().toISOString();
    const row = db
      .prepare(
        `SELECT s.id AS session_id, s.session_version AS sess_ver, s.mfa_verified, s.expires_at,
                u.id, u.full_name, u.email, u.role, u.status, u.email_verified_at, u.locale, u.timezone, u.session_version AS user_ver, u.must_change_password
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as
      | {
          session_id: number;
          sess_ver: number;
          mfa_verified: number;
          expires_at: string;
          id: number;
          full_name: string;
          email: string;
          role: 'student' | 'super_admin';
          status: 'active' | 'suspended';
          email_verified_at: string | null;
          locale: 'ar' | 'en';
          timezone: string;
          user_ver: number;
          must_change_password: number;
        }
      | undefined;

    if (!row || row.expires_at <= nowIso || row.sess_ver !== row.user_ver || row.status !== 'active') {
      if (row) {
        db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
      }
      clearSessionCookie(req, res);
      return next();
    }

    db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(nowIso, row.session_id);
    (req as AuthenticatedRequest).authUser = {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      role: row.role,
      status: row.status,
      emailVerifiedAt: row.email_verified_at,
      locale: row.locale,
      timezone: row.timezone,
      sessionVersion: row.user_ver,
      mfaVerified: Boolean(row.mfa_verified),
      mustChangePassword: Boolean(row.must_change_password),
      sessionId: row.session_id,
    };
    next();
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.authUser) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  next();
}

export function requireStudent(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.authUser) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  if (authReq.authUser.role !== 'student') {
    res.status(403).json({ error: 'student_role_required' });
    return;
  }
  if (authReq.authUser.mustChangePassword) {
    res.status(403).json({ error: 'password_change_required' });
    return;
  }
  next();
}

export function requireActiveSubscription(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.authUser) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  if (authReq.authUser.role === 'super_admin') return next();

  const sub = authReq.db
    .prepare('SELECT id, trial_started_at, trial_ends_at, paid_until, auto_renew FROM subscriptions WHERE user_id = ?')
    .get(authReq.authUser.id) as
    | { id: number; trial_started_at: string; trial_ends_at: string; paid_until: string | null; auto_renew: number }
    | undefined;

  if (!sub) {
    res.status(402).json({ error: 'subscription_expired' });
    return;
  }
  const evalStatus = evaluateSubscriptionStatus({
    trialStartedAt: sub.trial_started_at,
    trialEndsAt: sub.trial_ends_at,
    paidUntil: sub.paid_until,
    autoRenew: Boolean(sub.auto_renew),
  });
  if (!evalStatus.hasToolAccess) {
    res.status(402).json({ error: 'subscription_expired', activeUntil: evalStatus.activeUntil });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.authUser) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  if (authReq.authUser.role !== 'super_admin') {
    res.status(403).json({ error: 'admin_forbidden' });
    return;
  }
  next();
}
