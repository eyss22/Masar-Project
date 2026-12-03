# MASAR | مسار — System Architecture

MASAR is delivered in two synchronized layers sharing identical relational schema semantics, business math rules, and security boundaries:

## 1. Live Interactive Runtime (Port `3000`)
Used for immediate live preview, automated API/unit testing (`node:test`), and Chromium E2E browser verification in the Node.js 22 container:
- **Backend (`server.ts`, `server/routes/`, `server/services/`)**: Express API server mounting `vite.middlewares` in dev, `node:sqlite` (`storage/masar.sqlite` WAL mode), cookie sessions, CSRF validation (`X-Requested-With` + `Origin`), scrypt hashing, encrypted TOTP MFA (`admin_mfa`), magic-byte validated private uploads (`storage/uploads/`), and sanitized audit logs.
- **Shared Pure Logic (`src/shared/academicMath.ts`)**: Weighted GPA calculation (blank grades = unknown/`isEstimated`, never `0`), visual progress capped at `100%`, Medical Dictionary eligibility rule (`Medicine` & `Nursing`), and UTC `504h` trial evaluation.
- **Frontend (`src/components/`)**: React 19 + TypeScript + Tailwind CSS v4 consuming unified `DesignSystem.tsx` primitives and bilingual `translations.ts` enum maps, with live `online`/`offline` awareness and 12s Fetch timeout handling (`src/utils/api.ts`).

## 2. Local XAMPP Production-Style Deliverable (`/php-xampp/` & `/database/MASAR_mysql.sql`)
Native PHP 8.2+ OOP MVC architecture engineered for local Apache + MySQL/MariaDB (XAMPP):
- **Database (`database/MASAR_mysql.sql`)**: Full `InnoDB` `utf8mb4_unicode_ci` DDL with foreign keys, unique idempotency constraints, reference degrees, platform settings, and locked AI feature flags.
- **Core Infrastructure (`php-xampp/app/Core/`)**:
  - `Database.php`: Singleton PDO connector with `ATTR_ERRMODE_EXCEPTION`, `ATTR_EMULATE_PREPARES = false`, and UTC timezone.
  - `Security.php`: `password_hash`/`password_verify`, 15-char passphrase policy, CSRF tokens, rate limiting, AES-256-CBC secret encryption, RFC 6238 TOTP verification, magic-byte file verification, and XSS-safe `Security::e()`.
  - `AcademicMath.php`: Exact PHP parity with `src/shared/academicMath.ts`.
  - `Router.php` & `Controller.php`: Clean front-controller routing, RBAC guards, subscription enforcement, and Bootstrap 5 RTL/LTR rendering.
  - `DemoBootstrap.php`: Idempotent local dev seeding using native PHP `password_hash()`.
- **Models & Controllers (`php-xampp/app/Models/`, `php-xampp/app/Controllers/`)**: Parameterized PDO data access separated cleanly from request handling across all 16 MASAR modules.
- **Presentation (`php-xampp/app/Views/`, `php-xampp/public/`)**: Bootstrap 5.3 RTL/LTR views, single unified Offcanvas Hamburger Drawer (`layouts/app.php`), ES6+ Fetch helpers (`public/assets/js/masar-app.js`), and protected `php-xampp/storage/` directory outside `public/`.

> **Environment Transparency Note**: Because PHP, Apache, and MySQL/MariaDB binaries are not installed in this Node.js-only preview container, runtime execution and browser verification were conducted against the live Node/Express/SQLite/React runtime on port `3000`, while the `/php-xampp/` MVC codebase and `database/MASAR_mysql.sql` are packaged cleanly for local XAMPP deployment.
