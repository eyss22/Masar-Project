<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('academic_degrees', function (Blueprint $table): void {
            $table->id();
            $table->enum('code', ['diploma', 'bachelor', 'master'])->unique();
            $table->string('name_ar', 100);
            $table->string('name_en', 100);
            $table->unsignedTinyInteger('sort_order')->default(1);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('academic_degrees');
    }
};
