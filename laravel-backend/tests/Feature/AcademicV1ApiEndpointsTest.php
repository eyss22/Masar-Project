<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Faculty;
use App\Models\University;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AcademicV1ApiEndpointsTest extends TestCase
{
    use RefreshDatabase;

    public function test_cascading_v1_endpoints_return_authentic_palestinian_hierarchy(): void
    {
        $this->seed(DatabaseSeeder::class);
        $student = User::create([
            'full_name' => 'Student Tester',
            'email' => 'student@masar.test',
            'password' => bcrypt('StrongPass!2026'),
            'role' => 'student',
            'status' => 'active',
        ]);
        Sanctum::actingAs($student);

        $this->getJson('/api/v1/universities?region=gaza')
            ->assertOk()
            ->assertJsonFragment(['name_en' => 'Islamic University of Gaza']);

        $iug = University::where('slug', 'islamic-university-of-gaza')->firstOrFail();
        $this->getJson("/api/v1/universities/{$iug->id}/faculties")
            ->assertOk()
            ->assertJsonFragment(['name_en' => 'Faculty of Information Technology']);

        $faculty = Faculty::where('university_id', $iug->id)->firstOrFail();
        $this->getJson("/api/v1/faculties/{$faculty->id}/departments")
            ->assertOk();

        $department = Department::where('faculty_id', $faculty->id)->firstOrFail();
        $this->getJson("/api/v1/departments/{$department->id}/majors")
            ->assertOk();

        $this->getJson('/api/v1/academic-degrees')
            ->assertOk()
            ->assertJsonFragment(['code' => 'bachelor']);
    }
}
