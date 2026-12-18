<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AcademicProfileService;
use App\Services\MasarDomainService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AcademicPlanController extends Controller
{
    public function __construct(
        private readonly AcademicProfileService $profileService,
        private readonly MasarDomainService $domainService
    ) {
    }

    public function directoryCatalog(Request $request): JsonResponse
    {
        $universities = DB::table('universities')->where('status', 'published')->where('is_active', true)->get();
        $faculties = DB::table('faculties')->where('status', 'published')->where('is_active', true)->get();
        $degrees = DB::table('academic_degrees')->where('is_active', true)->orderBy('sort_order')->get();
        $programs = DB::table('academic_programs as ap')
            ->join('majors as m', 'm.id', '=', 'ap.major_id')
            ->join('departments as d', 'd.id', '=', 'm.department_id')
            ->join('faculties as f', 'f.id', '=', 'd.faculty_id')
            ->where('ap.status', 'published')->where('ap.is_active', true)
            ->select(['ap.*', 'f.id as faculty_id', 'd.id as department_id', 'm.name_ar', 'm.name_en'])
            ->get();

        return response()->json(compact('universities', 'faculties', 'degrees', 'programs'));
    }

    public function onboardingProfiles(Request $request): JsonResponse
    {
        $profiles = DB::table('academic_profiles')->where('user_id', $request->user()->id)->orderByDesc('id')->get();
        return response()->json(['profiles' => $profiles]);
    }

    public function skipOnboarding(Request $request): JsonResponse
    {
        DB::table('user_preferences')->where('user_id', $request->user()->id)->update([
            'onboarding_skipped' => true,
            'updated_at' => now(),
        ]);

        return response()->json(['ok' => true]);
    }

    public function saveOnboardingProfile(Request $request): JsonResponse
    {
        $profile = $this->profileService->saveForStudent($request->user(), $request->all());
        $this->domainService->audit($request->user()->id, 'academic_profile_saved', 'academic_profile', $profile->id);

        return response()->json(['ok' => true, 'profile' => $profile], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $profile = DB::table('academic_profiles')
            ->where('user_id', $request->user()->id)
            ->where('status', 'current')
            ->orderByDesc('id')
            ->first();

        if (! $profile) {
            return response()->json(['plan' => null, 'terms' => [], 'referencePlans' => [], 'coursesCatalog' => []]);
        }

        $plan = DB::table('personal_plans')->where('academic_profile_id', $profile->id)->first();
        $terms = [];
        if ($plan) {
            $termRows = DB::table('personal_plan_terms')
                ->where('personal_plan_id', $plan->id)
                ->orderBy('year_number')->orderBy('term_number')
                ->get();
            $courses = DB::table('personal_courses')
                ->whereIn('personal_plan_term_id', $termRows->pluck('id'))
                ->orderBy('sort_order')->orderBy('id')
                ->get()
                ->groupBy('personal_plan_term_id');

            foreach ($termRows as $t) {
                $terms[] = [
                    'id' => $t->id,
                    'yearNumber' => $t->year_number,
                    'termNumber' => $t->term_number,
                    'title' => $t->title,
                    'courses' => ($courses->get($t->id) ?? collect())->map(fn ($c) => [
                        'id' => $c->id,
                        'courseId' => $c->course_id,
                        'courseName' => $c->course_name,
                        'credits' => (float) $c->credits,
                        'sortOrder' => $c->sort_order,
                    ])->values(),
                ];
            }
        }

        $referencePlans = $profile->academic_program_id
            ? DB::table('reference_plans')->where('academic_program_id', $profile->academic_program_id)->where('status', 'published')->get()
            : collect();
        $coursesCatalog = DB::table('courses')->where('status', 'published')->orderBy('id')->get();

        return response()->json(compact('plan', 'terms', 'referencePlans', 'coursesCatalog'));
    }

    public function cloneReference(Request $request): JsonResponse
    {
        $refId = (int) $request->input('referencePlanId', $request->input('reference_plan_id', 0));
        $refPlan = DB::table('reference_plans')->where('id', $refId)->where('status', 'published')->first();
        if (! $refPlan) {
            return response()->json(['error' => 'reference_plan_not_found'], 404);
        }

        $profile = DB::table('academic_profiles')->where('user_id', $request->user()->id)->where('status', 'current')->first();
        if (! $profile) {
            return response()->json(['error' => 'academic_profile_required'], 400);
        }

        $now = now();
        $planId = DB::transaction(function () use ($profile, $refPlan, $now): int {
            DB::table('personal_plans')->where('academic_profile_id', $profile->id)->delete();
            $planId = DB::table('personal_plans')->insertGetId([
                'academic_profile_id' => $profile->id,
                'reference_plan_id' => $refPlan->id,
                'title' => "خطة {$refPlan->version}",
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $refCourses = DB::table('reference_plan_courses as rpc')
                ->join('courses as c', 'c.id', '=', 'rpc.course_id')
                ->where('rpc.reference_plan_id', $refPlan->id)
                ->select(['rpc.*', 'c.title_ar', 'c.title_en'])
                ->get();

            $termMap = [];
            foreach ($refCourses as $rc) {
                $key = "{$rc->year_number}-{$rc->term_number}";
                if (! isset($termMap[$key])) {
                    $termMap[$key] = DB::table('personal_plan_terms')->insertGetId([
                        'personal_plan_id' => $planId,
                        'year_number' => $rc->year_number,
                        'term_number' => $rc->term_number,
                        'title' => "السنة {$rc->year_number} · الفصل {$rc->term_number}",
                        'sort_order' => ($rc->year_number * 10) + $rc->term_number,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
                DB::table('personal_courses')->insert([
                    'personal_plan_term_id' => $termMap[$key],
                    'course_id' => $rc->course_id,
                    'course_name' => $rc->title_ar,
                    'credits' => $rc->credits,
                    'sort_order' => $rc->sort_order,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            return $planId;
        });

        return response()->json(['ok' => true, 'planId' => $planId], 201);
    }

    public function storeTerm(Request $request): JsonResponse
    {
        $data = $request->validate([
            'yearNumber' => ['required', 'integer', 'min:1', 'max:8'],
            'termNumber' => ['required', 'integer', 'min:1', 'max:4'],
            'title' => ['nullable', 'string', 'max:160'],
        ]);
        $profile = DB::table('academic_profiles')->where('user_id', $request->user()->id)->where('status', 'current')->first();
        if (! $profile) {
            return response()->json(['error' => 'academic_profile_required'], 400);
        }

        $now = now();
        $plan = DB::table('personal_plans')->where('academic_profile_id', $profile->id)->first();
        $planId = $plan ? $plan->id : DB::table('personal_plans')->insertGetId([
            'academic_profile_id' => $profile->id,
            'title' => 'خطتي الدراسية',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $termId = DB::table('personal_plan_terms')->insertGetId([
            'personal_plan_id' => $planId,
            'year_number' => $data['yearNumber'],
            'term_number' => $data['termNumber'],
            'title' => $data['title'] ?? null,
            'sort_order' => ($data['yearNumber'] * 10) + $data['termNumber'],
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['ok' => true, 'id' => $termId], 201);
    }

    public function updateTerm(Request $request, int $id): JsonResponse
    {
        $term = $this->ownedTerm($request->user()->id, $id);
        if (! $term) {
            return response()->json(['error' => 'not_found'], 404);
        }
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:160'],
            'yearNumber' => ['sometimes', 'integer', 'min:1', 'max:8'],
            'termNumber' => ['sometimes', 'integer', 'min:1', 'max:4'],
        ]);
        DB::table('personal_plan_terms')->where('id', $id)->update([
            'title' => $data['title'] ?? $term->title,
            'year_number' => $data['yearNumber'] ?? $term->year_number,
            'term_number' => $data['termNumber'] ?? $term->term_number,
            'updated_at' => now(),
        ]);

        return response()->json(['ok' => true]);
    }

    public function destroyTerm(Request $request, int $id): JsonResponse
    {
        if (! $this->ownedTerm($request->user()->id, $id)) {
            return response()->json(['error' => 'not_found'], 404);
        }
        DB::table('personal_plan_terms')->where('id', $id)->delete();
        return response()->json(['ok' => true]);
    }

    public function storeCourse(Request $request): JsonResponse
    {
        $data = $request->validate([
            'termId' => ['required', 'integer'],
            'courseId' => ['nullable', 'integer'],
            'courseName' => ['required', 'string', 'max:200'],
            'credits' => ['required', 'numeric', 'min:0', 'max:24'],
        ]);
        if (! $this->ownedTerm($request->user()->id, (int) $data['termId'])) {
            return response()->json(['error' => 'not_found'], 404);
        }
        $now = now();
        $id = DB::table('personal_courses')->insertGetId([
            'personal_plan_term_id' => $data['termId'],
            'course_id' => $data['courseId'] ?? null,
            'course_name' => trim($data['courseName']),
            'credits' => $data['credits'],
            'sort_order' => 1,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['ok' => true, 'id' => $id], 201);
    }

    public function updateCourse(Request $request, int $id): JsonResponse
    {
        if (! $this->ownedCourse($request->user()->id, $id)) {
            return response()->json(['error' => 'not_found'], 404);
        }
        $data = $request->validate([
            'termId' => ['sometimes', 'integer'],
            'courseName' => ['sometimes', 'string', 'max:200'],
            'credits' => ['sometimes', 'numeric', 'min:0', 'max:24'],
        ]);
        if (isset($data['termId']) && ! $this->ownedTerm($request->user()->id, (int) $data['termId'])) {
            return response()->json(['error' => 'forbidden'], 403);
        }

        $update = ['updated_at' => now()];
        if (isset($data['termId'])) $update['personal_plan_term_id'] = $data['termId'];
        if (isset($data['courseName'])) $update['course_name'] = trim($data['courseName']);
        if (isset($data['credits'])) $update['credits'] = $data['credits'];

        DB::table('personal_courses')->where('id', $id)->update($update);
        return response()->json(['ok' => true]);
    }

    public function destroyCourse(Request $request, int $id): JsonResponse
    {
        if (! $this->ownedCourse($request->user()->id, $id)) {
            return response()->json(['error' => 'not_found'], 404);
        }
        DB::table('personal_courses')->where('id', $id)->delete();
        return response()->json(['ok' => true]);
    }

    private function ownedTerm(int $userId, int $termId): ?object
    {
        return DB::table('personal_plan_terms as ppt')
            ->join('personal_plans as pp', 'pp.id', '=', 'ppt.personal_plan_id')
            ->join('academic_profiles as ap', 'ap.id', '=', 'pp.academic_profile_id')
            ->where('ppt.id', $termId)
            ->where('ap.user_id', $userId)
            ->select('ppt.*')
            ->first();
    }

    private function ownedCourse(int $userId, int $courseId): ?object
    {
        return DB::table('personal_courses as pc')
            ->join('personal_plan_terms as ppt', 'ppt.id', '=', 'pc.personal_plan_term_id')
            ->join('personal_plans as pp', 'pp.id', '=', 'ppt.personal_plan_id')
            ->join('academic_profiles as ap', 'ap.id', '=', 'pp.academic_profile_id')
            ->where('pc.id', $courseId)
            ->where('ap.user_id', $userId)
            ->select('pc.*')
            ->first();
    }
}
