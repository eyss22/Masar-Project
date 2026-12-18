<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AcademicCatalogService;
use App\Services\MasarDomainService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class AdminWorkspaceController extends Controller
{
    public function __construct(
        private readonly MasarDomainService $domainService,
        private readonly AcademicCatalogService $catalogService
    ) {
    }

    public function reports(): JsonResponse
    {
        $now = now();
        $thirtyDaysAgo = now()->subDays(30)->toDateString();

        $totalStudents = User::where('role', 'student')->count();
        $activeStudents = User::where('role', 'student')->where('status', 'active')->count();
        $suspendedStudents = User::where('role', 'student')->where('status', 'suspended')->count();

        $activeTrialCount = DB::table('subscriptions as s')
            ->join('users as u', 'u.id', '=', 's.user_id')
            ->where('u.role', 'student')
            ->where('s.trial_ends_at', '>', $now)
            ->where(function ($q) use ($now) {
                $q->whereNull('s.paid_until')->orWhere('s.paid_until', '<=', $now);
            })
            ->count();

        $activePaidCount = DB::table('subscriptions as s')
            ->join('users as u', 'u.id', '=', 's.user_id')
            ->where('u.role', 'student')
            ->whereNotNull('s.paid_until')
            ->where('s.paid_until', '>', $now)
            ->count();

        $mauCount = DB::table('activity_log')
            ->where('activity_date', '>=', $thirtyDaysAgo)
            ->where('activity_type', '!=', 'daily_goal_bonus')
            ->distinct('user_id')
            ->count('user_id');

        return response()->json([
            'students' => [
                'total' => $totalStudents,
                'active' => $activeStudents,
                'suspended' => $suspendedStudents,
                'activeTrial' => $activeTrialCount,
                'activeSimulatedPaid' => $activePaidCount,
                'expired' => max(0, $totalStudents - $activeTrialCount - $activePaidCount),
                'mauLast30Days' => $mauCount,
                'mauDenominatorDefinition' => 'total_registered_students',
            ],
            'catalog' => [
                'universities' => DB::table('universities')->count(),
                'colleges' => DB::table('faculties')->count(),
                'programs' => DB::table('academic_programs')->count(),
                'referencePlans' => DB::table('reference_plans')->count(),
                'courses' => DB::table('courses')->count(),
                'topics' => DB::table('topics')->count(),
                'resources' => DB::table('resources')->count(),
                'paths' => DB::table('learning_paths')->count(),
                'trainingCourses' => DB::table('professional_opportunities')->where('type', 'training_course')->count(),
                'certificates' => DB::table('professional_opportunities')->where('type', 'professional_certificate')->count(),
                'questions' => DB::table('question_bank')->count(),
                'guidanceItems' => DB::table('guidance_items')->count(),
                'openRequests' => DB::table('user_requests')->where('status', 'open')->count(),
            ],
        ]);
    }

    public function listUsers(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $role = trim((string) $request->query('role', ''));
        $status = trim((string) $request->query('status', ''));
        $subscription = trim((string) $request->query('subscription', ''));
        $now = now();

        $query = DB::table('users as u')
            ->leftJoin('subscriptions as s', 's.user_id', '=', 'u.id')
            ->select([
                'u.id',
                'u.full_name',
                'u.email',
                'u.role',
                'u.status',
                'u.email_verified_at',
                'u.locale',
                'u.must_change_password',
                'u.password_changed_at',
                'u.created_at',
                's.trial_ends_at',
                's.paid_until',
            ]);

        if ($q !== '') {
            $like = '%'.mb_strtolower($q).'%';
            $query->where(function ($sub) use ($like, $q) {
                $sub->whereRaw('LOWER(u.full_name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(u.email) LIKE ?', [$like]);
                if (ctype_digit($q)) {
                    $sub->orWhere('u.id', (int) $q);
                }
            });
        }
        if (in_array($role, ['student', 'super_admin'], true)) {
            $query->where('u.role', $role);
        }
        if (in_array($status, ['active', 'suspended'], true)) {
            $query->where('u.status', $status);
        }
        if ($subscription === 'paid') {
            $query->where('u.role', 'student')->whereNotNull('s.paid_until')->where('s.paid_until', '>', $now);
        } elseif ($subscription === 'trial') {
            $query->where('u.role', 'student')
                ->where('s.trial_ends_at', '>', $now)
                ->where(fn ($sub) => $sub->whereNull('s.paid_until')->orWhere('s.paid_until', '<=', $now));
        } elseif ($subscription === 'expired') {
            $query->where('u.role', 'student')
                ->where(fn ($sub) => $sub->whereNull('s.trial_ends_at')->orWhere('s.trial_ends_at', '<=', $now))
                ->where(fn ($sub) => $sub->whereNull('s.paid_until')->orWhere('s.paid_until', '<=', $now));
        }

        return response()->json(['users' => $query->orderBy('u.id')->get()]);
    }

    public function updateUserStatus(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:active,suspended']]);
        if ($id === $request->user()->id) {
            return response()->json(['error' => 'cannot_suspend_self'], 400);
        }
        User::where('id', $id)->update(['status' => $data['status'], 'session_version' => DB::raw('session_version + 1')]);
        $this->domainService->audit($request->user()->id, 'admin_user_status', 'user', $id, $data);

        return response()->json(['ok' => true]);
    }

    public function resetUserPassword(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['newPassword' => ['required', 'string', Password::min(8)->letters()->numbers()->symbols()]]);
        User::where('id', $id)->update([
            'password' => Hash::make($data['newPassword']),
            'must_change_password' => true,
            'password_reset_by' => $request->user()->id,
            'session_version' => DB::raw('session_version + 1'),
        ]);
        $this->domainService->audit($request->user()->id, 'admin_password_reset', 'user', $id);

        return response()->json(['ok' => true]);
    }

    public function overrideSubscription(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['paidUntil' => ['nullable', 'date'], 'grantDays' => ['nullable', 'integer', 'min:1', 'max:365']]);
        $until = isset($data['paidUntil'])
            ? Carbon::parse($data['paidUntil'])
            : now()->addDays((int) ($data['grantDays'] ?? 30));

        DB::table('subscriptions')->updateOrInsert(
            ['user_id' => $id],
            ['trial_started_at' => now(), 'trial_ends_at' => now(), 'paid_until' => $until, 'updated_at' => now(), 'created_at' => now()]
        );

        return response()->json(['ok' => true, 'paidUntil' => $until->toIso8601String()]);
    }

    public function deleteUser(Request $request, int $id): JsonResponse
    {
        if ($id === $request->user()->id) {
            return response()->json(['error' => 'cannot_delete_self'], 400);
        }
        User::where('id', $id)->where('role', '!=', 'super_admin')->delete();

        return response()->json(['ok' => true]);
    }

    public function catalog(): JsonResponse
    {
        $universities = DB::table('universities')->orderBy('id')->get();
        $faculties = DB::table('faculties as f')
            ->join('universities as u', 'u.id', '=', 'f.university_id')
            ->select([
                'f.*',
                'u.name_ar as university_name_ar',
                'u.name_en as university_name_en',
                DB::raw('(SELECT COUNT(*) FROM academic_programs ap WHERE ap.faculty_id = f.id) as program_count'),
            ])
            ->orderBy('f.university_id')
            ->orderBy('f.id')
            ->get();

        $programs = DB::table('academic_programs as ap')
            ->join('majors as m', 'm.id', '=', 'ap.major_id')
            ->select([
                'ap.id',
                'ap.faculty_id as college_id',
                'ap.academic_degree_id as degree_id',
                'm.name_ar',
                'm.name_en',
                'ap.status',
            ])
            ->orderBy('ap.id')
            ->get();

        $books = $this->hydrateBooks(
            DB::table('resources as r')
                ->leftJoin('library_categories as lc', 'lc.id', '=', 'r.category_id')
                ->leftJoin('universities as u', 'u.id', '=', 'r.university_id')
                ->leftJoin('faculties as f', 'f.id', '=', 'r.faculty_id')
                ->where('r.resource_type', 'book')
                ->select([
                    'r.*',
                    'r.faculty_id as college_id',
                    'lc.slug as category_slug',
                    'lc.name_ar as category_name_ar',
                    'lc.name_en as category_name_en',
                    'u.name_ar as university_name_ar',
                    'u.name_en as university_name_en',
                    'f.name_ar as college_name_ar',
                    'f.name_en as college_name_en',
                ])
                ->orderByDesc('r.id')
                ->limit(500)
                ->get()
        );

        return response()->json([
            'countries' => [['id' => 1, 'code' => 'PS', 'name_ar' => 'فلسطين', 'name_en' => 'Palestine']],
            'universities' => $universities,
            'colleges' => $faculties,
            'degrees' => DB::table('academic_degrees')->orderBy('id')->get(),
            'programs' => $programs,
            'referencePlans' => DB::table('reference_plans')->orderByDesc('id')->get(),
            'courses' => DB::table('courses')->orderByDesc('id')->get(),
            'topics' => DB::table('topics as t')
                ->join('courses as c', 'c.id', '=', 't.course_id')
                ->select(['t.*', 'c.code as course_code', 'c.title_ar as course_title_ar', 'c.title_en as course_title_en'])
                ->orderByDesc('c.id')
                ->orderBy('t.sort_order')
                ->get(),
            'resources' => DB::table('resources')->orderByDesc('id')->limit(500)->get(),
            'libraryCategories' => DB::table('library_categories as lc')
                ->select(['lc.*', DB::raw("(SELECT COUNT(*) FROM resources r WHERE r.category_id = lc.id AND r.resource_type = 'book') as book_count")])
                ->orderBy('lc.sort_order')
                ->orderBy('lc.id')
                ->get(),
            'books' => $books,
        ]);
    }

    public function listUniversities(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $status = trim((string) $request->query('status', ''));
        $query = DB::table('universities')->orderBy('id');
        if ($q !== '') {
            $like = '%'.mb_strtolower($q).'%';
            $query->where(fn ($sub) => $sub->whereRaw('LOWER(name_ar) LIKE ?', [$like])->orWhereRaw('LOWER(name_en) LIKE ?', [$like]));
        }
        if (in_array($status, ['draft', 'published', 'archived'], true)) {
            $query->where('status', $status);
        }

        return response()->json(['universities' => $query->get()]);
    }

    public function storeUniversity(Request $request): JsonResponse
    {
        $data = $request->validate([
            'nameAr' => ['required', 'string', 'max:200'],
            'nameEn' => ['required', 'string', 'max:200'],
            'region' => ['sometimes', 'in:west_bank,gaza_strip,jerusalem'],
            'status' => ['sometimes', 'in:draft,published,archived'],
            'sourceNote' => ['nullable', 'string', 'max:500'],
        ]);

        $now = now();
        $id = DB::table('universities')->insertGetId([
            'name_ar' => trim($data['nameAr']),
            'name_en' => trim($data['nameEn']),
            'region' => $data['region'] ?? 'west_bank',
            'status' => $data['status'] ?? 'draft',
            'source_note' => $data['sourceNote'] ?? null,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        $this->domainService->audit($request->user()->id, 'university_created', 'university', $id, $data);

        return response()->json(['id' => $id], 201);
    }

    public function updateUniversityStatus(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:draft,published,archived']]);
        DB::table('universities')->where('id', $id)->update(['status' => $data['status'], 'updated_at' => now()]);
        $this->domainService->audit($request->user()->id, 'university_status_changed', 'university', $id, $data);

        return response()->json(['ok' => true]);
    }

    public function destroyUniversity(Request $request, int $id): JsonResponse
    {
        DB::table('universities')->where('id', $id)->delete();
        $this->domainService->audit($request->user()->id, 'university_deleted', 'university', $id);

        return response()->json(['ok' => true]);
    }

    public function listColleges(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $universityId = $request->query('universityId');
        $status = trim((string) $request->query('status', ''));

        $query = DB::table('faculties as f')
            ->join('universities as u', 'u.id', '=', 'f.university_id')
            ->select([
                'f.*',
                'u.name_ar as university_name_ar',
                'u.name_en as university_name_en',
                DB::raw('(SELECT COUNT(*) FROM academic_programs ap WHERE ap.faculty_id = f.id) as program_count'),
            ]);
        if ($universityId) {
            $query->where('f.university_id', (int) $universityId);
        }
        if ($q !== '') {
            $like = '%'.mb_strtolower($q).'%';
            $query->where(fn ($sub) => $sub->whereRaw('LOWER(f.name_ar) LIKE ?', [$like])->orWhereRaw('LOWER(f.name_en) LIKE ?', [$like]));
        }
        if (in_array($status, ['draft', 'published', 'archived'], true)) {
            $query->where('f.status', $status);
        }

        return response()->json(['colleges' => $query->orderBy('f.university_id')->orderBy('f.id')->get()]);
    }

    public function storeCollege(Request $request): JsonResponse
    {
        $data = $request->validate([
            'universityId' => ['required', 'integer', 'exists:universities,id'],
            'nameAr' => ['required', 'string', 'max:200'],
            'nameEn' => ['required', 'string', 'max:200'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]);

        $now = now();
        $id = DB::table('faculties')->insertGetId([
            'university_id' => $data['universityId'],
            'name_ar' => trim($data['nameAr']),
            'name_en' => trim($data['nameEn']),
            'status' => $data['status'] ?? 'published',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['id' => $id], 201);
    }

    public function updateCollegeStatus(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:draft,published,archived']]);
        DB::table('faculties')->where('id', $id)->update(['status' => $data['status'], 'updated_at' => now()]);

        return response()->json(['ok' => true]);
    }

    public function destroyCollege(int $id): JsonResponse
    {
        DB::table('faculties')->where('id', $id)->delete();

        return response()->json(['ok' => true]);
    }

    public function storeProgram(Request $request): JsonResponse
    {
        $data = $request->validate([
            'collegeId' => ['required', 'integer', 'exists:faculties,id'],
            'degreeId' => ['required', 'integer', 'exists:academic_degrees,id'],
            'nameAr' => ['required', 'string', 'max:200'],
            'nameEn' => ['required', 'string', 'max:200'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]);

        $now = now();
        $faculty = DB::table('faculties')->where('id', $data['collegeId'])->first();
        $major = DB::table('majors')
            ->where('faculty_id', $faculty->id)
            ->where(fn ($q) => $q->where('name_ar', trim($data['nameAr']))->orWhere('name_en', trim($data['nameEn'])))
            ->first();

        $majorId = $major ? $major->id : DB::table('majors')->insertGetId([
            'faculty_id' => $faculty->id,
            'name_ar' => trim($data['nameAr']),
            'name_en' => trim($data['nameEn']),
            'status' => $data['status'] ?? 'published',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $programId = DB::table('academic_programs')->insertGetId([
            'university_id' => $faculty->university_id,
            'faculty_id' => $faculty->id,
            'major_id' => $majorId,
            'academic_degree_id' => $data['degreeId'],
            'status' => $data['status'] ?? 'published',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['id' => $programId], 201);
    }

    public function seedPalestineCatalog(): JsonResponse
    {
        $beforeU = DB::table('universities')->count();
        $beforeF = DB::table('faculties')->count();
        $beforeP = DB::table('academic_programs')->count();

        app(\Database\Seeders\PalestinianAcademicCatalogSeeder::class)->run();

        return response()->json([
            'ok' => true,
            'universitiesInserted' => max(0, DB::table('universities')->count() - $beforeU),
            'collegesInserted' => max(0, DB::table('faculties')->count() - $beforeF),
            'programsInserted' => max(0, DB::table('academic_programs')->count() - $beforeP),
        ]);
    }

    public function listCourses(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $status = trim((string) $request->query('status', ''));
        $query = DB::table('courses')->orderByDesc('id');
        if ($q !== '') {
            $like = '%'.mb_strtolower($q).'%';
            $query->where(fn ($sub) => $sub
                ->whereRaw('LOWER(title_ar) LIKE ?', [$like])
                ->orWhereRaw('LOWER(title_en) LIKE ?', [$like])
                ->orWhereRaw("LOWER(COALESCE(code, '')) LIKE ?", [$like]));
        }
        if (in_array($status, ['draft', 'published', 'archived'], true)) {
            $query->where('status', $status);
        }

        return response()->json(['courses' => $query->get()]);
    }

    public function storeCourse(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['nullable', 'string', 'max:50'],
            'titleAr' => ['required', 'string', 'max:200'],
            'titleEn' => ['required', 'string', 'max:200'],
            'descriptionAr' => ['nullable', 'string'],
            'descriptionEn' => ['nullable', 'string'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]);
        $now = now();
        $id = DB::table('courses')->insertGetId([
            'code' => $data['code'] ?? null,
            'title_ar' => trim($data['titleAr']),
            'title_en' => trim($data['titleEn']),
            'description_ar' => $data['descriptionAr'] ?? '',
            'description_en' => $data['descriptionEn'] ?? '',
            'status' => $data['status'] ?? 'draft',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['id' => $id], 201);
    }

    public function updateCourseStatus(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:draft,published,archived']]);
        DB::table('courses')->where('id', $id)->update(['status' => $data['status'], 'updated_at' => now()]);

        return response()->json(['ok' => true]);
    }

    public function destroyCourse(int $id): JsonResponse
    {
        DB::table('courses')->where('id', $id)->delete();

        return response()->json(['ok' => true]);
    }

    public function listLibraryCategories(): JsonResponse
    {
        $categories = DB::table('library_categories as lc')
            ->select(['lc.*', DB::raw("(SELECT COUNT(*) FROM resources r WHERE r.category_id = lc.id AND r.resource_type = 'book') as book_count")])
            ->orderBy('lc.sort_order')
            ->orderBy('lc.id')
            ->get();

        return response()->json(['categories' => $categories]);
    }

    public function storeLibraryCategory(Request $request): JsonResponse
    {
        $data = $request->validate([
            'nameAr' => ['required', 'string', 'max:160'],
            'nameEn' => ['required', 'string', 'max:160'],
            'sortOrder' => ['sometimes', 'integer', 'min:1'],
        ]);
        $now = now();
        $id = DB::table('library_categories')->insertGetId([
            'slug' => Str::slug($data['nameEn']).'-'.Str::random(4),
            'name_ar' => trim($data['nameAr']),
            'name_en' => trim($data['nameEn']),
            'sort_order' => $data['sortOrder'] ?? 10,
            'is_default' => false,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        $category = DB::table('library_categories')->where('id', $id)->first();

        return response()->json(['ok' => true, 'id' => $id, 'category' => $category], 201);
    }

    public function updateLibraryCategory(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'nameAr' => ['required', 'string', 'max:160'],
            'nameEn' => ['required', 'string', 'max:160'],
            'sortOrder' => ['sometimes', 'integer', 'min:1'],
        ]);
        DB::table('library_categories')->where('id', $id)->update([
            'name_ar' => trim($data['nameAr']),
            'name_en' => trim($data['nameEn']),
            'sort_order' => $data['sortOrder'] ?? 10,
            'updated_at' => now(),
        ]);
        $category = DB::table('library_categories')->where('id', $id)->first();

        return response()->json(['category' => $category]);
    }

    public function destroyLibraryCategory(int $id): JsonResponse
    {
        DB::table('resources')->where('category_id', $id)->update(['category_id' => null]);
        DB::table('library_categories')->where('id', $id)->delete();

        return response()->json(['ok' => true]);
    }

    public function listBooks(Request $request): JsonResponse
    {
        $q = trim(mb_strtolower((string) $request->query('q', '')));
        $categoryId = $request->query('categoryId');
        $universityId = $request->query('universityId');
        $status = $request->query('status');

        $query = DB::table('resources as r')
            ->leftJoin('library_categories as lc', 'lc.id', '=', 'r.category_id')
            ->leftJoin('universities as u', 'u.id', '=', 'r.university_id')
            ->leftJoin('faculties as f', 'f.id', '=', 'r.faculty_id')
            ->where('r.resource_type', 'book')
            ->select([
                'r.*',
                'r.faculty_id as college_id',
                'lc.slug as category_slug',
                'lc.name_ar as category_name_ar',
                'lc.name_en as category_name_en',
                'u.name_ar as university_name_ar',
                'u.name_en as university_name_en',
                'f.name_ar as college_name_ar',
                'f.name_en as college_name_en',
            ]);

        if ($categoryId) {
            $query->where('r.category_id', (int) $categoryId);
        }
        if ($universityId) {
            $query->where('r.university_id', (int) $universityId);
        }
        if ($status && in_array($status, ['draft', 'published', 'archived'], true)) {
            $query->where('r.status', $status);
        }
        if ($q !== '') {
            $like = '%'.$q.'%';
            $query->where(fn ($sub) => $sub
                ->whereRaw('LOWER(r.title_ar) LIKE ?', [$like])
                ->orWhereRaw('LOWER(r.title_en) LIKE ?', [$like])
                ->orWhereRaw('LOWER(r.author) LIKE ?', [$like]));
        }

        return response()->json(['books' => $this->hydrateBooks($query->orderByDesc('r.id')->get())]);
    }

    public function storeBook(Request $request): JsonResponse
    {
        $data = $request->validate([
            'titleAr' => ['required', 'string', 'max:220'],
            'titleEn' => ['required', 'string', 'max:220'],
            'descriptionAr' => ['nullable', 'string', 'max:2000'],
            'descriptionEn' => ['nullable', 'string', 'max:2000'],
            'language' => ['sometimes', 'in:ar,en,bilingual'],
            'author' => ['nullable', 'string', 'max:200'],
            'externalUrl' => ['nullable', 'url:http,https', 'max:500'],
            'categoryId' => ['nullable', 'integer'],
            'scopeType' => ['sometimes', 'in:all_students,university,college_all_majors,selected_colleges,selected_majors,custom_group'],
            'universityId' => ['nullable', 'integer'],
            'collegeId' => ['nullable', 'integer'],
            'collegeIds' => ['sometimes', 'array'],
            'programIds' => ['sometimes', 'array'],
            'customAudienceLabel' => ['nullable', 'string', 'max:200'],
            'academicLevel' => ['nullable', 'integer', 'min:1', 'max:8'],
            'semesterNumber' => ['nullable', 'integer', 'min:1', 'max:3'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]);
        $this->catalogService->assertSafeExternalUrl($data['externalUrl'] ?? null);

        $pdfPath = $this->saveBase64Asset($request->input('pdfUpload.base64Data'), 'pdf');
        $coverPath = $this->saveBase64Asset($request->input('coverUpload.base64Data'), 'image');

        $now = now();
        $id = DB::table('resources')->insertGetId([
            'title_ar' => trim($data['titleAr']),
            'title_en' => trim($data['titleEn']),
            'description_ar' => $data['descriptionAr'] ?? '',
            'description_en' => $data['descriptionEn'] ?? '',
            'resource_type' => 'book',
            'language' => $data['language'] ?? 'ar',
            'author' => trim((string) ($data['author'] ?? '')),
            'license' => 'MASAR Academic Reference',
            'external_url' => $data['externalUrl'] ?? null,
            'file_path' => $pdfPath,
            'cover_path' => $coverPath,
            'content_text' => $data['descriptionAr'] ?? ($data['descriptionEn'] ?? ''),
            'category_id' => $data['categoryId'] ?? null,
            'scope_type' => $data['scopeType'] ?? 'all_students',
            'university_id' => $data['universityId'] ?? null,
            'faculty_id' => $data['collegeId'] ?? null,
            'custom_audience_label' => trim((string) ($data['customAudienceLabel'] ?? '')),
            'academic_level' => $data['academicLevel'] ?? null,
            'semester_number' => $data['semesterNumber'] ?? null,
            'status' => $data['status'] ?? 'published',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->syncBookTargets($id, $data['collegeIds'] ?? [], $data['programIds'] ?? []);
        $book = $this->hydrateBooks(DB::table('resources')->where('id', $id)->get())->first();

        return response()->json(['ok' => true, 'id' => $id, 'book' => $book], 201);
    }

    public function updateBook(Request $request, int $id): JsonResponse
    {
        $existing = DB::table('resources')->where('id', $id)->where('resource_type', 'book')->first();
        if (! $existing) {
            return response()->json(['error' => 'book_not_found'], 404);
        }

        $data = $request->validate([
            'titleAr' => ['required', 'string', 'max:220'],
            'titleEn' => ['required', 'string', 'max:220'],
            'descriptionAr' => ['nullable', 'string', 'max:2000'],
            'descriptionEn' => ['nullable', 'string', 'max:2000'],
            'language' => ['sometimes', 'in:ar,en,bilingual'],
            'author' => ['nullable', 'string', 'max:200'],
            'externalUrl' => ['nullable', 'url:http,https', 'max:500'],
            'categoryId' => ['nullable', 'integer'],
            'scopeType' => ['sometimes', 'in:all_students,university,college_all_majors,selected_colleges,selected_majors,custom_group'],
            'universityId' => ['nullable', 'integer'],
            'collegeId' => ['nullable', 'integer'],
            'collegeIds' => ['sometimes', 'array'],
            'programIds' => ['sometimes', 'array'],
            'customAudienceLabel' => ['nullable', 'string', 'max:200'],
            'academicLevel' => ['nullable', 'integer', 'min:1', 'max:8'],
            'semesterNumber' => ['nullable', 'integer', 'min:1', 'max:3'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]);

        $pdfPath = $this->saveBase64Asset($request->input('pdfUpload.base64Data'), 'pdf') ?? $existing->file_path;
        $coverPath = $this->saveBase64Asset($request->input('coverUpload.base64Data'), 'image') ?? $existing->cover_path;
        if ($request->boolean('removeCover')) {
            $coverPath = null;
        }

        DB::table('resources')->where('id', $id)->update([
            'title_ar' => trim($data['titleAr']),
            'title_en' => trim($data['titleEn']),
            'description_ar' => $data['descriptionAr'] ?? '',
            'description_en' => $data['descriptionEn'] ?? '',
            'language' => $data['language'] ?? $existing->language,
            'author' => trim((string) ($data['author'] ?? '')),
            'external_url' => $data['externalUrl'] ?? $existing->external_url,
            'file_path' => $pdfPath,
            'cover_path' => $coverPath,
            'category_id' => $data['categoryId'] ?? $existing->category_id,
            'scope_type' => $data['scopeType'] ?? $existing->scope_type,
            'university_id' => $data['universityId'] ?? null,
            'faculty_id' => $data['collegeId'] ?? null,
            'custom_audience_label' => trim((string) ($data['customAudienceLabel'] ?? '')),
            'academic_level' => $data['academicLevel'] ?? null,
            'semester_number' => $data['semesterNumber'] ?? null,
            'status' => $data['status'] ?? $existing->status,
            'updated_at' => now(),
        ]);

        $this->syncBookTargets($id, $data['collegeIds'] ?? [], $data['programIds'] ?? []);
        $book = $this->hydrateBooks(DB::table('resources')->where('id', $id)->get())->first();

        return response()->json(['book' => $book]);
    }

    public function destroyBook(int $id): JsonResponse
    {
        $existing = DB::table('resources')->where('id', $id)->where('resource_type', 'book')->first();
        if (! $existing) {
            return response()->json(['error' => 'book_not_found'], 404);
        }
        if ($existing->file_path) {
            Storage::disk('private_uploads')->delete($existing->file_path);
        }
        if ($existing->cover_path) {
            Storage::disk('private_uploads')->delete($existing->cover_path);
        }
        DB::table('resources')->where('id', $id)->delete();

        return response()->json(['ok' => true]);
    }

    public function viewBook(int $id): BinaryFileResponse|JsonResponse
    {
        $row = DB::table('resources')->where('id', $id)->where('resource_type', 'book')->first();
        if (! $row) {
            return response()->json(['error' => 'book_not_found'], 404);
        }
        if ($row->file_path && Storage::disk('private_uploads')->exists($row->file_path)) {
            return response()->file(Storage::disk('private_uploads')->path($row->file_path), [
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'private, no-store',
            ]);
        }

        return response()->json([
            'id' => $row->id,
            'titleAr' => $row->title_ar,
            'titleEn' => $row->title_en,
            'descriptionAr' => $row->description_ar,
            'descriptionEn' => $row->description_en,
            'contentText' => $row->content_text ?? '',
        ]);
    }

    public function coverBook(int $id): BinaryFileResponse|JsonResponse
    {
        $row = DB::table('resources')->where('id', $id)->where('resource_type', 'book')->first();
        if (! $row || ! $row->cover_path || ! Storage::disk('private_uploads')->exists($row->cover_path)) {
            return response()->json(['error' => 'cover_not_found'], 404);
        }

        return response()->file(Storage::disk('private_uploads')->path($row->cover_path), [
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=300',
        ]);
    }

    public function uploadResourceFile(Request $request, int $id): JsonResponse
    {
        if (! $request->hasFile('file')) {
            return response()->json(['error' => 'file_required'], 400);
        }
        $file = $request->file('file');
        $bytes = file_get_contents($file->getRealPath());
        $isPdf = str_starts_with($bytes, '%PDF-');
        $isPng = str_starts_with($bytes, "\x89PNG\r\n\x1a\n");
        $isJpg = str_starts_with($bytes, "\xFF\xD8\xFF");

        if (! ($isPdf || $isPng || $isJpg)) {
            return response()->json(['error' => 'invalid_file_magic_bytes'], 422);
        }

        $ext = $isPdf ? 'pdf' : ($isPng ? 'png' : 'jpg');
        $storedPath = $file->storeAs('resources', "res_{$id}_".Str::random(12).".{$ext}", 'private_uploads');
        $column = $isPdf ? 'file_path' : 'cover_path';

        DB::table('resources')->where('id', $id)->update([$column => $storedPath, 'updated_at' => now()]);

        return response()->json(['ok' => true, 'path' => $storedPath]);
    }

    public function exploreAndGuidance(Request $request): JsonResponse
    {
        $q = trim(mb_strtolower((string) $request->query('q', '')));
        $type = trim((string) $request->query('type', ''));

        $oppQuery = DB::table('professional_opportunities')->orderByDesc('id');
        if ($q !== '') {
            $like = '%'.$q.'%';
            $oppQuery->where(fn ($sub) => $sub
                ->whereRaw('LOWER(title_ar) LIKE ?', [$like])
                ->orWhereRaw('LOWER(title_en) LIKE ?', [$like])
                ->orWhereRaw('LOWER(provider_name) LIKE ?', [$like]));
        }
        if (in_array($type, ['training_course', 'professional_certificate'], true)) {
            $oppQuery->where('type', $type);
        }

        return response()->json([
            'fields' => DB::table('skill_fields')->orderBy('id')->get(),
            'paths' => DB::table('learning_paths')->orderBy('id')->get(),
            'opportunities' => $oppQuery->limit(300)->get(),
            'guidance' => DB::table('guidance_items')->orderByDesc('id')->get(),
            'questions' => DB::table('question_bank')->orderByDesc('id')->limit(300)->get(),
        ]);
    }

    public function storeOpportunity(Request $request): JsonResponse
    {
        $data = $request->validate([
            'fieldId' => ['required', 'integer', 'exists:skill_fields,id'],
            'pathId' => ['nullable', 'integer', 'exists:learning_paths,id'],
            'type' => ['sometimes', 'in:training_course,professional_certificate'],
            'titleAr' => ['required', 'string', 'max:200'],
            'titleEn' => ['required', 'string', 'max:200'],
            'providerName' => ['required', 'string', 'max:200'],
            'externalUrl' => ['required', 'url:http,https', 'max:500'],
            'costType' => ['sometimes', 'in:free,paid,unspecified'],
            'price' => ['nullable', 'numeric', 'min:0'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]);
        $this->catalogService->assertSafeExternalUrl($data['externalUrl']);

        $now = now();
        $id = DB::table('professional_opportunities')->insertGetId([
            'field_id' => $data['fieldId'],
            'path_id' => $data['pathId'] ?? null,
            'type' => $data['type'] ?? 'training_course',
            'title_ar' => trim($data['titleAr']),
            'title_en' => trim($data['titleEn']),
            'provider_name' => trim($data['providerName']),
            'external_url' => trim($data['externalUrl']),
            'cost_type' => $data['costType'] ?? 'unspecified',
            'price' => $data['price'] ?? null,
            'currency' => isset($data['price']) ? 'USD' : null,
            'last_verified_at' => $now,
            'status' => $data['status'] ?? 'draft',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['id' => $id], 201);
    }

    public function destroyOpportunity(int $id): JsonResponse
    {
        $deleted = DB::table('professional_opportunities')->where('id', $id)->delete();

        return $deleted ? response()->json(['ok' => true]) : response()->json(['error' => 'opportunity_not_found'], 404);
    }

    public function listSubscriptions(): JsonResponse
    {
        $rows = DB::table('subscriptions as s')
            ->join('users as u', 'u.id', '=', 's.user_id')
            ->select(['s.*', 'u.full_name', 'u.email'])
            ->orderByDesc('s.id')
            ->limit(200)
            ->get();

        return response()->json([
            'subscriptions' => $rows,
            'transactions' => DB::table('payment_transactions')->orderByDesc('id')->limit(200)->get(),
        ]);
    }

    public function featureFlags(): JsonResponse
    {
        return response()->json(['flags' => DB::table('feature_flags')->orderBy('feature_key')->get()]);
    }

    public function toggleFeatureFlag(Request $request, string $key): JsonResponse
    {
        $flag = DB::table('feature_flags')->where('feature_key', $key)->first();
        if (! $flag) {
            return response()->json(['error' => 'not_found'], 404);
        }
        $enable = $request->boolean('enabled', true);
        if ($enable && $flag->requires_provider && empty(config('services.ai.key'))) {
            return response()->json(['error' => 'ai_provider_not_configured'], 409);
        }

        DB::table('feature_flags')->where('feature_key', $key)->update(['enabled' => $enable, 'updated_at' => now()]);

        return response()->json(['ok' => true]);
    }

    public function listRequests(Request $request): JsonResponse
    {
        $q = trim(mb_strtolower((string) $request->query('q', '')));
        $status = trim((string) $request->query('status', ''));
        $type = trim((string) $request->query('type', ''));

        $query = DB::table('user_requests as ur')
            ->join('users as u', 'u.id', '=', 'ur.user_id')
            ->select(['ur.*', 'u.full_name', 'u.email'])
            ->orderByDesc('ur.id');

        if ($q !== '') {
            $like = '%'.$q.'%';
            $query->where(fn ($sub) => $sub
                ->whereRaw('LOWER(ur.subject) LIKE ?', [$like])
                ->orWhereRaw('LOWER(ur.description) LIKE ?', [$like])
                ->orWhereRaw('LOWER(u.email) LIKE ?', [$like]));
        }
        if (in_array($status, ['open', 'in_review', 'resolved', 'rejected'], true)) {
            $query->where('ur.status', $status);
        }
        if ($type !== '') {
            $query->where('ur.request_type', $type);
        }

        return response()->json(['requests' => $query->get()]);
    }

    public function updateRequest(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', 'in:open,in_review,resolved,rejected'],
            'resolutionNote' => ['nullable', 'string', 'max:2000'],
        ]);
        DB::table('user_requests')->where('id', $id)->update([
            'status' => $data['status'],
            'resolution_note' => $data['resolutionNote'] ?? null,
            'updated_at' => now(),
        ]);

        return response()->json(['ok' => true]);
    }

    public function destroyRequest(int $id): JsonResponse
    {
        DB::table('user_requests')->where('id', $id)->delete();

        return response()->json(['ok' => true]);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $q = trim(mb_strtolower((string) $request->query('q', '')));
        $entityType = trim((string) $request->query('entityType', ''));
        $limit = min(500, max(1, (int) $request->query('limit', 150)));

        $query = DB::table('audit_logs as al')
            ->leftJoin('users as u', 'u.id', '=', 'al.actor_user_id')
            ->select(['al.id', 'al.actor_user_id', 'al.action', 'al.entity_type', 'al.entity_id', 'al.changes_json', 'al.created_at', 'u.email as actor_email'])
            ->orderByDesc('al.id');

        if ($q !== '') {
            $like = '%'.$q.'%';
            $query->where(fn ($sub) => $sub
                ->whereRaw('LOWER(al.action) LIKE ?', [$like])
                ->orWhereRaw('LOWER(al.entity_type) LIKE ?', [$like])
                ->orWhereRaw("LOWER(COALESCE(u.email, 'system')) LIKE ?", [$like]));
        }
        if ($entityType !== '') {
            $query->where('al.entity_type', $entityType);
        }

        return response()->json(['logs' => $query->limit($limit)->get()]);
    }

    private function hydrateBooks($rows)
    {
        $ids = collect($rows)->pluck('id')->all();
        if (empty($ids)) {
            return collect();
        }
        $programMap = DB::table('resource_target_programs as rtp')
            ->join('academic_programs as ap', 'ap.id', '=', 'rtp.academic_program_id')
            ->join('majors as m', 'm.id', '=', 'ap.major_id')
            ->whereIn('rtp.resource_id', $ids)
            ->select(['rtp.resource_id', 'ap.id', 'm.name_ar', 'm.name_en', 'ap.faculty_id as college_id'])
            ->get()
            ->groupBy('resource_id');

        $facultyMap = DB::table('resource_target_faculties as rtf')
            ->join('faculties as f', 'f.id', '=', 'rtf.faculty_id')
            ->whereIn('rtf.resource_id', $ids)
            ->select(['rtf.resource_id', 'f.id', 'f.name_ar', 'f.name_en', 'f.university_id'])
            ->get()
            ->groupBy('resource_id');

        return collect($rows)->map(function ($row) use ($programMap, $facultyMap) {
            $targetProgs = ($programMap->get($row->id) ?? collect())->values();
            $targetCols = ($facultyMap->get($row->id) ?? collect())->values();
            $arr = (array) $row;
            $arr['hasFile'] = ! empty($row->file_path);
            $arr['hasCover'] = ! empty($row->cover_path);
            $arr['targetProgramIds'] = $targetProgs->pluck('id')->all();
            $arr['targetPrograms'] = $targetProgs;
            $arr['targetCollegeIds'] = $targetCols->pluck('id')->all();
            $arr['targetColleges'] = $targetCols;

            return $arr;
        })->values();
    }

    private function syncBookTargets(int $bookId, array $collegeIds, array $programIds): void
    {
        DB::table('resource_target_faculties')->where('resource_id', $bookId)->delete();
        foreach (array_unique(array_map('intval', $collegeIds)) as $fid) {
            if ($fid > 0) {
                DB::table('resource_target_faculties')->insertOrIgnore(['resource_id' => $bookId, 'faculty_id' => $fid]);
            }
        }
        DB::table('resource_target_programs')->where('resource_id', $bookId)->delete();
        foreach (array_unique(array_map('intval', $programIds)) as $pid) {
            if ($pid > 0) {
                DB::table('resource_target_programs')->insertOrIgnore(['resource_id' => $bookId, 'academic_program_id' => $pid]);
            }
        }
    }

    private function saveBase64Asset(?string $base64Data, string $kind): ?string
    {
        if (! $base64Data || trim($base64Data) === '') {
            return null;
        }
        $clean = preg_replace('/^data:[^;]+;base64,/', '', trim($base64Data));
        $bytes = base64_decode($clean, true);
        if ($bytes === false || strlen($bytes) < 4) {
            abort(422, 'invalid_upload_bytes');
        }
        if ($kind === 'pdf' && ! str_starts_with($bytes, '%PDF-')) {
            abort(422, 'invalid_pdf_magic_bytes');
        }
        $isPng = str_starts_with($bytes, "\x89PNG\r\n\x1a\n");
        $isJpg = str_starts_with($bytes, "\xFF\xD8\xFF");
        if ($kind === 'image' && ! ($isPng || $isJpg)) {
            abort(422, 'invalid_image_magic_bytes');
        }
        $ext = $kind === 'pdf' ? 'pdf' : ($isPng ? 'png' : 'jpg');
        $path = 'resources/book_'.Str::random(14).".{$ext}";
        Storage::disk('private_uploads')->put($path, $bytes);

        return $path;
    }
}
