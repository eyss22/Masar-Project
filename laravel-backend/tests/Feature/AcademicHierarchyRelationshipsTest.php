<?php

namespace Tests\Feature;

use App\Models\AcademicDegree;
use App\Models\AcademicProgram;
use App\Models\Department;
use App\Models\Faculty;
use App\Models\Major;
use App\Models\University;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AcademicHierarchyRelationshipsTest extends TestCase
{
    use RefreshDatabase;

    public function test_eloquent_hierarchy_relationships_resolve_gaza_and_west_bank_catalog(): void
    {
        $this->seed(DatabaseSeeder::class);

        $iug = University::where('slug', 'islamic-university-of-gaza')->firstOrFail();
        $this->assertSame('gaza', $iug->region);
        $this->assertGreaterThanOrEqual(4, $iug->faculties()->count());

        $faculty = $iug->faculties()->firstOrFail();
        $this->assertSame($iug->id, $faculty->university->id);

        $department = $faculty->departments()->firstOrFail();
        $this->assertSame($faculty->id, $department->faculty->id);

        $major = $department->majors()->firstOrFail();
        $this->assertSame($department->id, $major->department->id);

        $program = AcademicProgram::where('university_id', $iug->id)->where('major_id', $major->id)->firstOrFail();
        $this->assertInstanceOf(AcademicDegree::class, $program->academicDegree);
        $this->assertNotEmpty($program->sources);
    }
}
