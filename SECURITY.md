# Security Policy (`SECURITY.md`)

## Implemented Security Controls
- **Authentication & Passwords**: `scrypt` password hashing (`N=16384, r=8, p=1`), 15-character minimum length, common-password denylist, constant-time verification, and persistent SQLite rate limiting (`rate_limits`).
- **Session Management**: Opaque 32-byte random session tokens stored as SHA-256 hashes in SQLite; `HttpOnly` cookies (`SameSite=None; Secure; Partitioned` over HTTPS, `SameSite=Lax` on localhost); `session_version` invalidation on password change and suspension.
- **Super Admin MFA**: Mandatory RFC 6238 TOTP (with `last_used_step` replay protection) encrypted at rest via AES-256-GCM plus single-use recovery codes.
- **CSRF & Origin Validation**: All state-changing `/api/*` endpoints require `X-Requested-With: XMLHttpRequest` and validate `Origin`/`Referer` host headers.
- **File Uploads & External URLs**: Admin uploads validate binary magic bytes (`%PDF-`, PNG, JPG) and size bounds, write to UUID filenames inside `storage/uploads/`, and serve with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`. External URLs validate `http:`/`https:` and reject private/loopback hosts.
- **Data Privacy**: Super Admin reports aggregate counts only; students retain profile edit, JSON data export, and deletion request rights even if subscription is expired.
