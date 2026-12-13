<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\AcademicProgramSourceResource;
use App\Models\AcademicProgramSource;
use App\Services\AcademicCatalogService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AcademicSourceController extends Controller
{
    public function __construct(private readonly AcademicCatalogService $catalogService)
    {
    }

    public function index(Request $request)
    {
        $query = AcademicProgramSource::with('academicProgram.university', 'academicProgram.major');
        if ($status = $request->string('status')->toString()) {
            $query->where('verification_status', $status);
        }

        return AcademicProgramSourceResource::collection($query->latest('id')->paginate((int) $request->input('per_page', 50)));
    }

    public function store(Request $request): AcademicProgramSourceResource
    {
        $validated = $request->validate([
            'academic_program_id' => ['required', 'integer', 'exists:academic_programs,id'],
            'source_name' => ['required', 'string', 'max:200'],
            'source_url' => ['required', 'url:http,https', 'max:500'],
            'source_type' => ['sometimes', 'string', 'max:60'],
            'verification_status' => ['sometimes', Rule::in(['verified', 'pending_review', 'needs_update'])],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);
        $this->catalogService->assertSafeExternalUrl($validated['source_url']);
        $status = $validated['verification_status'] ?? 'verified';

        $source = AcademicProgramSource::create([
            ...$validated,
            'verification_status' => $status,
            'verified_at' => $status === 'verified' ? now() : null,
        ]);

        return new AcademicProgramSourceResource($source);
    }

    public function update(Request $request, AcademicProgramSource $source): AcademicProgramSourceResource
    {
        $validated = $request->validate([
            'source_name' => ['sometimes', 'string', 'max:200'],
            'source_url' => ['sometimes', 'url:http,https', 'max:500'],
            'verification_status' => ['sometimes', Rule::in(['verified', 'pending_review', 'needs_update'])],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);
        $this->catalogService->assertSafeExternalUrl($validated['source_url'] ?? null);
        if (($validated['verification_status'] ?? null) === 'verified' && ! $source->verified_at) {
            $validated['verified_at'] = now();
        }
        $source->update($validated);

        return new AcademicProgramSourceResource($source);
    }
}
