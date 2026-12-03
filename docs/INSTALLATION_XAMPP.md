# MASAR | مسار — Local XAMPP (PHP 8.2+ & MySQL/MariaDB) Installation Guide

## Prerequisites
- **XAMPP** with **PHP 8.2+** (extensions enabled: `pdo_mysql`, `mbstring`, `openssl`, `json`) and **MySQL 8.0+ / MariaDB 10.4+**.

## Step-by-Step Setup
1. **Copy the PHP App into XAMPP `htdocs`**:
   - Copy `/php-xampp` into `C:\xampp\htdocs\masar` (or `/Applications/XAMPP/htdocs/masar` on macOS).
   - Ensure `C:\xampp\htdocs\masar\storage\uploads` is writable by Apache (`php-xampp/storage/` sits outside `public/`).
2. **Import MySQL Schema**:
   - Start **Apache** and **MySQL** in XAMPP Control Panel.
   - Open `http://localhost/phpmyadmin`, click **Import**, and import `/database/MASAR_mysql.sql` (this creates `masar_db` with `utf8mb4_unicode_ci` tables and reference seeds).
3. **Verify Configuration (`php-xampp/config/config.php`)**:
   - Default XAMPP MySQL settings (`host: 127.0.0.1`, `dbname: masar_db`, `user: root`, `pass: ''`, `base_url: /masar/public`) are preconfigured.
   - Update `app_key` before exposing outside localhost, and set `app_env` to `'production'` when deploying live.
4. **Launch in Browser**:
   - Open `http://localhost/masar/public/index.php`.
   - On first local development boot (`app_env = development`), `DemoBootstrap` automatically seeds the starter catalog and synthetic `.test` accounts if `admin@masar.test` does not yet exist.

## Synthetic Demo Accounts (Local Development Only)
- **Active Trial Student (Software Engineering)**: `student1@masar.test` / `Masar@Student2026!`
- **Expired Trial Student (Subscription Gate Test)**: `student2@masar.test` / `Masar@Student2026!`
- **Nursing Student (Medical Dictionary Eligible)**: `student3@masar.test` / `Masar@Student2026!`
- **Super Admin (MFA TOTP)**: `admin@masar.test` / `Masar@Admin#2026!Dev` (Dev TOTP preview shown on `admin-mfa` screen)
