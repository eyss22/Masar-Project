# Changelog (`CHANGELOG.md`)

## [0.1.0] - 2026-12-01
### Added
- Full-stack **MASAR | مسار** bilingual (Arabic RTL default / English LTR) platform across all 16 modules (M01–M16).
- Pure tested domain logic (`src/shared/academicMath.ts`) for GPA calculation, academic credit progress, trial/subscription gating, Daily MASAR XP/streaks, local recommendations, quiz topic analytics, and local spaced study planning.
- Express + `node:sqlite` backend (`server.ts`, `server/db.ts`, `server/security.ts`, `server/seed.ts`, `server/routes/*`) with atomic 504h UTC trials, TOTP Admin MFA, CSRF/rate-limiting, magic-byte file uploads, and idempotent simulated checkout.
- React 19 + Tailwind CSS v4 frontend (`src/components/*`) with unified Hamburger Sidebar Drawer, zero bottom navigation, and custom generated educational imagery.
- Clean SQL schema reference (`database/MASAR.sql`) and documentation (`docs/*`, `README.md`, `AGENTS.md`, `SECURITY.md`).
