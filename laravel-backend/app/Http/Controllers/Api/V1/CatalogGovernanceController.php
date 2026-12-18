<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicProgram;
use App\Models\AcademicProgramSource;
use App\Models\Department;
use App\Models\Faculty;
use App\Models\Major;
use App\Models\University;
use App\Services\MasarDomainService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class CatalogGovernanceController extends Controller
{
    public function __construct(private readonly MasarDomainService $domainService)
    {
    }

    public function discovery(): JsonResponse
    {
        return response()->json([
            'name' => 'MASAR Palestinian Higher Education Catalog API',
            'version' => '1.0.0',
            'runtime' => 'Laravel 13 + MySQL 8',
            'endpoints' => [
                'universities' => '/api/v1/universities',
                'faculties' => '/api/v1/universities/{id}/faculties',
                'facultyMajors' => '/api/v1/faculties/{id}/majors',
                'departments' => '/api/v1/faculties/{id}/departments',
                'majors' => '/api/v1/departments/{id}/majors',
                'degrees' => '/api/v1/academic-degrees',
                'programs' => '/api/v1/academic-programs',
                'export' => '/api/v1/catalog/export?format=json',
            ],
        ]);
    }

    public function exportCatalog(Request $request): Response|JsonResponse
    {
        $format = strtolower((string) $request->query('format', 'json'));
        $rows = DB::table('academic_programs as ap')
            ->join('universities as u', 'u.id', '=', 'ap.university_id')
            ->join('majors as m', 'm.id', '=', 'ap.major_id')
            ->join('departments as d', 'd.id', '=', 'm.department_id')
            ->join('faculties as f', 'f.id', '=', 'd.faculty_id')
            ->join('academic_degrees as deg', 'deg.id', '=', 'ap.academic_degree_id')
            ->where('u.status', 'published')->where('u.is_active', true)->where('u.verification_status', 'verified')
            ->where('f.status', 'published')->where('f.is_active', true)->where('f.verification_status', 'verified')
            ->where('m.status', 'published')->where('m.is_active', true)->where('m.verification_status', 'verified')
            ->where('ap.status', 'published')->where('ap.is_active', true)->where('ap.verification_status', 'verified')
            ->orderBy('u.id')->orderBy('f.id')->orderBy('m.id')
            ->select([
                'u.region', 'u.name_ar as university_ar', 'u.name_en as university_en',
                'f.name_ar as faculty_ar', 'f.name_en as faculty_en',
                'd.name_ar as department_ar', 'd.name_en as department_en',
                'm.name_ar as major_ar', 'm.name_en as major_en',
                'deg.code as degree_code', 'ap.total_credits', 'ap.study_years',
            ])
            ->get();

        if ($format === 'csv') {
            $lines = ["region,university_ar,university_en,faculty_ar,faculty_en,department_ar,department_en,major_ar,major_en,degree_code,total_credits,study_years"];
            foreach ($rows as $r) {
                $fields = array_map(fn ($v) => '"'.str_replace('"', '""', (string) ($v ?? '')).'"', [
                    $r->region, $r->university_ar, $r->university_en, $r->faculty_ar, $r->faculty_en,
                    $r->department_ar, $r->department_en, $r->major_ar, $r->major_en, $r->degree_code,
                    $r->total_credits, $r->study_years,
                ]);
                $lines[] = implode(',', $fields);
            }

            return response("\xEF\xBB\xBF".implode("\n", $lines), 200, [
                'Content-Type' => 'text/csv; charset=utf-8',
                'Content-Disposition' => 'attachment; filename="masar-palestine-catalog.csv"',
            ]);
        }

        return response()->json([
            'exported_at' => now()->toIso8601String(),
            'total_programs' => $rows->count(),
            'data' => $rows,
        ]);
    }

    public function verificationReport(): JsonResponse
    {
        return response()->json([
            'data' => [
                'summary' => [
                    'universities' => ['total' => University::count(), 'verified' => University::where('verification_status', 'verified')->count()],
                    'faculties' => ['total' => Faculty::count(), 'verified' => Faculty::where('verification_status', 'verified')->count()],
                    'departments' => ['total' => Department::count(), 'verified' => Department::where('verification_status', 'verified')->count()],
                    'majors' => ['total' => Major::count(), 'verified' => Major::where('verification_status', 'verified')->count()],
                    'programs' => ['total' => AcademicProgram::count(), 'verified' => AcademicProgram::where('verification_status', 'verified')->count()],
                ],
                'unverifiedUniversities' => University::where('verification_status', '!=', 'verified')->get(),
                'unverifiedFaculties' => Faculty::with('university')->where('verification_status', '!=', 'verified')->get(),
                'unverifiedMajors' => Major::with('department.faculty.university')->where('verification_status', '!=', 'verified')->get(),
                'pendingSources' => AcademicProgramSource::where('verification_status', '!=', 'verified')->get(),
            ],
        ]);
    }

    public function approveVerification(Request $request): JsonResponse
    {
        $data = $request->validate([
            'entity_type' => ['required', 'in:university,faculty,department,major,program'],
            'entity_id' => ['required', 'integer', 'min:1'],
            'verification_status' => ['sometimes', 'in:verified,partial,unverified'],
            'source_url' => ['nullable', 'url:http,https', 'max:500'],
        ]);

        $tableMap = [
            'university' => 'universities',
            'faculty' => 'faculties',
            'department' => 'departments',
            'major' => 'majors',
            'program' => 'academic_programs',
        ];
        $table = $tableMap[$data['entity_type']];
        $status = $data['verification_status'] ?? 'verified';

        $update = [
            'verification_status' => $status,
            'verified_at' => $status === 'verified' ? now() : null,
            'updated_at' => now(),
        ];
        if (! empty($data['source_url']) && $data['entity_type'] !== 'program') {
            $update['source_url'] = $data['source_url'];
        }

        $affected = DB::table($table)->where('id', $data['entity_id'])->update($update);
        if (! $affected) {
            return response()->json(['error' => 'not_found'], 404);
        }

        $this->domainService->audit($request->user()?->id, 'catalog_verification_updated', $data['entity_type'], $data['entity_id'], $update);

        return response()->json(['ok' => true, 'verification_status' => $status]);
    }
}
