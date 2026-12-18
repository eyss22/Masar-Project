<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('majors', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('department_id')->constrained('departments')->cascadeOnDelete();
            $table->string('name_ar', 200);
            $table->string('name_en', 200);
            $table->string('slug', 220);
            $table->enum('verification_status', ['verified', 'partial', 'unverified'])->default('verified');
            $table->string('source_name', 200)->nullable();
            $table->string('source_url', 500)->nullable();
            $table->timestamp('verified_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();

            $table->unique(['department_id', 'slug'], 'uq_majors_dept_slug');
            $table->index(['department_id', 'verification_status', 'is_active', 'status'], 'idx_majors_dept_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('majors');
    }
};
