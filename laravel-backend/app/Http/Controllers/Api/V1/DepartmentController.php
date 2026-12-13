<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreDepartmentRequest;
use App\Http\Resources\DepartmentResource;
use App\Models\Department;
use App\Models\Faculty;
use App\Services\AcademicCatalogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DepartmentController extends Controller
{
    public function __construct(private readonly AcademicCatalogService $catalogService)
    {
    }

    public function byFaculty(Request $request, Faculty $faculty)
    {
        $query = $faculty->departments()->withCount('majors');
        if (! ($request->user()?->isSuperAdmin() && $request->boolean('include_inactive'))) {
            $query->publishedActive();
        }
        return DepartmentResource::collection($query->orderBy('id')->get());
    }

    public function store(StoreDepartmentRequest $request): DepartmentResource
    {
        return new DepartmentResource($this->catalogService->createDepartment($request->validated()));
    }

    public function update(Request $request, Department $department): DepartmentResource
    {
        $department->update($request->validate([
            'name_ar' => ['sometimes', 'string', 'max:200'],
            'name_en' => ['sometimes', 'string', 'max:200'],
            'is_active' => ['sometimes', 'boolean'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]));

        return new DepartmentResource($department);
    }

    public function destroy(Department $department): JsonResponse
    {
        $department->delete();
        return response()->json(['ok' => true]);
    }
}
