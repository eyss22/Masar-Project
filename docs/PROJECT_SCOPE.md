# MASAR | مسار — Architecture, Scope & Module Specifications

## 1. Product Scope (`PROJECT_SCOPE`)
**MASAR | مسار** ("Your companion on your university journey") is a personal academic companion web platform for **Diploma, Bachelor, and Master** university students. It is explicitly **not** an official university LMS/ERP and does not issue academic credentials or process live financial charges in v1.

### Implemented Modules (M01–M16)
- **M01 Auth & Atomic 21-Day Trial**: Registration (`>= 15` chars + common password block + mandatory terms timestamp), login rate limiting, email verification & password reset tokens (30m expiry, single-use), Super Admin TOTP MFA (RFC 6238 + replay step protection + single-use recovery codes), atomic UTC `504h` trial provisioning inside registration transaction.
- **M02 Academic Profile & Onboarding**: Cascading Country → University → College → Degree → Program selection, custom university/college/major fallback, temporary skip/resume, and context switching with full archive isolation (never mixing credits or GPA across majors).
- **M03 Student Dashboard**: Live aggregated KPIs (actual/projected credits, last reliable student-entered GPA or `Not set yet`, Daily XP & streak, upcoming calendar items, MASAR mascot mood, and quick recommendations).
- **M04 Academic Plan**: Optional cloning of reference plans **without** granting completed credits, manual empty terms, add/edit/delete/move personal courses, and linking to Library courses.
- **M05 Library**: Course → Topic → Resources (Arabic/English search, type filters, favorites, topic completion `+10 XP`, secure inline reader & file download, broken/missing issue reports).
- **M06 Calendar & Personal Schedule**: Agenda list, Weekly Grid, and Monthly views; conflict overlap warning (non-blocking); recurrence (`none/daily/weekly/monthly`); due reminders processed via `scheduled_jobs` -> `notifications`; task completion `+10 XP`.
- **M07 Unified GPA Calculator**: Single Semester + Cumulative weighted calculator supporting Percentage (`0–100`) and `4.0` scales. Blank grades are excluded (`Estimated`), never coerced to `0`. Supports saving history and opt-in apply to a personal term.
- **M08 Academic Progress**: Baseline cutoff (`initial_completed_credits`), open/closed personal terms, `Actual` vs `Projected` (open terms only) vs `Remaining`, `> 100%` alert with visual progress bar capped at `100%`.
- **M09 Daily MASAR**: Configurable daily target, idempotent XP ledger (`+10` topic, `+15` lesson, `+10` task, `+20` quiz, `+25` daily goal bonus that never increments activity count), streak calculation, and 7-day chart.
- **M10 Explore Your Path**: Field → Path → Level → Stage → Lesson enrollment across multiple paths, `+15 XP` per lesson, external Training Courses (`30`) and Professional Certificates (`20`) with verified URL metadata. No applied-projects module (`UI-26`) and no certificate issuance.
- **M11 MASAR Intelligence (100% Local)**: Dynamic weight-renormalized recommendations, traditional Question Bank quizzes (snapshot per attempt, answer key withheld until submission), topic analytics (`>= 3` answered minimum evidence threshold), and local Spaced Study Planner (only saved to Calendar on explicit student approval). Generative AI flags remain disabled and locked.
- **M12 Student Guidance**: General tips, program guides, reference books, channels, career readiness, plus Medical Dictionary strictly gated to Medicine & Nursing programs.
- **M13 Notifications**: Bell unread count, mark read, mark all read, and scheduled job reminder delivery.
- **M14 User Profile & Privacy**: Edit profile/locale/timezone/notification preferences/interests, password change with current password re-auth & cross-session revocation, full JSON data export, and support/missing-content/deletion request tickets.
- **M15 Subscription**: 21-day free trial then `$6 USD / month`, server `402 subscription_expired` gating on study tools while preserving Dashboard banner, Notifications, Profile/Export, Support, and Subscription access; dev-only Simulated Test Checkout with explicit consent and idempotency keys.
- **M16 Super Admin Console**: Separate workspace protected by `super_admin` role + TOTP MFA; live SQL aggregate reports (never reading private student GPAs/plans), user suspend/activate, catalog & library publishing + safe magic-byte file upload outside `public/`, explore/opportunities/requests management, locked AI feature flags, and sanitized audit logs.

## 2. Architecture & Data Flow
- **Frontend**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (`src/`). Single shared hamburger drawer (`LayoutShell.tsx`) with zero bottom navigation bars.
- **Shared Domain Logic**: `src/shared/academicMath.ts` (tested directly by `node --test`).
- **Backend**: Express 4 (`server.ts`, `server/routes/*`, `server/services/*`, `server/security.ts`) on port `3000`, serving Vite middleware in dev and `dist/` in production.
- **Database**: `node:sqlite` (`storage/masar.sqlite`) with `PRAGMA foreign_keys = ON`, WAL mode, transactional writes, and unique deduplication constraints. Clean schema reference in `database/MASAR.sql`.
