<?php

namespace App\Services;

use App\Models\AcademicProfile;
use App\Models\AcademicProgram;
use App\Models\Department;
use App\Models\Faculty;
use App\Models\Major;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AcademicProfileService
{
    public function saveForStudent(User $student, array $data): AcademicProfile
    {
        $isCustom = ! empty($data['major_custom']);
        $resolved = [
            'university_id' => $data['university_id'] ?? null,
            'faculty_id' => $data['faculty_id'] ?? null,
            'department_id' => $data['department_id'] ?? null,
            'major_id' => $data['major_id'] ?? null,
            'academic_degree_id' => $data['academic_degree_id'] ?? null,
            'academic_program_id' => $data['academic_program_id'] ?? null,
        ];

        if (! $isCustom) {
            $resolved = $this->validateHierarchy($resolved);
        }

        return DB::transaction(function () use ($student, $data, $resolved, $isCustom): AcademicProfile {
            $switchContext = (bool) ($data['switch_context'] ?? false);
            $current = AcademicProfile::where('user_id', $student->id)
                ->where('status', 'current')
                ->first();

            if ($switchContext && $current) {
                $current->update(['status' => 'archived']);
                $current = null;
            }

            $payload = [
                'user_id' => $student->id,
                'university_id' => $isCustom ? null : $resolved['university_id'],
                'faculty_id' => $isCustom ? null : $resolved['faculty_id'],
                'department_id' => $isCustom ? null : $resolved['department_id'],
                'major_id' => $isCustom ? null : $resolved['major_id'],
                'academic_degree_id' => $resolved['academic_degree_id'],
                'academic_program_id' => $isCustom ? null : $resolved['academic_program_id'],
                'university_custom' => $isCustom ? ($data['university_custom'] ?? null) : null,
                'college_custom' => $isCustom ? ($data['college_custom'] ?? null) : null,
                'major_custom' => $isCustom ? trim((string) $data['major_custom']) : null,
                'admission_year' => $data['admission_year'] ?? null,
                'current_level' => $data['current_level'] ?? null,
                'current_term' => $data['current_term'] ?? null,
                'status' => 'current',
            ];

            if ($current) {
                $current->update($payload);
                return $current->fresh(['university', 'faculty', 'department', 'major', 'academicDegree', 'academicProgram']);
            }

            return AcademicProfile::create($payload)->load(['university', 'faculty', 'department', 'major', 'academicDegree', 'academicProgram']);
        });
    }

    private function validateHierarchy(array $ids): array
    {
        if (! empty($ids['academic_program_id'])) {
            $program = AcademicProgram::with('major.department.faculty')
                ->where('is_active', true)
                ->where('status', 'published')
                ->find($ids['academic_program_id']);

            if (! $program) {
                throw ValidationException::withMessages(['academic_program_id' => ['invalid_program']]);
            }

            $actualFacultyId = $program->major->department->faculty_id;
            $actualDepartmentId = $program->major->department_id;

            if (
                (! empty($ids['university_id']) && (int) $ids['university_id'] !== (int) $program->university_id)
                || (! empty($ids['faculty_id']) && (int) $ids['faculty_id'] !== (int) $actualFacultyId)
                || (! empty($ids['department_id']) && (int) $ids['department_id'] !== (int) $actualDepartmentId)
                || (! empty($ids['major_id']) && (int) $ids['major_id'] !== (int) $program->major_id)
                || (! empty($ids['academic_degree_id']) && (int) $ids['academic_degree_id'] !== (int) $program->academic_degree_id)
            ) {
                throw ValidationException::withMessages(['academic_program_id' => ['academic_hierarchy_mismatch']]);
            }

            return [
                'university_id' => $program->university_id,
                'faculty_id' => $actualFacultyId,
                'department_id' => $actualDepartmentId,
                'major_id' => $program->major_id,
                'academic_degree_id' => $program->academic_degree_id,
                'academic_program_id' => $program->id,
            ];
        }

        if (empty($ids['university_id']) || empty($ids['faculty_id']) || empty($ids['department_id']) || empty($ids['major_id'])) {
            throw ValidationException::withMessages(['major_id' => ['program_or_custom_major_required']]);
        }

        $faculty = Faculty::find($ids['faculty_id']);
        $department = Department::find($ids['department_id']);
        $major = Major::find($ids['major_id']);

        if (
            ! $faculty || ! $department || ! $major
            || (int) $faculty->university_id !== (int) $ids['university_id']
            || (int) $department->faculty_id !== (int) $faculty->id
            || (int) $major->department_id !== (int) $department->id
        ) {
            throw ValidationException::withMessages(['major_id' => ['academic_hierarchy_mismatch']]);
        }

        $programQuery = AcademicProgram::where('university_id', $ids['university_id'])
            ->where('major_id', $major->id)
            ->where('is_active', true);

        if (! empty($ids['academic_degree_id'])) {
            $programQuery->where('academic_degree_id', $ids['academic_degree_id']);
        }

        $program = $programQuery->first();
        if (! $program) {
            throw ValidationException::withMessages(['academic_program_id' => ['academic_hierarchy_mismatch']]);
        }

        return [
            'university_id' => $program->university_id,
            'faculty_id' => $faculty->id,
            'department_id' => $department->id,
            'major_id' => $major->id,
            'academic_degree_id' => $program->academic_degree_id,
            'academic_program_id' => $program->id,
        ];
    }
}
