<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\MasarDomainService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AcademicProgressGpaController extends Controller
{
    public function __construct(private readonly MasarDomainService $domainService)
    {
    }

    public function progressIndex(Request $request): JsonResponse
    {
        $profile = DB::table('academic_profiles')->where('user_id', $request->user()->id)->where('status', 'current')->first();
        if (! $profile) {
            return response()->json(['settings' => null, 'terms' => [], 'summary' => null]);
        }

        $settings = DB::table('academic_progress_settings')->where('academic_profile_id', $profile->id)->first();
        $terms = DB::table('academic_terms')->where('academic_profile_id', $profile->id)->orderBy('academic_year')->orderBy('id')->get();

        $baseline = (float) ($settings->initial_completed_credits ?? 0);
        $actualCompleted = $baseline;
        $openRegisteredDelta = 0.0;
        foreach ($terms as $t) {
            $comp = (float) ($t->completed_credits ?? 0);
            $reg = (float) ($t->registered_credits ?? 0);
            $actualCompleted += $comp;
            if ($t->tracking_state === 'open') {
                $openRegisteredDelta += max(0.0, $reg - $comp);
            }
        }

        $target = (float) ($settings->target_credits ?? 130);
        $projected = $actualCompleted + $openRegisteredDelta;
        $remaining = max(0.0, $target - $actualCompleted);

        return response()->json([
            'settings' => $settings,
            'terms' => $terms,
            'summary' => [
                'targetCredits' => $target,
                'actualCompletedCredits' => $actualCompleted,
                'projectedCompletedCredits' => $projected,
                'remainingCredits' => $remaining,
            ],
        ]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $profile = DB::table('academic_profiles')->where('user_id', $request->user()->id)->where('status', 'current')->first();
        if (! $profile) {
            return response()->json(['error' => 'academic_profile_required'], 400);
        }

        $data = $request->validate([
            'targetCredits' => ['nullable', 'numeric', 'min:1', 'max:400'],
            'initialCompletedCredits' => ['nullable', 'numeric', 'min:0', 'max:400'],
            'initialGpa' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'initialGpaCredits' => ['nullable', 'numeric', 'min:0', 'max:400'],
            'gradingScale' => ['sometimes', 'in:percentage,gpa4'],
            'baselineYear' => ['nullable', 'integer'],
            'baselineTerm' => ['nullable', 'string', 'max:40'],
        ]);

        $now = now();
        DB::table('academic_progress_settings')->updateOrInsert(
            ['academic_profile_id' => $profile->id],
            [
                'target_credits' => $data['targetCredits'] ?? null,
                'initial_completed_credits' => $data['initialCompletedCredits'] ?? 0,
                'initial_gpa' => $data['initialGpa'] ?? null,
                'initial_gpa_credits' => $data['initialGpaCredits'] ?? null,
                'grading_scale' => $data['gradingScale'] ?? 'percentage',
                'baseline_year' => $data['baselineYear'] ?? null,
                'baseline_term' => $data['baselineTerm'] ?? null,
                'updated_at' => $now,
                'created_at' => $now,
            ]
        );

        return response()->json(['ok' => true]);
    }

    public function storeTerm(Request $request): JsonResponse
    {
        $profile = DB::table('academic_profiles')->where('user_id', $request->user()->id)->where('status', 'current')->first();
        if (! $profile) {
            return response()->json(['error' => 'academic_profile_required'], 400);
        }

        $data = $request->validate([
            'academicYear' => ['required', 'integer', 'min:2000', 'max:2050'],
            'termCode' => ['required', 'string', 'max:40'],
            'trackingState' => ['sometimes', 'in:open,closed'],
            'registeredCredits' => ['nullable', 'numeric', 'min:0', 'max:40'],
            'completedCredits' => ['nullable', 'numeric', 'min:0', 'max:40'],
            'semesterGpa' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'cumulativeGpa' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'gpaCredits' => ['nullable', 'numeric', 'min:0', 'max:40'],
            'gradingScale' => ['sometimes', 'in:percentage,gpa4'],
        ]);

        $now = now();
        $id = DB::table('academic_terms')->insertGetId([
            'academic_profile_id' => $profile->id,
            'academic_year' => $data['academicYear'],
            'term_code' => $data['termCode'],
            'tracking_state' => $data['trackingState'] ?? 'open',
            'registered_credits' => $data['registeredCredits'] ?? null,
            'completed_credits' => $data['completedCredits'] ?? null,
            'semester_gpa' => $data['semesterGpa'] ?? null,
            'cumulative_gpa' => $data['cumulativeGpa'] ?? null,
            'gpa_credits' => $data['gpaCredits'] ?? null,
            'grading_scale' => $data['gradingScale'] ?? 'percentage',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['ok' => true, 'id' => $id], 201);
    }

    public function updateTerm(Request $request, int $id): JsonResponse
    {
        $term = DB::table('academic_terms as at')
            ->join('academic_profiles as ap', 'ap.id', '=', 'at.academic_profile_id')
            ->where('at.id', $id)->where('ap.user_id', $request->user()->id)
            ->select('at.*')->first();
        if (! $term) {
            return response()->json(['error' => 'not_found'], 404);
        }

        $data = $request->validate([
            'trackingState' => ['sometimes', 'in:open,closed'],
            'registeredCredits' => ['nullable', 'numeric', 'min:0', 'max:40'],
            'completedCredits' => ['nullable', 'numeric', 'min:0', 'max:40'],
            'semesterGpa' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'cumulativeGpa' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'gpaCredits' => ['nullable', 'numeric', 'min:0', 'max:40'],
        ]);

        DB::table('academic_terms')->where('id', $id)->update([
            'tracking_state' => $data['trackingState'] ?? $term->tracking_state,
            'registered_credits' => array_key_exists('registeredCredits', $data) ? $data['registeredCredits'] : $term->registered_credits,
            'completed_credits' => array_key_exists('completedCredits', $data) ? $data['completedCredits'] : $term->completed_credits,
            'semester_gpa' => array_key_exists('semesterGpa', $data) ? $data['semesterGpa'] : $term->semester_gpa,
            'cumulative_gpa' => array_key_exists('cumulativeGpa', $data) ? $data['cumulativeGpa'] : $term->cumulative_gpa,
            'gpa_credits' => array_key_exists('gpaCredits', $data) ? $data['gpaCredits'] : $term->gpa_credits,
            'updated_at' => now(),
        ]);

        return response()->json(['ok' => true]);
    }

    public function destroyTerm(Request $request, int $id): JsonResponse
    {
        $owned = DB::table('academic_terms as at')
            ->join('academic_profiles as ap', 'ap.id', '=', 'at.academic_profile_id')
            ->where('at.id', $id)->where('ap.user_id', $request->user()->id)->exists();
        if (! $owned) {
            return response()->json(['error' => 'not_found'], 404);
        }
        DB::table('academic_terms')->where('id', $id)->delete();

        return response()->json(['ok' => true]);
    }

    public function gpaHistory(Request $request): JsonResponse
    {
        $rows = DB::table('gpa_calculations')->where('user_id', $request->user()->id)->orderByDesc('id')->limit(30)->get();
        $items = DB::table('gpa_calculation_items')->whereIn('calculation_id', $rows->pluck('id'))->get()->groupBy('calculation_id');

        $history = $rows->map(fn ($r) => [
            'id' => $r->id,
            'gradingScale' => $r->grading_scale,
            'previousGpa' => $r->previous_gpa !== null ? (float) $r->previous_gpa : null,
            'previousCredits' => $r->previous_credits !== null ? (float) $r->previous_credits : null,
            'semesterResult' => (float) $r->semester_result,
            'cumulativeResult' => (float) $r->cumulative_result,
            'isEstimated' => (bool) $r->is_estimated,
            'label' => $r->label,
            'createdAt' => $r->created_at,
            'items' => ($items->get($r->id) ?? collect())->values(),
        ]);

        return response()->json(['history' => $history]);
    }

    public function calculateGpa(Request $request): JsonResponse
    {
        $data = $request->validate([
            'gradingScale' => ['required', 'in:percentage,gpa4'],
            'previousGpa' => ['nullable', 'numeric'],
            'previousCredits' => ['nullable', 'numeric'],
            'courses' => ['required', 'array', 'min:1'],
            'courses.*.courseName' => ['required', 'string', 'max:200'],
            'courses.*.credits' => ['required', 'numeric', 'gt:0'],
            'courses.*.grade' => ['nullable', 'numeric'],
            'label' => ['nullable', 'string', 'max:160'],
            'save' => ['sometimes', 'boolean'],
        ]);

        $result = $this->domainService->calculateGpa(
            $data['gradingScale'],
            isset($data['previousGpa']) ? (float) $data['previousGpa'] : null,
            isset($data['previousCredits']) ? (float) $data['previousCredits'] : null,
            $data['courses']
        );

        $savedId = null;
        if ($request->boolean('save', true)) {
            $profile = DB::table('academic_profiles')->where('user_id', $request->user()->id)->where('status', 'current')->first();
            $now = now();
            $savedId = DB::transaction(function () use ($request, $data, $result, $profile, $now): int {
                $id = DB::table('gpa_calculations')->insertGetId([
                    'user_id' => $request->user()->id,
                    'academic_profile_id' => $profile?->id,
                    'grading_scale' => $result['gradingScale'],
                    'previous_gpa' => $data['previousGpa'] ?? null,
                    'previous_credits' => $data['previousCredits'] ?? null,
                    'expected_credits' => $result['totalRegisteredCredits'],
                    'semester_result' => $result['semesterResult'],
                    'cumulative_result' => $result['cumulativeResult'],
                    'is_estimated' => $result['isEstimated'],
                    'label' => $data['label'] ?? null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                foreach ($data['courses'] as $c) {
                    DB::table('gpa_calculation_items')->insert([
                        'calculation_id' => $id,
                        'course_name' => trim($c['courseName']),
                        'credits' => $c['credits'],
                        'grade' => $c['grade'] ?? null,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }

                return $id;
            });
        }

        return response()->json(['result' => $result, 'savedId' => $savedId]);
    }

    public function destroyGpaHistory(Request $request, int $id): JsonResponse
    {
        $deleted = DB::table('gpa_calculations')->where('id', $id)->where('user_id', $request->user()->id)->delete();
        return $deleted ? response()->json(['ok' => true]) : response()->json(['error' => 'not_found'], 404);
    }
}
