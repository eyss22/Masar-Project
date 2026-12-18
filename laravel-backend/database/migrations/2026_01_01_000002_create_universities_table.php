<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('universities', function (Blueprint $table): void {
            $table->id();
            $table->string('name_ar', 200);
            $table->string('name_en', 200);
            $table->string('slug', 220)->unique();
            $table->enum('region', ['gaza', 'west_bank', 'jerusalem', 'national'])->default('west_bank');
            $table->string('city', 120)->default('');
            $table->string('governorate_ar', 120)->default('');
            $table->string('governorate_en', 120)->default('');
            $table->enum('institution_type', ['university', 'university_college', 'community_college', 'technical_college'])->default('university');
            $table->string('official_website', 500)->nullable();
            $table->string('source_note', 255)->nullable();
            $table->string('source_url', 500)->nullable();
            $table->enum('verification_status', ['verified', 'partial', 'unverified'])->default('verified');
            $table->timestamp('verified_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->enum('status', ['draft', 'published', 'archived'])->default('published');
            $table->timestamps();

            $table->index(['region', 'verification_status', 'is_active', 'status'], 'idx_universities_region_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('universities');
    }
};
