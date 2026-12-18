<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('academic_programs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('university_id')->constrained('universities')->restrictOnDelete();
            $table->foreignId('major_id')->constrained('majors')->cascadeOnDelete();
            $table->foreignId('academic_degree_id')->constrained('academic_degrees')->restrictOnDelete();
            $table->decimal('total_credits', 6, 2)->nullable();
            $table->unsignedTinyInteger('study_years')->nullable();
            $table->string('language', 16)->default('ar');
            $table->enum('verification_status', ['verified', 'partial', 'unverified'])->default('verified');
            $table->timestamp('verified_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();

            $table->unique(['university_id', 'major_id', 'academic_degree_id'], 'uq_acad_program_uni_maj_deg');
            $table->index(['university_id', 'academic_degree_id', 'is_active'], 'idx_acad_program_lookup');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('academic_programs');
    }
};
