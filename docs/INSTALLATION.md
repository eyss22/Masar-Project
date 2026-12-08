# MASAR | مسار — Installation & Operations Guide (`docs/INSTALLATION.md`)

## 1. Local Development Setup
Prerequisites: Node.js 20+ (tested on Node.js v22.23.5 with built-in `node:sqlite`).

```bash
npm install
cp .env.example .env
npm run dev
```
- Server binds to `http://localhost:3000`.
- First boot creates `storage/masar.sqlite`, applies the schema (`server/db.ts`), and seeds reference degrees + non-production synthetic Demo fixtures (`server/seed.ts`).

## 2. Production Deployment Checklist
1. Build client assets: `npm run build`.
2. Configure environment variables:
   - `NODE_ENV=production`
   - `MASAR_SESSION_SECRET=<32+ byte random hex secret>`
   - `PORT=3000` (behind HTTPS reverse proxy)
3. Start server: `npm start` (`node server.ts`).
   - In production, `/api/auth/dev-helpers`, `/api/subscription/simulated-checkout`, and automatic demo seeding are disabled.
4. Apply `database/MASAR.sql` when provisioning a standalone SQL schema (contains schema DDL and 3 reference degrees only, zero demo accounts).
