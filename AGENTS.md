# AGENTS.md — MASAR Engineering Conventions

- **Runtime**: Node.js 22 + Express (`server.ts`) + `node:sqlite` (`storage/masar.sqlite`) + React 19 + TypeScript + Tailwind v4.
- **Verification**: Always run `npm test`, `npm run lint`, and `npm run build` before finalizing changes.
- **Navigation Constraint**: Keep a single unified Hamburger Sidebar Drawer (`LayoutShell.tsx`). Never add a bottom mobile navigation bar.
- **Domain Rules**:
  - Keep pure math & business rules in `src/shared/academicMath.ts` with corresponding `node:test` assertions.
  - Blank GPA inputs are unknown (`isEstimated = true`), never `0`.
  - Keep Generative AI feature flags disabled and blocked (`409 ai_provider_not_configured`) until an approved provider is configured.
  - Keep Medical Dictionary strictly gated to Medicine & Nursing programs.
- **Security**: Never commit `.env` or `storage/masar.sqlite`. Keep uploads outside `public/`, validate magic bytes, enforce CSRF (`X-Requested-With` + `Origin`), and sanitize audit logs.
