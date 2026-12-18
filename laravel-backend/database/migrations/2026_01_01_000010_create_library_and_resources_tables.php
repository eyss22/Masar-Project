<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('library_categories', function (Blueprint $table): void {
            $table->id();
            $table->string('slug', 120)->unique();
            $table->string('name_ar', 160);
            $table->string('name_en', 160);
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->boolean('is_default')->default(false);
            $table->timestamps();
        });

        Schema::create('topics', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('course_id')->constrained('courses')->cascadeOnDelete();
            $table->string('title_ar', 200);
            $table->string('title_en', 200);
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();

            $table->index(['course_id', 'status', 'sort_order'], 'idx_topics_course_sort');
        });

        Schema::create('resources', function (Blueprint $table): void {
            $table->id();
            $table->string('title_ar', 220);
            $table->string('title_en', 220);
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->enum('resource_type', ['book', 'summary', 'video', 'lecture', 'exercise', 'exam', 'article', 'external_link']);
            $table->enum('language', ['ar', 'en', 'bilingual'])->default('ar');
            $table->string('external_url', 500)->nullable();
            $table->string('file_path', 255)->nullable();
            $table->string('cover_path', 255)->nullable();
            $table->longText('content_text')->nullable();
            $table->string('author', 200)->default('');
            $table->string('license', 200)->default('Educational Demo License');
            $table->string('source_metadata', 255)->default('');
            $table->string('scope_type', 40)->default('all_students');
            $table->foreignId('university_id')->nullable()->constrained('universities')->nullOnDelete();
            $table->foreignId('faculty_id')->nullable()->constrained('faculties')->nullOnDelete();
            $table->foreignId('category_id')->nullable()->constrained('library_categories')->nullOnDelete();
            $table->unsignedTinyInteger('academic_level')->nullable();
            $table->unsignedTinyInteger('semester_number')->nullable();
            $table->unsignedInteger('view_count')->default(0);
            $table->unsignedInteger('download_count')->default(0);
            $table->string('custom_audience_label', 200)->default('');
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();

            $table->index(['status', 'resource_type', 'scope_type'], 'idx_resources_status_scope');
            $table->index(['category_id'], 'idx_resources_category');
        });

        Schema::create('topic_resources', function (Blueprint $table): void {
            $table->foreignId('topic_id')->constrained('topics')->cascadeOnDelete();
            $table->foreignId('resource_id')->constrained('resources')->cascadeOnDelete();
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->primary(['topic_id', 'resource_id']);
        });

        Schema::create('resource_target_programs', function (Blueprint $table): void {
            $table->foreignId('resource_id')->constrained('resources')->cascadeOnDelete();
            $table->foreignId('academic_program_id')->constrained('academic_programs')->cascadeOnDelete();
            $table->primary(['resource_id', 'academic_program_id'], 'pk_rtp_res_prog');
        });

        Schema::create('resource_target_faculties', function (Blueprint $table): void {
            $table->foreignId('resource_id')->constrained('resources')->cascadeOnDelete();
            $table->foreignId('faculty_id')->constrained('faculties')->cascadeOnDelete();
            $table->primary(['resource_id', 'faculty_id'], 'pk_rtf_res_fac');
        });

        Schema::create('user_favorites', function (Blueprint $table): void {
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('resource_id')->constrained('resources')->cascadeOnDelete();
            $table->timestamp('created_at')->useCurrent();
            $table->primary(['user_id', 'resource_id']);
        });

        Schema::create('user_topic_progress', function (Blueprint $table): void {
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('topic_id')->constrained('topics')->cascadeOnDelete();
            $table->timestamp('completed_at')->useCurrent();
            $table->primary(['user_id', 'topic_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_topic_progress');
        Schema::dropIfExists('user_favorites');
        Schema::dropIfExists('resource_target_faculties');
        Schema::dropIfExists('resource_target_programs');
        Schema::dropIfExists('topic_resources');
        Schema::dropIfExists('resources');
        Schema::dropIfExists('topics');
        Schema::dropIfExists('library_categories');
    }
};
