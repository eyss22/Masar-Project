<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('calendar_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('personal_course_id')->nullable()->constrained('personal_courses')->nullOnDelete();
            $table->string('title', 200);
            $table->text('description')->nullable();
            $table->enum('event_type', ['lecture', 'exam', 'assignment', 'review_session', 'study_task', 'personal']);
            $table->timestamp('start_at')->nullable();
            $table->timestamp('end_at')->nullable();
            $table->timestamp('due_at')->nullable();
            $table->boolean('all_day')->default(false);
            $table->date('local_date')->nullable();
            $table->string('timezone', 64)->default('Asia/Gaza');
            $table->enum('priority', ['low', 'medium', 'high'])->default('medium');
            $table->enum('recurrence_rule', ['none', 'daily', 'weekly', 'monthly'])->default('none');
            $table->string('dedup_key', 120)->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'start_at', 'due_at'], 'idx_calendar_user_times');
        });

        Schema::create('event_reminders', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('event_id')->constrained('calendar_events')->cascadeOnDelete();
            $table->integer('offset_minutes');
            $table->enum('channel', ['in_app', 'email'])->default('in_app');
            $table->boolean('enabled')->default(true);
            $table->timestamps();

            $table->unique(['event_id', 'offset_minutes', 'channel'], 'uq_event_reminder');
        });

        Schema::create('daily_goals', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->date('goal_date');
            $table->unsignedSmallInteger('target_activities')->default(3);
            $table->string('timezone', 64)->default('Asia/Gaza');
            $table->timestamps();

            $table->unique(['user_id', 'goal_date'], 'uq_daily_goal_user_date');
        });

        Schema::create('activity_log', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->enum('activity_type', ['topic_completed', 'lesson_completed', 'task_completed', 'quiz_completed', 'daily_goal_bonus']);
            $table->string('source_key', 160);
            $table->date('activity_date');
            $table->unsignedSmallInteger('xp_awarded');
            $table->string('timezone', 64)->default('Asia/Gaza');
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['user_id', 'activity_type', 'source_key'], 'uq_activity_idempotency');
            $table->index(['user_id', 'activity_date'], 'idx_activity_user_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_log');
        Schema::dropIfExists('daily_goals');
        Schema::dropIfExists('event_reminders');
        Schema::dropIfExists('calendar_events');
    }
};
