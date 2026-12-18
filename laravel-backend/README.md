# MASAR | مسار — Laravel 13 + PHP 8.3+ + MySQL 8 + React 19 + Bootstrap 5 RTL/LTR

Complete **Laravel 13 (`^13.0`) + PHP `^8.3` + Laravel Sanctum (`^4.0`) + MySQL 8** backend serving the MASAR Academic Productivity Platform & Palestinian Academic Hierarchy REST API (`/api/*`, `/api/v1/*`).

## Directory Structure
- `app/Models/` — Eloquent models across users, institutions, faculties, departments, majors, degrees, academic programs, plans, courses, terms, calendar events, library categories/resources, career fields/opportunities, user requests, notifications, audit logs, and feature flags.
- `app/Http/Controllers/Api/` & `app/Http/Controllers/Api/V1/` — REST controllers for auth (Sanctum SPA/Bearer + direct admin auth without TOTP), workspace state, planner, GPA snapshots, daily tasks, calendar, student library, super admin console, and `/api/v1` academic hierarchy governance.
- `app/Http/Middleware/` — `NormalizeApiInputMiddleware` (snake_case/camelCase payload normalization), `EnsureSuperAdmin`, `EnsureActiveSubscription`.
- `app/Services/` — Domain business logic (`MasarDomainService`, `AcademicCatalogService`, `DuplicateMajorDetectorService`, `CatalogImportService`, `AcademicProfileService`).
- `database/migrations/` — 14 consolidated MySQL 8 / InnoDB migrations (`2026_01_01_000001` through `2026_01_01_000014`).
- `database/seeders/` — `AcademicDegreeSeeder`, `PalestinianAcademicCatalogSeeder`, `MasarWorkspaceSeeder`, and `DatabaseSeeder`.
- `tests/Feature/` — PHPUnit 12 feature test suite (`MasarFullPlatformTest`, `AcademicCatalogV1Test`).
- `Dockerfile` & `nginx.conf` — Production PHP 8.3-FPM + Nginx container setup paired with root `docker-compose.laravel.yml`.

## Local Setup (PHP 8.3+, Composer 2, MySQL 8.0+)

1. Copy environment configuration and configure your MySQL database:
   ```bash
   cp .env.example .env
   ```
   Update `DB_DATABASE=masar_db`, `DB_USERNAME`, `DB_PASSWORD`, `FRONTEND_URL`, and `SANCTUM_STATEFUL_DOMAINS` in `.env`.

2. Install PHP dependencies and generate the application key:
   ```bash
   composer install
   php artisan key:generate
   ```

3. Run consolidated MySQL migrations and seed initial data:
   ```bash
   php artisan migrate --seed
   ```

4. Run the Laravel 13 PHPUnit test suite:
   ```bash
   php artisan test
   ```

5. Start Laravel 13 API server on port `8000`:
   ```bash
   php artisan serve --port=8000
   ```
   In the project root `.env`, set `VITE_API_BASE_URL=http://localhost:8000` when running `npm run dev` or building the React 19 + Bootstrap 5 frontend separately.

## Full-Stack Production Container Deployment (Nginx + PHP 8.3 + MySQL 8.4 + React Build)
From the repository root:
```bash
docker compose -f docker-compose.laravel.yml up -d --build
docker compose -f docker-compose.laravel.yml exec app php artisan key:generate
docker compose -f docker-compose.laravel.yml exec app php artisan migrate --seed
```
Then open `http://localhost:8080`.

> **Sandbox Verification Notice**: The AI Studio workspace runtime provides Node.js 22 + Playwright Chromium without `php`, `composer`, `mysql`, or `docker` binaries installed. Therefore, Node/TypeScript unit tests, `tsc --noEmit`, `vite build`, and live browser checks were executed against the workspace dev server, while `composer install`, `php artisan migrate --seed`, and `php artisan test` must be executed in a PHP 8.3+ / MySQL 8 host or Docker environment.
