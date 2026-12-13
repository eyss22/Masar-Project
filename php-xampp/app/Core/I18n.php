<?php
declare(strict_types=1);

namespace Masar\Core;

final class I18n
{
    public static function getLocale(): string
    {
        $lang = $_SESSION['locale'] ?? $_COOKIE['masar_locale'] ?? 'ar';
        return $lang === 'en' ? 'en' : 'ar';
    }

    public static function t(string $key, string $locale = 'ar'): string
    {
        static $strings = [
            'ar' => [
                'brand' => 'مسار',
                'brandFull' => 'MASAR | مسار',
                'tagline' => 'مساحة جامعية هادئة تنظم خطتك ومعدلك ويومك الدراسي',
                'pricingSummary' => 'تجربة مجانية كاملة لمدة 21 يومًا عند إنشاء الحساب، ثم 6 دولار أمريكي شهريًا.',
                'login' => 'تسجيل الدخول',
                'register' => 'إنشاء حساب مجاني',
                'logout' => 'تسجيل الخروج',
                'navDashboard' => 'الرئيسية',
                'navDaily' => 'مساري اليومي',
                'navPlan' => 'خطتي الدراسية',
                'navProgress' => 'تقدمي الأكاديمي',
                'navGpa' => 'حاسبة المعدل',
                'navCalendar' => 'التقويم والجداول',
                'navLibrary' => 'المكتبة التعليمية',
                'navExplore' => 'اكتشف مسارك',
                'navIntelligence' => 'التحليل والمراجعة',
                'navGuidance' => 'إرشادات الطالب',
                'navNotifications' => 'الإشعارات',
                'navProfile' => 'الملف الشخصي والخصوصية',
                'navSubscription' => 'اشتراكي',
                'navAdmin' => 'لوحة إدارة مسار',
                'openMenu' => 'فتح القائمة الجانبية',
                'trialActive' => 'فترة تجربة مجانية نشطة',
                'paidActive' => 'اشتراك نشط (محاكاة اختبارية)',
                'expired' => 'انتهت صلاحية التجربة / الاشتراك',
            ],
            'en' => [
                'brand' => 'MASAR',
                'brandFull' => 'MASAR | مسار',
                'tagline' => 'A calm student workspace for your plan, GPA, and study week',
                'pricingSummary' => '21-day full free trial from account creation, then $6 USD / month.',
                'login' => 'Sign In',
                'register' => 'Start 21-Day Free Trial',
                'logout' => 'Sign Out',
                'navDashboard' => 'Dashboard',
                'navDaily' => 'Daily MASAR',
                'navPlan' => 'My Study Plan',
                'navProgress' => 'Academic Progress',
                'navGpa' => 'GPA Calculator',
                'navCalendar' => 'Calendar & Schedule',
                'navLibrary' => 'Learning Library',
                'navExplore' => 'Explore Your Path',
                'navIntelligence' => 'Analytics & Review',
                'navGuidance' => 'Student Guidance',
                'navNotifications' => 'Notifications',
                'navProfile' => 'Profile & Privacy',
                'navSubscription' => 'Subscription',
                'navAdmin' => 'MASAR Admin Console',
                'openMenu' => 'Open navigation drawer',
                'trialActive' => 'Active Free Trial',
                'paidActive' => 'Active Subscription (Simulated)',
                'expired' => 'Trial / Subscription Expired',
            ],
        ];
        return $strings[$locale][$key] ?? $strings['ar'][$key] ?? $key;
    }

    public static function translateEnum(string $group, ?string $value, string $locale = 'ar'): string
    {
        if (!$value) {
            return '—';
        }
        static $map = [
            'eventType' => [
                'lecture' => ['ar' => 'محاضرة', 'en' => 'Lecture'],
                'exam' => ['ar' => 'امتحان', 'en' => 'Exam'],
                'assignment' => ['ar' => 'واجب', 'en' => 'Assignment'],
                'review_session' => ['ar' => 'جلسة مراجعة', 'en' => 'Review Session'],
                'study_task' => ['ar' => 'مهمة دراسية', 'en' => 'Study Task'],
                'personal' => ['ar' => 'موعد شخصي', 'en' => 'Personal'],
            ],
            'priority' => [
                'low' => ['ar' => 'أولوية منخفضة', 'en' => 'Low priority'],
                'medium' => ['ar' => 'أولوية متوسطة', 'en' => 'Medium priority'],
                'high' => ['ar' => 'أولوية عالية', 'en' => 'High priority'],
            ],
            'status' => [
                'open' => ['ar' => 'قيد الانتظار', 'en' => 'Open'],
                'resolved' => ['ar' => 'تمت المعالجة', 'en' => 'Resolved'],
                'rejected' => ['ar' => 'مرفوض', 'en' => 'Rejected'],
                'active' => ['ar' => 'نشط', 'en' => 'Active'],
                'suspended' => ['ar' => 'موقوف', 'en' => 'Suspended'],
                'published' => ['ar' => 'منشور', 'en' => 'Published'],
                'archived' => ['ar' => 'مؤرشف', 'en' => 'Archived'],
                'succeeded' => ['ar' => 'مكتملة', 'en' => 'Succeeded'],
                'failed' => ['ar' => 'فشلت', 'en' => 'Failed'],
            ],
            'guidanceType' => [
                'general_tip' => ['ar' => 'نصيحة دراسية', 'en' => 'Study Tip'],
                'program_guide' => ['ar' => 'دليل التخصص', 'en' => 'Program Guide'],
                'reference_book' => ['ar' => 'كتاب مرجعي', 'en' => 'Reference Book'],
                'educational_channel' => ['ar' => 'قناة تعليمية', 'en' => 'Learning Channel'],
                'career_readiness' => ['ar' => 'جاهزية مهنية', 'en' => 'Career Readiness'],
                'medical_term' => ['ar' => 'مصطلح طبي', 'en' => 'Medical Term'],
            ],
            'resourceType' => [
                'summary' => ['ar' => 'ملخص', 'en' => 'Summary'],
                'lecture' => ['ar' => 'محاضرة', 'en' => 'Lecture'],
                'book' => ['ar' => 'كتاب مرجعي', 'en' => 'Reference Book'],
                'exercise' => ['ar' => 'تمارين', 'en' => 'Exercises'],
                'exam' => ['ar' => 'نموذج اختبار', 'en' => 'Exam Bank'],
                'article' => ['ar' => 'مقال', 'en' => 'Article'],
                'video' => ['ar' => 'فيديو', 'en' => 'Video'],
                'external_link' => ['ar' => 'رابط خارجي', 'en' => 'External Link'],
            ],
            'activityType' => [
                'topic_completed' => ['ar' => 'إكمال موضوع في المكتبة', 'en' => 'Completed Library Topic'],
                'lesson_completed' => ['ar' => 'إكمال درس مهاري', 'en' => 'Completed Skill Lesson'],
                'task_completed' => ['ar' => 'إنجاز مهمة في التقويم', 'en' => 'Completed Calendar Task'],
                'quiz_completed' => ['ar' => 'إتمام اختبار تدريبي', 'en' => 'Completed Practice Quiz'],
                'daily_goal_bonus' => ['ar' => 'تحقيق هدف اليوم', 'en' => 'Achieved Daily Goal Bonus'],
            ],
            'level' => [
                'beginner' => ['ar' => 'مبتدئ', 'en' => 'Beginner'],
                'intermediate' => ['ar' => 'متوسط', 'en' => 'Intermediate'],
                'advanced' => ['ar' => 'متقدم', 'en' => 'Advanced'],
            ],
        ];
        return $map[$group][$value][$locale] ?? $value;
    }

    public static function errorText(string $code, string $locale = 'ar'): string
    {
        static $errs = [
            'ar' => [
                'invalid_credentials' => 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
                'account_suspended' => 'هذا الحساب موقوف حاليًا.',
                'password_too_short' => 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.',
                'password_too_common' => 'كلمة المرور هذه شائعة جدًا. اختر عبارة مرور أقوى.',
                'password_mismatch' => 'كلمتا المرور غير متطابقتين.',
                'terms_acceptance_required' => 'يجب الموافقة على الشروط والأحكام أولًا.',
                'email_already_exists' => 'البريد الإلكتروني مسجل مسبقًا.',
                'invalid_email' => 'يرجى إدخال بريد إلكتروني صحيح.',
                'invalid_full_name' => 'يجب أن يكون الاسم الكامل بين حرفين و160 حرفًا.',
                'invalid_mfa_code' => 'رمز التحقق الثنائي (TOTP) غير صحيح.',
                'subscription_expired' => 'انتهت صلاحية اشتراكك. جدد الاشتراك للوصول للأدوات.',
                'ai_provider_not_configured' => 'ميزات الذكاء التوليدي معطلة لعدم تهيئة مزود AI معتمد.',
                'csrf_invalid' => 'انتهت صلاحية الجلسة الأمنية. حدّث الصفحة وحاول مجددًا.',
                'rate_limited' => 'عدد المحاولات تجاوز الحد المسموح. انتظر قليلًا.',
            ],
            'en' => [
                'invalid_credentials' => 'Invalid email or password.',
                'account_suspended' => 'This account is currently suspended.',
                'password_too_short' => 'Password must be at least 8 characters long.',
                'password_too_common' => 'This password is too common. Choose a stronger passphrase.',
                'password_mismatch' => 'Passwords do not match.',
                'terms_acceptance_required' => 'You must accept the Terms & Privacy Policy first.',
                'email_already_exists' => 'This email is already registered.',
                'invalid_email' => 'Please enter a valid email address.',
                'invalid_full_name' => 'Full name must be between 2 and 160 characters.',
                'invalid_mfa_code' => 'Invalid TOTP verification code.',
                'subscription_expired' => 'Your subscription has expired. Renew to unlock tools.',
                'ai_provider_not_configured' => 'Generative AI features remain disabled until an approved provider is configured.',
                'csrf_invalid' => 'Security token mismatch. Please refresh and retry.',
                'rate_limited' => 'Too many attempts. Please wait briefly before retrying.',
            ],
        ];
        return $errs[$locale][$code] ?? $code;
    }
}
