<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('academic_profiles', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('university_id')->nullable()->constrained('universities')->nullOnDelete();
            $table->foreignId('faculty_id')->nullable()->constrained('faculties')->nullOnDelete();
            $table->foreignId('department_id')->nullable()->constrained('departments')->nullOnDelete();
            $table->foreignId('major_id')->nullable()->constrained('majors')->nullOnDelete();
            $table->foreignId('academic_degree_id')->nullable()->constrained('academic_degrees')->nullOnDelete();
            $table->foreignId('academic_program_id')->nullable()->constrained('academic_programs')->nullOnDelete();
            $table->string('university_custom', 200)->nullable();
            $table->string('college_custom', 200)->nullable();
            $table->string('major_custom', 200)->nullable();
            $table->unsignedSmallInteger('admission_year')->nullable();
            $table->unsignedTinyInteger('current_level')->nullable();
            $table->unsignedTinyInteger('current_term')->nullable();
            $table->enum('status', ['current', 'archived'])->default('current');
            $table->timestamps();

            $table->index(['user_id', 'status'], 'idx_ap_user_status');
        });

        Schema::create('courses', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 32)->nullable();
            $table->string('title_ar', 200);
            $table->string('title_en', 200);
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();
        });

        Schema::create('personal_plans', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('academic_profile_id')->unique()->constrained('academic_profiles')->cascadeOnDelete();
            $table->string('title', 200);
            $table->timestamps();
        });

        Schema::create('academic_terms', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('academic_profile_id')->constrained('academic_profiles')->cascadeOnDelete();
            $table->unsignedSmallInteger('academic_year');
            $table->string('term_code', 40);
            $table->enum('tracking_state', ['open', 'closed'])->default('open');
            $table->decimal('registered_credits', 6, 2)->nullable();
            $table->decimal('completed_credits', 6, 2)->nullable();
            $table->decimal('semester_gpa', 5, 2)->nullable();
            $table->decimal('cumulative_gpa', 5, 2)->nullable();
            $table->decimal('gpa_credits', 6, 2)->nullable();
            $table->enum('grading_scale', ['percentage', 'gpa4'])->default('percentage');
            $table->timestamps();

            $table->unique(['academic_profile_id', 'academic_year', 'term_code'], 'uq_ap_year_term');
        });

        Schema::create('gpa_calculations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('academic_profile_id')->nullable()->constrained('academic_profiles')->nullOnDelete();
            $table->enum('grading_scale', ['percentage', 'gpa4'])->default('percentage');
            $table->decimal('previous_gpa', 5, 2)->nullable();
            $table->decimal('previous_credits', 6, 2)->nullable();
            $table->decimal('expected_credits', 6, 2)->nullable();
            $table->decimal('semester_result', 5, 2);
            $table->decimal('cumulative_result', 5, 2);
            $table->boolean('is_estimated')->default(false);
            $table->string('label', 160)->nullable();
            $table->timestamps();
        });

        Schema::create('resources', function (Blueprint $table): void {
            $table->id();
            $table->string('title_ar', 200);
            $table->string('title_en', 200);
            $table->enum('resource_type', ['book', 'summary', 'video', 'lecture', 'exercise', 'exam', 'article', 'external_link']);
            $table->enum('language', ['ar', 'en', 'bilingual'])->default('ar');
            $table->string('external_url', 500)->nullable();
            $table->string('file_path', 255)->nullable();
            $table->foreignId('university_id')->nullable()->constrained('universities')->nullOnDelete();
            $table->foreignId('faculty_id')->nullable()->constrained('faculties')->nullOnDelete();
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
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
        Schema::dropIfExists('resources');
        Schema::dropIfExists('gpa_calculations');
        Schema::dropIfExists('academic_terms');
        Schema::dropIfExists('personal_plans');
        Schema::dropIfExists('courses');
        Schema::dropIfExists('academic_profiles');
    }
};
