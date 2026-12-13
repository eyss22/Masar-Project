<?php

namespace Tests\Feature;

use App\Models\AcademicProgram;
use App\Models\Department;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminAcademicGovernanceTest extends TestCase
{
    use RefreshDatabase;

    public function test_non_admin_is_blocked_from_v1_admin_crud(): void
    {
        $this->seed(DatabaseSeeder::class);
        $student = User::create([
            'full_name' => 'Student User',
            'email' => 'student2@masar.test',
            'password' => bcrypt('StrongPass!2026'),
            'role' => 'student',
            'status' => 'active',
        ]);
        Sanctum::actingAs($student);

        $this->postJson('/api/v1/admin/universities', [
            'name_ar' => 'جامعة تجريبية',
            'name_en' => 'Test Uni',
            'region' => 'gaza',
        ])->assertForbidden();
    }

    public function test_super_admin_can_prevent_duplicate_major_and_toggle_program(): void
    {
        $this->seed(DatabaseSeeder::class);
        $admin = User::create([
            'full_name' => 'Super Admin',
            'email' => 'admin@masar.test',
            'password' => bcrypt('StrongAdmin!2026'),
            'role' => 'super_admin',
            'status' => 'active',
        ]);
        Sanctum::actingAs($admin);

        $dept = Department::firstOrFail();
        $this->postJson('/api/v1/admin/majors', [
            'department_id' => $dept->id,
            'name_ar' => 'علوم البيانات التطبيقية',
            'name_en' => 'Applied Data Science',
        ])->assertCreated();

        // Duplicate major within the same department must be rejected
        $this->postJson('/api/v1/admin/majors', [
            'department_id' => $dept->id,
            'name_ar' => 'علوم البيانات التطبيقية',
            'name_en' => 'applied data science',
        ])->assertUnprocessable();

        $prog = AcademicProgram::firstOrFail();
        $this->patchJson("/api/v1/admin/academic-programs/{$prog->id}/toggle")
            ->assertOk()
            ->assertJson(['ok' => true, 'is_active' => false]);
    }
}
