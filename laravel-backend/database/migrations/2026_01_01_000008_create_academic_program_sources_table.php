<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('academic_program_sources', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('academic_program_id')->constrained('academic_programs')->cascadeOnDelete();
            $table->string('source_name', 200);
            $table->string('source_url', 500);
            $table->string('source_type', 60)->default('official_catalog');
            $table->enum('verification_status', ['verified', 'pending_review', 'needs_update'])->default('verified');
            $table->timestamp('verified_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['academic_program_id', 'verification_status'], 'idx_prog_sources_status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('academic_program_sources');
    }
};
