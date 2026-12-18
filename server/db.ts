import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

let dbInstance: DatabaseSync | null = null;

export function getStorageDir(): string {
  const dir = process.env.MASAR_STORAGE_DIR
    ? path.resolve(process.env.MASAR_STORAGE_DIR)
    : path.resolve(process.cwd(), 'storage');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const uploadsDir = path.join(dir, 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  return dir;
}

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) {
    return dbInstance;
  }
  const storageDir = getStorageDir();
  const dbPath = customPath ?? process.env.MASAR_DB_PATH ?? path.join(storageDir, 'masar.sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  initSchema(db);
  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors if already rolled back
    }
    throw err;
  }
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'super_admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      email_verified_at TEXT NULL,
      locale TEXT NOT NULL DEFAULT 'ar' CHECK (locale IN ('ar', 'en')),
      timezone TEXT NOT NULL DEFAULT 'Asia/Gaza',
      session_version INTEGER NOT NULL DEFAULT 1,
      terms_version TEXT NOT NULL DEFAULT '1.0',
      terms_accepted_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      session_version INTEGER NOT NULL,
      mfa_verified INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS account_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL CHECK (purpose IN ('email_verify', 'password_reset')),
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS test_mailbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_email TEXT NOT NULL,
      purpose TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      action_token TEXT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rate_limits (
      key_hash TEXT NOT NULL,
      action TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      window_start TEXT NOT NULL,
      blocked_until TEXT NULL,
      PRIMARY KEY (key_hash, action)
    );

    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      notify_reminders INTEGER NOT NULL DEFAULT 1,
      notify_daily_goal INTEGER NOT NULL DEFAULT 1,
      notify_subscription INTEGER NOT NULL DEFAULT 1,
      interests_json TEXT NOT NULL DEFAULT '[]',
      onboarding_skipped INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_mfa (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      secret_encrypted TEXT NOT NULL,
      enabled_at TEXT NOT NULL,
      last_used_step INTEGER NULL,
      recovery_codes_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS countries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived'))
    );

    CREATE TABLE IF NOT EXISTS universities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      country_id INTEGER NOT NULL REFERENCES countries(id) ON DELETE RESTRICT,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      source_note TEXT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived'))
    );
    CREATE INDEX IF NOT EXISTS idx_universities_country ON universities(country_id, status);

    CREATE TABLE IF NOT EXISTS colleges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      university_id INTEGER NOT NULL REFERENCES universities(id) ON DELETE RESTRICT,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived'))
    );
    CREATE INDEX IF NOT EXISTS idx_colleges_uni ON colleges(university_id, status);

    CREATE TABLE IF NOT EXISTS academic_degrees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE CHECK (code IN ('diploma', 'bachelor', 'master')),
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS programs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE RESTRICT,
      degree_id INTEGER NOT NULL REFERENCES academic_degrees(id) ON DELETE RESTRICT,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived'))
    );
    CREATE INDEX IF NOT EXISTS idx_programs_college_deg ON programs(college_id, degree_id, status);

    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NULL,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      description_ar TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived'))
    );

    CREATE TABLE IF NOT EXISTS reference_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE RESTRICT,
      version TEXT NOT NULL,
      effective_year INTEGER NOT NULL,
      total_credits REAL NOT NULL,
      source_note TEXT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (program_id, version)
    );

    CREATE TABLE IF NOT EXISTS reference_plan_courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_plan_id INTEGER NOT NULL REFERENCES reference_plans(id) ON DELETE CASCADE,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
      year_number INTEGER NOT NULL,
      term_number INTEGER NOT NULL,
      credits REAL NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1,
      UNIQUE (reference_plan_id, course_id)
    );

    CREATE TABLE IF NOT EXISTS academic_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      program_id INTEGER NULL REFERENCES programs(id) ON DELETE RESTRICT,
      degree_id INTEGER NULL REFERENCES academic_degrees(id) ON DELETE RESTRICT,
      university_custom TEXT NULL,
      college_custom TEXT NULL,
      major_custom TEXT NULL,
      admission_year INTEGER NULL,
      current_level INTEGER NULL,
      current_term INTEGER NULL,
      status TEXT NOT NULL DEFAULT 'current' CHECK (status IN ('current', 'archived')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_academic_profiles_user ON academic_profiles(user_id, status);

    CREATE TABLE IF NOT EXISTS personal_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      academic_profile_id INTEGER NOT NULL UNIQUE REFERENCES academic_profiles(id) ON DELETE CASCADE,
      reference_plan_id INTEGER NULL REFERENCES reference_plans(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS personal_plan_terms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      personal_plan_id INTEGER NOT NULL REFERENCES personal_plans(id) ON DELETE CASCADE,
      year_number INTEGER NOT NULL,
      term_number INTEGER NOT NULL,
      title TEXT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1,
      UNIQUE (personal_plan_id, year_number, term_number)
    );

    CREATE TABLE IF NOT EXISTS personal_courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      personal_plan_term_id INTEGER NOT NULL REFERENCES personal_plan_terms(id) ON DELETE CASCADE,
      course_id INTEGER NULL REFERENCES courses(id) ON DELETE SET NULL,
      course_name TEXT NOT NULL,
      credits REAL NOT NULL CHECK (credits >= 0),
      sort_order INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academic_progress_settings (
      academic_profile_id INTEGER PRIMARY KEY REFERENCES academic_profiles(id) ON DELETE CASCADE,
      target_credits REAL NULL,
      initial_completed_credits REAL NULL,
      initial_gpa REAL NULL,
      initial_gpa_credits REAL NULL,
      grading_scale TEXT NOT NULL DEFAULT 'percentage' CHECK (grading_scale IN ('percentage', 'gpa4')),
      baseline_year INTEGER NULL,
      baseline_term TEXT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academic_terms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      academic_profile_id INTEGER NOT NULL REFERENCES academic_profiles(id) ON DELETE CASCADE,
      academic_year INTEGER NOT NULL,
      term_code TEXT NOT NULL,
      tracking_state TEXT NOT NULL DEFAULT 'open' CHECK (tracking_state IN ('open', 'closed')),
      registered_credits REAL NULL,
      completed_credits REAL NULL,
      semester_gpa REAL NULL,
      cumulative_gpa REAL NULL,
      gpa_credits REAL NULL,
      grading_scale TEXT NOT NULL DEFAULT 'percentage' CHECK (grading_scale IN ('percentage', 'gpa4')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (academic_profile_id, academic_year, term_code)
    );

    CREATE TABLE IF NOT EXISTS gpa_calculations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      academic_profile_id INTEGER NULL REFERENCES academic_profiles(id) ON DELETE SET NULL,
      grading_scale TEXT NOT NULL CHECK (grading_scale IN ('percentage', 'gpa4')),
      previous_gpa REAL NULL,
      previous_credits REAL NULL,
      expected_credits REAL NULL,
      semester_result REAL NOT NULL,
      cumulative_result REAL NOT NULL,
      is_estimated INTEGER NOT NULL DEFAULT 0,
      label TEXT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gpa_calculation_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      calculation_id INTEGER NOT NULL REFERENCES gpa_calculations(id) ON DELETE CASCADE,
      course_name TEXT NOT NULL,
      credits REAL NOT NULL,
      grade REAL NULL
    );

    CREATE TABLE IF NOT EXISTS topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      description_ar TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived'))
    );
    CREATE INDEX IF NOT EXISTS idx_topics_course ON topics(course_id, status, sort_order);

    CREATE TABLE IF NOT EXISTS resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      resource_type TEXT NOT NULL CHECK (resource_type IN ('book', 'summary', 'video', 'lecture', 'exercise', 'exam', 'article', 'external_link')),
      language TEXT NOT NULL DEFAULT 'ar' CHECK (language IN ('ar', 'en', 'bilingual')),
      external_url TEXT NULL,
      file_path TEXT NULL,
      content_text TEXT NULL,
      author TEXT NOT NULL DEFAULT '',
      license TEXT NOT NULL DEFAULT 'Educational Demo License',
      source_metadata TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_resources_status_type ON resources(status, resource_type);

    CREATE TABLE IF NOT EXISTS topic_resources (
      topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (topic_id, resource_id)
    );

    CREATE TABLE IF NOT EXISTS user_favorites (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, resource_id)
    );

    CREATE TABLE IF NOT EXISTS user_topic_progress (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      completed_at TEXT NOT NULL,
      PRIMARY KEY (user_id, topic_id)
    );

    CREATE TABLE IF NOT EXISTS calendar_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      personal_course_id INTEGER NULL REFERENCES personal_courses(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL CHECK (event_type IN ('lecture', 'exam', 'assignment', 'review_session', 'study_task', 'personal')),
      start_at TEXT NULL,
      end_at TEXT NULL,
      due_at TEXT NULL,
      all_day INTEGER NOT NULL DEFAULT 0,
      local_date TEXT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Gaza',
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
      recurrence_rule TEXT NOT NULL DEFAULT 'none' CHECK (recurrence_rule IN ('none', 'daily', 'weekly', 'monthly')),
      dedup_key TEXT NULL,
      completed_at TEXT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_calendar_user ON calendar_events(user_id, start_at, due_at);

    CREATE TABLE IF NOT EXISTS event_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
      offset_minutes INTEGER NOT NULL,
      channel TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email')),
      enabled INTEGER NOT NULL DEFAULT 1,
      UNIQUE (event_id, offset_minutes, channel)
    );

    CREATE TABLE IF NOT EXISTS daily_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      goal_date TEXT NOT NULL,
      target_activities INTEGER NOT NULL CHECK (target_activities >= 1),
      timezone TEXT NOT NULL DEFAULT 'Asia/Gaza',
      UNIQUE (user_id, goal_date)
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      activity_type TEXT NOT NULL CHECK (activity_type IN ('topic_completed', 'lesson_completed', 'task_completed', 'quiz_completed', 'daily_goal_bonus')),
      source_key TEXT NOT NULL,
      activity_date TEXT NOT NULL,
      xp_awarded INTEGER NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Gaza',
      created_at TEXT NOT NULL,
      UNIQUE (user_id, activity_type, source_key)
    );
    CREATE INDEX IF NOT EXISTS idx_activity_user_date ON activity_log(user_id, activity_date);

    CREATE TABLE IF NOT EXISTS skill_fields (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      description_ar TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'compass',
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived'))
    );

    CREATE TABLE IF NOT EXISTS learning_paths (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      field_id INTEGER NOT NULL REFERENCES skill_fields(id) ON DELETE RESTRICT,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      description_ar TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived'))
    );

    CREATE TABLE IF NOT EXISTS path_levels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path_id INTEGER NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS path_stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level_id INTEGER NOT NULL REFERENCES path_levels(id) ON DELETE CASCADE,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS path_lessons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stage_id INTEGER NOT NULL REFERENCES path_stages(id) ON DELETE CASCADE,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      content_ar TEXT NOT NULL DEFAULT '',
      content_en TEXT NOT NULL DEFAULT '',
      required INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived'))
    );

    CREATE TABLE IF NOT EXISTS path_lesson_resources (
      lesson_id INTEGER NOT NULL REFERENCES path_lessons(id) ON DELETE CASCADE,
      resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      PRIMARY KEY (lesson_id, resource_id)
    );

    CREATE TABLE IF NOT EXISTS path_enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      path_id INTEGER NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
      enrolled_at TEXT NOT NULL,
      UNIQUE (user_id, path_id)
    );

    CREATE TABLE IF NOT EXISTS user_lesson_progress (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id INTEGER NOT NULL REFERENCES path_lessons(id) ON DELETE CASCADE,
      completed_at TEXT NOT NULL,
      PRIMARY KEY (user_id, lesson_id)
    );

    CREATE TABLE IF NOT EXISTS professional_opportunities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      field_id INTEGER NOT NULL REFERENCES skill_fields(id) ON DELETE RESTRICT,
      path_id INTEGER NULL REFERENCES learning_paths(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK (type IN ('training_course', 'professional_certificate')),
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      provider_name TEXT NOT NULL,
      description_ar TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      external_url TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      level TEXT NOT NULL DEFAULT 'beginner',
      cost_type TEXT NOT NULL DEFAULT 'free' CHECK (cost_type IN ('free', 'paid', 'unspecified')),
      price REAL NULL,
      currency TEXT NULL,
      last_verified_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived'))
    );

    CREATE TABLE IF NOT EXISTS guidance_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      content_ar TEXT NOT NULL,
      content_en TEXT NOT NULL,
      guidance_type TEXT NOT NULL CHECK (guidance_type IN ('general_tip', 'program_guide', 'reference_book', 'educational_channel', 'career_readiness', 'medical_term')),
      audience_scope TEXT NOT NULL DEFAULT 'general' CHECK (audience_scope IN ('general', 'program_specific', 'medical_only')),
      external_url TEXT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS guidance_programs (
      guidance_id INTEGER NOT NULL REFERENCES guidance_items(id) ON DELETE CASCADE,
      program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
      PRIMARY KEY (guidance_id, program_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      notification_type TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      message_ar TEXT NOT NULL,
      message_en TEXT NOT NULL,
      action_url TEXT NULL,
      deduplication_key TEXT NOT NULL,
      read_at TEXT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (user_id, deduplication_key)
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at, created_at);

    CREATE TABLE IF NOT EXISTS scheduled_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      deduplication_key TEXT NOT NULL UNIQUE,
      scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'locked', 'completed', 'failed', 'cancelled')),
      attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT NULL,
      last_error TEXT NULL,
      completed_at TEXT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_jobs_status_sched ON scheduled_jobs(status, scheduled_at);

    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      trial_started_at TEXT NOT NULL,
      trial_ends_at TEXT NOT NULL,
      paid_until TEXT NULL,
      auto_renew INTEGER NOT NULL DEFAULT 0,
      provider_subscription_id TEXT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subscription_id INTEGER NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      provider_transaction_id TEXT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      transaction_type TEXT NOT NULL CHECK (transaction_type IN ('charge', 'refund')),
      original_transaction_id INTEGER NULL REFERENCES payment_transactions(id) ON DELETE RESTRICT,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      status TEXT NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
      is_simulated INTEGER NOT NULL DEFAULT 1,
      paid_at TEXT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feature_flags (
      feature_key TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL DEFAULT '',
      requires_provider INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      changes_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_actor_time ON audit_logs(actor_user_id, created_at);

    CREATE TABLE IF NOT EXISTS user_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_type TEXT NOT NULL CHECK (request_type IN ('missing_content', 'broken_resource', 'support', 'data_export', 'account_deletion')),
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved', 'rejected')),
      resolution_note TEXT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS question_bank (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      topic_id INTEGER NULL REFERENCES topics(id) ON DELETE CASCADE,
      lesson_id INTEGER NULL REFERENCES path_lessons(id) ON DELETE CASCADE,
      question_type TEXT NOT NULL CHECK (question_type IN ('mcq_single', 'true_false')),
      question_text_ar TEXT NOT NULL,
      question_text_en TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
      explanation_ar TEXT NOT NULL DEFAULT '',
      explanation_en TEXT NOT NULL DEFAULT '',
      source_metadata TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
      CHECK ((topic_id IS NOT NULL AND lesson_id IS NULL) OR (topic_id IS NULL AND lesson_id IS NOT NULL))
    );

    CREATE TABLE IF NOT EXISTS question_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question_id INTEGER NOT NULL REFERENCES question_bank(id) ON DELETE CASCADE,
      option_text_ar TEXT NOT NULL,
      option_text_en TEXT NOT NULL,
      is_correct INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      context_label TEXT NOT NULL DEFAULT '',
      topic_id INTEGER NULL REFERENCES topics(id) ON DELETE SET NULL,
      lesson_id INTEGER NULL REFERENCES path_lessons(id) ON DELETE SET NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT NULL,
      score REAL NULL,
      total_questions INTEGER NOT NULL DEFAULT 0,
      correct_answers INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted'))
    );

    CREATE TABLE IF NOT EXISTS quiz_attempt_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attempt_id INTEGER NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES question_bank(id) ON DELETE CASCADE,
      snapshot_json TEXT NOT NULL,
      selected_option_id INTEGER NULL,
      is_correct INTEGER NULL,
      UNIQUE (attempt_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS resource_target_programs (
      resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
      PRIMARY KEY (resource_id, program_id)
    );
    CREATE INDEX IF NOT EXISTS idx_rtp_program ON resource_target_programs(program_id);

    CREATE TABLE IF NOT EXISTS library_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resource_target_colleges (
      resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      PRIMARY KEY (resource_id, college_id)
    );
    CREATE INDEX IF NOT EXISTS idx_rtc_college ON resource_target_colleges(college_id);
    CREATE TABLE IF NOT EXISTS faculties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      university_id INTEGER NOT NULL REFERENCES universities(id) ON DELETE RESTRICT,
      legacy_college_id INTEGER NULL REFERENCES colleges(id) ON DELETE SET NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      slug TEXT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
      created_at TEXT NULL,
      updated_at TEXT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_faculties_uni ON faculties(university_id, status, is_active);

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      faculty_id INTEGER NOT NULL REFERENCES faculties(id) ON DELETE CASCADE,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      slug TEXT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
      created_at TEXT NULL,
      updated_at TEXT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_departments_faculty ON departments(faculty_id, status, is_active);

    CREATE TABLE IF NOT EXISTS majors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      slug TEXT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
      created_at TEXT NULL,
      updated_at TEXT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_majors_dept ON majors(department_id, status, is_active);

    CREATE TABLE IF NOT EXISTS academic_programs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      university_id INTEGER NOT NULL REFERENCES universities(id) ON DELETE RESTRICT,
      major_id INTEGER NOT NULL REFERENCES majors(id) ON DELETE CASCADE,
      academic_degree_id INTEGER NOT NULL REFERENCES academic_degrees(id) ON DELETE RESTRICT,
      legacy_program_id INTEGER NULL REFERENCES programs(id) ON DELETE SET NULL,
      total_credits REAL NULL,
      study_years INTEGER NULL,
      language TEXT NOT NULL DEFAULT 'ar',
      is_active INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
      created_at TEXT NULL,
      updated_at TEXT NULL,
      UNIQUE (university_id, major_id, academic_degree_id)
    );
    CREATE INDEX IF NOT EXISTS idx_acad_programs_uni_major ON academic_programs(university_id, major_id, academic_degree_id, is_active);

    CREATE TABLE IF NOT EXISTS academic_program_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      academic_program_id INTEGER NOT NULL REFERENCES academic_programs(id) ON DELETE CASCADE,
      source_name TEXT NOT NULL,
      source_url TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'official_catalog',
      verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending_review', 'needs_update')),
      verified_at TEXT NULL,
      notes TEXT NULL,
      created_at TEXT NULL,
      updated_at TEXT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_prog_sources_prog ON academic_program_sources(academic_program_id, verification_status);
  `);

  ensureColumn(db, 'users', 'must_change_password', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'users', 'password_changed_at', 'TEXT NULL');
  ensureColumn(db, 'users', 'password_reset_by', 'INTEGER NULL REFERENCES users(id) ON DELETE SET NULL');

  ensureColumn(db, 'universities', 'slug', 'TEXT NULL');
  ensureColumn(db, 'universities', 'region', "TEXT NOT NULL DEFAULT 'west_bank'");
  ensureColumn(db, 'universities', 'city', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'universities', 'governorate_ar', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'universities', 'governorate_en', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'universities', 'institution_type', "TEXT NOT NULL DEFAULT 'university'");
  ensureColumn(db, 'universities', 'official_website', 'TEXT NULL');
  ensureColumn(db, 'universities', 'source_url', 'TEXT NULL');
  ensureColumn(db, 'universities', 'verification_status', "TEXT NOT NULL DEFAULT 'verified'");
  ensureColumn(db, 'universities', 'verified_at', 'TEXT NULL');
  ensureColumn(db, 'universities', 'is_active', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn(db, 'faculties', 'verification_status', "TEXT NOT NULL DEFAULT 'verified'");
  ensureColumn(db, 'faculties', 'source_name', 'TEXT NULL');
  ensureColumn(db, 'faculties', 'source_url', 'TEXT NULL');
  ensureColumn(db, 'faculties', 'verified_at', 'TEXT NULL');

  ensureColumn(db, 'departments', 'verification_status', "TEXT NOT NULL DEFAULT 'verified'");
  ensureColumn(db, 'departments', 'source_url', 'TEXT NULL');
  ensureColumn(db, 'departments', 'verified_at', 'TEXT NULL');

  ensureColumn(db, 'majors', 'verification_status', "TEXT NOT NULL DEFAULT 'verified'");
  ensureColumn(db, 'majors', 'source_name', 'TEXT NULL');
  ensureColumn(db, 'majors', 'source_url', 'TEXT NULL');
  ensureColumn(db, 'majors', 'verified_at', 'TEXT NULL');

  ensureColumn(db, 'academic_programs', 'verification_status', "TEXT NOT NULL DEFAULT 'verified'");
  ensureColumn(db, 'academic_programs', 'verified_at', 'TEXT NULL');

  ensureColumn(db, 'academic_degrees', 'sort_order', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'academic_degrees', 'is_active', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn(db, 'academic_profiles', 'university_id', 'INTEGER NULL REFERENCES universities(id) ON DELETE SET NULL');
  ensureColumn(db, 'academic_profiles', 'faculty_id', 'INTEGER NULL REFERENCES faculties(id) ON DELETE SET NULL');
  ensureColumn(db, 'academic_profiles', 'department_id', 'INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL');
  ensureColumn(db, 'academic_profiles', 'major_id', 'INTEGER NULL REFERENCES majors(id) ON DELETE SET NULL');
  ensureColumn(db, 'academic_profiles', 'academic_program_id', 'INTEGER NULL REFERENCES academic_programs(id) ON DELETE SET NULL');

  ensureColumn(db, 'resources', 'description_ar', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'resources', 'description_en', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'resources', 'cover_path', 'TEXT NULL');
  ensureColumn(db, 'resources', 'scope_type', "TEXT NOT NULL DEFAULT 'all_students'");
  ensureColumn(db, 'resources', 'university_id', 'INTEGER NULL REFERENCES universities(id) ON DELETE SET NULL');
  ensureColumn(db, 'resources', 'college_id', 'INTEGER NULL REFERENCES colleges(id) ON DELETE SET NULL');
  ensureColumn(db, 'resources', 'academic_level', 'INTEGER NULL');
  ensureColumn(db, 'resources', 'semester_number', 'INTEGER NULL');
  ensureColumn(db, 'resources', 'view_count', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'resources', 'download_count', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'resources', 'category_id', 'INTEGER NULL REFERENCES library_categories(id) ON DELETE SET NULL');
  ensureColumn(db, 'resources', 'custom_audience_label', "TEXT NOT NULL DEFAULT ''");

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_universities_region_ver ON universities(region, verification_status, is_active, status);
    CREATE INDEX IF NOT EXISTS idx_faculties_ver ON faculties(university_id, verification_status, is_active, status);
    CREATE INDEX IF NOT EXISTS idx_majors_ver ON majors(department_id, verification_status, is_active, status);
    CREATE INDEX IF NOT EXISTS idx_resources_targeting
    ON resources(status, resource_type, scope_type, university_id, college_id, academic_level, semester_number);
    CREATE INDEX IF NOT EXISTS idx_resources_category
    ON resources(category_id);
  `);
}

function ensureColumn(db: DatabaseSync, tableName: string, columnName: string, columnDef: string): void {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef};`);
  }
}
