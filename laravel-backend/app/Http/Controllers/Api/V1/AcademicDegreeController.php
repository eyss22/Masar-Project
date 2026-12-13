<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreAcademicDegreeRequest;
use App\Http\Resources\AcademicDegreeResource;
use App\Models\AcademicDegree;
use Illuminate\Http\Request;

class AcademicDegreeController extends Controller
{
    public function index(Request $request)
    {
        $query = AcademicDegree::query();
        if (! ($request->user()?->isSuperAdmin() && $request->boolean('include_inactive'))) {
            $query->where('is_active', true);
        }
        return AcademicDegreeResource::collection($query->orderBy('sort_order')->orderBy('id')->get());
    }

    public function store(StoreAcademicDegreeRequest $request): AcademicDegreeResource
    {
        return new AcademicDegreeResource(AcademicDegree::create($request->validated()));
    }

    public function update(Request $request, AcademicDegree $academicDegree): AcademicDegreeResource
    {
        $academicDegree->update($request->validate([
            'name_ar' => ['sometimes', 'string', 'max:100'],
            'name_en' => ['sometimes', 'string', 'max:100'],
            'sort_order' => ['sometimes', 'integer', 'min:1', 'max:20'],
            'is_active' => ['sometimes', 'boolean'],
        ]));

        return new AcademicDegreeResource($academicDegree);
    }
}
