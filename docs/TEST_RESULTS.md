# MASAR | مسار — Test Results (`docs/TEST_RESULTS.md`)

**Execution Environment**: Linux Container (`Node.js v22.23.5`, Express 4, `node:sqlite`, Vite 8, Playwright headless Chromium).
**Honest Scope Note**: `php`, `mysql`, and `mariadb` binaries are not installed in this Node.js container, so the **Native PHP 8.2+ OOP MVC + PDO + MySQL/MariaDB** deliverable (`/php-xampp/` and `database/MASAR_mysql.sql`) was verified **statically** by architectural and code audit rather than executed live inside XAMPP here. All live automated and headless Chromium verification results below ran directly against the Express + SQLite + React application on `http://localhost:3000`.

## 1. Automated Unit & API Integration Tests (`11 / 11 PASS`)
Commands:
- `npm test` (`tsx --test src/shared/academicMath.test.ts`): **9 / 9 PASS**
- `npx --yes tsx --test server/api.test.ts`: **2 / 2 PASS**

Verified assertions:
1. **PASS** — `Demo seed volumes match exact Section 12.3 specification` (3 universities, 8 colleges, 8 programs, 8 reference plans, 60 courses, 180 topics, 300 resources, 10 career paths, 30 training courses, 20 certificates, 200 questions, 30 guidance items, 8 students + 1 admin).
2. **PASS** — `Auth, MFA, RBAC, Medical Dictionary gating, Subscription expiry, and Idempotency` (15-char passphrase policy, atomic 504h UTC trial, TOTP MFA enforcement, `403` non-medical Medical Dictionary guard, `402` expired subscription gating, idempotent XP awards, quiz answer key withheld before submission, `409` AI flag lock).
3. **PASS** — `GPA-01 reference weighted percentage calculation` (`60h @ 82%` + `3h @ 90, 3h @ 85, 3h @ 95` → `90.00%` semester, `83.04%` cumulative).
4. **PASS** — `GPA-07 weighted difference` (`3h @ 90 + 1h @ 70` → `85%`, not `80%`).
5. **PASS** — `GPA-06 missing grade is unknown` (excluded from denominator, marks `isEstimated: true`, never coerced to `0`).
6. **PASS** — `GPA validation rejects negative credits, out-of-range grades, and zero denominator`.
7. **PASS** — `PROG reference scenario` (baseline `60`, open term registered `18`, completed `15`, target `130` → `Actual 75`, `Projected 78`, `Remaining 55`).
8. **PASS** — `SUB-03 trial end boundary is exclusive at exact 504h UTC timestamp`.
9. **PASS** — `DAILY XP policy` (`10 + 15 + 10 + 25 = 60 XP`, bonus excluded from goal activity count, past streak unaffected by changing today's goal).
10. **PASS** — `INTEL performance analysis` (enforces `>= 3` evidence threshold & Study Planner warns when available time is insufficient).
11. **PASS** — `INTEL recommendation weight renormalization` & `isMedicalProgram` accuracy.

## 2. TypeScript & Production Build Checks
- `npm run lint` (`tsc --noEmit`): **PASS** (0 errors).
- `npm run build` (`vite build`): **PASS** (0 errors).

## 3. Unified Design System & Headless Chromium Verification (`playwright-cli`)
- **Human-Centered Redesign Audit & Round 1**:
  - Verified all 15 redesigned React views using the shared MASAR Design System (`src/components/ui/DesignSystem.tsx`: `MasarBrandMark`, `PageHeader`, `Surface`, `SegmentedControl`, `SubtleBanner`, `LoadingSkeleton`, `ErrorState`, `EmptyState`), `.font-tabular` alignment, 12s Fetch timeout + offline detection (`src/utils/api.ts`), and full `translateEnum` / `translateError` coverage.
  - Verified Desktop (`1440×900`) and Mobile (`390×844`) across Landing Page, Sign-In, Arabic RTL Dashboard, English LTR Dashboard, GPA Calculator, Library, Calendar, Daily MASAR, Explore, Intelligence, Guidance (Software Engineering hidden Medical Dictionary vs. Nursing unlocked Medical Dictionary), Profile, Subscription, and Super Admin Console (TOTP MFA + `409 ai_provider_not_configured` lock).
  - *Visual Critique Defects Found in Round 1 & Fixed*:
    1. **Landing Hero Caption Contrast**: The mascot caption on the hero illustration used white text over a light gradient corner. Replaced with a high-contrast frosted white badge (`bg-white/95 backdrop-blur-md text-[#131C2E] border-slate-200/90`).
    2. **Dashboard GPA Term Code Localization**: The subtitle rendered raw English `'fall'` in Arabic mode (`2026 · fall`). Formatted through `translateEnum('termCode', ..., locale)` so Arabic displays `2026 · الفصل الأول` and baseline shows `معدل مبدئي مُدخل`.
- **Round 2 (Post-Fix Verification)**:
  - Re-verified Landing Page Desktop (`1440×900`) and Mobile (`390×844`) high-contrast frosted mascot badge, Arabic RTL Dashboard (`2026 · الفصل الأول`), and English LTR Dashboard (`2026 · Fall`) with **0 console errors and 0 warnings**.
