# MASAR | مسار — Laravel 13 + MySQL + React 19 + Bootstrap 5 Migration Plan

## Architectural Target
- **Backend**: Laravel 13 (`laravel/framework: ^13.0`), PHP `^8.3`, Laravel Sanctum `^4.0`
- **Database**: MySQL 8.0+ / MariaDB 10.6+ (`utf8mb4_unicode_ci`, `InnoDB`)
- **Frontend**: React 19 + TypeScript + Vite + **Bootstrap 5 RTL/LTR** (no Tailwind CSS in final build)
- **Legacy Preservation Rule**: `server/`, `server.ts`, and `php-xampp/` remain intact until Laravel + MySQL + React + Bootstrap 5 parity is fully migrated and verified.

---

## Stage 1: 63-Table SQLite/MySQL Schema Audit & Consolidation Map

| Domain | Legacy / SQLite Tables (63) | Unified MySQL Laravel Tables (58) | Disposition & Rationale |
|---|---|---|---|
| **Auth & Security** | `users`, `sessions`, `account_tokens`, `test_mailbox`, `rate_limits`, `user_preferences`, `admin_mfa` | `users`, `sessions`, `personal_access_tokens`, `account_tokens`, `test_mailbox`, `cache`, `cache_locks`, `user_preferences` | `admin_mfa` retired (Admin TOTP MFA removed per owner decision); `rate_limits` consolidated onto Laravel `cache` driver; Sanctum `personal_access_tokens` + `sessions` unified. |
| **Palestinian Academic Catalog** | `countries`, `universities`, `colleges`, `academic_degrees`, `programs`, `faculties`, `departments`, `majors`, `academic_programs`, `academic_program_sources` | `universities`, `faculties`, `departments`, `majors`, `academic_degrees`, `academic_programs`, `academic_program_sources` | Eliminated duplicate legacy hierarchy (`countries`, `colleges`, `programs`); upgraded `universities.region` ENUM to include `jerusalem`; added `governorate_ar/en`, `institution_type`, `verification_status`, `source_url`, `verified_at` across all hierarchy layers. |
| **Academic Plans, Progress & GPA** | `courses`, `reference_plans`, `reference_plan_courses`, `academic_profiles`, `personal_plans`, `personal_plan_terms`, `personal_courses`, `academic_progress_settings`, `academic_terms`, `gpa_calculations`, `gpa_calculation_items` | Same 11 tables (FKs normalized to `academic_programs` + `faculties` instead of legacy `programs`/`colleges`) | Zero functional loss; preserves `isEstimated` unknown-grade handling and GPA weighted math. |
| **Library & Book Governance** | `library_categories`, `topics`, `resources`, `topic_resources`, `resource_target_programs`, `resource_target_colleges`, `user_favorites`, `user_topic_progress` | `library_categories`, `topics`, `resources`, `topic_resources`, `resource_target_programs`, `resource_target_faculties`, `user_favorites`, `user_topic_progress` | Renamed `resource_target_colleges` -> `resource_target_faculties` and `resources.college_id` -> `resources.faculty_id`; private uploads remain outside `public/` in `storage/app/private/uploads/`. |
| **Calendar & Daily Habits** | `calendar_events`, `event_reminders`, `daily_goals`, `activity_log` | Same 4 tables | Conflict detection, XP policy (`10/15/10/25`), and timezone-aware streak preserved. |
| **Explore & Guidance** | `skill_fields`, `learning_paths`, `path_levels`, `path_stages`, `path_lessons`, `path_lesson_resources`, `path_enrollments`, `user_lesson_progress`, `professional_opportunities`, `guidance_items`, `guidance_programs` | Same 11 tables (`guidance_programs` FK updated to `academic_programs`) | Medicine & Nursing gating preserved strictly for `medical_only` guidance. |
| **Intelligence & Quizzes** | `question_bank`, `question_options`, `quiz_attempts`, `quiz_attempt_answers` | Same 4 tables | Offline deterministic study planner & local quiz engine; Generative AI endpoints stay gated (`409 ai_provider_not_configured`). |
| **Platform Ops, Notifications & Billing** | `notifications`, `scheduled_jobs`, `subscriptions`, `payment_transactions`, `platform_settings`, `feature_flags`, `audit_logs`, `user_requests` | Same 8 tables + Laravel `jobs` / `failed_jobs` | Idempotent simulated checkout (`trial_days=21`), sanitized audit logs, user requests moderation. |

---

## Stage-by-Stage File & Task Breakdown

- **Stage 1 (Done)**: Audit 63 tables, 152 Express endpoints, 22 React UI components, and document exact target plan.
- **Stage 2 (Laravel 13 Core, MySQL Migrations & Seeders)**:
  - Upgrade `laravel-backend/composer.json` (`php: ^8.3`, `laravel/framework: ^13.0`, `laravel/sanctum: ^4.0`, `phpunit/phpunit: ^12.0`).
  - Add boot/config files (`artisan`, `public/index.php`, `public/.htaccess`, `config/app.php`, `config/auth.php`, `config/session.php`, `config/filesystems.php`, `config/cache.php`, `config/queue.php`).
  - Complete `2026_01_01_000001` through `000014` migrations + Eloquent models + `PalestinianAcademicCatalogSeeder` + `MasarWorkspaceSeeder`.
- **Stage 3 (Controllers, Services & Full API Parity)**:
  - `AuthController` (Sanctum SPA session + token support, register/login/logout/me/password-reset/email-verify/bootstrap-admin).
  - Full `/api/v1/*` parity (`faculties/{faculty}/majors`, public catalog reads, `admin/verification-report`, `admin/verification/approve`, `catalog/export`, `openapi.json`, `camelCase`/`snake_case` input adapter middleware).
  - Student & Admin Controllers (`OnboardingProfileController`, `AcademicPlanController`, `AcademicProgressController`, `GpaController`, `CalendarController`, `DailyController`, `LibraryController`, `ExploreController`, `GuidanceController`, `IntelligenceController`, `AccountController`, `NotificationController`, `RequestController`, `SubscriptionController`, `AdminWorkspaceController`) + PHPUnit Feature Tests.
- **Stage 4 (React <-> Laravel Sanctum Wiring)**:
  - Update `src/utils/api.ts` for `VITE_API_BASE_URL`, Sanctum `/sanctum/csrf-cookie` + `X-XSRF-TOKEN`, `credentials: 'include'`, and response normalization.
  - Ensure all React components align with unified Laravel routes while supporting Vite `/api` proxy.
- **Stage 5 (Bootstrap 5 RTL/LTR UI Migration)**:
  - Install `bootstrap` + `@popperjs/core`, wire RTL/LTR Bootstrap stylesheet switching (`dir="rtl" | "ltr"`), migrate `src/index.css`, `DesignSystem.tsx`, `LayoutShell.tsx`, `WelcomeAuth.tsx`, and all student & admin views to Bootstrap 5 components, then remove `tailwindcss` and `@tailwindcss/vite`.
- **Stage 6 (Verification & Hosting Readiness)**:
  - Run `npm test`, `tsc --noEmit`, `vite build`, and headless Chromium Playwright checks on desktop & mobile RTL/LTR.
  - Provide `laravel-backend/Dockerfile` (`php:8.3-fpm`), `docker-compose.laravel.yml` (`nginx + php8.3-fpm + mysql:8.4 + react`), and `laravel-backend/nginx.conf`.
  - Report honestly all passed Node/Browser checks and explicitly list PHP/MySQL/PHPUnit commands pending execution in a PHP 8.3 + MySQL runtime.
