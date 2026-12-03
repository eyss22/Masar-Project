# MASAR | مسار — Business Rules, SRS, Intelligence & Security Specifications

## 1. Core Business Rules (`BUSINESS_RULES` & `SRS`)
- **BR-TRIAL-01 (Atomic 21-Day Trial)**: Every newly registered student receives `trial_started_at = UTC now` and `trial_ends_at = trial_started_at + 504 hours` inside the same database transaction as user creation.
- **BR-SUB-01 (Exclusive Expiry Boundary)**: Access is active when `now < trial_ends_at` OR (`paid_until IS NOT NULL AND now < paid_until`). At exact boundary `now === trial_ends_at`, tool endpoints return `HTTP 402 subscription_expired`. Expired accounts retain access to Profile, Data Export, Support Requests, Notifications, and Subscription renewal.
- **BR-GPA-01 (Weighted GPA & Missing Grade Rule)**:
  - `Semester GPA = Sum(credit_i * grade_i) / Sum(credit_i)` over courses with a non-blank numeric grade.
  - Blank grades are treated as **unknown** (excluded from denominator and sets `isEstimated = true`), never treated as `0`.
  - `Cumulative GPA = (prevGPA * prevCredits + Sum(credit_i * grade_i)) / (prevCredits + Sum(credit_i))` using `0.01` rounding (`Math.round(x * 100) / 100`).
- **BR-PROG-01 (Credit Progress)**:
  - `Actual = baselineCompletedCredits + Sum(term.completed_credits)`
  - `Projected = Actual + Sum(max(0, openTerm.registered_credits - openTerm.completed_credits))` (closed terms contribute zero pending credits)
  - `Remaining = max(0, targetCredits - Actual)`
  - `visualBarPercent = min(100, actualPercent)` while `exceedsTarget = true` triggers an explicit over-target notice when `Actual > targetCredits`.
- **BR-DAILY-01 (Idempotent XP & Goal Bonus)**:
  - Unique ledger key `(user_id, activity_type, source_key)` prevents duplicate XP grants.
  - XP values: `topic_completed = +10`, `lesson_completed = +15`, `task_completed = +10`, `quiz_completed = +20`, `daily_goal_bonus = +25`.
  - `daily_goal_bonus` is awarded once per local calendar date when qualifying activities reach `target_activities`, and **never** counts toward the activity count.
  - Changing today's `target_activities` never alters past dates' streak records.
- **BR-MED-01 (Medical Dictionary Gating)**: `guidance_type = 'medical_term'` / `audience_scope = 'medical_only'` records are returned **only** when the student's active `academic_profiles` links to a Medicine or Nursing program/college/custom major.

## 2. Local Intelligence Spec (`INTELLIGENCE_SPEC`)
1. **Recommendations (`computeLocalRecommendations`)**: Weighted deterministic scoring over major relevance (`0.40`), unread/incomplete gap (`0.30`), interest match (`0.20`), and popularity/recency (`0.10`). Missing signals are dropped and remaining weights are re-normalized so scores always stay in `[0, 1]`. Every item emits human-readable `reasonCodes`.
2. **Traditional Quizzes**: Server generates an immutable `snapshot_json` per `quiz_attempt_answers` row when creating an attempt and omits `is_correct` and explanations until `POST /api/intelligence/quizzes/:attemptId/submit`.
3. **Topic Analytics (`analyzeQuizPerformance`)**: Requires at least `3` answered questions (`MIN_TOPIC_EVIDENCE = 3`) before assigning `good` (`>= 75%`), `needs_review` (`50–74%`), or `priority_review` (`< 50%`). Below 3 answers returns `insufficient_evidence`.
4. **Spaced Study Planner (`generateLocalStudyPlan`)**: Pure local scheduling algorithm (`D-14`..`D-1` style review distribution before exam date across selected topics and daily max session cap). Saves nothing to `calendar_events` until the student clicks **Approve & Save to Calendar**.
5. **Generative AI Lock**: `ai_smart_summary`, `ai_practice_questions`, `ai_study_coach` are `enabled = 0, requires_provider = 1` and return `HTTP 409 ai_provider_not_configured` if an admin attempts to toggle them on without a configured provider.

## 3. Security Spec (`SECURITY_SPEC`)
- **Passwords**: `scrypt` (`N=16384, r=8, p=1`), random 16-byte salt, timing-safe verification, minimum 15 characters, common-password denylist.
- **Sessions & Cookies**: Cryptographic 32-byte opaque tokens hashed with SHA-256 in SQLite `sessions`, `HttpOnly`, `SameSite=None; Secure; Partitioned` over HTTPS (and `SameSite=Lax` on localhost), `session_version` bump revokes all other sessions on password change or account suspension.
- **Admin MFA**: Mandatory RFC 6238 TOTP (30s window, `+/-1` step, replay protection via `last_used_step`), secret encrypted at rest via AES-256-GCM, plus single-use recovery codes.
- **CSRF & Transport Guards**: State-changing routes enforce `X-Requested-With: XMLHttpRequest` + `Origin`/`Referer` host verification.
- **Database Rate Limiting**: Persistent `rate_limits` table protects login, registration, forgot-password, and admin MFA verification.
- **Upload & SSRF Safety**: Admin uploads require base64 magic-byte verification (`%PDF-`, PNG, JPG) + size limits (`25MB` PDF / `2MB` image), stored with UUID filenames inside `storage/uploads/` (outside `public/`), served with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`. External URLs require `http:`/`https:` and block `localhost`/loopback/private IP ranges.
- **Audit Redaction**: `auditLog()` strips `password`, `token`, `secret`, `code`, `email` keys before writing to `audit_logs`.
