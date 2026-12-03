<?php
declare(strict_types=1);

namespace Masar\Core;

use PDO;

final class DemoBootstrap
{
    public const DEMO_ADMIN_TOTP_SECRET = 'JBSWY3DPEHPK3PXP';

    public static function ensureSeeded(PDO $pdo, array $config): void
    {
        if (($config['app_env'] ?? 'development') === 'production') {
            return;
        }

        $check = $pdo->prepare("SELECT id FROM users WHERE email = ? LIMIT 1");
        $check->execute(['admin@masar.test']);
        if ($check->fetch()) {
            return;
        }

        $now = Security::utcNow();
        $trialEnd = gmdate('Y-m-d H:i:s', time() + 504 * 3600);
        $expiredTrialEnd = gmdate('Y-m-d H:i:s', time() - 48 * 3600);
        $expiredTrialStart = gmdate('Y-m-d H:i:s', time() - (23 * 86400));

        $pdo->beginTransaction();
        try {
            // 1. Country & 3 Virtual Universities + Colleges + Programs
            $pdo->prepare("INSERT IGNORE INTO countries (code, name_ar, name_en, status) VALUES ('PS', 'فلسطين', 'Palestine', 'published')")->execute();
            $countryId = (int)$pdo->query("SELECT id FROM countries WHERE code = 'PS' LIMIT 1")->fetchColumn();

            $unis = [
                ['جامعة الأفق التقنية (افتراضية)', 'Horizon Tech University (Demo)'],
                ['جامعة المستقبل الطبية (افتراضية)', 'Future Medical University (Demo)'],
                ['جامعة الريادة للعلوم الإدارية (افتراضية)', 'Pioneer Business University (Demo)'],
            ];
            $uniIds = [];
            foreach ($unis as $u) {
                $st = $pdo->prepare("INSERT INTO universities (country_id, name_ar, name_en, source_note, status) VALUES (?, ?, ?, 'Synthetic Demo Catalog', 'published')");
                $st->execute([$countryId, $u[0], $u[1]]);
                $uniIds[] = (int)$pdo->lastInsertId();
            }

            $degMap = [];
            foreach ($pdo->query("SELECT id, code FROM academic_degrees")->fetchAll() as $d) {
                $degMap[$d['code']] = (int)$d['id'];
            }

            $defs = [
                [0, 'كلية تكنولوجيا المعلومات', 'Faculty of Information Technology', 'هندسة البرمجيات', 'Software Engineering', 'bachelor', 140],
                [1, 'كلية التمريض والعلوم الصحية', 'Faculty of Nursing & Health Sciences', 'التمريض', 'Nursing', 'bachelor', 140],
                [1, 'كلية الطب البشري', 'Faculty of Human Medicine', 'الطب البشري', 'Human Medicine', 'bachelor', 240],
                [2, 'كلية العلوم المالية والمحاسبية', 'Faculty of Finance & Accounting', 'المحاسبة', 'Accounting', 'bachelor', 130],
            ];
            $progIds = [];
            $refPlanIds = [];
            foreach ($defs as $def) {
                $stC = $pdo->prepare("INSERT INTO colleges (university_id, name_ar, name_en, status) VALUES (?, ?, ?, 'published')");
                $stC->execute([$uniIds[$def[0]], $def[1], $def[2]]);
                $colId = (int)$pdo->lastInsertId();

                $stP = $pdo->prepare("INSERT INTO programs (college_id, degree_id, name_ar, name_en, status) VALUES (?, ?, ?, ?, 'published')");
                $stP->execute([$colId, $degMap[$def[5]] ?? 2, $def[3], $def[4]]);
                $progId = (int)$pdo->lastInsertId();
                $progIds[] = $progId;

                $stR = $pdo->prepare(
                    "INSERT INTO reference_plans (program_id, version, effective_year, total_credits, source_note, status, created_at, updated_at)
                     VALUES (?, '2026.1', 2026, ?, 'Demo reference plan', 'published', ?, ?)"
                );
                $stR->execute([$progId, $def[6], $now, $now]);
                $refPlanIds[] = (int)$pdo->lastInsertId();
            }

            // 2. Starter Courses, Topics, Resources
            $courseSeeds = [
                ['SE101', 'مقدمة في البرمجة الشيئية', 'Introduction to Object-Oriented Programming', 3, 0],
                ['SE102', 'تراكيب البيانات والخوارزميات', 'Data Structures & Algorithms', 3, 0],
                ['SE202', 'قواعد البيانات العلائقية', 'Relational Database Systems', 3, 0],
                ['SE302', 'تطوير تطبيقات الويب', 'Web Application Engineering', 3, 0],
                ['NUR101', 'أساسيات التمريض السريري', 'Fundamentals of Clinical Nursing', 3, 1],
                ['NUR202', 'علم الأدوية وحساب الجرعات', 'Pharmacology & Dosage Calculation', 3, 1],
                ['MED101', 'علم التشريح البشري الأساسي', 'Foundations of Human Anatomy', 4, 2],
                ['ACC101', 'مبادئ المحاسبة المالية', 'Principles of Financial Accounting', 3, 3],
            ];
            $topicIds = [];
            foreach ($courseSeeds as $idx => $cs) {
                $stCourse = $pdo->prepare(
                    "INSERT INTO courses (code, title_ar, title_en, description_ar, description_en, status)
                     VALUES (?, ?, ?, ?, ?, 'published')"
                );
                $stCourse->execute([$cs[0], $cs[1], $cs[2], "محتوى مرجعي لمقرر {$cs[1]}", "Reference syllabus for {$cs[2]}"]);
                $cid = (int)$pdo->lastInsertId();

                $pdo->prepare(
                    "INSERT INTO reference_plan_courses (reference_plan_id, course_id, year_number, term_number, credits, sort_order)
                     VALUES (?, ?, ?, ?, ?, ?)"
                )->execute([$refPlanIds[$cs[4]], $cid, intdiv($idx, 2) + 1, ($idx % 2) + 1, $cs[3], $idx + 1]);

                $stTopic = $pdo->prepare(
                    "INSERT INTO topics (course_id, title_ar, title_en, description_ar, description_en, sort_order, status)
                     VALUES (?, ?, ?, ?, ?, 1, 'published')"
                );
                $stTopic->execute([
                    $cid,
                    "المفاهيم الأساسية: {$cs[1]}",
                    "Core Concepts: {$cs[2]}",
                    "شرح منظم وأمثلة تطبيقية لمقرر {$cs[1]}",
                    "Structured walkthrough and exercises for {$cs[2]}",
                ]);
                $tid = (int)$pdo->lastInsertId();
                $topicIds[] = $tid;

                $stRes = $pdo->prepare(
                    "INSERT INTO resources (title_ar, title_en, resource_type, language, content_text, author, license, source_metadata, status, created_at, updated_at)
                     VALUES (?, ?, 'summary', 'bilingual', ?, 'MASAR Curated Team', 'CC BY-NC-SA 4.0 Demo', 'MASAR Curated Seed', 'published', ?, ?)"
                );
                $stRes->execute([
                    "ملخص شامل: {$cs[1]}",
                    "Study Summary: {$cs[2]}",
                    "نقاط المراجعة الرئيسية والمفاهيم التأسيسية لمقرر {$cs[1]} ({$cs[2]}).",
                    $now,
                    $now,
                ]);
                $rid = (int)$pdo->lastInsertId();
                $pdo->prepare("INSERT INTO topic_resources (topic_id, resource_id, sort_order) VALUES (?, ?, 1)")->execute([$tid, $rid]);
            }

            // 3. Question Bank (MCQ & True/False)
            $qSt = $pdo->prepare(
                "INSERT INTO question_bank (topic_id, question_type, question_text_ar, question_text_en, difficulty, explanation_ar, explanation_en, source_metadata, status)
                 VALUES (?, 'mcq_single', ?, ?, 'medium', ?, ?, 'MASAR Demo Bank', 'published')"
            );
            $qSt->execute([
                $topicIds[0],
                'ما الغرض الرئيسي من استخدام العبارات المحضّرة (Prepared Statements) في PDO؟',
                'What is the primary security purpose of PDO Prepared Statements?',
                'تفصل العبارات المحضرة بين بنية الاستعلام وقيم الإدخال لمنع حقن SQL.',
                'Prepared statements separate SQL structure from parameters to prevent SQL injection.',
            ]);
            $qid1 = (int)$pdo->lastInsertId();
            $optSt = $pdo->prepare("INSERT INTO question_options (question_id, option_text_ar, option_text_en, is_correct, sort_order) VALUES (?, ?, ?, ?, ?)");
            $optSt->execute([$qid1, 'منع هجمات حقن SQL وضمان سلامة الإدخال', 'Preventing SQL Injection and safely binding inputs', 1, 1]);
            $optSt->execute([$qid1, 'إلغاء الحاجة إلى المفاتيح الأساسية', 'Removing primary keys from tables', 0, 2]);
            $optSt->execute([$qid1, 'تعطيل التشفير في المتصفح', 'Disabling TLS encryption', 0, 3]);

            $qSt->execute([
                $topicIds[2],
                'في حاسبة المعدل الأكاديمي في مسار، كيف تُعامل الدرجة الفارغة لمقرر حالي؟',
                'In MASAR GPA calculator, how is a blank grade treated?',
                'الدرجة الفارغة تُعتبر غير معروفة وتُعلم النتيجة كتقديرية دون تحويلها إلى صفر.',
                'Blank grades stay unknown and flag the calculation as estimated rather than coercing to zero.',
            ]);
            $qid2 = (int)$pdo->lastInsertId();
            $optSt->execute([$qid2, 'تُترك غير معروفة وتُعلم النتيجة كتقديرية', 'Kept unknown and flagged as estimated', 1, 1]);
            $optSt->execute([$qid2, 'تُحسب تلقائيًا كدرجة صفر', 'Automatically coerced to zero', 0, 2]);

            // 4. Explore Skill Fields, Paths, Opportunities & Guidance + Medical Dictionary
            $pdo->prepare("INSERT INTO skill_fields (title_ar, title_en, description_ar, description_en, status) VALUES (?, ?, ?, ?, 'published')")
                ->execute(['تطوير البرمجيات والبيانات', 'Software & Data Analytics', 'مهارات هندسة الويب وتحليل البيانات.', 'Web engineering and data analytics skills.']);
            $fieldId = (int)$pdo->lastInsertId();

            $pdo->prepare("INSERT INTO learning_paths (field_id, title_ar, title_en, description_ar, description_en, status) VALUES (?, ?, ?, ?, ?, 'published')")
                ->execute([$fieldId, 'مسار تحليل البيانات والويب', 'Data Analytics & Web Foundations Path', 'مسار مهاري عملي خطوة بخطوة.', 'Structured step-by-step skill path.']);
            $pathId = (int)$pdo->lastInsertId();

            $pdo->prepare("INSERT INTO path_levels (path_id, title_ar, title_en, sort_order) VALUES (?, 'المستوى التأسيسي', 'Foundation Level', 1)")->execute([$pathId]);
            $lvlId = (int)$pdo->lastInsertId();
            $pdo->prepare("INSERT INTO path_stages (level_id, title_ar, title_en, sort_order) VALUES (?, 'المرحلة الأولى: النمذجة وSQL', 'Stage 1: Modeling & SQL', 1)")->execute([$lvlId]);
            $stgId = (int)$pdo->lastInsertId();
            $pdo->prepare(
                "INSERT INTO path_lessons (stage_id, title_ar, title_en, content_ar, content_en, required, sort_order, status)
                 VALUES (?, 'تصميم المخطط العلائقي والتطبيع', 'Relational Schema & Normalization', 'تعلم تفادي التكرار وضبط المفاتيح الأجنبية.', 'Eliminate redundancy and enforce foreign key integrity.', 1, 1, 'published')"
            )->execute([$stgId]);

            $pdo->prepare(
                "INSERT INTO professional_opportunities (field_id, path_id, type, title_ar, title_en, provider_name, description_ar, description_en, external_url, language, level, cost_type, last_verified_at, status)
                 VALUES (?, ?, 'training_course', 'تحليل البيانات التأسيسي من Google', 'Google Data Analytics Foundations', 'Coursera / Google', 'دورة رسمية متاحة عبر المنصة الخارجية.', 'Official external course on Coursera.', 'https://www.coursera.org', 'en', 'beginner', 'free', ?, 'published')"
            )->execute([$fieldId, $pathId, $now]);
            $pdo->prepare(
                "INSERT INTO professional_opportunities (field_id, path_id, type, title_ar, title_en, provider_name, description_ar, description_en, external_url, language, level, cost_type, price, currency, last_verified_at, status)
                 VALUES (?, ?, 'professional_certificate', 'شهادة AWS Certified Cloud Practitioner', 'AWS Certified Cloud Practitioner', 'Amazon Web Services', 'شهادة سحابية مهنية من الجهة الرسمية.', 'Official AWS foundational cloud certification.', 'https://aws.amazon.com/certification/', 'en', 'beginner', 'paid', 100.00, 'USD', ?, 'published')"
            )->execute([$fieldId, $pathId, $now]);

            // Guidance + Medical Dictionary
            $pdo->prepare(
                "INSERT INTO guidance_items (title_ar, title_en, content_ar, content_en, guidance_type, audience_scope, status, created_at, updated_at)
                 VALUES ('تنظيم الأسبوع الدراسي بقاعدة 50/10', '50/10 Focused Study Blocks', 'ادرس 50 دقيقة بتركيز ثم خذ استراحة هادئة لـ 10 دقائق دون تشتيت.', 'Study 50 minutes with focus followed by a calm 10-minute reset.', 'general_tip', 'general', 'published', ?, ?)"
            )->execute([$now, $now]);
            $pdo->prepare(
                "INSERT INTO guidance_items (title_ar, title_en, content_ar, content_en, guidance_type, audience_scope, status, created_at, updated_at)
                 VALUES ('Tachycardia — تسرّع القلب', 'Tachycardia', 'ارتفاع معدل ضربات القلب عن 100 نبضة في الدقيقة أثناء الراحة (مصطلح للمراجعة الأكاديمية لطلبة الطب والتمريض فقط).', 'Resting heart rate above 100 bpm (academic reference for Medicine & Nursing students only).', 'medical_term', 'medical_only', 'published', ?, ?)"
            )->execute([$now, $now]);

            // 5. Synthetic Demo Accounts (hashed with native PHP password_hash)
            $studentPassHash = Security::hashPassword('Masar@Student2026!');
            $adminPassHash = Security::hashPassword('Masar@Admin#2026!Dev');

            $uSt = $pdo->prepare(
                "INSERT INTO users (full_name, email, password_hash, role, status, email_verified_at, locale, timezone, terms_version, terms_accepted_at, created_at, updated_at)
                 VALUES (?, ?, ?, ?, 'active', ?, 'ar', 'Asia/Gaza', '1.0', ?, ?, ?)"
            );
            // Student 1 (Active Trial, Software Engineering)
            $uSt->execute(['أحمد خالد (Demo)', 'student1@masar.test', $studentPassHash, 'student', $now, $now, $now, $now]);
            $s1Id = (int)$pdo->lastInsertId();
            $pdo->prepare("INSERT INTO user_preferences (user_id, interests_json, updated_at) VALUES (?, '[\"Software\",\"Data Analytics\"]', ?)")->execute([$s1Id, $now]);
            $pdo->prepare("INSERT INTO subscriptions (user_id, trial_started_at, trial_ends_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")->execute([$s1Id, $now, $trialEnd, $now, $now]);
            $pdo->prepare("INSERT INTO academic_profiles (user_id, program_id, degree_id, admission_year, current_level, current_term, status, created_at, updated_at) VALUES (?, ?, ?, 2024, 2, 2, 'current', ?, ?)")->execute([$s1Id, $progIds[0], $degMap['bachelor'] ?? 2, $now, $now]);
            $s1ProfId = (int)$pdo->lastInsertId();
            $pdo->prepare("INSERT INTO academic_progress_settings (academic_profile_id, target_credits, initial_completed_credits, initial_gpa, initial_gpa_credits, grading_scale, updated_at) VALUES (?, 140, 30, 86.5, 30, 'percentage', ?)")->execute([$s1ProfId, $now]);
            $pdo->prepare("INSERT INTO personal_plans (academic_profile_id, reference_plan_id, title, created_at, updated_at) VALUES (?, ?, 'خطتي لهندسة البرمجيات', ?, ?)")->execute([$s1ProfId, $refPlanIds[0], $now, $now]);
            $s1PlanId = (int)$pdo->lastInsertId();
            $pdo->prepare("INSERT INTO personal_plan_terms (personal_plan_id, year_number, term_number, title, sort_order) VALUES (?, 2, 2, 'السنة 2 - الفصل 2', 1)")->execute([$s1PlanId]);
            $s1TermId = (int)$pdo->lastInsertId();
            $pdo->prepare("INSERT INTO personal_courses (personal_plan_term_id, course_name, credits, sort_order, created_at, updated_at) VALUES (?, 'قواعد البيانات العلائقية', 3, 1, ?, ?)")->execute([$s1TermId, $now, $now]);
            $pdo->prepare("INSERT INTO personal_courses (personal_plan_term_id, course_name, credits, sort_order, created_at, updated_at) VALUES (?, 'تطوير تطبيقات الويب', 3, 2, ?, ?)")->execute([$s1TermId, $now, $now]);

            // Student 2 (Expired Trial)
            $uSt->execute(['سارة محمود (Demo Expired)', 'student2@masar.test', $studentPassHash, 'student', $now, $now, $now, $now]);
            $s2Id = (int)$pdo->lastInsertId();
            $pdo->prepare("INSERT INTO user_preferences (user_id, interests_json, updated_at) VALUES (?, '[]', ?)")->execute([$s2Id, $now]);
            $pdo->prepare("INSERT INTO subscriptions (user_id, trial_started_at, trial_ends_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")->execute([$s2Id, $expiredTrialStart, $expiredTrialEnd, $now, $now]);
            $pdo->prepare("INSERT INTO academic_profiles (user_id, program_id, degree_id, admission_year, current_level, current_term, status, created_at, updated_at) VALUES (?, ?, ?, 2024, 2, 1, 'current', ?, ?)")->execute([$s2Id, $progIds[3], $degMap['bachelor'] ?? 2, $now, $now]);

            // Student 3 (Nursing - Medical Dictionary Eligible)
            $uSt->execute(['ليلى حسن (Nursing Demo)', 'student3@masar.test', $studentPassHash, 'student', $now, $now, $now, $now]);
            $s3Id = (int)$pdo->lastInsertId();
            $pdo->prepare("INSERT INTO user_preferences (user_id, interests_json, updated_at) VALUES (?, '[\"Nursing\",\"Clinical Care\"]', ?)")->execute([$s3Id, $now]);
            $pdo->prepare("INSERT INTO subscriptions (user_id, trial_started_at, trial_ends_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")->execute([$s3Id, $now, $trialEnd, $now, $now]);
            $pdo->prepare("INSERT INTO academic_profiles (user_id, program_id, degree_id, admission_year, current_level, current_term, status, created_at, updated_at) VALUES (?, ?, ?, 2025, 1, 2, 'current', ?, ?)")->execute([$s3Id, $progIds[1], $degMap['bachelor'] ?? 2, $now, $now]);

            // Super Admin + Encrypted TOTP MFA
            $uSt->execute(['مشرف منصة مسار (Demo)', 'admin@masar.test', $adminPassHash, 'super_admin', $now, $now, $now, $now]);
            $adminId = (int)$pdo->lastInsertId();
            $encSecret = Security::encryptSecret(self::DEMO_ADMIN_TOTP_SECRET, $config['security']['app_key']);
            $pdo->prepare("INSERT INTO admin_mfa (user_id, secret_encrypted, enabled_at, recovery_codes_json) VALUES (?, ?, ?, '[]')")->execute([$adminId, $encSecret, $now]);

            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }
}
