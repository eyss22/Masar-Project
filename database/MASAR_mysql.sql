-- ============================================================================
-- MASAR | مسار — MySQL 8.0+ / MariaDB 10.4+ (XAMPP) Database Schema & Seed
-- Engine: InnoDB | Charset: utf8mb4_unicode_ci
-- Security: Normalized tables, foreign keys, UTC timestamps, parameterized PDO
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `masar_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `masar_db`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. Authentication, Sessions, MFA, Rate Limits & Preferences
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `full_name` VARCHAR(160) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('student', 'super_admin') NOT NULL DEFAULT 'student',
  `status` ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  `email_verified_at` DATETIME NULL,
  `locale` ENUM('ar', 'en') NOT NULL DEFAULT 'ar',
  `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Gaza',
  `session_version` INT UNSIGNED NOT NULL DEFAULT 1,
  `terms_version` VARCHAR(32) NOT NULL DEFAULT '1.0',
  `terms_accepted_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  `must_change_password` TINYINT(1) NOT NULL DEFAULT 0,
  `password_changed_at` DATETIME NULL,
  `password_reset_by` BIGINT UNSIGNED NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  CONSTRAINT `fk_users_pw_reset_by` FOREIGN KEY (`password_reset_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `token_hash` CHAR(64) NOT NULL,
  `session_version` INT UNSIGNED NOT NULL,
  `mfa_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `expires_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL,
  `last_seen_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sessions_token_hash` (`token_hash`),
  KEY `idx_sessions_user` (`user_id`),
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `account_tokens` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `purpose` ENUM('email_verify', 'password_reset') NOT NULL,
  `token_hash` CHAR(64) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_account_tokens_hash` (`token_hash`),
  KEY `idx_account_tokens_user` (`user_id`),
  CONSTRAINT `fk_account_tokens_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `test_mailbox` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `recipient_email` VARCHAR(190) NOT NULL,
  `purpose` VARCHAR(64) NOT NULL,
  `subject` VARCHAR(255) NOT NULL,
  `body_text` TEXT NOT NULL,
  `action_token` VARCHAR(190) NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_test_mailbox_email` (`recipient_email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `rate_limits` (
  `key_hash` CHAR(64) NOT NULL,
  `action` VARCHAR(64) NOT NULL,
  `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
  `window_start` DATETIME NOT NULL,
  `blocked_until` DATETIME NULL,
  PRIMARY KEY (`key_hash`, `action`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_preferences` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `notify_reminders` TINYINT(1) NOT NULL DEFAULT 1,
  `notify_daily_goal` TINYINT(1) NOT NULL DEFAULT 1,
  `notify_subscription` TINYINT(1) NOT NULL DEFAULT 1,
  `interests_json` JSON NOT NULL,
  `onboarding_skipped` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_user_prefs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_mfa` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `secret_encrypted` TEXT NOT NULL,
  `enabled_at` DATETIME NOT NULL,
  `last_used_step` BIGINT NULL,
  `recovery_codes_json` JSON NOT NULL,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_admin_mfa_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Academic Catalog & Reference Plans
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `countries` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(16) NOT NULL,
  `name_ar` VARCHAR(160) NOT NULL,
  `name_en` VARCHAR(160) NOT NULL,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_countries_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `universities` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `country_id` BIGINT UNSIGNED NOT NULL,
  `name_ar` VARCHAR(200) NOT NULL,
  `name_en` VARCHAR(200) NOT NULL,
  `slug` VARCHAR(220) NULL,
  `region` ENUM('gaza', 'west_bank', 'national') NOT NULL DEFAULT 'west_bank',
  `city` VARCHAR(120) NOT NULL DEFAULT '',
  `official_website` VARCHAR(500) NULL,
  `source_note` VARCHAR(255) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`),
  KEY `idx_universities_country` (`country_id`, `status`),
  KEY `idx_universities_region` (`region`, `is_active`),
  CONSTRAINT `fk_universities_country` FOREIGN KEY (`country_id`) REFERENCES `countries` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `colleges` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `university_id` BIGINT UNSIGNED NOT NULL,
  `name_ar` VARCHAR(200) NOT NULL,
  `name_en` VARCHAR(200) NOT NULL,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`),
  KEY `idx_colleges_uni` (`university_id`, `status`),
  CONSTRAINT `fk_colleges_uni` FOREIGN KEY (`university_id`) REFERENCES `universities` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `academic_degrees` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` ENUM('diploma', 'bachelor', 'master') NOT NULL,
  `name_ar` VARCHAR(100) NOT NULL,
  `name_en` VARCHAR(100) NOT NULL,
  `sort_order` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_degrees_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `programs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `college_id` BIGINT UNSIGNED NOT NULL,
  `degree_id` BIGINT UNSIGNED NOT NULL,
  `name_ar` VARCHAR(200) NOT NULL,
  `name_en` VARCHAR(200) NOT NULL,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`),
  KEY `idx_programs_college_deg` (`college_id`, `degree_id`, `status`),
  CONSTRAINT `fk_programs_college` FOREIGN KEY (`college_id`) REFERENCES `colleges` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_programs_degree` FOREIGN KEY (`degree_id`) REFERENCES `academic_degrees` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `faculties` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `university_id` BIGINT UNSIGNED NOT NULL,
  `legacy_college_id` BIGINT UNSIGNED NULL,
  `name_ar` VARCHAR(200) NOT NULL,
  `name_en` VARCHAR(200) NOT NULL,
  `slug` VARCHAR(220) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_faculties_uni` (`university_id`, `status`, `is_active`),
  CONSTRAINT `fk_faculties_uni` FOREIGN KEY (`university_id`) REFERENCES `universities` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_faculties_legacy_college` FOREIGN KEY (`legacy_college_id`) REFERENCES `colleges` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `departments` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `faculty_id` BIGINT UNSIGNED NOT NULL,
  `name_ar` VARCHAR(200) NOT NULL,
  `name_en` VARCHAR(200) NOT NULL,
  `slug` VARCHAR(220) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_departments_faculty` (`faculty_id`, `status`, `is_active`),
  CONSTRAINT `fk_departments_faculty` FOREIGN KEY (`faculty_id`) REFERENCES `faculties` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `majors` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `department_id` BIGINT UNSIGNED NOT NULL,
  `name_ar` VARCHAR(200) NOT NULL,
  `name_en` VARCHAR(200) NOT NULL,
  `slug` VARCHAR(220) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_majors_dept` (`department_id`, `status`, `is_active`),
  CONSTRAINT `fk_majors_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `academic_programs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `university_id` BIGINT UNSIGNED NOT NULL,
  `major_id` BIGINT UNSIGNED NOT NULL,
  `academic_degree_id` BIGINT UNSIGNED NOT NULL,
  `legacy_program_id` BIGINT UNSIGNED NULL,
  `total_credits` DECIMAL(6,2) NULL,
  `study_years` TINYINT UNSIGNED NULL,
  `language` VARCHAR(16) NOT NULL DEFAULT 'ar',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_acad_prog_uni_maj_deg` (`university_id`, `major_id`, `academic_degree_id`),
  KEY `idx_acad_programs_lookup` (`university_id`, `major_id`, `academic_degree_id`, `is_active`),
  CONSTRAINT `fk_acad_prog_uni` FOREIGN KEY (`university_id`) REFERENCES `universities` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_acad_prog_major` FOREIGN KEY (`major_id`) REFERENCES `majors` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_acad_prog_degree` FOREIGN KEY (`academic_degree_id`) REFERENCES `academic_degrees` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_acad_prog_legacy` FOREIGN KEY (`legacy_program_id`) REFERENCES `programs` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `academic_program_sources` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `academic_program_id` BIGINT UNSIGNED NOT NULL,
  `source_name` VARCHAR(200) NOT NULL,
  `source_url` VARCHAR(500) NOT NULL,
  `source_type` VARCHAR(60) NOT NULL DEFAULT 'official_catalog',
  `verification_status` ENUM('verified', 'pending_review', 'needs_update') NOT NULL DEFAULT 'verified',
  `verified_at` DATETIME NULL,
  `notes` TEXT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_prog_sources_prog` (`academic_program_id`, `verification_status`),
  CONSTRAINT `fk_prog_sources_prog` FOREIGN KEY (`academic_program_id`) REFERENCES `academic_programs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `courses` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(32) NULL,
  `title_ar` VARCHAR(200) NOT NULL,
  `title_en` VARCHAR(200) NOT NULL,
  `description_ar` TEXT NOT NULL,
  `description_en` TEXT NOT NULL,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reference_plans` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `program_id` BIGINT UNSIGNED NOT NULL,
  `version` VARCHAR(32) NOT NULL,
  `effective_year` SMALLINT UNSIGNED NOT NULL,
  `total_credits` DECIMAL(6,2) NOT NULL,
  `source_note` VARCHAR(255) NULL,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ref_plans_prog_ver` (`program_id`, `version`),
  CONSTRAINT `fk_ref_plans_program` FOREIGN KEY (`program_id`) REFERENCES `programs` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reference_plan_courses` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reference_plan_id` BIGINT UNSIGNED NOT NULL,
  `course_id` BIGINT UNSIGNED NOT NULL,
  `year_number` TINYINT UNSIGNED NOT NULL,
  `term_number` TINYINT UNSIGNED NOT NULL,
  `credits` DECIMAL(5,2) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ref_plan_course` (`reference_plan_id`, `course_id`),
  CONSTRAINT `fk_rpc_plan` FOREIGN KEY (`reference_plan_id`) REFERENCES `reference_plans` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rpc_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Student Academic Profiles, Personal Plans, Progress & GPA
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `academic_profiles` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `university_id` BIGINT UNSIGNED NULL,
  `faculty_id` BIGINT UNSIGNED NULL,
  `department_id` BIGINT UNSIGNED NULL,
  `major_id` BIGINT UNSIGNED NULL,
  `academic_program_id` BIGINT UNSIGNED NULL,
  `program_id` BIGINT UNSIGNED NULL,
  `degree_id` BIGINT UNSIGNED NULL,
  `university_custom` VARCHAR(200) NULL,
  `college_custom` VARCHAR(200) NULL,
  `major_custom` VARCHAR(200) NULL,
  `admission_year` SMALLINT UNSIGNED NULL,
  `current_level` TINYINT UNSIGNED NULL,
  `current_term` TINYINT UNSIGNED NULL,
  `status` ENUM('current', 'archived') NOT NULL DEFAULT 'current',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_academic_profiles_user` (`user_id`, `status`),
  CONSTRAINT `fk_ap_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ap_uni` FOREIGN KEY (`university_id`) REFERENCES `universities` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ap_faculty` FOREIGN KEY (`faculty_id`) REFERENCES `faculties` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ap_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ap_major` FOREIGN KEY (`major_id`) REFERENCES `majors` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ap_acad_program` FOREIGN KEY (`academic_program_id`) REFERENCES `academic_programs` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ap_program` FOREIGN KEY (`program_id`) REFERENCES `programs` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_ap_degree` FOREIGN KEY (`degree_id`) REFERENCES `academic_degrees` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `personal_plans` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `academic_profile_id` BIGINT UNSIGNED NOT NULL,
  `reference_plan_id` BIGINT UNSIGNED NULL,
  `title` VARCHAR(200) NOT NULL,
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_personal_plan_profile` (`academic_profile_id`),
  CONSTRAINT `fk_pp_profile` FOREIGN KEY (`academic_profile_id`) REFERENCES `academic_profiles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pp_ref_plan` FOREIGN KEY (`reference_plan_id`) REFERENCES `reference_plans` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `personal_plan_terms` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `personal_plan_id` BIGINT UNSIGNED NOT NULL,
  `year_number` TINYINT UNSIGNED NOT NULL,
  `term_number` TINYINT UNSIGNED NOT NULL,
  `title` VARCHAR(160) NULL,
  `sort_order` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ppt_plan_year_term` (`personal_plan_id`, `year_number`, `term_number`),
  CONSTRAINT `fk_ppt_plan` FOREIGN KEY (`personal_plan_id`) REFERENCES `personal_plans` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `personal_courses` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `personal_plan_term_id` BIGINT UNSIGNED NOT NULL,
  `course_id` BIGINT UNSIGNED NULL,
  `course_name` VARCHAR(200) NOT NULL,
  `credits` DECIMAL(5,2) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_pc_term` FOREIGN KEY (`personal_plan_term_id`) REFERENCES `personal_plan_terms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pc_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `academic_progress_settings` (
  `academic_profile_id` BIGINT UNSIGNED NOT NULL,
  `target_credits` DECIMAL(6,2) NULL,
  `initial_completed_credits` DECIMAL(6,2) NULL,
  `initial_gpa` DECIMAL(6,2) NULL,
  `initial_gpa_credits` DECIMAL(6,2) NULL,
  `grading_scale` ENUM('percentage', 'gpa4') NOT NULL DEFAULT 'percentage',
  `baseline_year` SMALLINT UNSIGNED NULL,
  `baseline_term` VARCHAR(32) NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`academic_profile_id`),
  CONSTRAINT `fk_aps_profile` FOREIGN KEY (`academic_profile_id`) REFERENCES `academic_profiles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `academic_terms` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `academic_profile_id` BIGINT UNSIGNED NOT NULL,
  `academic_year` SMALLINT UNSIGNED NOT NULL,
  `term_code` VARCHAR(32) NOT NULL,
  `tracking_state` ENUM('open', 'closed') NOT NULL DEFAULT 'open',
  `registered_credits` DECIMAL(6,2) NULL,
  `completed_credits` DECIMAL(6,2) NULL,
  `semester_gpa` DECIMAL(6,2) NULL,
  `cumulative_gpa` DECIMAL(6,2) NULL,
  `gpa_credits` DECIMAL(6,2) NULL,
  `grading_scale` ENUM('percentage', 'gpa4') NOT NULL DEFAULT 'percentage',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_academic_term` (`academic_profile_id`, `academic_year`, `term_code`),
  CONSTRAINT `fk_at_profile` FOREIGN KEY (`academic_profile_id`) REFERENCES `academic_profiles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `gpa_calculations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `academic_profile_id` BIGINT UNSIGNED NULL,
  `grading_scale` ENUM('percentage', 'gpa4') NOT NULL,
  `previous_gpa` DECIMAL(6,2) NULL,
  `previous_credits` DECIMAL(6,2) NULL,
  `expected_credits` DECIMAL(6,2) NULL,
  `semester_result` DECIMAL(6,2) NOT NULL,
  `cumulative_result` DECIMAL(6,2) NOT NULL,
  `is_estimated` TINYINT(1) NOT NULL DEFAULT 0,
  `label` VARCHAR(160) NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_gpa_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_gpa_profile` FOREIGN KEY (`academic_profile_id`) REFERENCES `academic_profiles` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `gpa_calculation_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `calculation_id` BIGINT UNSIGNED NOT NULL,
  `course_name` VARCHAR(200) NOT NULL,
  `credits` DECIMAL(5,2) NOT NULL,
  `grade` DECIMAL(6,2) NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_gpai_calc` FOREIGN KEY (`calculation_id`) REFERENCES `gpa_calculations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Learning Library (Topics, Resources, Favorites, Topic Progress)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `topics` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `course_id` BIGINT UNSIGNED NOT NULL,
  `title_ar` VARCHAR(200) NOT NULL,
  `title_en` VARCHAR(200) NOT NULL,
  `description_ar` TEXT NOT NULL,
  `description_en` TEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 1,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`),
  KEY `idx_topics_course` (`course_id`, `status`, `sort_order`),
  CONSTRAINT `fk_topics_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `library_categories` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(120) NOT NULL,
  `name_ar` VARCHAR(160) NOT NULL,
  `name_en` VARCHAR(160) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 1,
  `is_default` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lib_cat_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `resources` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title_ar` VARCHAR(220) NOT NULL,
  `title_en` VARCHAR(220) NOT NULL,
  `resource_type` ENUM('book', 'summary', 'video', 'lecture', 'exercise', 'exam', 'article', 'external_link') NOT NULL,
  `language` ENUM('ar', 'en', 'bilingual') NOT NULL DEFAULT 'ar',
  `external_url` VARCHAR(512) NULL,
  `file_path` VARCHAR(255) NULL,
  `content_text` MEDIUMTEXT NULL,
  `author` VARCHAR(160) NOT NULL DEFAULT '',
  `license` VARCHAR(160) NOT NULL DEFAULT 'Educational Demo License',
  `source_metadata` VARCHAR(255) NOT NULL DEFAULT '',
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  `description_ar` TEXT NOT NULL,
  `description_en` TEXT NOT NULL,
  `cover_path` VARCHAR(255) NULL,
  `scope_type` VARCHAR(32) NOT NULL DEFAULT 'all_students',
  `university_id` BIGINT UNSIGNED NULL,
  `college_id` BIGINT UNSIGNED NULL,
  `academic_level` INT NULL,
  `semester_number` INT NULL,
  `view_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `download_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `category_id` BIGINT UNSIGNED NULL,
  `custom_audience_label` VARCHAR(200) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  KEY `idx_resources_status_type` (`status`, `resource_type`),
  KEY `idx_resources_targeting` (`status`, `resource_type`, `scope_type`, `university_id`, `college_id`, `academic_level`, `semester_number`),
  KEY `idx_resources_category` (`category_id`),
  CONSTRAINT `fk_res_uni` FOREIGN KEY (`university_id`) REFERENCES `universities` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_res_college` FOREIGN KEY (`college_id`) REFERENCES `colleges` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_res_category` FOREIGN KEY (`category_id`) REFERENCES `library_categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `resource_target_programs` (
  `resource_id` BIGINT UNSIGNED NOT NULL,
  `program_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`resource_id`, `program_id`),
  KEY `idx_rtp_program` (`program_id`),
  CONSTRAINT `fk_rtp_resource` FOREIGN KEY (`resource_id`) REFERENCES `resources` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rtp_program` FOREIGN KEY (`program_id`) REFERENCES `programs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `resource_target_colleges` (
  `resource_id` BIGINT UNSIGNED NOT NULL,
  `college_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`resource_id`, `college_id`),
  KEY `idx_rtc_college` (`college_id`),
  CONSTRAINT `fk_rtc_resource` FOREIGN KEY (`resource_id`) REFERENCES `resources` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rtc_college` FOREIGN KEY (`college_id`) REFERENCES `colleges` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `topic_resources` (
  `topic_id` BIGINT UNSIGNED NOT NULL,
  `resource_id` BIGINT UNSIGNED NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`topic_id`, `resource_id`),
  CONSTRAINT `fk_tr_topic` FOREIGN KEY (`topic_id`) REFERENCES `topics` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_tr_resource` FOREIGN KEY (`resource_id`) REFERENCES `resources` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_favorites` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `resource_id` BIGINT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`user_id`, `resource_id`),
  CONSTRAINT `fk_fav_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fav_resource` FOREIGN KEY (`resource_id`) REFERENCES `resources` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_topic_progress` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `topic_id` BIGINT UNSIGNED NOT NULL,
  `completed_at` DATETIME NOT NULL,
  PRIMARY KEY (`user_id`, `topic_id`),
  CONSTRAINT `fk_utp_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_utp_topic` FOREIGN KEY (`topic_id`) REFERENCES `topics` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Calendar, Reminders, Daily Goals & XP Activity Ledger
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `calendar_events` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `personal_course_id` BIGINT UNSIGNED NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `event_type` ENUM('lecture', 'exam', 'assignment', 'review_session', 'study_task', 'personal') NOT NULL,
  `start_at` DATETIME NULL,
  `end_at` DATETIME NULL,
  `due_at` DATETIME NULL,
  `all_day` TINYINT(1) NOT NULL DEFAULT 0,
  `local_date` DATE NULL,
  `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Gaza',
  `priority` ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
  `recurrence_rule` ENUM('none', 'daily', 'weekly', 'monthly') NOT NULL DEFAULT 'none',
  `dedup_key` VARCHAR(128) NULL,
  `completed_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_calendar_user` (`user_id`, `start_at`, `due_at`),
  CONSTRAINT `fk_cal_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cal_pcourse` FOREIGN KEY (`personal_course_id`) REFERENCES `personal_courses` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `event_reminders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_id` BIGINT UNSIGNED NOT NULL,
  `offset_minutes` INT NOT NULL,
  `channel` ENUM('in_app', 'email') NOT NULL DEFAULT 'in_app',
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_event_rem` (`event_id`, `offset_minutes`, `channel`),
  CONSTRAINT `fk_er_event` FOREIGN KEY (`event_id`) REFERENCES `calendar_events` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `daily_goals` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `goal_date` DATE NOT NULL,
  `target_activities` TINYINT UNSIGNED NOT NULL,
  `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Gaza',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_daily_goal` (`user_id`, `goal_date`),
  CONSTRAINT `fk_dg_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `activity_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `activity_type` ENUM('topic_completed', 'lesson_completed', 'task_completed', 'quiz_completed', 'daily_goal_bonus') NOT NULL,
  `source_key` VARCHAR(128) NOT NULL,
  `activity_date` DATE NOT NULL,
  `xp_awarded` SMALLINT UNSIGNED NOT NULL,
  `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Gaza',
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_activity_idempotent` (`user_id`, `activity_type`, `source_key`),
  KEY `idx_activity_user_date` (`user_id`, `activity_date`),
  CONSTRAINT `fk_act_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Explore Your Path & Student Guidance (with Medical Dictionary)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `skill_fields` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title_ar` VARCHAR(160) NOT NULL,
  `title_en` VARCHAR(160) NOT NULL,
  `description_ar` TEXT NOT NULL,
  `description_en` TEXT NOT NULL,
  `icon` VARCHAR(64) NOT NULL DEFAULT 'compass',
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `learning_paths` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `field_id` BIGINT UNSIGNED NOT NULL,
  `title_ar` VARCHAR(200) NOT NULL,
  `title_en` VARCHAR(200) NOT NULL,
  `description_ar` TEXT NOT NULL,
  `description_en` TEXT NOT NULL,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_lp_field` FOREIGN KEY (`field_id`) REFERENCES `skill_fields` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `path_levels` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `path_id` BIGINT UNSIGNED NOT NULL,
  `title_ar` VARCHAR(160) NOT NULL,
  `title_en` VARCHAR(160) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_plv_path` FOREIGN KEY (`path_id`) REFERENCES `learning_paths` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `path_stages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `level_id` BIGINT UNSIGNED NOT NULL,
  `title_ar` VARCHAR(160) NOT NULL,
  `title_en` VARCHAR(160) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_pst_level` FOREIGN KEY (`level_id`) REFERENCES `path_levels` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `path_lessons` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `stage_id` BIGINT UNSIGNED NOT NULL,
  `title_ar` VARCHAR(200) NOT NULL,
  `title_en` VARCHAR(200) NOT NULL,
  `content_ar` TEXT NOT NULL,
  `content_en` TEXT NOT NULL,
  `required` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 1,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_pls_stage` FOREIGN KEY (`stage_id`) REFERENCES `path_stages` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `path_lesson_resources` (
  `lesson_id` BIGINT UNSIGNED NOT NULL,
  `resource_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`lesson_id`, `resource_id`),
  CONSTRAINT `fk_plr_lesson` FOREIGN KEY (`lesson_id`) REFERENCES `path_lessons` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_plr_resource` FOREIGN KEY (`resource_id`) REFERENCES `resources` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `path_enrollments` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `path_id` BIGINT UNSIGNED NOT NULL,
  `enrolled_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_enrollment` (`user_id`, `path_id`),
  CONSTRAINT `fk_pe_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pe_path` FOREIGN KEY (`path_id`) REFERENCES `learning_paths` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_lesson_progress` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `lesson_id` BIGINT UNSIGNED NOT NULL,
  `completed_at` DATETIME NOT NULL,
  PRIMARY KEY (`user_id`, `lesson_id`),
  CONSTRAINT `fk_ulp_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ulp_lesson` FOREIGN KEY (`lesson_id`) REFERENCES `path_lessons` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `professional_opportunities` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `field_id` BIGINT UNSIGNED NOT NULL,
  `path_id` BIGINT UNSIGNED NULL,
  `type` ENUM('training_course', 'professional_certificate') NOT NULL,
  `title_ar` VARCHAR(220) NOT NULL,
  `title_en` VARCHAR(220) NOT NULL,
  `provider_name` VARCHAR(160) NOT NULL,
  `description_ar` TEXT NOT NULL,
  `description_en` TEXT NOT NULL,
  `external_url` VARCHAR(512) NOT NULL,
  `language` VARCHAR(32) NOT NULL DEFAULT 'en',
  `level` ENUM('beginner', 'intermediate', 'advanced') NOT NULL DEFAULT 'beginner',
  `cost_type` ENUM('free', 'paid', 'unspecified') NOT NULL DEFAULT 'free',
  `price` DECIMAL(10,2) NULL,
  `currency` VARCHAR(16) NULL,
  `last_verified_at` DATETIME NOT NULL,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_po_field` FOREIGN KEY (`field_id`) REFERENCES `skill_fields` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_po_path` FOREIGN KEY (`path_id`) REFERENCES `learning_paths` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `guidance_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title_ar` VARCHAR(220) NOT NULL,
  `title_en` VARCHAR(220) NOT NULL,
  `content_ar` TEXT NOT NULL,
  `content_en` TEXT NOT NULL,
  `guidance_type` ENUM('general_tip', 'program_guide', 'reference_book', 'educational_channel', 'career_readiness', 'medical_term') NOT NULL,
  `audience_scope` ENUM('general', 'program_specific', 'medical_only') NOT NULL DEFAULT 'general',
  `external_url` VARCHAR(512) NULL,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `guidance_programs` (
  `guidance_id` BIGINT UNSIGNED NOT NULL,
  `program_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`guidance_id`, `program_id`),
  CONSTRAINT `fk_gp_guidance` FOREIGN KEY (`guidance_id`) REFERENCES `guidance_items` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_gp_program` FOREIGN KEY (`program_id`) REFERENCES `programs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Notifications, Subscriptions, Admin Governance & Question Bank
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `notification_type` VARCHAR(64) NOT NULL,
  `title_ar` VARCHAR(200) NOT NULL,
  `title_en` VARCHAR(200) NOT NULL,
  `message_ar` TEXT NOT NULL,
  `message_en` TEXT NOT NULL,
  `action_url` VARCHAR(255) NULL,
  `deduplication_key` VARCHAR(160) NOT NULL,
  `read_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notif_dedup` (`user_id`, `deduplication_key`),
  KEY `idx_notifications_user` (`user_id`, `read_at`, `created_at`),
  CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `scheduled_jobs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `job_type` VARCHAR(64) NOT NULL,
  `payload_json` JSON NOT NULL,
  `deduplication_key` VARCHAR(160) NOT NULL,
  `scheduled_at` DATETIME NOT NULL,
  `status` ENUM('pending', 'locked', 'completed', 'failed', 'cancelled') NOT NULL DEFAULT 'pending',
  `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
  `locked_until` DATETIME NULL,
  `last_error` TEXT NULL,
  `completed_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_jobs_dedup` (`deduplication_key`),
  KEY `idx_jobs_status_sched` (`status`, `scheduled_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subscriptions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `trial_started_at` DATETIME NOT NULL,
  `trial_ends_at` DATETIME NOT NULL,
  `paid_until` DATETIME NULL,
  `auto_renew` TINYINT(1) NOT NULL DEFAULT 0,
  `provider_subscription_id` VARCHAR(128) NULL,
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sub_user` (`user_id`),
  CONSTRAINT `fk_sub_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_transactions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `subscription_id` BIGINT UNSIGNED NOT NULL,
  `provider` VARCHAR(64) NOT NULL,
  `provider_transaction_id` VARCHAR(128) NULL,
  `idempotency_key` VARCHAR(160) NOT NULL,
  `transaction_type` ENUM('charge', 'refund') NOT NULL,
  `original_transaction_id` BIGINT UNSIGNED NULL,
  `amount` DECIMAL(10,2) NOT NULL,
  `currency` VARCHAR(16) NOT NULL DEFAULT 'USD',
  `status` ENUM('pending', 'succeeded', 'failed', 'refunded') NOT NULL,
  `is_simulated` TINYINT(1) NOT NULL DEFAULT 1,
  `paid_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tx_idempotency` (`idempotency_key`),
  CONSTRAINT `fk_tx_sub` FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_tx_orig` FOREIGN KEY (`original_transaction_id`) REFERENCES `payment_transactions` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `platform_settings` (
  `setting_key` VARCHAR(100) NOT NULL,
  `setting_value` VARCHAR(255) NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `feature_flags` (
  `feature_key` VARCHAR(100) NOT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `description` VARCHAR(255) NOT NULL DEFAULT '',
  `requires_provider` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`feature_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `actor_user_id` BIGINT UNSIGNED NULL,
  `action` VARCHAR(120) NOT NULL,
  `entity_type` VARCHAR(80) NOT NULL,
  `entity_id` VARCHAR(80) NOT NULL,
  `changes_json` JSON NOT NULL,
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_audit_actor_time` (`actor_user_id`, `created_at`),
  CONSTRAINT `fk_audit_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_requests` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `request_type` ENUM('missing_content', 'broken_resource', 'support', 'data_export', 'account_deletion') NOT NULL,
  `subject` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `status` ENUM('open', 'in_review', 'resolved', 'rejected') NOT NULL DEFAULT 'open',
  `resolution_note` TEXT NULL,
  `created_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ur_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `question_bank` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `topic_id` BIGINT UNSIGNED NULL,
  `lesson_id` BIGINT UNSIGNED NULL,
  `question_type` ENUM('mcq_single', 'true_false') NOT NULL,
  `question_text_ar` TEXT NOT NULL,
  `question_text_en` TEXT NOT NULL,
  `difficulty` ENUM('easy', 'medium', 'hard') NOT NULL DEFAULT 'medium',
  `explanation_ar` TEXT NOT NULL,
  `explanation_en` TEXT NOT NULL,
  `source_metadata` VARCHAR(255) NOT NULL DEFAULT '',
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_qb_topic` FOREIGN KEY (`topic_id`) REFERENCES `topics` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_qb_lesson` FOREIGN KEY (`lesson_id`) REFERENCES `path_lessons` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `question_options` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `question_id` BIGINT UNSIGNED NOT NULL,
  `option_text_ar` VARCHAR(255) NOT NULL,
  `option_text_en` VARCHAR(255) NOT NULL,
  `is_correct` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_qo_question` FOREIGN KEY (`question_id`) REFERENCES `question_bank` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quiz_attempts` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `context_label` VARCHAR(160) NOT NULL DEFAULT '',
  `topic_id` BIGINT UNSIGNED NULL,
  `lesson_id` BIGINT UNSIGNED NULL,
  `started_at` DATETIME NOT NULL,
  `completed_at` DATETIME NULL,
  `score` DECIMAL(5,2) NULL,
  `total_questions` INT UNSIGNED NOT NULL DEFAULT 0,
  `correct_answers` INT UNSIGNED NOT NULL DEFAULT 0,
  `status` ENUM('in_progress', 'submitted') NOT NULL DEFAULT 'in_progress',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_qa_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_qa_topic` FOREIGN KEY (`topic_id`) REFERENCES `topics` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_qa_lesson` FOREIGN KEY (`lesson_id`) REFERENCES `path_lessons` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quiz_attempt_answers` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `attempt_id` BIGINT UNSIGNED NOT NULL,
  `question_id` BIGINT UNSIGNED NOT NULL,
  `snapshot_json` JSON NOT NULL,
  `selected_option_id` BIGINT UNSIGNED NULL,
  `is_correct` TINYINT(1) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_qaa_attempt_question` (`attempt_id`, `question_id`),
  CONSTRAINT `fk_qaa_attempt` FOREIGN KEY (`attempt_id`) REFERENCES `quiz_attempts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_qaa_question` FOREIGN KEY (`question_id`) REFERENCES `question_bank` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- Reference Seed Data (Safe Production Baseline)
-- Note: Demo student/admin accounts & sample fixtures are initialized cleanly
-- in PHP on first local dev boot by app/Core/DemoBootstrap.php using native
-- PHP password_hash(PASSWORD_DEFAULT).
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO `academic_degrees` (`code`, `name_ar`, `name_en`) VALUES
  ('diploma', 'الدبلوم المتوسط', 'Diploma'),
  ('bachelor', 'البكالوريوس', 'Bachelor'),
  ('master', 'الماجستير', 'Master');

INSERT IGNORE INTO `platform_settings` (`setting_key`, `setting_value`, `updated_at`) VALUES
  ('trial_days', '21', UTC_TIMESTAMP()),
  ('monthly_price_usd', '6.00', UTC_TIMESTAMP()),
  ('terms_version', '1.0', UTC_TIMESTAMP()),
  ('simulated_payment_enabled', 'true', UTC_TIMESTAMP());

INSERT IGNORE INTO `feature_flags` (`feature_key`, `enabled`, `description`, `requires_provider`, `updated_at`) VALUES
  ('ai_summary', 0, 'Future Generative AI Summarization (Disabled by default)', 1, UTC_TIMESTAMP()),
  ('ai_flashcards', 0, 'Future Generative AI Flashcards (Disabled by default)', 1, UTC_TIMESTAMP()),
  ('ai_quiz_gen', 0, 'Future Generative AI Quiz Generator (Disabled by default)', 1, UTC_TIMESTAMP()),
  ('ai_study_coach', 0, 'Future Generative AI Study Coach (Disabled by default)', 1, UTC_TIMESTAMP());
