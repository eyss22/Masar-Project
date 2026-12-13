<?php

namespace Tests\Feature;

use App\Models\Faculty;
use App\Models\Major;
use App\Models\University;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StudentProfileHierarchyValidationTest extends TestCase
{
    use RefreshDatabase;

    public function test_student_onboarding_rejects_mismatched_faculty_and_accepts_valid_hierarchy(): void
    {
        $this->seed(DatabaseSeeder::class);
        $student = User::create([
            'full_name' => 'Gaza Student',
            'email' => 'gaza.student@masar.test',
            'password' => bcrypt('StrongPass!2026'),
            'role' => 'student',
            'status' => 'active',
        ]);
        Sanctum::actingAs($student);

        $iug = University::where('slug', 'islamic-university-of-gaza')->firstOrFail();
        $najah = University::where('slug', 'an-najah-national-university')->firstOrFail();
        $najahFaculty = Faculty::where('university_id', $najah->id)->firstOrFail();
        $iugMajor = Major::whereHas('department.faculty', fn ($q) => $q->where('university_id', $iug->id))->firstOrFail();

        // Cross-university faculty mismatch must fail validation (422)
        $this->postJson('/api/v1/student/academic-profile', [
            'university_id' => $iug->id,
            'faculty_id' => $najahFaculty->id,
            'department_id' => $iugMajor->department_id,
            'major_id' => $iugMajor->id,
        ])->assertUnprocessable();

        // Valid cascading selection succeeds
        $this->postJson('/api/v1/student/academic-profile', [
            'university_id' => $iug->id,
            'faculty_id' => $iugMajor->department->faculty_id,
            'department_id' => $iugMajor->department_id,
            'major_id' => $iugMajor->id,
        ])->assertCreated();
    }
}
