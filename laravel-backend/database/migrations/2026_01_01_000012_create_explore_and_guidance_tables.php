<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('skill_fields', function (Blueprint $table): void {
            $table->id();
            $table->string('title_ar', 200);
            $table->string('title_en', 200);
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->string('icon', 60)->default('compass');
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();
        });

        Schema::create('learning_paths', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('field_id')->constrained('skill_fields')->restrictOnDelete();
            $table->string('title_ar', 200);
            $table->string('title_en', 200);
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();
        });

        Schema::create('path_levels', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('path_id')->constrained('learning_paths')->cascadeOnDelete();
            $table->string('title_ar', 200);
            $table->string('title_en', 200);
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->timestamps();
        });

        Schema::create('path_stages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('level_id')->constrained('path_levels')->cascadeOnDelete();
            $table->string('title_ar', 200);
            $table->string('title_en', 200);
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->timestamps();
        });

        Schema::create('path_lessons', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('stage_id')->constrained('path_stages')->cascadeOnDelete();
            $table->string('title_ar', 200);
            $table->string('title_en', 200);
            $table->longText('content_ar')->nullable();
            $table->longText('content_en')->nullable();
            $table->boolean('required')->default(true);
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();
        });

        Schema::create('path_lesson_resources', function (Blueprint $table): void {
            $table->foreignId('lesson_id')->constrained('path_lessons')->cascadeOnDelete();
            $table->foreignId('resource_id')->constrained('resources')->cascadeOnDelete();
            $table->primary(['lesson_id', 'resource_id']);
        });

        Schema::create('path_enrollments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('path_id')->constrained('learning_paths')->cascadeOnDelete();
            $table->timestamp('enrolled_at')->useCurrent();
            $table->unique(['user_id', 'path_id'], 'uq_path_enrollment');
        });

        Schema::create('user_lesson_progress', function (Blueprint $table): void {
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('lesson_id')->constrained('path_lessons')->cascadeOnDelete();
            $table->timestamp('completed_at')->useCurrent();
            $table->primary(['user_id', 'lesson_id']);
        });

        Schema::create('professional_opportunities', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('field_id')->constrained('skill_fields')->restrictOnDelete();
            $table->foreignId('path_id')->nullable()->constrained('learning_paths')->nullOnDelete();
            $table->enum('type', ['training_course', 'professional_certificate']);
            $table->string('title_ar', 220);
            $table->string('title_en', 220);
            $table->string('provider_name', 160);
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->string('external_url', 500);
            $table->string('language', 20)->default('en');
            $table->string('level', 40)->default('beginner');
            $table->enum('cost_type', ['free', 'paid', 'unspecified'])->default('free');
            $table->decimal('price', 8, 2)->nullable();
            $table->string('currency', 12)->nullable();
            $table->timestamp('last_verified_at')->useCurrent();
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();
        });

        Schema::create('guidance_items', function (Blueprint $table): void {
            $table->id();
            $table->string('title_ar', 220);
            $table->string('title_en', 220);
            $table->text('content_ar');
            $table->text('content_en');
            $table->enum('guidance_type', ['general_tip', 'program_guide', 'reference_book', 'educational_channel', 'career_readiness', 'medical_term']);
            $table->enum('audience_scope', ['general', 'program_specific', 'medical_only'])->default('general');
            $table->string('external_url', 500)->nullable();
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();
        });

        Schema::create('guidance_programs', function (Blueprint $table): void {
            $table->foreignId('guidance_id')->constrained('guidance_items')->cascadeOnDelete();
            $table->foreignId('academic_program_id')->constrained('academic_programs')->cascadeOnDelete();
            $table->primary(['guidance_id', 'academic_program_id'], 'pk_guidance_acad_prog');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('guidance_programs');
        Schema::dropIfExists('guidance_items');
        Schema::dropIfExists('professional_opportunities');
        Schema::dropIfExists('user_lesson_progress');
        Schema::dropIfExists('path_enrollments');
        Schema::dropIfExists('path_lesson_resources');
        Schema::dropIfExists('path_lessons');
        Schema::dropIfExists('path_stages');
        Schema::dropIfExists('path_levels');
        Schema::dropIfExists('learning_paths');
        Schema::dropIfExists('skill_fields');
    }
};
