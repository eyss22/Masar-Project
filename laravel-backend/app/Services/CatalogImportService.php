<?php

namespace App\Services;

use App\Models\AcademicDegree;
use App\Models\AcademicProgram;
use App\Models\AcademicProgramSource;
use App\Models\Department;
use App\Models\Faculty;
use App\Models\Major;
use App\Models\University;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CatalogImportService
{
    public function __construct(private readonly AcademicCatalogService $catalogService)
    {
    }

    public function import(string $format, mixed $payload, ?string $defaultSourceName, ?string $defaultSourceUrl): array
    {
        $rows = $format === 'csv'
            ? $this->parseCsv((string) $payload)
            : (is_array($payload) ? $payload : (json_decode((string) $payload, true) ?: []));

        $this->catalogService->assertSafeExternalUrl($defaultSourceUrl);

        return DB::transaction(function () use ($rows, $defaultSourceName, $defaultSourceUrl): array {
            $created = 0;
            $skipped = 0;
            $errors = [];

            foreach ($rows as $idx => $raw) {
                $uniAr = trim((string) ($raw['university_ar'] ?? ''));
                $uniEn = trim((string) ($raw['university_en'] ?? ''));
                $facAr = trim((string) ($raw['faculty_ar'] ?? ''));
                $facEn = trim((string) ($raw['faculty_en'] ?? ''));
                $deptAr = trim((string) ($raw['department_ar'] ?? ''));
                $deptEn = trim((string) ($raw['department_en'] ?? ''));
                $majorAr = trim((string) ($raw['major_ar'] ?? ''));
                $majorEn = trim((string) ($raw['major_en'] ?? ''));
                $degCode = strtolower(trim((string) ($raw['degree_code'] ?? 'bachelor')));
                if (! in_array($degCode, ['diploma', 'bachelor', 'master'], true)) {
                    $degCode = 'bachelor';
                }

                if ($uniAr === '' || $uniEn === '' || $facAr === '' || $facEn === '' || $deptAr === '' || $deptEn === '' || $majorAr === '' || $majorEn === '') {
                    $errors[] = ['row' => $idx + 1, 'reason' => 'missing_required_fields'];
                    continue;
                }

                $university = University::firstOrCreate(
                    ['slug' => Str::slug($uniEn)],
                    [
                        'name_ar' => $uniAr,
                        'name_en' => $uniEn,
                        'region' => in_array($raw['region'] ?? 'gaza', ['gaza', 'west_bank', 'national'], true) ? $raw['region'] : 'gaza',
                        'city' => trim((string) ($raw['city'] ?? '')),
                        'official_website' => $raw['official_website'] ?? null,
                        'is_active' => true,
                        'status' => 'published',
                    ]
                );

                $faculty = Faculty::firstOrCreate(
                    ['university_id' => $university->id, 'slug' => Str::slug($facEn)],
                    ['name_ar' => $facAr, 'name_en' => $facEn, 'is_active' => true, 'status' => 'published']
                );

                $department = Department::firstOrCreate(
                    ['faculty_id' => $faculty->id, 'slug' => Str::slug($deptEn)],
                    ['name_ar' => $deptAr, 'name_en' => $deptEn, 'is_active' => true, 'status' => 'published']
                );

                $major = Major::firstOrCreate(
                    ['department_id' => $department->id, 'slug' => Str::slug($majorEn)],
                    ['name_ar' => $majorAr, 'name_en' => $majorEn, 'is_active' => true, 'status' => 'published']
                );

                $degree = AcademicDegree::where('code', $degCode)->firstOrFail();

                $exists = AcademicProgram::where([
                    'university_id' => $university->id,
                    'major_id' => $major->id,
                    'academic_degree_id' => $degree->id,
                ])->exists();

                if ($exists) {
                    $skipped++;
                    continue;
                }

                $program = AcademicProgram::create([
                    'university_id' => $university->id,
                    'major_id' => $major->id,
                    'academic_degree_id' => $degree->id,
                    'total_credits' => isset($raw['credits']) ? (float) $raw['credits'] : 132,
                    'study_years' => isset($raw['study_years']) ? (int) $raw['study_years'] : 4,
                    'is_active' => true,
                    'status' => 'published',
                ]);

                $srcUrl = trim((string) ($raw['source_url'] ?? $defaultSourceUrl ?? ''));
                if ($srcUrl !== '') {
                    $this->catalogService->assertSafeExternalUrl($srcUrl);
                    AcademicProgramSource::create([
                        'academic_program_id' => $program->id,
                        'source_name' => trim((string) ($raw['source_name'] ?? $defaultSourceName ?? 'Official Catalog Import')),
                        'source_url' => $srcUrl,
                        'source_type' => 'official_catalog',
                        'verification_status' => 'verified',
                        'verified_at' => now(),
                    ]);
                }

                $created++;
            }

            return [
                'processed' => count($rows),
                'created_programs' => $created,
                'skipped_duplicates' => $skipped,
                'errors' => $errors,
            ];
        });
    }

    private function parseCsv(string $csv): array
    {
        $lines = preg_split("/\r\n|\n|\r/", trim($csv)) ?: [];
        if (count($lines) < 2) {
            return [];
        }
        $headers = array_map(fn ($h) => strtolower(trim((string) $h)), str_getcsv($lines[0]));
        $rows = [];
        for ($i = 1; $i < count($lines); $i++) {
            if (trim($lines[$i]) === '') {
                continue;
            }
            $vals = str_getcsv($lines[$i]);
            $record = [];
            foreach ($headers as $k => $header) {
                if ($header !== '') {
                    $record[$header] = $vals[$k] ?? '';
                }
            }
            $rows[] = $record;
        }

        return $rows;
    }
}
