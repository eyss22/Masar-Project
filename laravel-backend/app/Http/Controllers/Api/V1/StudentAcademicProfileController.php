<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreStudentAcademicProfileRequest;
use App\Models\AcademicProfile;
use App\Services\AcademicProfileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StudentAcademicProfileController extends Controller
{
    public function __construct(private readonly AcademicProfileService $profileService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $profiles = AcademicProfile::with(['university', 'faculty', 'department', 'major', 'academicDegree', 'academicProgram'])
            ->where('user_id', $request->user()->id)
            ->orderByDesc('id')
            ->get();

        return response()->json(['data' => $profiles]);
    }

    public function store(StoreStudentAcademicProfileRequest $request): JsonResponse
    {
        $profile = $this->profileService->saveForStudent($request->user(), $request->validated());

        return response()->json(['data' => $profile], 201);
    }
}
