# MASAR | مسار — Laravel 11 + MySQL Backend

Complete PHP 8.2+ / Laravel 11 MVC backend for the **MASAR Palestinian Academic Hierarchy System** (`/api/v1/*`) and MySQL relational schema.

## Directory Structure
- `app/Models/` — Eloquent models (`User`, `University`, `Faculty`, `Department`, `Major`, `AcademicDegree`, `AcademicProgram`, `AcademicProgramSource`, `AcademicProfile`) with strict cascading relationships.
- `app/Http/Controllers/Api/V1/` — Thin REST controllers for `/api/v1/` public-authenticated reads, student hierarchy binding, and Super Admin CRUD/Governance/Import endpoints.
- `app/Http/Requests/Api/V1/` — Laravel Form Requests enforcing input validation, safe external URL validation, and hierarchy alignment (`422 academic_hierarchy_mismatch`).
- `app/Http/Resources/Api/V1/` — Eloquent API Resources with consistent bilingual JSON payloads (`name_ar` / `name_en`).
- `app/Services/` — Domain services (`AcademicCatalogService`, `DuplicateMajorDetectorService`, `CatalogImportService`, `AcademicProfileService`).
- `app/Policies/` & `app/Http/Middleware/` — `AcademicCatalogPolicy` and `EnsureSuperAdmin` (`super_admin` RBAC guard).
- `database/migrations/` — 9 incremental MySQL/InnoDB migrations (`2026_01_01_000001` through `2026_01_01_000009`).
- `database/seeders/` — `AcademicDegreeSeeder`, `PalestinianAcademicCatalogSeeder` (Gaza Strip -> West Bank -> National Open University), and `DatabaseSeeder`.
- `database/factories/` — Model factories for testing (`UniversityFactory`, `FacultyFactory`, `DepartmentFactory`, `MajorFactory`).
- `tests/Feature/` — PHPUnit 11 feature test suite covering relationships, `/api/v1` endpoints, admin governance/CSV+JSON import, and student hierarchy validation.

## Local Setup (PHP 8.2+, Composer 2, MySQL 8.0+)

1. Copy environment configuration and configure your MySQL database:
   ```bash
   cp .env.example .env
   ```
   Update `DB_DATABASE=masar_db`, `DB_USERNAME`, `DB_PASSWORD`, and `FRONTEND_URL` in `.env`.

2. Install PHP dependencies and generate the application key:
   ```bash
   composer install
   php artisan key:generate
   ```

3. Run migrations and seed the Palestinian Academic Catalog + degrees:
   ```bash
   php artisan migrate --seed
   ```
   *(If upgrading an existing SQLite/MySQL deployment, import `/database/MASAR_mysql.sql` or run migrations on a staging database first.)*

4. Run the Laravel automated test suite:
   ```bash
   php artisan test
   ```

5. Start the local API server on port `8000`:
   ```bash
   php artisan serve --port=8000
   ```
   Configure Vite (`VITE_API_BASE_URL=http://localhost:8000`) or reverse-proxy `/api/v1/*` to Laravel while legacy routes migrate incrementally.

> **Environment Note**: Because the AI Studio preview sandbox runs Node.js 22 without `php`, `composer`, or `mysql` binaries, live preview verification runs against the synchronized Express (`/server/routes/v1.ts`) runtime on port `3000`. Run `composer install && php artisan migrate --seed && php artisan test` in your PHP/MySQL environment before production cutover.
