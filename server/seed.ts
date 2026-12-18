import type { DatabaseSync } from 'node:sqlite';
import { runInTransaction } from './db.ts';
import { auditLog, decryptSecret, encryptSecret, hashPassword, sha256Hex, validateNewPassword } from './security.ts';
import { seedPalestinianCatalog, upgradeLegacySyntheticCatalogIfNeeded } from './palestinianCatalog.ts';

export const DEMO_ADMIN_TOTP_SECRET = 'JBSWY3DPEHPK3PXP';

export function ensureReferenceSeed(db: DatabaseSync): void {
  const nowIso = new Date().toISOString();
  runInTransaction(db, () => {
    const degrees = [
      { code: 'diploma', ar: 'الدبلوم المتوسط', en: 'Diploma' },
      { code: 'bachelor', ar: 'البكالوريوس', en: 'Bachelor' },
      { code: 'master', ar: 'الماجستير', en: 'Master' },
    ];
    for (const d of degrees) {
      db.prepare(
        'INSERT OR IGNORE INTO academic_degrees (code, name_ar, name_en) VALUES (?, ?, ?)'
      ).run(d.code, d.ar, d.en);
    }

    const flags = [
      { key: 'ai_summary', desc: 'Future Generative AI Summarization (Deferred — Disabled by default)' },
      { key: 'ai_flashcards', desc: 'Future Generative AI Flashcards (Deferred — Disabled by default)' },
      { key: 'ai_quiz_gen', desc: 'Future Generative AI Quiz Generator (Deferred — Disabled by default)' },
      { key: 'ai_study_coach', desc: 'Future Generative AI Study Coach (Deferred — Disabled by default)' },
    ];
    for (const f of flags) {
      db.prepare(
        `INSERT OR IGNORE INTO feature_flags (feature_key, enabled, description, requires_provider, updated_at)
         VALUES (?, 0, ?, 1, ?)`
      ).run(f.key, f.desc, nowIso);
    }

    const settings = [
      ['trial_days', '21'],
      ['monthly_price_usd', '6.00'],
      ['terms_version', '1.0'],
      ['simulated_payment_enabled', process.env.NODE_ENV === 'production' ? 'false' : 'true'],
    ];
    for (const [k, v] of settings) {
      db.prepare(
        'INSERT OR IGNORE INTO platform_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)'
      ).run(k, v, nowIso);
    }

    const categoriesSeeded = db
      .prepare("SELECT setting_value FROM platform_settings WHERE setting_key = 'library_categories_seeded'")
      .get() as { setting_value: string } | undefined;

    if (!categoriesSeeded) {
      const defaultCategories = [
        { slug: 'academic-books', ar: 'كتب أكاديمية', en: 'Academic Books', order: 1 },
        { slug: 'study-summaries', ar: 'ملخصات دراسية', en: 'Study Summaries', order: 2 },
        { slug: 'lectures', ar: 'محاضرات', en: 'Lectures', order: 3 },
        { slug: 'scientific-references', ar: 'مراجع علمية', en: 'Scientific References', order: 4 },
        { slug: 'skill-development', ar: 'كتب تطوير المهارات', en: 'Skill Development Books', order: 5 },
        { slug: 'additional-resources', ar: 'مصادر تعليمية إضافية', en: 'Additional Learning Resources', order: 6 },
      ];
      for (const cat of defaultCategories) {
        db.prepare(
          `INSERT OR IGNORE INTO library_categories (slug, name_ar, name_en, sort_order, is_default, created_at, updated_at)
           VALUES (?, ?, ?, ?, 1, ?, ?)`
        ).run(cat.slug, cat.ar, cat.en, cat.order, nowIso, nowIso);
      }
      db.prepare(
        "INSERT OR REPLACE INTO platform_settings (setting_key, setting_value, updated_at) VALUES ('library_categories_seeded', '1', ?)"
      ).run(nowIso);

      const defaultBookCat = db
        .prepare("SELECT id FROM library_categories WHERE slug = 'academic-books' LIMIT 1")
        .get() as { id: number } | undefined;
      if (defaultBookCat) {
        db.prepare("UPDATE resources SET category_id = ? WHERE resource_type = 'book' AND category_id IS NULL").run(
          defaultBookCat.id
        );
      }
    }

    const demoCategorized = db
      .prepare("SELECT setting_value FROM platform_settings WHERE setting_key = 'demo_resources_categorized'")
      .get() as { setting_value: string } | undefined;

    if (!demoCategorized) {
      const catRows = db
        .prepare('SELECT id, slug FROM library_categories')
        .all() as Array<{ id: number; slug: string }>;
      const catBySlug = new Map(catRows.map((c) => [c.slug, c.id]));
      const bookCats = [
        catBySlug.get('academic-books'),
        catBySlug.get('scientific-references'),
        catBySlug.get('skill-development'),
      ].filter((id): id is number => Boolean(id));

      if (bookCats.length > 0) {
        const uncategorizedDemoBooks = db
          .prepare(
            "SELECT id FROM resources WHERE source_metadata = 'MASAR Curated Demo Library' AND resource_type = 'book' AND category_id IS NULL ORDER BY id"
          )
          .all() as Array<{ id: number }>;
        for (let i = 0; i < uncategorizedDemoBooks.length; i++) {
          db.prepare('UPDATE resources SET category_id = ? WHERE id = ?').run(
            bookCats[i % bookCats.length],
            uncategorizedDemoBooks[i].id
          );
        }
      }

      const typeToSlug: Record<string, string> = {
        summary: 'study-summaries',
        lecture: 'lectures',
        exercise: 'additional-resources',
        article: 'additional-resources',
      };
      for (const [rType, slug] of Object.entries(typeToSlug)) {
        const cid = catBySlug.get(slug);
        if (cid) {
          db.prepare(
            "UPDATE resources SET category_id = ? WHERE source_metadata = 'MASAR Curated Demo Library' AND resource_type = ? AND category_id IS NULL"
          ).run(cid, rType);
        }
      }

      db.prepare(
        "INSERT OR REPLACE INTO platform_settings (setting_key, setting_value, updated_at) VALUES ('demo_resources_categorized', '1', ?)"
      ).run(nowIso);
    }
  });
}

export function ensureBootstrapAdminFromEnv(db: DatabaseSync): void {
  const adminEmail = String(process.env.MASAR_ADMIN_EMAIL ?? '').trim().toLowerCase();
  const adminPassword = String(process.env.MASAR_ADMIN_PASSWORD ?? '');
  if (!adminEmail || !adminPassword) return;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) return;
  if (!validateNewPassword(adminPassword).valid) return;

  const hasAdmin = db.prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1").get();
  if (hasAdmin) return;

  const existingByEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail);
  if (existingByEmail) return;

  const nowIso = new Date().toISOString();
  const adminName = String(process.env.MASAR_ADMIN_NAME ?? '').trim() || 'MASAR Super Admin';
  runInTransaction(db, () => {
    const res = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, status, email_verified_at, locale, timezone, session_version, terms_version, terms_accepted_at, created_at, updated_at)
         VALUES (?, ?, ?, 'super_admin', 'active', ?, 'ar', 'Asia/Gaza', 1, '1.0', ?, ?, ?)`
      )
      .run(adminName, adminEmail, hashPassword(adminPassword), nowIso, nowIso, nowIso, nowIso);
    const adminId = Number(res.lastInsertRowid);
    db.prepare('INSERT INTO user_preferences (user_id, notify_reminders, notify_daily_goal, notify_subscription, onboarding_skipped, updated_at) VALUES (?, 0, 0, 0, 1, ?)').run(
      adminId,
      nowIso
    );
    auditLog(db, adminId, 'admin_bootstrapped_from_env', 'user', adminId, { email: adminEmail });
  });
}

export function ensureDemoSeed(db: DatabaseSync): void {
  ensureReferenceSeed(db);

  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    ensureBootstrapAdminFromEnv(db);
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@masar.test') as { id: number } | undefined;
  if (existing) {
    const mfaRow = db.prepare('SELECT secret_encrypted FROM admin_mfa WHERE user_id = ?').get(existing.id) as
      | { secret_encrypted: string }
      | undefined;
    if (mfaRow) {
      try {
        decryptSecret(mfaRow.secret_encrypted);
      } catch {
        db.prepare('UPDATE admin_mfa SET secret_encrypted = ? WHERE user_id = ?').run(
          encryptSecret(DEMO_ADMIN_TOTP_SECRET),
          existing.id
        );
      }
    }
    runInTransaction(db, () => {
      upgradeLegacySyntheticCatalogIfNeeded(db);
    });
    return;
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const addDaysIso = (days: number) => new Date(now.getTime() + days * 24 * 3600 * 1000).toISOString();
  const addHoursIso = (hours: number) => new Date(now.getTime() + hours * 3600 * 1000).toISOString();
  const dateStr = (daysOffset = 0) => new Date(now.getTime() + daysOffset * 24 * 3600 * 1000).toISOString().slice(0, 10);

  runInTransaction(db, () => {
    const degMap = new Map<string, number>();
    for (const row of db.prepare('SELECT id, code FROM academic_degrees').all() as Array<{ id: number; code: string }>) {
      degMap.set(row.code, row.id);
    }

    // 1. Country (Palestine) + Authentic Palestinian Universities, Colleges & Accredited Programs
    const { demoProgramIds: programIds, demoRefPlanIds: refPlanIds } = seedPalestinianCatalog(db);

    // 2. 60 Courses, 180 Topics (3 per course), 300 Resources
    const courseSeeds: Array<{ code: string; ar: string; en: string; credits: number; progIdx: number }> = [
      // Program 0: Software Engineering (8)
      { code: 'SE101', ar: 'مقدمة في البرمجة الشيئية', en: 'Introduction to Object-Oriented Programming', credits: 3, progIdx: 0 },
      { code: 'SE102', ar: 'تراكيب البيانات والخوارزميات', en: 'Data Structures & Algorithms', credits: 3, progIdx: 0 },
      { code: 'SE201', ar: 'هندسة المتطلبات البرمجية', en: 'Software Requirements Engineering', credits: 3, progIdx: 0 },
      { code: 'SE202', ar: 'قواعد البيانات العلائقية', en: 'Relational Database Systems', credits: 3, progIdx: 0 },
      { code: 'SE301', ar: 'معمارية وتصميم البرمجيات', en: 'Software Architecture & Design', credits: 3, progIdx: 0 },
      { code: 'SE302', ar: 'تطوير تطبيقات الويب', en: 'Web Application Engineering', credits: 3, progIdx: 0 },
      { code: 'SE401', ar: 'ضمان جودة واختبار البرمجيات', en: 'Software Testing & QA', credits: 3, progIdx: 0 },
      { code: 'SE402', ar: 'أمن تطبيقات الويب', en: 'Web Application Security', credits: 3, progIdx: 0 },
      // Program 1: MIS (8)
      { code: 'MIS101', ar: 'مدخل إلى نظم المعلومات الإدارية', en: 'Introduction to Management Information Systems', credits: 3, progIdx: 1 },
      { code: 'MIS102', ar: 'أساسيات الإدارة والتنظيم', en: 'Principles of Management & Organization', credits: 3, progIdx: 1 },
      { code: 'MIS201', ar: 'تحليل وتصميم النظم', en: 'Systems Analysis & Design', credits: 3, progIdx: 1 },
      { code: 'MIS202', ar: 'إدارة قواعد بيانات الأعمال', en: 'Business Database Management', credits: 3, progIdx: 1 },
      { code: 'MIS301', ar: 'نظم تخطيط موارد المؤسسات', en: 'Enterprise Resource Planning (ERP)', credits: 3, progIdx: 1 },
      { code: 'MIS302', ar: 'ذكاء الأعمال وتحليل البيانات', en: 'Business Intelligence & Analytics', credits: 3, progIdx: 1 },
      { code: 'MIS401', ar: 'إدارة مشاريع نظم المعلومات', en: 'IS Project Management', credits: 3, progIdx: 1 },
      { code: 'MIS402', ar: 'الحوكمة والأمن السيبراني للأعمال', en: 'IT Governance & Business Security', credits: 3, progIdx: 1 },
      // Program 2: Human Medicine (8)
      { code: 'MED101', ar: 'علم التشريح البشري الأساسي', en: 'Foundations of Human Anatomy', credits: 4, progIdx: 2 },
      { code: 'MED102', ar: 'علم وظائف الأعضاء (الفسيولوجيا)', en: 'Human Physiology', credits: 4, progIdx: 2 },
      { code: 'MED201', ar: 'الكيمياء الحيوية السريرية', en: 'Clinical Biochemistry', credits: 3, progIdx: 2 },
      { code: 'MED202', ar: 'علم الأنسجة والأجنة', en: 'Histology & Embryology', credits: 3, progIdx: 2 },
      { code: 'MED301', ar: 'علم الأمراض العام', en: 'General Pathology', credits: 4, progIdx: 2 },
      { code: 'MED302', ar: 'علم الأدوية السريري', en: 'Clinical Pharmacology', credits: 3, progIdx: 2 },
      { code: 'MED401', ar: 'الطب الباطني التأسيسي', en: 'Foundations of Internal Medicine', credits: 4, progIdx: 2 },
      { code: 'MED402', ar: 'طب الطوارئ والعناية الحرجة', en: 'Emergency & Critical Care Medicine', credits: 3, progIdx: 2 },
      // Program 3: Nursing (8)
      { code: 'NUR101', ar: 'أساسيات التمريض السريري', en: 'Fundamentals of Clinical Nursing', credits: 3, progIdx: 3 },
      { code: 'NUR102', ar: 'التشريح والفسيولوجيا للتمريض', en: 'Anatomy & Physiology for Nursing', credits: 3, progIdx: 3 },
      { code: 'NUR201', ar: 'تمريض صحة البالغين', en: 'Adult Health Nursing', credits: 4, progIdx: 3 },
      { code: 'NUR202', ar: 'علم الأدوية وحساب الجرعات', en: 'Pharmacology & Dosage Calculation', credits: 3, progIdx: 3 },
      { code: 'NUR301', ar: 'تمريض الأمومة والطفولة', en: 'Maternal & Pediatric Nursing', credits: 4, progIdx: 3 },
      { code: 'NUR302', ar: 'التمريض النفسي والصحة المجتمعية', en: 'Mental & Community Health Nursing', credits: 3, progIdx: 3 },
      { code: 'NUR401', ar: 'تمريض العناية المركزة والطوارئ', en: 'Critical Care & Emergency Nursing', credits: 3, progIdx: 3 },
      { code: 'NUR402', ar: 'أخلاقيات وسلامة المرضى', en: 'Patient Safety & Nursing Ethics', credits: 2, progIdx: 3 },
      // Program 4: Accounting (7)
      { code: 'ACC101', ar: 'مبادئ المحاسبة المالية 1', en: 'Principles of Financial Accounting I', credits: 3, progIdx: 4 },
      { code: 'ACC102', ar: 'مبادئ المحاسبة المالية 2', en: 'Principles of Financial Accounting II', credits: 3, progIdx: 4 },
      { code: 'ACC201', ar: 'المحاسبة الإدارية والتكاليف', en: 'Cost & Managerial Accounting', credits: 3, progIdx: 4 },
      { code: 'ACC202', ar: 'المحاسبة المتوسطة 1', en: 'Intermediate Accounting I', credits: 3, progIdx: 4 },
      { code: 'ACC301', ar: 'تدقيق ومراجعة الحسابات', en: 'Auditing & Assurance Services', credits: 3, progIdx: 4 },
      { code: 'ACC302', ar: 'المحاسبة الضريبية', en: 'Tax Accounting', credits: 3, progIdx: 4 },
      { code: 'ACC401', ar: 'تحليل القوائم المالية', en: 'Financial Statement Analysis', credits: 3, progIdx: 4 },
      // Program 5: MBA (7)
      { code: 'MBA501', ar: 'الإدارة الاستراتيجية المعاصرة', en: 'Contemporary Strategic Management', credits: 3, progIdx: 5 },
      { code: 'MBA502', ar: 'الاقتصاد الإداري وتحليل السوق', en: 'Managerial Economics', credits: 3, progIdx: 5 },
      { code: 'MBA503', ar: 'التمويل المؤسسي المتقدم', en: 'Advanced Corporate Finance', credits: 3, progIdx: 5 },
      { code: 'MBA504', ar: 'إدارة العمليات وسلاسل الإمداد', en: 'Operations & Supply Chain Management', credits: 3, progIdx: 5 },
      { code: 'MBA505', ar: 'القيادة والسلوك التنظيمي', en: 'Leadership & Organizational Behavior', credits: 3, progIdx: 5 },
      { code: 'MBA506', ar: 'استراتيجيات التسويق التنفيذي', en: 'Executive Marketing Strategy', credits: 3, progIdx: 5 },
      { code: 'MBA507', ar: 'مناهج البحث التطبيقي للأعمال', en: 'Applied Business Research Methods', credits: 3, progIdx: 5 },
      // Program 6: Digital Marketing Diploma (7)
      { code: 'MKT101', ar: 'مبادئ التسويق الحديث', en: 'Modern Marketing Principles', credits: 3, progIdx: 6 },
      { code: 'MKT102', ar: 'إدارة المحتوى وكتابة الإعلانات', en: 'Content Marketing & Copywriting', credits: 3, progIdx: 6 },
      { code: 'MKT201', ar: 'تحسين محركات البحث SEO', en: 'Search Engine Optimization (SEO)', credits: 3, progIdx: 6 },
      { code: 'MKT202', ar: 'إدارة الحملات الإعلانية الممولة', en: 'Paid Media & Performance Ads', credits: 3, progIdx: 6 },
      { code: 'MKT203', ar: 'تحليلات التسويق الرقمي', en: 'Digital Marketing Analytics', credits: 3, progIdx: 6 },
      { code: 'MKT204', ar: 'استراتيجية منصات التواصل الاجتماعي', en: 'Social Media Strategy', credits: 3, progIdx: 6 },
      { code: 'MKT205', ar: 'التجارة الإلكترونية وتجربة العميل', en: 'E-Commerce & Customer Journey', credits: 3, progIdx: 6 },
      // Program 7: Graphic Design Diploma (7)
      { code: 'DES101', ar: 'مبادئ التصميم والتكوين البصري', en: 'Visual Design & Composition Principles', credits: 3, progIdx: 7 },
      { code: 'DES102', ar: 'نظرية الألوان والطباعة العربية', en: 'Color Theory & Bilingual Typography', credits: 3, progIdx: 7 },
      { code: 'DES201', ar: 'تصميم الهوية البصرية والشعارات', en: 'Brand Identity & Logo Design', credits: 3, progIdx: 7 },
      { code: 'DES202', ar: 'تصميم واجهات المستخدم الرقمية', en: 'Digital UI Design Foundations', credits: 3, progIdx: 7 },
      { code: 'DES203', ar: 'الإخراج الصحفي والنشر الرقمي', en: 'Editorial Layout & Digital Publishing', credits: 3, progIdx: 7 },
      { code: 'DES204', ar: 'الموشن جرافيك الأساسي', en: 'Foundations of Motion Graphics', credits: 3, progIdx: 7 },
      { code: 'DES205', ar: 'بناء ملف الأعمال الاحترافي', en: 'Professional Design Portfolio Studio', credits: 3, progIdx: 7 },
    ]; // Total = 8+8+8+8+7+7+7+7 = 60 courses!

    const courseIds: number[] = [];
    const topicIds: number[] = [];
    const topicCourseMap = new Map<number, number>();
    const resourceTypes = ['summary', 'lecture', 'book', 'exercise', 'article'] as const;

    const insertCourse = db.prepare(
      "INSERT INTO courses (code, title_ar, title_en, description_ar, description_en, status) VALUES (?, ?, ?, ?, ?, 'published')"
    );
    const insertRefCourse = db.prepare(
      'INSERT INTO reference_plan_courses (reference_plan_id, course_id, year_number, term_number, credits, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const insertTopic = db.prepare(
      "INSERT INTO topics (course_id, title_ar, title_en, description_ar, description_en, sort_order, status) VALUES (?, ?, ?, ?, ?, ?, 'published')"
    );
    const insertResource = db.prepare(
      `INSERT INTO resources (title_ar, title_en, resource_type, language, category_id, external_url, content_text, author, license, source_metadata, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CC-BY-NC Demo License', 'MASAR Curated Demo Library', 'published', ?, ?)`
    );
    const insertTopicRes = db.prepare('INSERT INTO topic_resources (topic_id, resource_id, sort_order) VALUES (?, ?, ?)');

    const catMap = new Map(
      (
        db.prepare('SELECT id, slug FROM library_categories').all() as Array<{
          id: number;
          slug: string;
        }>
      ).map((c) => [c.slug, c.id])
    );
    const bookCategoryIds = [
      catMap.get('academic-books'),
      catMap.get('scientific-references'),
      catMap.get('skill-development'),
    ].filter((id): id is number => Boolean(id));

    let resourceCounter = 0;
    const allResourceIds: number[] = [];

    for (let ci = 0; ci < courseSeeds.length; ci++) {
      const c = courseSeeds[ci];
      const cr = insertCourse.run(
        c.code,
        c.ar,
        c.en,
        `مقرر ${c.ar} ضمن المنهج التجريبي المنظم في مكتبة مسار.`,
        `Structured study material for ${c.en} in the MASAR demo library.`
      );
      const courseId = Number(cr.lastInsertRowid);
      courseIds.push(courseId);

      // Link to reference plan across years/terms
      const yearNum = Math.floor((ci % 8) / 2) + 1;
      const termNum = ((ci % 8) % 2) + 1;
      insertRefCourse.run(refPlanIds[c.progIdx], courseId, yearNum, termNum, c.credits, (ci % 8) + 1);

      // 3 topics per course => 60 * 3 = 180 topics
      const topicTitles = [
        { ar: `المفاهيم التأسيسية — ${c.ar}`, en: `Core Concepts — ${c.en}` },
        { ar: `التطبيقات العملية وحالات الدراسة — ${c.ar}`, en: `Applied Practice & Case Studies — ${c.en}` },
        { ar: `المراجعة الشاملة والاستعداد للاختبار — ${c.ar}`, en: `Comprehensive Review & Exam Prep — ${c.en}` },
      ];

      for (let ti = 0; ti < 3; ti++) {
        const tr = insertTopic.run(
          courseId,
          topicTitles[ti].ar,
          topicTitles[ti].en,
          `شرح مركز وتمارين تطبيقية للوحدة ${ti + 1} في ${c.ar}.`,
          `Focused notes and practice materials for unit ${ti + 1} of ${c.en}.`,
          ti + 1
        );
        const topicId = Number(tr.lastInsertRowid);
        topicIds.push(topicId);
        topicCourseMap.set(topicId, courseId);

        // Attach 1 or 2 resources per topic to reach exact 300 resources (120 topics * 2 + 60 topics * 1 = 300!)
        const resCount = topicIds.length <= 120 ? 2 : 1;
        for (let ri = 0; ri < resCount; ri++) {
          resourceCounter++;
          const rType = resourceTypes[(resourceCounter - 1) % resourceTypes.length];
          const rLang = resourceCounter % 3 === 0 ? 'en' : resourceCounter % 2 === 0 ? 'bilingual' : 'ar';
          const catId =
            rType === 'book'
              ? bookCategoryIds[resourceCounter % Math.max(1, bookCategoryIds.length)] ?? null
              : rType === 'summary'
              ? catMap.get('study-summaries') ?? null
              : rType === 'lecture'
              ? catMap.get('lectures') ?? null
              : catMap.get('additional-resources') ?? null;
          const rr = insertResource.run(
            `${rType === 'summary' ? 'ملخص' : rType === 'lecture' ? 'محاضرة' : rType === 'book' ? 'مرجع' : rType === 'exercise' ? 'تمارين' : 'مقال'}: ${topicTitles[ti].ar}`,
            `${rType.toUpperCase()}: ${topicTitles[ti].en}`,
            rType,
            rLang,
            catId,
            null,
            `محتوى تعليمي منظم (${c.code}) — الوحدة ${ti + 1}.\n\nالنقاط الأساسية:\n1. فهم الإطار النظري لموضوع ${topicTitles[ti].ar}.\n2. ربط المفاهيم بأمثلة عملية من التخصص.\n3. حل أسئلة المراجعة الذاتية وتثبيت المصطلحات الأساسية.`,
            'MASAR Academic Editorial Team (Demo)',
            nowIso,
            nowIso
          );
          const resId = Number(rr.lastInsertRowid);
          allResourceIds.push(resId);
          insertTopicRes.run(topicId, resId, ri + 1);
        }
      }
    }

    // 3. Skill Fields & 10 Career Paths + Levels/Stages/Lessons + 30 Courses & 20 Certificates
    const fieldsDef = [
      { ar: 'البرمجة وتطوير البرمجيات', en: 'Programming & Software Dev', icon: 'code' },
      { ar: 'تطوير الويب', en: 'Web Development', icon: 'globe' },
      { ar: 'تصميم واجهات وتجربة المستخدم UI/UX', en: 'UI/UX Design', icon: 'layout' },
      { ar: 'تحليل البيانات وذكاء الأعمال', en: 'Data & Business Analytics', icon: 'bar-chart' },
      { ar: 'تحليل الأعمال وإدارة المنتجات', en: 'Business Analysis & Product', icon: 'briefcase' },
      { ar: 'قواعد البيانات والأنظمة', en: 'Databases & Systems', icon: 'database' },
      { ar: 'التسويق الرقمي والمحتوى', en: 'Digital Marketing', icon: 'megaphone' },
      { ar: 'الأمن السيبراني', en: 'Cybersecurity', icon: 'shield' },
      { ar: 'المهارات السريرية والصحية', en: 'Clinical & Healthcare Skills', icon: 'heart-pulse' },
      { ar: 'المحاسبة والمهارات المالية', en: 'Accounting & Finance Skills', icon: 'calculator' },
    ];
    const fieldIds: number[] = [];
    for (const f of fieldsDef) {
      const fr = db.prepare(
        "INSERT INTO skill_fields (title_ar, title_en, description_ar, description_en, icon, status) VALUES (?, ?, ?, ?, ?, 'published')"
      ).run(f.ar, f.en, `مسارات وفرص تطوير مهارية في مجال ${f.ar}.`, `Structured skill pathways and opportunities in ${f.en}.`, f.icon);
      fieldIds.push(Number(fr.lastInsertRowid));
    }

    const pathIds: number[] = [];
    const lessonIds: number[] = [];
    const pathsDef = [
      { fIdx: 0, ar: 'مسار أساسيات البرمجة وحل المشكلات', en: 'Programming & Problem Solving Path' },
      { fIdx: 1, ar: 'مسار تطوير الويب المتكامل (Full-Stack)', en: 'Full-Stack Web Development Path' },
      { fIdx: 2, ar: 'مسار تصميم واجهات وتجربة المستخدم', en: 'UI/UX Product Design Path' },
      { fIdx: 3, ar: 'مسار تحليل البيانات التطبيقي', en: 'Applied Data Analytics Path' },
      { fIdx: 4, ar: 'مسار محلل الأعمال والأنظمة', en: 'Business & Systems Analyst Path' },
      { fIdx: 5, ar: 'مسار هندسة وإدارة قواعد البيانات', en: 'Database Engineering Path' },
      { fIdx: 6, ar: 'مسار التسويق الرقمي ونمو المنتجات', en: 'Digital Marketing & Growth Path' },
      { fIdx: 7, ar: 'مسار أساسيات الأمن السيبراني', en: 'Cybersecurity Foundations Path' },
      { fIdx: 8, ar: 'مسار الجاهزية السريرية وسلامة المرضى', en: 'Clinical Readiness & Patient Safety Path' },
      { fIdx: 9, ar: 'مسار المحاسبة الرقمية والتحليل المالي', en: 'Digital Accounting & Financial Modeling Path' },
    ];

    for (let pi = 0; pi < pathsDef.length; pi++) {
      const p = pathsDef[pi];
      const pr = db.prepare(
        "INSERT INTO learning_paths (field_id, title_ar, title_en, description_ar, description_en, status) VALUES (?, ?, ?, ?, ?, 'published')"
      ).run(fieldIds[p.fIdx], p.ar, p.en, `رحلة تعلم منظمة من المبتدئ حتى الجاهزية العملية في ${p.ar}.`, `Step-by-step guided curriculum for ${p.en}.`);
      const pathId = Number(pr.lastInsertRowid);
      pathIds.push(pathId);

      // 2 levels x 2 stages x 2 lessons = 8 lessons per path (80 lessons total)
      for (let li = 1; li <= 2; li++) {
        const lr = db.prepare(
          'INSERT INTO path_levels (path_id, title_ar, title_en, sort_order) VALUES (?, ?, ?, ?)'
        ).run(pathId, li === 1 ? 'المستوى التأسيسي' : 'المستوى التطبيقي', li === 1 ? 'Foundation Level' : 'Applied Level', li);
        const levelId = Number(lr.lastInsertRowid);

        for (let si = 1; si <= 2; si++) {
          const sr = db.prepare(
            'INSERT INTO path_stages (level_id, title_ar, title_en, sort_order) VALUES (?, ?, ?, ?)'
          ).run(levelId, `المرحلة ${si}: بناء المهارة`, `Stage ${si}: Skill Building`, si);
          const stageId = Number(sr.lastInsertRowid);

          for (let lsi = 1; lsi <= 2; lsi++) {
            const lsr = db.prepare(
              `INSERT INTO path_lessons (stage_id, title_ar, title_en, content_ar, content_en, required, sort_order, status)
               VALUES (?, ?, ?, ?, ?, 1, ?, 'published')`
            ).run(
              stageId,
              `درس ${li}.${si}.${lsi}: مهارات ${p.ar}`,
              `Lesson ${li}.${si}.${lsi}: ${p.en}`,
              `محتوى تدريبي تطبيقي لدرس ${li}.${si}.${lsi} ضمن ${p.ar}. يتضمن خطوات عملية ومصادر مساندة وقائمة تحقق ذاتية.`,
              `Hands-on lesson ${li}.${si}.${lsi} inside ${p.en} with structured takeaways and self-check guidelines.`,
              lsi
            );
            const lessonId = Number(lsr.lastInsertRowid);
            lessonIds.push(lessonId);
            // link one resource
            const resId = allResourceIds[(lessonIds.length - 1) % allResourceIds.length];
            db.prepare('INSERT OR IGNORE INTO path_lesson_resources (lesson_id, resource_id) VALUES (?, ?)').run(lessonId, resId);
          }
        }
      }
    }

    // 30 Training Courses + 20 Professional Certificates
    const providers = ['Coursera', 'edX', 'Google Career Certificates', 'Cisco Networking Academy', 'Microsoft Learn'];
    for (let i = 1; i <= 30; i++) {
      const fIdx = (i - 1) % fieldIds.length;
      const isPaid = i % 3 === 0;
      db.prepare(
        `INSERT INTO professional_opportunities
         (field_id, path_id, type, title_ar, title_en, provider_name, description_ar, description_en, external_url, language, level, cost_type, price, currency, last_verified_at, status)
         VALUES (?, ?, 'training_course', ?, ?, ?, ?, ?, 'https://example.org/masar-demo-course', ?, ?, ?, ?, ?, ?, 'published')`
      ).run(
        fieldIds[fIdx],
        pathIds[fIdx],
        `دورة تدريبية ${i}: تطبيقات ${fieldsDef[fIdx].ar}`,
        `Training Course ${i}: Applied ${fieldsDef[fIdx].en}`,
        providers[i % providers.length],
        `دورة تدريبية خارجية مرجعية لتعزيز الجاهزية المهنية في ${fieldsDef[fIdx].ar} (سجل تجريبي).`,
        `External training course covering practical workflows in ${fieldsDef[fIdx].en} (Demo catalog entry).`,
        i % 2 === 0 ? 'en' : 'ar',
        i % 3 === 0 ? 'intermediate' : 'beginner',
        isPaid ? 'paid' : 'free',
        isPaid ? 49.0 : null,
        isPaid ? 'USD' : null,
        nowIso
      );
    }

    for (let i = 1; i <= 20; i++) {
      const fIdx = (i - 1) % fieldIds.length;
      db.prepare(
        `INSERT INTO professional_opportunities
         (field_id, path_id, type, title_ar, title_en, provider_name, description_ar, description_en, external_url, language, level, cost_type, price, currency, last_verified_at, status)
         VALUES (?, ?, 'professional_certificate', ?, ?, ?, ?, ?, 'https://example.org/masar-demo-certificate', 'en', ?, 'paid', ?, 'USD', ?, 'published')`
      ).run(
        fieldIds[fIdx],
        pathIds[fIdx],
        `شهادة مهنية ${i}: اعتماد ${fieldsDef[fIdx].en}`,
        `Professional Certificate ${i}: ${fieldsDef[fIdx].en} Credential`,
        providers[(i + 1) % providers.length],
        `شهادة مهنية دولية معترف بها في مجال ${fieldsDef[fIdx].ar}. مسار لا تصدر الشهادة ولا تبيعها مباشرة.`,
        `Recognized industry certification in ${fieldsDef[fIdx].en}. MASAR links to the official provider only.`,
        i % 2 === 0 ? 'intermediate' : 'beginner',
        i % 2 === 0 ? 150.0 : 95.0,
        nowIso
      );
    }

    // 4. 200 Question Bank items (distributed across topics 1..50 and lessons 1..20)
    const insertQ = db.prepare(
      `INSERT INTO question_bank (topic_id, lesson_id, question_type, question_text_ar, question_text_en, difficulty, explanation_ar, explanation_en, source_metadata, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'MASAR Demo Bank', 'published')`
    );
    const insertOpt = db.prepare(
      'INSERT INTO question_options (question_id, option_text_ar, option_text_en, is_correct, sort_order) VALUES (?, ?, ?, ?, ?)'
    );

    const diffLevels = ['easy', 'medium', 'hard'] as const;
    for (let qi = 1; qi <= 200; qi++) {
      const useTopic = qi <= 160;
      const targetTopicId = useTopic ? topicIds[(qi - 1) % 60] : null;
      const targetLessonId = useTopic ? null : lessonIds[(qi - 161) % 20];
      const qType = qi % 4 === 0 ? 'true_false' : 'mcq_single';
      const diff = diffLevels[qi % 3];

      const qr = insertQ.run(
        targetTopicId,
        targetLessonId,
        qType,
        `سؤال مراجعة (${qi}): ما المبدأ الأدق لتطبيق المفهوم رقم ${(qi % 12) + 1} في هذا المحور الدراسي؟`,
        `Practice Question (${qi}): Which statement best describes core concept #${(qi % 12) + 1} in this unit?`,
        diff,
        `التفسير: يعتمد الخيار الصحيح على تطبيق القاعدة الأساسية بوضوح ودقة دون خلط المفاهيم.`,
        `Explanation: The correct option applies the foundational principle accurately without conflating adjacent concepts.`
      );
      const qId = Number(qr.lastInsertRowid);

      if (qType === 'true_false') {
        const correctIsTrue = qi % 2 === 1;
        insertOpt.run(qId, 'صحيح — يتوافق مع القاعدة العلمية', 'True — aligns with the core rule', correctIsTrue ? 1 : 0, 1);
        insertOpt.run(qId, 'خطأ — يخالف المبدأ الأساسي', 'False — contradicts the principle', correctIsTrue ? 0 : 1, 2);
      } else {
        const correctIdx = (qi % 4) + 1;
        const labels = [
          { ar: 'تطبيق المبدأ المنهجي الموثق والتحقق من الشروط أولًا', en: 'Apply the documented methodology and verify preconditions first' },
          { ar: 'تجاوز التحقق والاعتماد على الافتراض السريع', en: 'Skip validation and rely on unverified assumptions' },
          { ar: 'خلط المعايير المختلفة في حساب واحد', en: 'Mix incompatible scales in a single calculation' },
          { ar: 'إهمال المراجعة الدورية حتى نهاية الفصل', en: 'Defer all review until the end of the term' },
        ];
        // Rotate so correctIdx points to the sound answer
        for (let oi = 1; oi <= 4; oi++) {
          const isCorr = oi === correctIdx;
          const lbl = isCorr ? labels[0] : labels[((oi % 3) + 1)];
          insertOpt.run(qId, lbl.ar, lbl.en, isCorr ? 1 : 0, oi);
        }
      }
    }

    // 5. 30 Guidance Items (20 general/program + 10 Medical Dictionary terms linked ONLY to Medicine & Nursing)
    const medProgIds = [programIds[2], programIds[3]]; // Medicine, Nursing
    for (let gi = 1; gi <= 20; gi++) {
      const gType = gi % 4 === 0 ? 'reference_book' : gi % 3 === 0 ? 'educational_channel' : gi % 2 === 0 ? 'career_readiness' : 'general_tip';
      db.prepare(
        `INSERT INTO guidance_items (title_ar, title_en, content_ar, content_en, guidance_type, audience_scope, external_url, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'general', NULL, 'published', ?, ?)`
      ).run(
        `إرشاد دراسي ومهني (${gi}): تنظيم وقت المراجعة وتثبيت الفهم`,
        `Student Guide (${gi}): Structuring Exam Review & Active Recall`,
        `نصيحة عملية (${gi}): قسّم جلسات المراجعة إلى وحدات مركزة لمدة 45 دقيقة مع حل أسئلة تطبيقية بعد كل وحدة. لا تستخدم هذه الإرشادات كبديل عن الخطط الرسمية لجامعتك.`,
        `Practical tip (${gi}): Break study blocks into focused 45-minute sessions followed by self-testing. Always verify official policies with your university.`,
        gType,
        nowIso,
        nowIso
      );
    }

    const medicalTerms = [
      { ar: 'تسرع القلب (Tachycardia)', en: 'Tachycardia', descAr: 'ارتفاع معدل ضربات القلب عن المعدل الطبيعي للبالغين أثناء الراحة (>100 نبضة/دقيقة). للمراجعة التعليمية فقط وليس للتشخيص.', descEn: 'Resting heart rate exceeding normal adult range (>100 bpm). Educational reference only, not medical advice.' },
      { ar: 'بطء القلب (Bradycardia)', en: 'Bradycardia', descAr: 'انخفاض معدل ضربات القلب عن 60 نبضة/دقيقة في الراحة.', descEn: 'Resting heart rate below 60 beats per minute.' },
      { ar: 'نقص الأكسجة (Hypoxia)', en: 'Hypoxia', descAr: 'انخفاض مستوى الأكسجين الواصل إلى أنسجة الجسم عن الحاجة الفسيولوجية.', descEn: 'Insufficient oxygen supply reaching body tissues.' },
      { ar: 'الوذمة (Edema)', en: 'Edema', descAr: 'تجمع غير طبيعي للسوائل في الأنسجة الخلالية يؤدي إلى تورم موضعي أو عام.', descEn: 'Abnormal accumulation of fluid in interstitial tissues causing swelling.' },
      { ar: 'عسر التنفس (Dyspnea)', en: 'Dyspnea', descAr: 'إحساس ذاتي بصعوبة أو ضيق في التنفس.', descEn: 'Subjective sensation of labored or difficult breathing.' },
      { ar: 'الإنتان (Sepsis)', en: 'Sepsis', descAr: 'استجابة جهازية خطيرة للعدوى قد تؤدي إلى خلل في وظائف الأعضاء.', descEn: 'Life-threatening systemic response to infection causing organ dysfunction.' },
      { ar: 'ارتفاع ضغط الدم (Hypertension)', en: 'Hypertension', descAr: 'ارتفاع مزمن في ضغط الدم الشرياني يتطلب تقييمًا سريريًا مختصًا.', descEn: 'Chronically elevated arterial blood pressure requiring clinical evaluation.' },
      { ar: 'التوازن الاستتبابي (Homeostasis)', en: 'Homeostasis', descAr: 'قدرة الجسم على الحفاظ على استقرار البيئة الداخلية رغم تغير الظروف الخارجية.', descEn: 'Physiological maintenance of stable internal body conditions.' },
      { ar: 'البيلة البروتينية (Proteinuria)', en: 'Proteinuria', descAr: 'وجود كميات غير طبيعية من البروتين في البول كمؤشر يستدعي الفحص.', descEn: 'Presence of abnormal protein levels in urine.' },
      { ar: 'الازرقاق (Cyanosis)', en: 'Cyanosis', descAr: 'تلون الجلد أو الأغشية المخاطية باللون الأزرق نتيجة نقص تشبع الهيموجلوبين بالأكسجين.', descEn: 'Bluish discoloration of skin or mucous membranes from deoxygenated hemoglobin.' },
    ];
    for (const mt of medicalTerms) {
      const gr = db.prepare(
        `INSERT INTO guidance_items (title_ar, title_en, content_ar, content_en, guidance_type, audience_scope, external_url, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'medical_term', 'medical_only', NULL, 'published', ?, ?)`
      ).run(mt.ar, mt.en, mt.descAr, mt.descEn, nowIso, nowIso);
      const gId = Number(gr.lastInsertRowid);
      for (const mpId of medProgIds) {
        db.prepare('INSERT INTO guidance_programs (guidance_id, program_id) VALUES (?, ?)').run(gId, mpId);
      }
    }

    // 6. Super Admin + 8 Demo Students
    const adminPassHash = hashPassword('Masar@Admin#2026!Dev');
    const adminRes = db.prepare(
      `INSERT INTO users (full_name, email, password_hash, role, status, email_verified_at, locale, timezone, session_version, terms_version, terms_accepted_at, created_at, updated_at)
       VALUES ('مشرف منصة مسار (تجريبي)', 'admin@masar.test', ?, 'super_admin', 'active', ?, 'ar', 'Asia/Gaza', 1, '1.0', ?, ?, ?)`
    ).run(adminPassHash, nowIso, nowIso, nowIso, nowIso);
    const adminId = Number(adminRes.lastInsertRowid);
    db.prepare('INSERT INTO user_preferences (user_id, updated_at) VALUES (?, ?)').run(adminId, nowIso);
    db.prepare(
      `INSERT INTO admin_mfa (user_id, secret_encrypted, enabled_at, last_used_step, recovery_codes_json)
       VALUES (?, ?, ?, NULL, ?)`
    ).run(
      adminId,
      encryptSecret(DEMO_ADMIN_TOTP_SECRET),
      nowIso,
      JSON.stringify([sha256Hex('MASAR-REC-1001'), sha256Hex('MASAR-REC-1002')])
    );

    const studentPassHash = hashPassword('Masar@Student2026!');
    const studentsDef = [
      { name: 'أحمد خالد', email: 'student1@masar.test', progIdx: 1, deg: 'bachelor', target: 130, completed: 65, gpa: 85.2, subType: 'trial_active', status: 'active' as const, onboarded: true },
      { name: 'محمد سامي', email: 'student2@masar.test', progIdx: 0, deg: 'bachelor', target: 140, completed: 90, gpa: 88.0, subType: 'paid_active', status: 'active' as const, onboarded: true },
      { name: 'سارة محمود', email: 'student3@masar.test', progIdx: 3, deg: 'bachelor', target: 140, completed: 72, gpa: 91.0, subType: 'trial_active', status: 'active' as const, onboarded: true },
      { name: 'نور إبراهيم', email: 'student4@masar.test', progIdx: 2, deg: 'bachelor', target: 240, completed: 120, gpa: 89.0, subType: 'paid_active', status: 'active' as const, onboarded: true },
      { name: 'يوسف علي', email: 'student5@masar.test', progIdx: 4, deg: 'bachelor', target: 130, completed: 45, gpa: 78.0, subType: 'trial_expired', status: 'active' as const, onboarded: true },
      { name: 'مريم حسن', email: 'student6@masar.test', progIdx: 6, deg: 'diploma', target: 66, completed: 30, gpa: 86.0, subType: 'paid_expired', status: 'active' as const, onboarded: true },
      { name: 'عمر سعيد', email: 'student7@masar.test', progIdx: 5, deg: 'master', target: 36, completed: 18, gpa: 92.0, subType: 'trial_new', status: 'active' as const, onboarded: false },
      { name: 'ليان عادل', email: 'student8@masar.test', progIdx: 7, deg: 'diploma', target: 66, completed: 24, gpa: 84.0, subType: 'trial_active', status: 'suspended' as const, onboarded: true },
    ];

    for (let si = 0; si < studentsDef.length; si++) {
      const st = studentsDef[si];
      const uRes = db.prepare(
        `INSERT INTO users (full_name, email, password_hash, role, status, email_verified_at, locale, timezone, session_version, terms_version, terms_accepted_at, created_at, updated_at)
         VALUES (?, ?, ?, 'student', ?, ?, 'ar', 'Asia/Gaza', 1, '1.0', ?, ?, ?)`
      ).run(st.name, st.email, studentPassHash, st.status, nowIso, nowIso, nowIso, nowIso);
      const userId = Number(uRes.lastInsertRowid);

      db.prepare('INSERT INTO user_preferences (user_id, interests_json, updated_at) VALUES (?, ?, ?)').run(
        userId,
        JSON.stringify(si % 2 === 0 ? ['برمجة', 'تحليل بيانات'] : ['تطوير مهارات', 'إدارة الوقت']),
        nowIso
      );

      // Subscription state derived from current clock so demo remains accurate whenever started
      let trialStart = addDaysIso(-5);
      let trialEnd = addDaysIso(16);
      let paidUntil: string | null = null;
      if (st.subType === 'trial_new') {
        trialStart = nowIso;
        trialEnd = addHoursIso(21 * 24);
      } else if (st.subType === 'paid_active') {
        trialStart = addDaysIso(-30);
        trialEnd = addDaysIso(-9);
        paidUntil = addDaysIso(25);
      } else if (st.subType === 'trial_expired') {
        trialStart = addDaysIso(-26);
        trialEnd = addDaysIso(-5);
      } else if (st.subType === 'paid_expired') {
        trialStart = addDaysIso(-60);
        trialEnd = addDaysIso(-39);
        paidUntil = addDaysIso(-4);
      }

      const subRes = db.prepare(
        `INSERT INTO subscriptions (user_id, trial_started_at, trial_ends_at, paid_until, auto_renew, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`
      ).run(userId, trialStart, trialEnd, paidUntil, nowIso, nowIso);
      const subId = Number(subRes.lastInsertRowid);

      if (st.subType === 'paid_active' || st.subType === 'paid_expired') {
        db.prepare(
          `INSERT INTO payment_transactions (subscription_id, provider, provider_transaction_id, idempotency_key, transaction_type, amount, currency, status, is_simulated, paid_at, created_at)
           VALUES (?, 'simulated_demo', ?, ?, 'charge', 6.00, 'USD', 'succeeded', 1, ?, ?)`
        ).run(subId, `SIM-TX-${userId}`, `seed-tx-${userId}`, nowIso, nowIso);
      }

      if (st.onboarded) {
        const profRes = db.prepare(
          `INSERT INTO academic_profiles (user_id, program_id, degree_id, admission_year, current_level, current_term, status, created_at, updated_at)
           VALUES (?, ?, ?, 2024, 3, 1, 'current', ?, ?)`
        ).run(userId, programIds[st.progIdx], degMap.get(st.deg)!, nowIso, nowIso);
        const profileId = Number(profRes.lastInsertRowid);

        // Progress settings: baseline + closed 2025 fall + open 2026 fall (15 registered, 12 completed) => Actual = st.completed!
        const priorTermCredits = st.completed >= 30 ? 15 : 12;
        const baseline = Math.max(0, st.completed - 12 - priorTermCredits);
        const baselineGpa = Math.max(60, Number((st.gpa - 2.1).toFixed(1)));
        const priorSemGpa = Math.max(60, Number((st.gpa - 0.8).toFixed(1)));
        const priorCumGpa = Math.max(60, Number((st.gpa - 1.1).toFixed(1)));

        db.prepare(
          `INSERT INTO academic_progress_settings (academic_profile_id, target_credits, initial_completed_credits, initial_gpa, initial_gpa_credits, grading_scale, baseline_year, baseline_term, updated_at)
           VALUES (?, ?, ?, ?, ?, 'percentage', 2025, 'spring', ?)`
        ).run(profileId, st.target, baseline, baselineGpa, Math.max(12, baseline), nowIso);

        db.prepare(
          `INSERT INTO academic_terms (academic_profile_id, academic_year, term_code, tracking_state, registered_credits, completed_credits, semester_gpa, cumulative_gpa, gpa_credits, grading_scale, created_at, updated_at)
           VALUES (?, 2025, 'fall', 'closed', ?, ?, ?, ?, ?, 'percentage', ?, ?)`
        ).run(profileId, priorTermCredits, priorTermCredits, priorSemGpa, priorCumGpa, priorTermCredits, nowIso, nowIso);

        db.prepare(
          `INSERT INTO academic_terms (academic_profile_id, academic_year, term_code, tracking_state, registered_credits, completed_credits, semester_gpa, cumulative_gpa, gpa_credits, grading_scale, created_at, updated_at)
           VALUES (?, 2026, 'fall', 'open', 15, 12, ?, ?, 12, 'percentage', ?, ?)`
        ).run(profileId, st.gpa, st.gpa, nowIso, nowIso);

        // Personal Plan cloned from reference plan
        const pPlanRes = db.prepare(
          `INSERT INTO personal_plans (academic_profile_id, reference_plan_id, title, created_at, updated_at)
           VALUES (?, ?, 'خطتي الدراسية الشخصية', ?, ?)`
        ).run(profileId, refPlanIds[st.progIdx], nowIso, nowIso);
        const pPlanId = Number(pPlanRes.lastInsertRowid);

        const pTermRes = db.prepare(
          `INSERT INTO personal_plan_terms (personal_plan_id, year_number, term_number, title, sort_order)
           VALUES (?, 3, 1, 'الفصل الحالي', 1)`
        ).run(pPlanId);
        const pTermId = Number(pTermRes.lastInsertRowid);

        const refCourses = db
          .prepare(
            `SELECT rpc.course_id, rpc.credits, c.title_ar
             FROM reference_plan_courses rpc
             JOIN courses c ON c.id = rpc.course_id
             WHERE rpc.reference_plan_id = ? LIMIT 4`
          )
          .all(refPlanIds[st.progIdx]) as Array<{ course_id: number; credits: number; title_ar: string }>;

        refCourses.forEach((rc, idx) => {
          db.prepare(
            `INSERT INTO personal_courses (personal_plan_term_id, course_id, course_name, credits, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).run(pTermId, rc.course_id, rc.title_ar, rc.credits, idx + 1, nowIso, nowIso);
        });
      }

      // Daily goals, activity, calendar events, path enrollments & notifications for active students
      if (si < 4) {
        db.prepare(
          "INSERT INTO daily_goals (user_id, goal_date, target_activities, timezone) VALUES (?, ?, 3, 'Asia/Gaza')"
        ).run(userId, dateStr(0));
        db.prepare(
          "INSERT INTO daily_goals (user_id, goal_date, target_activities, timezone) VALUES (?, ?, 3, 'Asia/Gaza')"
        ).run(userId, dateStr(-1));

        // Yesterday completed 3 activities (streak = 1)
        const yDate = dateStr(-1);
        db.prepare(
          `INSERT INTO activity_log (user_id, activity_type, source_key, activity_date, xp_awarded, timezone, created_at)
           VALUES (?, 'topic_completed', ?, ?, 10, 'Asia/Gaza', ?)`
        ).run(userId, `topic:${topicIds[si * 3]}`, yDate, nowIso);
        db.prepare(
          `INSERT INTO activity_log (user_id, activity_type, source_key, activity_date, xp_awarded, timezone, created_at)
           VALUES (?, 'lesson_completed', ?, ?, 15, 'Asia/Gaza', ?)`
        ).run(userId, `lesson:${lessonIds[si * 2]}`, yDate, nowIso);
        db.prepare(
          `INSERT INTO activity_log (user_id, activity_type, source_key, activity_date, xp_awarded, timezone, created_at)
           VALUES (?, 'task_completed', ?, ?, 10, 'Asia/Gaza', ?)`
        ).run(userId, `task:seed-${userId}`, yDate, nowIso);
        db.prepare(
          `INSERT INTO activity_log (user_id, activity_type, source_key, activity_date, xp_awarded, timezone, created_at)
           VALUES (?, 'daily_goal_bonus', ?, ?, 25, 'Asia/Gaza', ?)`
        ).run(userId, `bonus:${yDate}`, yDate, nowIso);

        // Calendar events (upcoming lecture, exam, assignment)
        const ev1 = db.prepare(
          `INSERT INTO calendar_events (user_id, title, description, event_type, start_at, end_at, local_date, timezone, priority, recurrence_rule, created_at, updated_at)
           VALUES (?, 'محاضرة أسبوعية — المادة التخصصية', 'مراجعة الوحدة الأولى', 'lecture', ?, ?, ?, 'Asia/Gaza', 'medium', 'weekly', ?, ?)`
        ).run(userId, `${dateStr(0)}T10:00:00Z`, `${dateStr(0)}T11:30:00Z`, dateStr(0), nowIso, nowIso);
        db.prepare("INSERT INTO event_reminders (event_id, offset_minutes, channel, enabled) VALUES (?, 30, 'in_app', 1)").run(Number(ev1.lastInsertRowid));

        db.prepare(
          `INSERT INTO calendar_events (user_id, title, description, event_type, start_at, end_at, local_date, timezone, priority, recurrence_rule, created_at, updated_at)
           VALUES (?, 'امتحان نصفي تجريبي', 'تغطية الوحدات 1 إلى 3', 'exam', ?, ?, ?, 'Asia/Gaza', 'high', 'none', ?, ?)`
        ).run(userId, `${dateStr(4)}T09:00:00Z`, `${dateStr(4)}T11:00:00Z`, dateStr(4), nowIso, nowIso);

        db.prepare(
          `INSERT INTO calendar_events (user_id, title, description, event_type, due_at, local_date, timezone, priority, recurrence_rule, created_at, updated_at)
           VALUES (?, 'تسليم واجب المراجعة الأسبوعي', 'حل تمارين الوحدة الثانية', 'assignment', ?, ?, 'Asia/Gaza', 'high', 'none', ?, ?)`
        ).run(userId, `${dateStr(2)}T18:00:00Z`, dateStr(2), nowIso, nowIso);

        // Path enrollment
        const enrollPathId = pathIds[si % pathIds.length];
        db.prepare('INSERT INTO path_enrollments (user_id, path_id, enrolled_at) VALUES (?, ?, ?)').run(userId, enrollPathId, nowIso);

        // Welcome notification
        db.prepare(
          `INSERT INTO notifications (user_id, notification_type, title_ar, title_en, message_ar, message_en, action_url, deduplication_key, created_at)
           VALUES (?, 'welcome', 'مرحبًا بك في مسار', 'Welcome to MASAR', 'حسابك التجريبي جاهز! ابدأ بتنظيم خطتك وجدولك اليوم.', 'Your demo workspace is ready. Organize your plan and schedule today.', '/dashboard', ?, ?)`
        ).run(userId, `welcome-${userId}`, nowIso);
      }
    }

    // Seed a sample user request & audit log for admin visibility
    db.prepare(
      `INSERT INTO user_requests (user_id, request_type, subject, description, status, created_at, updated_at)
       VALUES (2, 'missing_content', 'طلب إضافة ملخص إضافي في هندسة المتطلبات', 'يرجى توفير ملف أمثلة عملية إضافية لموضوع كتابة حالات الاستخدام.', 'open', ?, ?)`
    ).run(nowIso, nowIso);
  });
}
