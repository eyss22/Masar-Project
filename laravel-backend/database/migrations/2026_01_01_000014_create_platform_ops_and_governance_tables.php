<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notifications', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('notification_type', 60);
            $table->string('title_ar', 220);
            $table->string('title_en', 220);
            $table->text('message_ar');
            $table->text('message_en');
            $table->string('action_url', 500)->nullable();
            $table->string('deduplication_key', 160);
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'deduplication_key'], 'uq_notifications_dedup');
            $table->index(['user_id', 'read_at', 'created_at'], 'idx_notifications_user_read');
        });

        Schema::create('scheduled_jobs', function (Blueprint $table): void {
            $table->id();
            $table->string('job_type', 80);
            $table->json('payload_json');
            $table->string('deduplication_key', 160)->unique();
            $table->timestamp('scheduled_at');
            $table->enum('status', ['pending', 'locked', 'completed', 'failed', 'cancelled'])->default('pending');
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->timestamp('locked_until')->nullable();
            $table->text('last_error')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['status', 'scheduled_at'], 'idx_sched_jobs_status');
        });

        Schema::create('platform_settings', function (Blueprint $table): void {
            $table->string('setting_key', 100)->primary();
            $table->text('setting_value');
            $table->timestamp('updated_at')->useCurrent();
        });

        Schema::create('feature_flags', function (Blueprint $table): void {
            $table->string('feature_key', 100)->primary();
            $table->boolean('enabled')->default(false);
            $table->string('description', 255)->default('');
            $table->boolean('requires_provider')->default(false);
            $table->timestamp('updated_at')->useCurrent();
        });

        Schema::create('user_requests', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->enum('request_type', ['missing_content', 'broken_resource', 'support', 'data_export', 'account_deletion']);
            $table->string('subject', 200);
            $table->text('description');
            $table->enum('status', ['open', 'in_review', 'resolved', 'rejected'])->default('open');
            $table->text('resolution_note')->nullable();
            $table->timestamps();
        });

        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 100);
            $table->string('entity_type', 100);
            $table->string('entity_id', 64);
            $table->json('changes_json')->nullable();
            $table->timestamps();

            $table->index(['actor_user_id', 'created_at'], 'idx_audit_actor_time');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('user_requests');
        Schema::dropIfExists('feature_flags');
        Schema::dropIfExists('platform_settings');
        Schema::dropIfExists('scheduled_jobs');
        Schema::dropIfExists('notifications');
    }
};
