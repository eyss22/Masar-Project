<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreMajorRequest;
use App\Http\Resources\MajorResource;
use App\Models\Department;
use App\Models\Major;
use App\Services\AcademicCatalogService;
use App\Services\DuplicateMajorDetectorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MajorController extends Controller
{
    public function __construct(
        private readonly AcademicCatalogService $catalogService,
        private readonly DuplicateMajorDetectorService $duplicateDetector
    ) {
    }

    public function index(Request $request)
    {
        $query = Major::with('department.faculty.university');
        if (! ($request->user()?->isSuperAdmin() && $request->boolean('include_inactive'))) {
            $query->publishedActive();
        }
        if ($q = $request->string('q')->toString()) {
            $query->where(fn ($sub) => $sub->where('name_ar', 'like', "%{$q}%")->orWhere('name_en', 'like', "%{$q}%"));
        }

        return MajorResource::collection($query->paginate((int) $request->input('per_page', 50)));
    }

    public function byFaculty(Request $request, \App\Models\Faculty $faculty)
    {
        $query = $faculty->majors()->with('academicPrograms.academicDegree');
        if (! ($request->user()?->isSuperAdmin() && $request->boolean('include_inactive'))) {
            $query->where('majors.status', 'published')
                ->where('majors.is_active', true)
                ->where('majors.verification_status', 'verified');
        }
        return MajorResource::collection($query->orderBy('majors.id')->get());
    }

    public function byDepartment(Request $request, Department $department)
    {
        $query = $department->majors()->with('academicPrograms.academicDegree');
        if (! ($request->user()?->isSuperAdmin() && $request->boolean('include_inactive'))) {
            $query->publishedActive();
        }
        return MajorResource::collection($query->orderBy('id')->get());
    }

    public function duplicates(): JsonResponse
    {
        return response()->json(['data' => $this->duplicateDetector->scan()]);
    }

    public function store(StoreMajorRequest $request): MajorResource
    {
        return new MajorResource($this->catalogService->createMajor($request->validated()));
    }

    public function update(Request $request, Major $major): MajorResource
    {
        $major->update($request->validate([
            'name_ar' => ['sometimes', 'string', 'max:200'],
            'name_en' => ['sometimes', 'string', 'max:200'],
            'is_active' => ['sometimes', 'boolean'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]));

        return new MajorResource($major);
    }

    public function destroy(Major $major): JsonResponse
    {
        $major->delete();
        return response()->json(['ok' => true]);
    }
}
