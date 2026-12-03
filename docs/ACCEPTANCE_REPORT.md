# MASAR | مسار — Acceptance Report (`docs/ACCEPTANCE_REPORT.md`)

## Summary
All 16 platform modules (M01–M16), pure academic domain rules, security controls, bilingual RTL/LTR human-centered UI (`src/components/ui/DesignSystem.tsx`), and synthetic `.test` Demo fixtures are implemented and verified end-to-end on the live Node.js + Express + SQLite + React application. In addition, the complete modular **Native PHP 8.2+ OOP MVC + PDO + MySQL/MariaDB + Bootstrap 5 RTL/LTR** package is delivered under `/php-xampp/`, `database/MASAR_mysql.sql`, and `docs/INSTALLATION_XAMPP.md`.

## Release Readiness Checklist
| Gate | Status | Evidence |
|---|---|---|
| Bilingual Arabic RTL default & English LTR toggle | PASS | Playwright R1/R2 (`html[dir="rtl"]` / `ltr`, localized term codes & zero overflow) |
| Unified MASAR Design System & Visual Polish | PASS | `src/components/ui/DesignSystem.tsx`, `docs/DESIGN_SYSTEM.md`, R2 high-contrast hero & KPI inspection |
| Unified Hamburger Drawer (no bottom mobile nav) | PASS | `src/components/LayoutShell.tsx` & `php-xampp/app/Views/layouts/app.php` (zero bottom nav bar) |
| Atomic 21-day (504h UTC) Trial & `$6/mo` Expiry Gating | PASS | `server/routes/auth.ts`, `server/api.test.ts` (`402 subscription_expired`) |
| Academic Profile & Context Isolation | PASS | `server/routes/academic.ts`, `src/components/OnboardingWizard.tsx` |
| Weighted GPA Calculator (no `0` for blank grades) | PASS | `src/shared/academicMath.test.ts` + Playwright (`83.04%`) |
| Academic Progress (`Actual`, `Projected`, `Remaining`) | PASS | `src/shared/academicMath.test.ts` (`75 / 78 / 55`) |
| Daily MASAR Idempotent XP & Streak Policy | PASS | `server/services/activityService.ts`, `academicMath.test.ts` |
| Explore Your Path (no UI-26 projects, no cert issuance) | PASS | `server/routes/learning.ts`, `src/components/ExploreView.tsx` |
| Local Intelligence & Locked Generative AI Flags | PASS | `server/routes/productivity.ts`, `admin.ts` (`409 ai_provider_not_configured`) |
| Strict Medical Dictionary Gating (Medicine & Nursing only) | PASS | `server/api.test.ts` + Playwright (`student1` false, `student3` true) |
| Super Admin MFA (TOTP + replay guard) & SQL Reports | PASS | `server/security.ts`, Playwright R1/R2 |
| TypeScript Lint & Vite Build | PASS | `npm run lint` (`0` errors) & `npm run build` (`0` errors) |
| Native PHP 8.2+ OOP MVC + MySQL XAMPP Package | STATICALLY VERIFIED | `/php-xampp/` (Core, Models, Controllers, Bootstrap 5 RTL Views), `database/MASAR_mysql.sql`, `docs/INSTALLATION_XAMPP.md` |

## Deferred / Production & Local XAMPP Prerequisites
- **Production Node Deployment**: Requires `NODE_ENV=production`, a strong `MASAR_SESSION_SECRET`, HTTPS termination (`SameSite=None; Secure`), a live payment provider (replacing dev-only Simulated Test Checkout), and an external transactional email provider (replacing `.test` dev mailbox).
- **PHP / MySQL Execution**: `php` and `mysql`/`mariadb` binaries are absent inside this Node-only container; import `database/MASAR_mysql.sql` and follow `docs/INSTALLATION_XAMPP.md` when launching inside XAMPP (`PHP 8.2+`).
