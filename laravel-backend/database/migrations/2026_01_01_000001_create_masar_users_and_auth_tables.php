<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table): void {
            $table->id();
            $table->string('full_name', 160);
            $table->string('email', 190)->unique();
            $table->string('password');
            $table->enum('role', ['student', 'super_admin'])->default('student');
            $table->enum('status', ['active', 'suspended'])->default('active');
            $table->timestamp('email_verified_at')->nullable();
            $table->enum('locale', ['ar', 'en'])->default('ar');
            $table->string('timezone', 64)->default('Asia/Gaza');
            $table->unsignedInteger('session_version')->default(1);
            $table->boolean('must_change_password')->default(false);
            $table->timestamp('terms_accepted_at')->nullable();
            $table->timestamps();
        });

        Schema::create('personal_access_tokens', function (Blueprint $table): void {
            $table->id();
            $table->morphs('tokenable');
            $table->string('name');
            $table->string('token', 64)->unique();
            $table->text('abilities')->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
        });

        Schema::create('user_preferences', function (Blueprint $table): void {
            $table->foreignId('user_id')->primary()->constrained('users')->cascadeOnDelete();
            $table->boolean('notify_reminders')->default(true);
            $table->boolean('notify_daily_goal')->default(true);
            $table->boolean('notify_subscription')->default(true);
            $table->json('interests_json')->nullable();
            $table->boolean('onboarding_skipped')->default(false);
            $table->timestamps();
        });

        Schema::create('subscriptions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->timestamp('trial_started_at');
            $table->timestamp('trial_ends_at');
            $table->timestamp('paid_until')->nullable();
            $table->boolean('auto_renew')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscriptions');
        Schema::dropIfExists('user_preferences');
        Schema::dropIfExists('personal_access_tokens');
        Schema::dropIfExists('users');
    }
};
