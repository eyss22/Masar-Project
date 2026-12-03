# MASAR | مسار — Root Documentation (`README.md`)

**MASAR | مسار** is a bilingual (**Arabic RTL** default / **English LTR**) university student companion platform covering academic planning, credit progress, weighted GPA calculation, personal schedule & reminders, organized learning library, daily habits (XP & streaks), career paths, local analytics & practice quizzes, student guidance (with gated Medical Dictionary), notifications, profile/JSON export, 21-day trial + subscription management, and an MFA-protected Super Admin console.

## Dual Deliverables Included
1. **Live Interactive Web App (Node.js 22 + Express + `node:sqlite` + React 19 + Tailwind v4)** — runs directly on `http://localhost:3000` with a unified MASAR Design System (`src/components/ui/DesignSystem.tsx`), verified end-to-end via `node:test` and headless Chromium (`playwright-cli`).
2. **Local XAMPP Deliverable (Native PHP 8.2+ OOP MVC + PDO + MySQL/MariaDB + Bootstrap 5 RTL/LTR)** — complete modular codebase under `php-xampp/`, full 36-table MySQL schema in `database/MASAR_mysql.sql`, and setup instructions in `docs/INSTALLATION_XAMPP.md`. *(Note: PHP/MySQL binaries are not installed inside the Node-only preview container, so the PHP/XAMPP package is delivered statically audited and ready to import into local XAMPP.)*

## Quick Start (Node.js + React Workspace)
```bash
npm install
npm run dev
```
The server starts on `http://localhost:3000` and automatically initializes `storage/masar.sqlite` with the schema (`server/db.ts`) and idempotent synthetic Demo fixtures (`server/seed.ts` when `NODE_ENV !== 'production'`).

## Verification Commands
```bash
npm test                                  # Pure academic & subscription unit tests
npx --yes tsx --test server/api.test.ts   # Full HTTP API integration & RBAC tests
npm run lint                              # Runs tsc --noEmit
npm run build                             # Builds production bundle to dist/
npm start                                 # Runs production server (NODE_ENV=production)
```

## Synthetic Demo Accounts (`.test` Fixtures — Non-Production Only)
- **Student Passwords**: `Masar@Student2026!`
  - `student1@masar.test` (MIS — Active 21-day trial)
  - `student2@masar.test` (Software Engineering — Simulated Paid)
  - `student3@masar.test` (Nursing — Medical Dictionary unlocked)
  - `student4@masar.test` (Medicine — Medical Dictionary unlocked)
  - `student5@masar.test` (Accounting — Expired trial, HTTP 402 gating demo)
  - `student6@masar.test` (Marketing — Expired paid)
  - `student7@masar.test` (MBA — Incomplete onboarding)
  - `student8@masar.test` (Suspended account test)
- **Super Admin**: `admin@masar.test` / `Masar@Admin#2026!Dev` (TOTP MFA enabled; dev preview available inside the Sign-In MFA dialog in non-production).

## Key Directories
- `src/` — React 19 frontend (`components/ui/DesignSystem.tsx`, 15 redesigned views, `shared/academicMath.ts`, `i18n/`, `types/`, `utils/`)
- `server/` — Express backend (`db.ts`, `security.ts`, `seed.ts`, `services/`, `routes/`, `api.test.ts`)
- `php-xampp/` — Complete Native PHP 8.2+ OOP MVC + PDO + Bootstrap 5 RTL/LTR XAMPP application
- `database/` — `MASAR.sql` (SQLite DDL) & `MASAR_mysql.sql` (full 36-table MySQL 8 / MariaDB 10.4+ DDL)
- `docs/` — Design system (`DESIGN_SYSTEM.md`), architecture (`ARCHITECTURE.md`), XAMPP installation (`INSTALLATION_XAMPP.md`), decision log, traceability matrix, test results, and acceptance report
