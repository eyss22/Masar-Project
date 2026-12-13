<?php

namespace App\Services;

use App\Models\AcademicProgram;
use App\Models\AcademicProgramSource;
use App\Models\Department;
use App\Models\Faculty;
use App\Models\Major;
use App\Models\University;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AcademicCatalogService
{
    public function normalizeArabicEnglish(string $value): string
    {
        $clean = mb_strtolower(trim($value), 'UTF-8');
        $clean = preg_replace('/[\x{064B}-\x{065F}\x{0670}]/u', '', $clean) ?? $clean;
        $clean = str_replace(['أ', 'إ', 'آ'], 'ا', $clean);
        $clean = str_replace(['ة', 'ى'], ['ه', 'ي'], $clean);
        $clean = preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $clean) ?? $clean;

        return trim((string) preg_replace('/\s+/u', ' ', $clean));
    }

    public function assertSafeExternalUrl(?string $url): void
    {
        if (! $url) {
            return;
        }
        $parts = parse_url($url);
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = strtolower((string) ($parts['host'] ?? ''));
        if (! in_array($scheme, ['http', 'https'], true) || $host === '') {
            throw ValidationException::withMessages(['source_url' => ['invalid_source_url']]);
        }
        if (
            in_array($host, ['localhost', '::1', '0.0.0.0'], true)
            || str_ends_with($host, '.localhost')
            || str_ends_with($host, '.local')
            || preg_match('/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/', $host)
        ) {
            throw ValidationException::withMessages(['source_url' => ['invalid_source_url']]);
        }
    }

    public function createUniversity(array $data): University
    {
        $this->assertSafeExternalUrl($data['official_website'] ?? null);

        return University::create([
            'name_ar' => trim($data['name_ar']),
            'name_en' => trim($data['name_en']),
            'slug' => Str::slug($data['name_en']) ?: 'uni-'.Str::random(6),
            'region' => $data['region'],
            'city' => trim((string) ($data['city'] ?? '')),
            'official_website' => $data['official_website'] ?? null,
            'source_note' => $data['source_note'] ?? null,
            'is_active' => $data['is_active'] ?? true,
            'status' => $data['status'] ?? 'published',
        ]);
    }

    public function createFaculty(array $data): Faculty
    {
        return Faculty::create([
            'university_id' => (int) $data['university_id'],
            'name_ar' => trim($data['name_ar']),
            'name_en' => trim($data['name_en']),
            'slug' => Str::slug($data['name_en']) ?: 'faculty-'.Str::random(6),
            'is_active' => $data['is_active'] ?? true,
            'status' => $data['status'] ?? 'published',
        ]);
    }

    public function createDepartment(array $data): Department
    {
        return Department::create([
            'faculty_id' => (int) $data['faculty_id'],
            'name_ar' => trim($data['name_ar']),
            'name_en' => trim($data['name_en']),
            'slug' => Str::slug($data['name_en']) ?: 'dept-'.Str::random(6),
            'is_active' => $data['is_active'] ?? true,
            'status' => $data['status'] ?? 'published',
        ]);
    }

    public function createMajor(array $data): Major
    {
        $departmentId = (int) $data['department_id'];
        $normAr = $this->normalizeArabicEnglish($data['name_ar']);
        $normEn = $this->normalizeArabicEnglish($data['name_en']);

        $existing = Major::where('department_id', $departmentId)->get();
        foreach ($existing as $item) {
            if (
                $this->normalizeArabicEnglish($item->name_ar) === $normAr
                || $this->normalizeArabicEnglish($item->name_en) === $normEn
            ) {
                throw ValidationException::withMessages(['name_en' => ['duplicate_major_entry']]);
            }
        }

        return Major::create([
            'department_id' => $departmentId,
            'name_ar' => trim($data['name_ar']),
            'name_en' => trim($data['name_en']),
            'slug' => Str::slug($data['name_en']) ?: 'major-'.Str::random(6),
            'is_active' => $data['is_active'] ?? true,
            'status' => $data['status'] ?? 'published',
        ]);
    }

    public function createAcademicProgram(array $data): AcademicProgram
    {
        $this->assertSafeExternalUrl($data['source_url'] ?? null);

        $major = Major::with('department.faculty')->findOrFail((int) $data['major_id']);
        if ((int) $major->department->faculty->university_id !== (int) $data['university_id']) {
            throw ValidationException::withMessages(['university_id' => ['academic_hierarchy_mismatch']]);
        }

        return DB::transaction(function () use ($data): AcademicProgram {
            $program = AcademicProgram::create([
                'university_id' => (int) $data['university_id'],
                'major_id' => (int) $data['major_id'],
                'academic_degree_id' => (int) $data['academic_degree_id'],
                'total_credits' => $data['total_credits'] ?? null,
                'study_years' => $data['study_years'] ?? null,
                'language' => $data['language'] ?? 'ar',
                'is_active' => $data['is_active'] ?? true,
                'status' => $data['status'] ?? 'published',
            ]);

            if (! empty($data['source_name']) && ! empty($data['source_url'])) {
                AcademicProgramSource::create([
                    'academic_program_id' => $program->id,
                    'source_name' => trim($data['source_name']),
                    'source_url' => trim($data['source_url']),
                    'source_type' => 'official_catalog',
                    'verification_status' => 'verified',
                    'verified_at' => now(),
                ]);
            }

            return $program->load(['university', 'major.department.faculty', 'academicDegree', 'sources']);
        });
    }
}
