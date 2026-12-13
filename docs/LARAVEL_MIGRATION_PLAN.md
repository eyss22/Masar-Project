# خطة المراجعة والتحول التدريجي لـ MASAR إلى Laravel 11 + MySQL
# MASAR Phased Migration Plan & Palestinian Academic System Architecture

## 1. تشخيص المعمارية الحالية (Current System Audit)

### الوضع القائم في مستودع MASAR
1. **واجهة المستخدم (Frontend)**: مبنية بـ React 19 + TypeScript + Tailwind CSS v4 (Vite SPA)، تدعم العربية RTL والإنجليزية LTR عبر `translations.ts` ومكوّن تصفح موحّد `LayoutShell.tsx` (Hamburger Sidebar Drawer). تتواصل جميع الشاشات عبر `src/utils/api.ts` مع مسارات JSON صريحة (`credentials: 'include'`, `X-Requested-With: XMLHttpRequest`).
2. **الـ Backend التفاعلي في بيئة المعاينة**: يعمل عبر Express (`server.ts`) مع `node:sqlite` (`storage/masar.sqlite`) لضمان تشغيل المعاينة الحية والاختبارات التلقائية (`npm test`) داخل بيئة Node.js.
3. **قاعدة البيانات الإنتاجية المستهدفة**: مخطط MySQL الموحّد (`/database/MASAR_mysql.sql`) محرك `InnoDB` بترميز `utf8mb4_unicode_ci` مع مفاتيح خارجية وفهارس فريدة لمنع التكرار.
4. **الحزمة الخلفية الجديدة بـ Laravel 11**: مجلد `/laravel-backend/` المنظم وفق معمارية MVC الكاملة (Models, Migrations, Seeders, Factories, Form Requests, API Resources, Policies, Middleware, Services, Feature Tests).

---

## 2. نموذج الترحيل الآمن بدون فقدان بيانات (Zero-Downtime Phased Migration)

لا يُنصح بحذف أي نقطة نهاية قائمة دفعة واحدة؛ بل يتم التحول على **4 مراحل متدرجة**:

### المرحلة الأولى: توحيد المخطط العلائقي (Database Parity & Verification)
- تطبيق `/database/MASAR_mysql.sql` أو تشغيل `php artisan migrate --seed` داخل `/laravel-backend/` لإنشاء الجداول الـ 7 للنظام الأكاديمي الفلسطيني بالإضافة إلى جداول الحسابات ومساحة الطالب:
  1. `universities` (مع `region`: `gaza` / `west_bank` / `national`، `city`، `official_website`، `slug`، `is_active`)
  2. `faculties` (`university_id` -> `universities.id`)
  3. `departments` (`faculty_id` -> `faculties.id`)
  4. `majors` (`department_id` -> `departments.id`)
  5. `academic_degrees` (`code`: `diploma` / `bachelor` / `master`)
  6. `academic_programs` (`university_id`, `major_id`, `academic_degree_id`, `total_credits`, `study_years`, `language`, `is_active`, مع قيد فريد `(university_id, major_id, academic_degree_id)`)
  7. `academic_program_sources` (`academic_program_id`, `source_name`, `source_url`, `source_type`, `verification_status`, `verified_at`)
  8. `academic_profiles` المحدّث لربط الطالب بـ `university_id`, `faculty_id`, `department_id`, `major_id`, `academic_program_id`, `degree_id`.
- نقل بيانات SQLite (إن وُجدت حسابات قائمة) عبر سكريبت تصدير/استيراد يتحقق من مطابقة `university_id` و`faculty_id` و`department_id` و`major_id` قبل إدخال سجلات `academic_profiles`.

### المرحلة الثانية: التشغيل المتوازي لواجهة `/api/v1/` (Dual-Run & Reverse Proxy Cutover)
- واجهة MASAR الأمامية الآن تستدعي مسارات `/api/v1/` المعيارية:
  - `GET /api/v1/universities` (بحث + فلتر المنطقة `gaza|west_bank|national` + Pagination)
  - `GET /api/v1/universities/{id}`
  - `GET /api/v1/universities/{id}/faculties`
  - `GET /api/v1/faculties/{id}/departments`
  - `GET /api/v1/departments/{id}/majors`
  - `GET /api/v1/majors`
  - `GET /api/v1/academic-degrees`
  - `GET /api/v1/academic-programs`
  - مسارات المشرف المحمية بصلاحية `super_admin` (`EnsureSuperAdmin` / `AcademicCatalogPolicy`):
    - `GET /api/v1/admin/overview`
    - CRUD كامل على الجامعات، الكليات، الأقسام، التخصصات، الدرجات، والبرامج الأكاديمية
    - `PATCH /api/v1/admin/academic-programs/{id}/toggle` لتفعيل/تعطيل البرنامج فوراً
    - `GET /api/v1/admin/majors/duplicates` لاكتشاف التكرارات داخل الجامعة نفسها وعبر الجامعات (مع تطبيع الهمزات والتاء المربوطة والألف المقصورة)
    - `GET/POST/PATCH /api/v1/admin/sources` لمراجعة وتوثيق المصادر الرسمية
    - `POST /api/v1/admin/catalog/import` للاستيراد الجماعي CSV/JSON داخل Database Transaction مع تخطي المكررات وتقرير الأخطاء بالصف.
- عبر Nginx / Apache Reverse Proxy، يتم توجيه `/api/v1/*` إلى Laravel (`php-fpm` / `localhost:8000`) مع الإبقاء المؤقت على المسارات القديمة حتى اكتمال نقل الوحدات المتبقية (المكتبة، الخطة الشخصية، التقويم، الملاحظات، الاشتراكات).

### المرحلة الثالثة: نقل وحدات الطالب والأدمن المتبقية إلى Laravel Controllers
- نقل نقاط المصادقة عبر **Laravel Sanctum** (جلسات Cookie محمية بـ CSRF للأسبقية على SPA) ونقل جداول الطالب (`personal_plans`, `courses`, `academic_terms`, `gpa_calculations`, `resources`, `audit_logs`) الموجودة بالفعل في Migration #9 (`2026_01_01_000009_create_student_academic_and_workspace_tables.php`).
- الالتزام الكامل بقواعد العمل في `AGENTS.md`:
  - إبقاء المدخلات الفارغة في حساب المعدل غير معروفة (`is_estimated = true`) وليس `0`.
  - قصر القاموس الطبي على تخصصات الطب البشري والتمريض فقط.
  - منع رفع أي ملف داخل `public/` والتحقق من Magic Bytes وفصل سجلات التدقيق عن أي بيانات حساسة.

### المرحلة الرابعة: إيقاف الخادم الانتقالي (Full Laravel Cutover)
- بعد تطابق اختبارات العقد (`php artisan test` + اختبارات E2E في المتصفح)، يتم توجيه `/api/*` بالكامل إلى Laravel وبناء ملفات React الثابتة (`npm run build`) وتقديمها عبر خادم الويب.

---

## 3. تغطية الجامعات الفلسطينية المصنّفة والموثقة (Verified Palestinian Catalog)

بدأت البذرة الأولية (`server/palestinianCatalog.ts` و`PalestinianAcademicCatalogSeeder.php`) بجامعات قطاع غزة أولاً ثم الضفة الغربية والجامعة الوطنية المفتوحة، مع ربط كل برنامج بمصدر رسمي (`official_website` و`academic_program_sources`):

### جامعات قطاع غزة (Gaza Strip — الأولوية الأولى)
1. **الجامعة الإسلامية بغزة** (`iugaza.edu.ps`) — الطب البشري، العلوم الصحية، الهندسة، تكنولوجيا المعلومات، العلوم، الاقتصاد والعلوم الإدارية، الآداب، التربية، الشريعة والقانون، والدراسات المتوسطة.
2. **جامعة الأزهر - غزة** (`alazhar.edu.ps`) — الطب البشري، طب الأسنان، الصيدلة، العلوم الطبية التطبيقية، الهندسة وتكنولوجيا المعلومات، الاقتصاد والعلوم الإدارية، الحقوق، الآداب والعلوم الإنسانية، التربية، العلوم، والزراعة والبيئة.
3. **جامعة الأقصى - غزة** (`alaqsa.edu.ps`) — الحاسبات وتكنولوجيا المعلومات، العلوم الطبية، الإدارة والتمويل، الإعلام، الفنون الجميلة، التربية، والآداب والعلوم الإنسانية.
4. **الكلية الجامعية للعلوم التطبيقية - غزة (UCAS)** (`ucas.edu.ps`) — التمريض وعلوم الصحة، الهندسة والنظم الذكية، تكنولوجيا المعلومات، الإدارة والمال، التربية، وبرامج الدبلوم المهني والتقني.
5. **جامعة فلسطين - غزة** (`up.edu.ps`) — طب وجراحة الفم والأسنان، الصيدلة، هندسة البرمجيات والهندسة التطبيقية، إدارة الأعمال والمال، القانون والممارسة القضائية، والإعلام الرقمي.

### جامعات الضفة الغربية والجامعة الوطنية المفتوحة
6. **جامعة النجاح الوطنية** (`najah.edu`) — نابلس
7. **جامعة بيرزيت** (`birzeit.edu`) — بيرزيت / رام الله
8. **جامعة القدس** (`alquds.edu`) — أبو ديس / القدس
9. **جامعة الخليل** (`hebron.edu`) — الخليل
10. **جامعة بوليتكنك فلسطين** (`ppu.edu`) — الخليل
11. **الجامعة العربية الأمريكية (AAUP)** (`aaup.edu`) — جنين ورام الله
12. **جامعة فلسطين التقنية - خضوري** (`ptuk.edu.ps`) — طولكرم
13. **جامعة بيت لحم** (`bethlehem.edu`) — بيت لحم
14. **جامعة القدس المفتوحة** (`qou.edu`) — فروع قطاع غزة والضفة الغربية

---

## 4. التحقق ونطاق التنفيذ في بيئة AI Studio (Honest Verification Report)

- **ما تم تشغيله واختباره فعلياً داخل البيئة**:
  - خادم Node/Express (`/server/routes/v1.ts` + `/server/routes/academic.ts`) وقاعدة SQLite المتطابقة مع مخطط الـ 7 جداول.
  - اختبارات الوحدة والتكامل (`npm test`) والتحقق من عدم كسر منطق الدفعات/المكتبة/الصلاحيات.
  - واجهة React 19 المتصلة فعلياً بـ `/api/v1/*` (تدرّج الاختيار عند التسجيل وتعديل السياق الأكاديمي + لوحة الإدارة الأكاديمية: النظرة العامة، التفعيل/التعطيل، كشف المكررات، مراجعة المصادر، استيراد CSV/JSON) عبر متصفح Chromium حقيقي.
- **ما يتطلب التشغيل المحلي في بيئة PHP/MySQL**:
  - لعدم توفر `php` و`composer` و`mysql` داخل حاوية Node.js هذه، يجب تنفيذ الأوامر التالية محلياً قبل النشر الفعلي على Laravel:
    ```bash
    cd laravel-backend
    composer install
    php artisan migrate --seed
    php artisan test
    ```
