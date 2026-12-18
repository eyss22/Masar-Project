<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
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

        Schema::create('reference_plans', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('academic_program_id')->constrained('academic_programs')->restrictOnDelete();
            $table->string('version', 40);
            $table->unsignedSmallInteger('effective_year');
            $table->decimal('total_credits', 6, 2);
            $table->string('source_note', 255)->nullable();
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();

            $table->unique(['academic_program_id', 'version'], 'uq_ref_plan_prog_ver');
        });

        Schema::create('reference_plan_courses', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('reference_plan_id')->constrained('reference_plans')->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('courses')->restrictOnDelete();
            $table->unsignedTinyInteger('year_number');
            $table->unsignedTinyInteger('term_number');
            $table->decimal('credits', 5, 2);
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->timestamps();

            $table->unique(['reference_plan_id', 'course_id'], 'uq_ref_plan_course');
        });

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

        Schema::create('personal_plans', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('academic_profile_id')->unique()->constrained('academic_profiles')->cascadeOnDelete();
            $table->foreignId('reference_plan_id')->nullable()->constrained('reference_plans')->nullOnDelete();
            $table->string('title', 200);
            $table->timestamps();
        });

        Schema::create('personal_plan_terms', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('personal_plan_id')->constrained('personal_plans')->cascadeOnDelete();
            $table->unsignedSmallInteger('year_number');
            $table->unsignedTinyInteger('term_number');
            $table->string('title', 160)->nullable();
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->timestamps();

            $table->unique(['personal_plan_id', 'year_number', 'term_number'], 'uq_personal_plan_term');
        });

        Schema::create('personal_courses', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('personal_plan_term_id')->constrained('personal_plan_terms')->cascadeOnDelete();
            $table->foreignId('course_id')->nullable()->constrained('courses')->nullOnDelete();
            $table->string('course_name', 200);
            $table->decimal('credits', 5, 2)->default(3);
            $table->unsignedSmallInteger('sort_order')->default(1);
            $table->timestamps();
        });

        Schema::create('academic_progress_settings', function (Blueprint $table): void {
            $table->foreignId('academic_profile_id')->primary()->constrained('academic_profiles')->cascadeOnDelete();
            $table->decimal('target_credits', 6, 2)->nullable();
            $table->decimal('initial_completed_credits', 6, 2)->nullable();
            $table->decimal('initial_gpa', 5, 2)->nullable();
            $table->decimal('initial_gpa_credits', 6, 2)->nullable();
            $table->enum('grading_scale', ['percentage', 'gpa4'])->default('percentage');
            $table->unsignedSmallInteger('baseline_year')->nullable();
            $table->string('baseline_term', 40)->nullable();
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

        Schema::create('gpa_calculation_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('calculation_id')->constrained('gpa_calculations')->cascadeOnDelete();
            $table->string('course_name', 200);
            $table->decimal('credits', 5, 2);
            $table->decimal('grade', 5, 2)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('gpa_calculation_items');
        Schema::dropIfExists('gpa_calculations');
        Schema::dropIfExists('academic_terms');
        Schema::dropIfExists('academic_progress_settings');
        Schema::dropIfExists('personal_courses');
        Schema::dropIfExists('personal_plan_terms');
        Schema::dropIfExists('personal_plans');
        Schema::dropIfExists('academic_profiles');
        Schema::dropIfExists('reference_plan_courses');
        Schema::dropIfExists('reference_plans');
        Schema::dropIfExists('courses');
    }
};
