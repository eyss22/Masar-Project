<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('departments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('faculty_id')->constrained('faculties')->cascadeOnDelete();
            $table->string('name_ar', 200);
            $table->string('name_en', 200);
            $table->string('slug', 220);
            $table->enum('verification_status', ['verified', 'partial', 'unverified'])->default('verified');
            $table->string('source_url', 500)->nullable();
            $table->timestamp('verified_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();

            $table->unique(['faculty_id', 'slug'], 'uq_departments_fac_slug');
            $table->index(['faculty_id', 'is_active', 'status'], 'idx_departments_fac_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('departments');
    }
};
