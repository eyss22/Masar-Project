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
            $table->timestamp('password_changed_at')->nullable();
            $table->foreignId('password_reset_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('terms_version', 20)->default('1.0');
            $table->timestamp('terms_accepted_at')->nullable();
            $table->timestamps();
        });

        Schema::create('sessions', function (Blueprint $table): void {
            $table->string('id')->primary();
            $table->foreignId('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });

        Schema::create('personal_access_tokens', function (Blueprint $table): void {
            $table->id();
            $table->morphs('tokenable');
            $table->text('name');
            $table->string('token', 64)->unique();
            $table->text('abilities')->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();
        });

        Schema::create('account_tokens', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->enum('purpose', ['email_verify', 'password_reset']);
            $table->string('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('used_at')->nullable();
            $table->timestamps();
        });

        Schema::create('test_mailbox', function (Blueprint $table): void {
            $table->id();
            $table->string('recipient_email', 190)->index();
            $table->string('purpose', 60);
            $table->string('subject', 255);
            $table->text('body_text');
            $table->string('action_token', 120)->nullable();
            $table->timestamps();
        });

        Schema::create('cache', function (Blueprint $table): void {
            $table->string('key')->primary();
            $table->mediumText('value');
            $table->integer('expiration')->index();
        });

        Schema::create('cache_locks', function (Blueprint $table): void {
            $table->string('key')->primary();
            $table->string('owner');
            $table->integer('expiration')->index();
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
            $table->string('provider_subscription_id', 160)->nullable();
            $table->timestamps();
        });

        Schema::create('payment_transactions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('subscription_id')->constrained('subscriptions')->cascadeOnDelete();
            $table->string('provider', 60)->default('simulated');
            $table->string('provider_transaction_id', 160)->nullable();
            $table->string('idempotency_key', 120)->unique();
            $table->enum('transaction_type', ['charge', 'refund'])->default('charge');
            $table->foreignId('original_transaction_id')->nullable()->constrained('payment_transactions')->nullOnDelete();
            $table->decimal('amount', 8, 2);
            $table->string('currency', 10)->default('USD');
            $table->enum('status', ['pending', 'succeeded', 'failed', 'refunded'])->default('succeeded');
            $table->boolean('is_simulated')->default(true);
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_transactions');
        Schema::dropIfExists('subscriptions');
        Schema::dropIfExists('user_preferences');
        Schema::dropIfExists('cache_locks');
        Schema::dropIfExists('cache');
        Schema::dropIfExists('test_mailbox');
        Schema::dropIfExists('account_tokens');
        Schema::dropIfExists('personal_access_tokens');
        Schema::dropIfExists('sessions');
        Schema::dropIfExists('users');
    }
};
