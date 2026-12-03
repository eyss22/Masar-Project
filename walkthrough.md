# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Dynamic External Link Scheme | `src/components/ExploreView.tsx` | 412 | Opportunity links bound `external_url` into `<a href>` without verifying `http://` or `https://` on the client. | High | Fixed | Added a strict `^https?://` scheme check before rendering clickable external links. |
| Internal Network URL Filtering | `server/security.ts` | 218 | Bracketed IPv6 loopback (`[::1]`), private IPv6 (`fe80:`, `fc`, `fd`), CGNAT, and `.internal`/`.local` hostnames bypassed `isSafeExternalUrl`. | High | Fixed | Stripped IPv6 brackets and trailing dots, blocking loopback, private IPv4/IPv6 ranges, CGNAT, and internal host suffixes. |
| Draft Reference & Course Access | `server/routes/academic.ts` | 238, 384 | Cloning reference plans or linking courses did not verify `status = 'published'` or foreign key existence, allowing access to drafts or unhandled 500 errors. | Medium | Fixed | Added explicit database checks verifying target reference plans and courses exist and are published before linking. |
| Auth & Password Rate Limiting | `server/routes/auth.ts`, `server/routes/account.ts` | 325, 370, 401, 215 | Password reset, email verification, resend verification, and password-change endpoints lacked per-caller rate limiting. | Medium | Fixed | Added persistent SQLite rate limiting (`checkRateLimit`) on each endpoint with `429` responses on abuse. |
| Upload Cleanup & Safe Download Name | `server/routes/admin.ts`, `server/routes/learning.ts` | 432, 210 | Replacing uploaded files left orphaned files on disk, and student downloads exposed internal UUID filenames. | Low | Fixed | Deleted superseded files inside the confined `storage/uploads` directory and served downloads with `masar-resource-<id><ext>` attachment names. |
| Schedule & Quiz Input Validation | `server/routes/productivity.ts`, `server/routes/account.ts` | 605, 766, 170 | Study plan timestamps, quiz answer objects, and profile timezone/interests lacked strict format and length validation. | Low | Fixed | Added strict regex validation for `YYYY-MM-DD`/`HH:MM`, plain-object answer lookups, IANA timezone checks, and length caps. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Password Hashing & MFA | `server/security.ts` | Passwords use `scrypt` (`N=16384, r=8, p=1`) with constant-time checks; Super Admin requires RFC 6238 TOTP with replay step tracking and AES-256-GCM encryption at rest. |
| Session Cookies & CSRF | `server/security.ts` | Session tokens are stored hashed (`SHA-256`) in SQLite, issued as `HttpOnly` cookies, invalidated via `session_version`, and protected by `X-Requested-With` + `Origin`/`Host` validation on mutations. |
| Database Queries | `server/routes/*.ts` | All SQLite queries use parameterized prepared statements with zero string-interpolated user values. |
| File Confinement | `server/routes/admin.ts`, `server/routes/learning.ts` | Admin uploads check binary magic bytes (`%PDF-`, PNG, JPG) and enforce `path.resolve` confinement inside `storage/uploads/` outside `public/`. |
| Generative AI Guardrail | `server/routes/admin.ts`, `server/routes/productivity.ts` | AI feature flags remain disabled (`409 ai_provider_not_configured`) and generative routes return `503 generative_ai_disabled`. |
| Dependency Audit | `bun.lock` | `bun audit` checked 261 packages with 0 vulnerabilities found. |
| Automated PR Review Workflow | `.github/workflows/security.yml` | Configured the GitHub Actions workflow (`anthropics/claude-code-security-review@main`) using `${{ secrets.CLAUDE_API_KEY }}` for pull request security checks. |

## PoC Verification

### Unfiltered IPv6 Loopback & Internal Hostnames in External URL Validator

#### Summary
| Field | Value |
|---|---|
| Issue Type | Internal Network URL Bypass |
| Impact | High |
| Affected File | `server/security.ts:218` |
| Test Scenario | Submitting `http://[::1]/admin` or `http://metadata.internal/` via admin resource/opportunity creation |

#### How It Was Fixed
Normalized `URL.hostname` by stripping surrounding square brackets and trailing dots before matching against loopback, private IPv4/IPv6, link-local, CGNAT, and `.localhost`/`.local`/`.internal` host rules.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Test URL `http://[::1]/admin` is sent to `POST /api/admin/resources` (`externalUrl`) | Input enters handler at `server/routes/admin.ts:278` |
| 2 | Handler invokes `isSafeExternalUrl(rawUrl)` at `server/security.ts:214` | Brackets stripped (`::1`), matched against `host === '::1'` |
| 3 | Validator returns `false` and route returns `400 unsafe_external_url` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Bracketed IPv6 loopback, private IPv6 ranges, and internal domains are blocked before persistence or rendering.

---

### Unpublished Reference Plan Cloning & Invalid Course Linking

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Status & Foreign-Key Verification |
| Impact | Medium |
| Affected File | `server/routes/academic.ts:238` |
| Test Scenario | Authenticated student sends `{ referencePlanId: 999999 }` to `/api/plans/clone-reference` or `{ courseId: 999999 }` to `/api/plans/courses` |

#### How It Was Fixed
Verified both target reference plans and linked courses exist with `status = 'published'` before cloning courses or writing `personal_courses` rows.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Student posts `{ termId, courseName: "Test", credits: 3, courseId: 999999 }` to `/api/plans/courses` | Input enters handler at `server/routes/academic.ts:360` |
| 2 | Database query checks `SELECT id FROM courses WHERE id = ? AND status = 'published'` at `server/routes/academic.ts:388` | Query returns `undefined` |
| 3 | Route immediately returns `400 invalid_course` instead of hitting a SQLite constraint error | **Handled Safely** |

#### Conclusion
**Fix Verified** - Draft or nonexistent plans and courses are rejected cleanly before database mutation.
