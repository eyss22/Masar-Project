<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreFacultyRequest;
use App\Http\Resources\FacultyResource;
use App\Models\Faculty;
use App\Models\University;
use App\Services\AcademicCatalogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FacultyController extends Controller
{
    public function __construct(private readonly AcademicCatalogService $catalogService)
    {
    }

    public function byUniversity(Request $request, University $university)
    {
        $query = $university->faculties()->withCount('departments');
        if (! ($request->user()?->isSuperAdmin() && $request->boolean('include_inactive'))) {
            $query->publishedActive();
        }
        return FacultyResource::collection($query->orderBy('id')->get());
    }

    public function store(StoreFacultyRequest $request): FacultyResource
    {
        return new FacultyResource($this->catalogService->createFaculty($request->validated()));
    }

    public function update(Request $request, Faculty $faculty): FacultyResource
    {
        $faculty->update($request->validate([
            'name_ar' => ['sometimes', 'string', 'max:200'],
            'name_en' => ['sometimes', 'string', 'max:200'],
            'is_active' => ['sometimes', 'boolean'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]));

        return new FacultyResource($faculty);
    }

    public function destroy(Faculty $faculty): JsonResponse
    {
        $faculty->delete();
        return response()->json(['ok' => true]);
    }
}
