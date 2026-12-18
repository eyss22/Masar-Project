<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\MasarDomainService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class LearningController extends Controller
{
    public function __construct(private readonly MasarDomainService $domainService)
    {
    }

    public function libraryIndex(Request $request): JsonResponse
    {
        $categories = DB::table('library_categories')->orderBy('sort_order')->get();
        $query = DB::table('resources as r')
            ->leftJoin('library_categories as lc', 'lc.id', '=', 'r.category_id')
            ->where('r.status', 'published')
            ->select(['r.*', 'lc.slug as category_slug', 'lc.name_ar as category_name_ar', 'lc.name_en as category_name_en']);

        if ($type = $request->query('type')) {
            $query->where('r.resource_type', $type);
        }
        if ($category = $request->query('category')) {
            $query->where('lc.slug', $category);
        }
        if ($q = trim((string) $request->query('q', ''))) {
            $query->where(function ($sub) use ($q): void {
                $sub->where('r.title_ar', 'like', "%{$q}%")
                    ->orWhere('r.title_en', 'like', "%{$q}%")
                    ->orWhere('r.author', 'like', "%{$q}%");
            });
        }

        $resources = $query->orderByDesc('r.id')->limit(120)->get();
        $favorites = DB::table('user_favorites')->where('user_id', $request->user()->id)->pluck('resource_id')->all();

        return response()->json([
            'categories' => $categories,
            'resources' => $resources,
            'favoriteIds' => $favorites,
        ]);
    }

    public function toggleFavorite(Request $request, int $resourceId, bool $add): JsonResponse
    {
        if ($add) {
            DB::table('user_favorites')->insertOrIgnore([
                'user_id' => $request->user()->id,
                'resource_id' => $resourceId,
                'created_at' => now(),
            ]);
        } else {
            DB::table('user_favorites')
                ->where('user_id', $request->user()->id)
                ->where('resource_id', $resourceId)
                ->delete();
        }

        return response()->json(['ok' => true, 'favorited' => $add]);
    }

    public function completeTopic(Request $request, int $topicId): JsonResponse
    {
        $now = now();
        $inserted = DB::table('user_topic_progress')->insertOrIgnore([
            'user_id' => $request->user()->id,
            'topic_id' => $topicId,
            'completed_at' => $now,
        ]);

        $tz = $request->user()->timezone ?: 'Asia/Gaza';
        $today = Carbon::now($tz)->toDateString();
        $xpAwarded = $inserted ? 15 : 0;
        if ($inserted) {
            DB::table('activity_log')->insertOrIgnore([
                'user_id' => $request->user()->id,
                'activity_type' => 'topic_completed',
                'source_key' => "topic:{$topicId}",
                'activity_date' => $today,
                'xp_awarded' => 15,
                'timezone' => $tz,
                'created_at' => $now,
            ]);
        }

        return response()->json(['ok' => true, 'awarded' => $xpAwarded > 0, 'xpAwarded' => $xpAwarded]);
    }

    public function streamResource(int $id, string $mode): JsonResponse|BinaryFileResponse
    {
        $res = DB::table('resources')->where('id', $id)->where('status', 'published')->first();
        if (! $res) {
            return response()->json(['error' => 'not_found'], 404);
        }

        if ($mode === 'view') {
            DB::table('resources')->where('id', $id)->increment('view_count');
            return response()->json([
                'id' => $res->id,
                'titleAr' => $res->title_ar,
                'titleEn' => $res->title_en,
                'descriptionAr' => $res->description_ar,
                'descriptionEn' => $res->description_en,
                'contentText' => $res->content_text,
                'externalUrl' => $res->external_url,
            ]);
        }

        $relPath = $mode === 'cover' ? $res->cover_path : $res->file_path;
        if (! $relPath || ! Storage::disk('private_uploads')->exists($relPath)) {
            return response()->json(['error' => 'file_not_found'], 404);
        }
        if ($mode === 'download') {
            DB::table('resources')->where('id', $id)->increment('download_count');
        }

        $absPath = Storage::disk('private_uploads')->path($relPath);
        return $mode === 'download'
            ? response()->download($absPath, basename($absPath))
            : response()->file($absPath);
    }

    public function exploreIndex(Request $request): JsonResponse
    {
        $fields = DB::table('skill_fields')->where('status', 'published')->get();
        $paths = DB::table('learning_paths')->where('status', 'published')->get();
        $opportunities = DB::table('professional_opportunities')->where('status', 'published')->get();
        $enrollments = DB::table('path_enrollments')->where('user_id', $request->user()->id)->pluck('path_id')->all();

        return response()->json(compact('fields', 'paths', 'opportunities', 'enrollments'));
    }

    public function enrollPath(Request $request, int $pathId): JsonResponse
    {
        if (! DB::table('learning_paths')->where('id', $pathId)->where('status', 'published')->exists()) {
            return response()->json(['error' => 'not_found'], 404);
        }
        DB::table('path_enrollments')->insertOrIgnore([
            'user_id' => $request->user()->id,
            'path_id' => $pathId,
            'enrolled_at' => now(),
        ]);

        return response()->json(['ok' => true]);
    }

    public function completeLesson(Request $request, int $lessonId): JsonResponse
    {
        $now = now();
        $inserted = DB::table('user_lesson_progress')->insertOrIgnore([
            'user_id' => $request->user()->id,
            'lesson_id' => $lessonId,
            'completed_at' => $now,
        ]);

        $tz = $request->user()->timezone ?: 'Asia/Gaza';
        $today = Carbon::now($tz)->toDateString();
        if ($inserted) {
            DB::table('activity_log')->insertOrIgnore([
                'user_id' => $request->user()->id,
                'activity_type' => 'lesson_completed',
                'source_key' => "lesson:{$lessonId}",
                'activity_date' => $today,
                'xp_awarded' => 15,
                'timezone' => $tz,
                'created_at' => $now,
            ]);
        }

        return response()->json(['ok' => true, 'xpAwarded' => $inserted ? 15 : 0]);
    }

    public function guidanceIndex(Request $request): JsonResponse
    {
        $profile = DB::table('academic_profiles as ap')
            ->leftJoin('majors as m', 'm.id', '=', 'ap.major_id')
            ->leftJoin('faculties as f', 'f.id', '=', 'ap.faculty_id')
            ->where('ap.user_id', $request->user()->id)
            ->where('ap.status', 'current')
            ->select(['ap.*', 'm.name_ar as major_ar', 'm.name_en as major_en', 'f.name_ar as faculty_ar', 'f.name_en as faculty_en'])
            ->first();

        $medicalEligible = $profile
            ? $this->domainService->isMedicalProgram(
                $profile->major_ar ?? $profile->major_custom,
                $profile->major_en ?? $profile->major_custom,
                $profile->faculty_ar ?? $profile->college_custom,
                $profile->faculty_en ?? $profile->college_custom
            )
            : false;

        $itemsQuery = DB::table('guidance_items')->where('status', 'published');
        if (! $medicalEligible) {
            $itemsQuery->where('audience_scope', '!=', 'medical_only');
        }

        return response()->json([
            'items' => $itemsQuery->orderByDesc('id')->get(),
            'medicalDictionaryEligible' => $medicalEligible,
        ]);
    }
}
