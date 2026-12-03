# MASAR | مسار — Traceability Matrix (`docs/TRACEABILITY_MATRIX.md`)

| Req / Module ID | Feature / Requirement | Backend Implementation | Frontend View / Component | Verification Coverage |
|---|---|---|---|---|
| M01 Auth & Trial | Register (>=15 chars, terms), Login, Rate Limit, Reset/Verify, Admin TOTP MFA, Atomic 504h UTC Trial | `server/routes/auth.ts`, `server/security.ts` | `src/components/WelcomeAuth.tsx` | `server/api.test.ts` + Playwright R1/R2 |
| M02 Onboarding | Cascading Country→Uni→College→Degree→Program, Custom fallback, Skip/Resume, Context Switch Isolation | `server/routes/academic.ts` | `src/components/OnboardingWizard.tsx` | `server/api.test.ts` + UI check |
| M03 Dashboard | Aggregated real metrics, never 0 for unknown GPA, mascot mood | `server/routes/account.ts` (`/api/dashboard`) | `src/components/DashboardView.tsx` | Playwright R1/R2 (`85.2%` GPA, `65/130`) |
| M04 Academic Plan | Clone reference plan (no auto-credits), manual terms, add/edit/delete/move courses | `server/routes/academic.ts` (`/api/plans`) | `src/components/AcademicPlanView.tsx` | Seed & API endpoints |
| M05 Library | Courses→Topics→Resources, AR/EN search, favorites, `+10 XP`, reader, download, report | `server/routes/learning.ts` (`/api/library`) | `src/components/LibraryView.tsx` | Seed (`60/180/300`) + API |
| M06 Calendar | Agenda/Weekly/Month, conflict warning, recurrence, reminders (`scheduled_jobs`), `+10 XP` | `server/routes/productivity.ts` (`/api/calendar`) | `src/components/CalendarView.tsx` | API + Dashboard upcoming events |
| M07 GPA Calculator | Unified Sem + Cum weighted GPA, `%` & `4.0`, blank=unknown (`Estimated`), save/apply | `src/shared/academicMath.ts`, `server/routes/academic.ts` | `src/components/GpaCalculatorView.tsx` | Unit tests (`83.04%`, `85%`, `Estimated`) + Playwright (`83.04%`) |
| M08 Progress | Baseline cutoff, open/closed terms, Actual/Projected/Remaining, `>100%` bar cap | `src/shared/academicMath.ts`, `server/routes/academic.ts` | `src/components/AcademicProgressView.tsx` | Unit test (`75/78/55`) |
| M09 Daily MASAR | Goal target, idempotent XP ledger, bonus excluded from count, streak, 7d chart | `server/services/activityService.ts`, `src/shared/academicMath.ts` | `src/components/DailyMasarView.tsx` | Unit test (`60 XP`, streak) + API test |
| M10 Explore | Field→Path→Level→Stage→Lesson, `+15 XP`, 30 training + 20 cert external links, no UI-26 | `server/routes/learning.ts` (`/api/explore`) | `src/components/ExploreView.tsx` | Seed (`10/30/20`) + API |
| M11 Intelligence | Local recommendations, Question Bank snapshot quizzes, `>=3` analytics, Study Planner, AI flags locked | `src/shared/academicMath.ts`, `server/routes/productivity.ts` | `src/components/IntelligenceView.tsx` | Unit tests + `server/api.test.ts` (no key leak + 409 lock) |
| M12 Guidance | Guides + strict Medicine/Nursing gating on Medical Dictionary | `server/routes/learning.ts` (`/api/guidance`) | `src/components/GuidanceView.tsx` | `server/api.test.ts` + Playwright (`hasMedTab: false` for MIS) |
| M13 Notifications | Unread badge, read/read-all, scheduled reminder delivery | `server/routes/productivity.ts` (`/api/notifications`) | `src/components/AccountViews.tsx` | Playwright header badge + API |
| M14 Profile/Privacy | Edit profile/locale/tz, password change + session revocation, JSON export, user requests | `server/routes/account.ts` | `src/components/AccountViews.tsx` | API routes + UI |
| M15 Subscription | 21d trial -> `$6/mo`, `402` gating on expired accounts, dev-only Simulated Test Checkout | `server/routes/account.ts`, `server/security.ts` | `src/components/AccountViews.tsx` | `server/api.test.ts` (expiry `402` + idempotent checkout) |
| M16 Super Admin | Separate workspace, TOTP MFA, SQL reports, suspend/activate, CRUD + safe upload, audit logs | `server/routes/admin.ts` | `src/components/AdminConsoleView.tsx` | `server/api.test.ts` + Playwright Admin MFA & reports |
