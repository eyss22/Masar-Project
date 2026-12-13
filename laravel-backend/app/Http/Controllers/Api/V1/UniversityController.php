<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreUniversityRequest;
use App\Http\Resources\UniversityResource;
use App\Models\University;
use App\Services\AcademicCatalogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UniversityController extends Controller
{
    public function __construct(private readonly AcademicCatalogService $catalogService)
    {
    }

    public function index(Request $request)
    {
        $query = University::query()->withCount(['faculties', 'academicPrograms']);

        if (! ($request->user()?->isSuperAdmin() && $request->boolean('include_inactive'))) {
            $query->publishedActive();
        }
        if ($region = $request->string('region')->toString()) {
            $query->where('region', $region);
        }
        if ($q = $request->string('q')->toString()) {
            $query->where(function ($sub) use ($q): void {
                $sub->where('name_ar', 'like', "%{$q}%")
                    ->orWhere('name_en', 'like', "%{$q}%")
                    ->orWhere('city', 'like', "%{$q}%");
            });
        }

        return UniversityResource::collection($query->orderBy('id')->paginate((int) $request->input('per_page', 50)));
    }

    public function show(University $university): UniversityResource
    {
        return new UniversityResource($university->load(['faculties' => fn ($q) => $q->withCount('departments')]));
    }

    public function store(StoreUniversityRequest $request): UniversityResource
    {
        $uni = $this->catalogService->createUniversity($request->validated());
        return new UniversityResource($uni);
    }

    public function update(Request $request, University $university): UniversityResource
    {
        $validated = $request->validate([
            'name_ar' => ['sometimes', 'string', 'max:200'],
            'name_en' => ['sometimes', 'string', 'max:200'],
            'region' => ['sometimes', 'in:gaza,west_bank,national'],
            'city' => ['sometimes', 'nullable', 'string', 'max:120'],
            'official_website' => ['sometimes', 'nullable', 'url:http,https', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]);
        $this->catalogService->assertSafeExternalUrl($validated['official_website'] ?? null);
        $university->update($validated);

        return new UniversityResource($university);
    }

    public function destroy(University $university): JsonResponse
    {
        $university->delete();
        return response()->json(['ok' => true]);
    }
}
