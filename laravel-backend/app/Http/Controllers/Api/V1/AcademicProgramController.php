<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreAcademicProgramRequest;
use App\Http\Resources\AcademicProgramResource;
use App\Models\AcademicDegree;
use App\Models\AcademicProgram;
use App\Models\AcademicProgramSource;
use App\Models\Department;
use App\Models\Faculty;
use App\Models\Major;
use App\Models\University;
use App\Services\AcademicCatalogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AcademicProgramController extends Controller
{
    public function __construct(private readonly AcademicCatalogService $catalogService)
    {
    }

    public function index(Request $request)
    {
        $query = AcademicProgram::with(['university', 'major.department.faculty', 'academicDegree', 'sources']);
        if (! ($request->user()?->isSuperAdmin() && $request->boolean('include_inactive'))) {
            $query->publishedActive();
        }
        if ($uniId = $request->integer('university_id')) {
            $query->where('university_id', $uniId);
        }
        if ($degId = $request->integer('academic_degree_id')) {
            $query->where('academic_degree_id', $degId);
        }

        return AcademicProgramResource::collection($query->paginate((int) $request->input('per_page', 50)));
    }

    public function overview(): JsonResponse
    {
        return response()->json([
            'data' => [
                'universities' => University::count(),
                'faculties' => Faculty::count(),
                'departments' => Department::count(),
                'majors' => Major::count(),
                'academic_degrees' => AcademicDegree::count(),
                'academic_programs' => AcademicProgram::count(),
                'active_academic_programs' => AcademicProgram::publishedActive()->count(),
                'sources' => AcademicProgramSource::count(),
                'verified_sources' => AcademicProgramSource::where('verification_status', 'verified')->count(),
            ],
        ]);
    }

    public function store(StoreAcademicProgramRequest $request): AcademicProgramResource
    {
        return new AcademicProgramResource($this->catalogService->createAcademicProgram($request->validated()));
    }

    public function toggle(AcademicProgram $academicProgram): JsonResponse
    {
        $academicProgram->update(['is_active' => ! $academicProgram->is_active]);
        return response()->json(['ok' => true, 'is_active' => (bool) $academicProgram->is_active]);
    }

    public function destroy(AcademicProgram $academicProgram): JsonResponse
    {
        $academicProgram->delete();
        return response()->json(['ok' => true]);
    }
}
