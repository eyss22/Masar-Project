<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MasarWorkspaceParityTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_signs_in_directly_without_totp_and_ai_flags_stay_blocked(): void
    {
        $this->seed(DatabaseSeeder::class);

        $login = $this->postJson('/api/auth/login', [
            'email' => 'admin@masar.test',
            'password' => 'Masar@Admin#2026!Dev',
        ])->assertOk();

        $login->assertJsonPath('requiresMfa', false);
        $login->assertJsonPath('user.role', 'super_admin');

        $token = $login->json('token');
        $this->withToken($token)
            ->getJson('/api/admin/reports')
            ->assertOk()
            ->assertJsonStructure(['studentsCount', 'catalogStats']);

        $this->withToken($token)
            ->patchJson('/api/admin/feature-flags/ai_summary', ['enabled' => true])
            ->assertStatus(409)
            ->assertJsonPath('error', 'ai_provider_not_configured');
    }

    public function test_gpa_unknown_grade_is_marked_estimated_and_never_zero(): void
    {
        $this->seed(DatabaseSeeder::class);
        $student = User::where('email', 'student1@masar.test')->firstOrFail();
        Sanctum::actingAs($student);

        $res = $this->postJson('/api/gpa/calculate', [
            'gradingScale' => 'percentage',
            'previousGpa' => 82,
            'previousCredits' => 60,
            'courses' => [
                ['courseName' => 'SE 101', 'credits' => 3, 'grade' => 90],
                ['courseName' => 'CS 202', 'credits' => 3, 'grade' => null],
            ],
        ])->assertOk();

        $res->assertJsonPath('result.semesterResult', 90);
        $res->assertJsonPath('result.isEstimated', true);
    }

    public function test_public_v1_catalog_and_camel_case_query_normalization_work(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->getJson('/api/v1/universities?region=gaza&perPage=10')
            ->assertOk()
            ->assertJsonFragment(['name_en' => 'Islamic University of Gaza']);

        $this->getJson('/api/v1/catalog/export?format=json')
            ->assertOk()
            ->assertJsonStructure(['exported_at', 'total_programs', 'data']);
    }
}
