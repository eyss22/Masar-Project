<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class MasarWorkspaceSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();

        // 1. Platform Settings & Disabled Generative AI Feature Flags
        $settings = [
            ['setting_key' => 'trial_days', 'setting_value' => '21', 'updated_at' => $now],
            ['setting_key' => 'monthly_price_usd', 'setting_value' => '6.00', 'updated_at' => $now],
            ['setting_key' => 'terms_version', 'setting_value' => '1.0', 'updated_at' => $now],
            ['setting_key' => 'simulated_payment_enabled', 'setting_value' => app()->isProduction() ? 'false' : 'true', 'updated_at' => $now],
        ];
        foreach ($settings as $row) {
            DB::table('platform_settings')->updateOrInsert(['setting_key' => $row['setting_key']], $row);
        }

        $flags = [
            ['feature_key' => 'ai_summary', 'description' => 'Future Generative AI Summarization (Blocked until approved provider)', 'requires_provider' => true],
            ['feature_key' => 'ai_flashcards', 'description' => 'Future Generative AI Flashcards (Blocked until approved provider)', 'requires_provider' => true],
            ['feature_key' => 'ai_quiz_gen', 'description' => 'Future Generative AI Quiz Generator (Blocked until approved provider)', 'requires_provider' => true],
            ['feature_key' => 'ai_study_coach', 'description' => 'Future Generative AI Study Coach (Blocked until approved provider)', 'requires_provider' => true],
        ];
        foreach ($flags as $flag) {
            DB::table('feature_flags')->updateOrInsert(
                ['feature_key' => $flag['feature_key']],
                ['enabled' => false, 'description' => $flag['description'], 'requires_provider' => true, 'updated_at' => $now]
            );
        }

        // 2. Default Library Categories
        $categories = [
            ['slug' => 'academic-books', 'name_ar' => 'كتب أكاديمية', 'name_en' => 'Academic Books', 'sort_order' => 1, 'is_default' => true],
            ['slug' => 'study-summaries', 'name_ar' => 'ملخصات دراسية', 'name_en' => 'Study Summaries', 'sort_order' => 2, 'is_default' => true],
            ['slug' => 'lectures', 'name_ar' => 'محاضرات', 'name_en' => 'Lectures', 'sort_order' => 3, 'is_default' => true],
            ['slug' => 'scientific-references', 'name_ar' => 'مراجع علمية', 'name_en' => 'Scientific References', 'sort_order' => 4, 'is_default' => true],
            ['slug' => 'skill-development', 'name_ar' => 'كتب تطوير المهارات', 'name_en' => 'Skill Development Books', 'sort_order' => 5, 'is_default' => true],
            ['slug' => 'additional-resources', 'name_ar' => 'مصادر تعليمية إضافية', 'name_en' => 'Additional Learning Resources', 'sort_order' => 6, 'is_default' => true],
        ];
        foreach ($categories as $cat) {
            DB::table('library_categories')->updateOrInsert(
                ['slug' => $cat['slug']],
                array_merge($cat, ['created_at' => $now, 'updated_at' => $now])
            );
        }

        // 3. Seeded Demo Accounts (Local/Staging only — Super Admin logs in directly without TOTP)
        if (app()->isProduction() && env('ALLOW_DEMO_SEED', 'false') !== 'true') {
            return;
        }

        if (! DB::table('users')->where('email', 'admin@masar.test')->exists()) {
            $adminId = DB::table('users')->insertGetId([
                'full_name' => 'مشرف منصة مسار (تجريبي)',
                'email' => 'admin@masar.test',
                'password' => Hash::make('Masar@Admin#2026!Dev'),
                'role' => 'super_admin',
                'status' => 'active',
                'email_verified_at' => $now,
                'locale' => 'ar',
                'timezone' => 'Asia/Gaza',
                'session_version' => 1,
                'must_change_password' => false,
                'terms_version' => '1.0',
                'terms_accepted_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            DB::table('user_preferences')->insert([
                'user_id' => $adminId,
                'notify_reminders' => false,
                'notify_daily_goal' => false,
                'notify_subscription' => false,
                'interests_json' => json_encode([]),
                'onboarding_skipped' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        if (! DB::table('users')->where('email', 'student1@masar.test')->exists()) {
            $studentId = DB::table('users')->insertGetId([
                'full_name' => 'أحمد خالد (تجريبي)',
                'email' => 'student1@masar.test',
                'password' => Hash::make('Masar@Student2026!'),
                'role' => 'student',
                'status' => 'active',
                'email_verified_at' => $now,
                'locale' => 'ar',
                'timezone' => 'Asia/Gaza',
                'session_version' => 1,
                'must_change_password' => false,
                'terms_version' => '1.0',
                'terms_accepted_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            DB::table('user_preferences')->insert([
                'user_id' => $studentId,
                'notify_reminders' => true,
                'notify_daily_goal' => true,
                'notify_subscription' => true,
                'interests_json' => json_encode(['Software Engineering', 'Algorithms']),
                'onboarding_skipped' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            DB::table('subscriptions')->insert([
                'user_id' => $studentId,
                'trial_started_at' => $now,
                'trial_ends_at' => $now->copy()->addHours(504),
                'auto_renew' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }
}
