<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProductivityController extends Controller
{
    public function calendarIndex(Request $request): JsonResponse
    {
        $events = DB::table('calendar_events')
            ->where('user_id', $request->user()->id)
            ->orderByRaw('COALESCE(start_at, due_at, created_at) ASC')
            ->get();

        $reminders = DB::table('event_reminders')->whereIn('event_id', $events->pluck('id'))->get()->groupBy('event_id');
        $conflicts = $this->detectTimeConflicts($events);

        return response()->json([
            'events' => $events->map(fn ($e) => [
                'id' => $e->id,
                'title' => $e->title,
                'description' => $e->description,
                'eventType' => $e->event_type,
                'startAt' => $e->start_at,
                'endAt' => $e->end_at,
                'dueAt' => $e->due_at,
                'allDay' => (bool) $e->all_day,
                'priority' => $e->priority,
                'recurrenceRule' => $e->recurrence_rule,
                'completedAt' => $e->completed_at,
                'reminders' => ($reminders->get($e->id) ?? collect())->values(),
            ]),
            'conflicts' => $conflicts,
        ]);
    }

    public function storeEvent(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string'],
            'eventType' => ['required', 'in:lecture,exam,assignment,review_session,study_task,personal'],
            'startAt' => ['nullable', 'date'],
            'endAt' => ['nullable', 'date'],
            'dueAt' => ['nullable', 'date'],
            'allDay' => ['sometimes', 'boolean'],
            'priority' => ['sometimes', 'in:low,medium,high'],
            'recurrenceRule' => ['sometimes', 'in:none,daily,weekly,monthly'],
        ]);

        $now = now();
        $id = DB::table('calendar_events')->insertGetId([
            'user_id' => $request->user()->id,
            'title' => trim($data['title']),
            'description' => $data['description'] ?? '',
            'event_type' => $data['eventType'],
            'start_at' => isset($data['startAt']) ? Carbon::parse($data['startAt']) : null,
            'end_at' => isset($data['endAt']) ? Carbon::parse($data['endAt']) : null,
            'due_at' => isset($data['dueAt']) ? Carbon::parse($data['dueAt']) : null,
            'all_day' => $data['allDay'] ?? false,
            'timezone' => $request->user()->timezone ?: 'Asia/Gaza',
            'priority' => $data['priority'] ?? 'medium',
            'recurrence_rule' => $data['recurrenceRule'] ?? 'none',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['ok' => true, 'id' => $id], 201);
    }

    public function updateEvent(Request $request, int $id): JsonResponse
    {
        $event = DB::table('calendar_events')->where('id', $id)->where('user_id', $request->user()->id)->first();
        if (! $event) {
            return response()->json(['error' => 'not_found'], 404);
        }

        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:200'],
            'description' => ['sometimes', 'nullable', 'string'],
            'priority' => ['sometimes', 'in:low,medium,high'],
            'startAt' => ['sometimes', 'nullable', 'date'],
            'endAt' => ['sometimes', 'nullable', 'date'],
            'dueAt' => ['sometimes', 'nullable', 'date'],
        ]);

        DB::table('calendar_events')->where('id', $id)->update([
            'title' => $data['title'] ?? $event->title,
            'description' => $data['description'] ?? $event->description,
            'priority' => $data['priority'] ?? $event->priority,
            'start_at' => array_key_exists('startAt', $data) && $data['startAt'] ? Carbon::parse($data['startAt']) : $event->start_at,
            'end_at' => array_key_exists('endAt', $data) && $data['endAt'] ? Carbon::parse($data['endAt']) : $event->end_at,
            'due_at' => array_key_exists('dueAt', $data) && $data['dueAt'] ? Carbon::parse($data['dueAt']) : $event->due_at,
            'updated_at' => now(),
        ]);

        return response()->json(['ok' => true]);
    }

    public function destroyEvent(Request $request, int $id): JsonResponse
    {
        $deleted = DB::table('calendar_events')->where('id', $id)->where('user_id', $request->user()->id)->delete();

        return $deleted ? response()->json(['ok' => true]) : response()->json(['error' => 'not_found'], 404);
    }

    public function completeEvent(Request $request, int $id): JsonResponse
    {
        $event = DB::table('calendar_events')->where('id', $id)->where('user_id', $request->user()->id)->first();
        if (! $event) {
            return response()->json(['error' => 'not_found'], 404);
        }

        $now = now();
        DB::table('calendar_events')->where('id', $id)->update(['completed_at' => $now, 'updated_at' => $now]);

        $tz = $request->user()->timezone ?: 'Asia/Gaza';
        $today = Carbon::now($tz)->toDateString();
        DB::table('activity_log')->insertOrIgnore([
            'user_id' => $request->user()->id,
            'activity_type' => 'task_completed',
            'source_key' => "event:{$id}",
            'activity_date' => $today,
            'xp_awarded' => 10,
            'timezone' => $tz,
            'created_at' => $now,
        ]);

        return response()->json(['ok' => true, 'xpAwarded' => 10]);
    }

    public function dailyIndex(Request $request): JsonResponse
    {
        $tz = $request->user()->timezone ?: 'Asia/Gaza';
        $today = Carbon::now($tz)->toDateString();

        $goal = DB::table('daily_goals')->where('user_id', $request->user()->id)->where('goal_date', $today)->first();
        $target = (int) ($goal->target_activities ?? 3);

        $logs = DB::table('activity_log')->where('user_id', $request->user()->id)->orderByDesc('activity_date')->get();
        $totalXp = (int) $logs->sum('xp_awarded');
        $todayCount = (int) $logs->where('activity_date', $today)->where('activity_type', '!=', 'daily_goal_bonus')->count();

        return response()->json([
            'todayDate' => $today,
            'targetActivities' => $target,
            'todayCompletedActivities' => $todayCount,
            'totalXp' => $totalXp,
            'recentActivities' => $logs->take(20)->values(),
        ]);
    }

    public function updateDailyGoal(Request $request): JsonResponse
    {
        $data = $request->validate(['targetActivities' => ['required', 'integer', 'min:1', 'max:20']]);
        $tz = $request->user()->timezone ?: 'Asia/Gaza';
        $today = Carbon::now($tz)->toDateString();

        DB::table('daily_goals')->updateOrInsert(
            ['user_id' => $request->user()->id, 'goal_date' => $today],
            ['target_activities' => $data['targetActivities'], 'timezone' => $tz, 'updated_at' => now(), 'created_at' => now()]
        );

        return response()->json(['ok' => true]);
    }

    public function intelligenceOverview(Request $request): JsonResponse
    {
        $userId = $request->user()->id;

        $perfRows = DB::table('quiz_attempt_answers as qaa')
            ->join('quiz_attempts as qa', 'qa.id', '=', 'qaa.attempt_id')
            ->join('question_bank as qb', 'qb.id', '=', 'qaa.question_id')
            ->join('topics as t', 't.id', '=', 'qb.topic_id')
            ->where('qa.user_id', $userId)
            ->where('qa.status', 'submitted')
            ->whereNotNull('qb.topic_id')
            ->groupBy('qb.topic_id', 't.title_ar', 't.title_en')
            ->selectRaw('qb.topic_id, t.title_ar, t.title_en, COUNT(*) as answered_count, SUM(CASE WHEN qaa.is_correct = 1 THEN 1 ELSE 0 END) as correct_count')
            ->get();

        $performance = $perfRows->map(function ($r) {
            $acc = $r->answered_count > 0 ? round(($r->correct_count / $r->answered_count) * 100, 1) : 0;
            $status = $r->answered_count < 3 ? 'insufficient_evidence' : ($acc >= 80 ? 'good' : ($acc >= 60 ? 'needs_review' : 'priority_review'));

            return [
                'topicId' => (int) $r->topic_id,
                'topicTitleAr' => $r->title_ar,
                'topicTitleEn' => $r->title_en,
                'answeredCount' => (int) $r->answered_count,
                'correctCount' => (int) $r->correct_count,
                'accuracyPercent' => $acc,
                'status' => $status,
            ];
        })->values();

        $sampleResources = DB::table('resources')
            ->where('status', 'published')
            ->orderByDesc('id')
            ->limit(6)
            ->get(['id', 'title_ar', 'title_en'])
            ->map(fn ($r) => [
                'id' => (int) $r->id,
                'type' => 'resource',
                'titleAr' => $r->title_ar,
                'titleEn' => $r->title_en,
                'reasonCodes' => ['quality_signal'],
            ]);

        $availableTopics = DB::table('topics as t')
            ->join('courses as c', 'c.id', '=', 't.course_id')
            ->where('t.status', 'published')
            ->selectRaw("t.id, t.title_ar, t.title_en, c.title_ar as course_title_ar, c.title_en as course_title_en, (SELECT COUNT(*) FROM question_bank qb WHERE qb.topic_id = t.id AND qb.status = 'published') as question_count")
            ->orderByDesc('question_count')
            ->limit(60)
            ->get();

        $flags = DB::table('feature_flags')->get(['feature_key', 'enabled'])->map(fn ($f) => [
            'key' => $f->feature_key,
            'enabled' => (bool) $f->enabled,
        ]);

        return response()->json([
            'recommendations' => $sampleResources,
            'performance' => $performance,
            'availableTopics' => $availableTopics,
            'generativeAiFeatures' => $flags,
        ]);
    }

    public function studyPlanPreview(Request $request): JsonResponse
    {
        $data = $request->validate([
            'examDate' => ['required', 'date'],
            'dailyMinutes' => ['required', 'integer', 'min:15', 'max:480'],
            'topicIds' => ['required', 'array', 'min:1'],
        ]);

        $topics = DB::table('topics')->whereIn('id', array_map('intval', $data['topicIds']))->where('status', 'published')->get(['id', 'title_ar', 'title_en']);
        if ($topics->isEmpty()) {
            return response()->json(['error' => 'no_topics_selected'], 400);
        }

        $tz = $request->user()->timezone ?: 'Asia/Gaza';
        $cursor = Carbon::now($tz)->addDay()->startOfDay();
        $exam = Carbon::parse($data['examDate'], $tz)->startOfDay();
        if ($exam->lt($cursor)) {
            $exam = $cursor->copy();
        }

        $days = max(1, $cursor->diffInDays($exam) + 1);
        $sessions = [];
        foreach ($topics->values() as $idx => $t) {
            $dayOffset = $idx % $days;
            $sessionDate = $cursor->copy()->addDays($dayOffset)->toDateString();
            $sessions[] = [
                'topicId' => $t->id,
                'titleAr' => $t->title_ar,
                'titleEn' => $t->title_en,
                'date' => $sessionDate,
                'startTime' => '17:00',
                'endTime' => '18:00',
                'priority' => $idx === 0 ? 'high' : 'medium',
                'hasConflict' => false,
            ];
        }

        return response()->json([
            'proposal' => [
                'valid' => true,
                'sessions' => $sessions,
                'totalSessions' => count($sessions),
            ],
        ]);
    }

    public function studyPlanCommit(Request $request): JsonResponse
    {
        $data = $request->validate([
            'approved' => ['required', 'boolean'],
            'sessions' => ['required', 'array', 'min:1', 'max:60'],
        ]);
        if (! $data['approved']) {
            return response()->json(['error' => 'explicit_approval_required'], 400);
        }

        $tz = $request->user()->timezone ?: 'Asia/Gaza';
        $now = now();
        $count = 0;

        foreach ($data['sessions'] as $s) {
            $dateStr = (string) ($s['date'] ?? '');
            $startStr = (string) ($s['startTime'] ?? '17:00');
            $endStr = (string) ($s['endTime'] ?? '18:00');
            if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateStr)) {
                continue;
            }
            $dedupKey = "studyplan:{$request->user()->id}:".((int) ($s['topicId'] ?? 0)).":{$dateStr}:{$startStr}";
            if (DB::table('calendar_events')->where('user_id', $request->user()->id)->where('dedup_key', $dedupKey)->exists()) {
                continue;
            }
            DB::table('calendar_events')->insert([
                'user_id' => $request->user()->id,
                'title' => 'مراجعة: '.mb_substr((string) ($s['titleAr'] ?? $s['titleEn'] ?? 'موضوع دراسي'), 0, 180),
                'description' => 'جلسة مراجعة مجدولة عبر مخطط مسار المحلي',
                'event_type' => 'review_session',
                'start_at' => Carbon::parse("{$dateStr} {$startStr}", $tz)->utc(),
                'end_at' => Carbon::parse("{$dateStr} {$endStr}", $tz)->utc(),
                'local_date' => $dateStr,
                'timezone' => $tz,
                'priority' => ($s['priority'] ?? 'medium') === 'high' ? 'high' : 'medium',
                'recurrence_rule' => 'none',
                'dedup_key' => $dedupKey,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $count++;
        }

        return response()->json(['ok' => true, 'savedSessionsCount' => $count], 201);
    }

    public function listQuizzes(Request $request): JsonResponse
    {
        return response()->json([
            'attempts' => DB::table('quiz_attempts')->where('user_id', $request->user()->id)->orderByDesc('id')->limit(20)->get(),
        ]);
    }

    public function startQuiz(Request $request): JsonResponse
    {
        $topicId = $request->input('topicId');
        $lessonId = $request->input('lessonId');
        $count = min(20, max(1, (int) $request->input('count', 5)));

        $query = DB::table('question_bank')->where('status', 'published');
        if ($topicId) {
            $query->where('topic_id', (int) $topicId);
        } elseif ($lessonId) {
            $query->where('lesson_id', (int) $lessonId);
        }
        $questions = $query->inRandomOrder()->limit($count)->get();
        if ($questions->isEmpty()) {
            return response()->json(['error' => 'question_bank_empty', 'availableCount' => 0], 404);
        }

        $now = now();
        $attemptId = DB::table('quiz_attempts')->insertGetId([
            'user_id' => $request->user()->id,
            'context_label' => $topicId ? "Topic #{$topicId}" : ($lessonId ? "Lesson #{$lessonId}" : 'General Practice'),
            'topic_id' => $topicId ? (int) $topicId : null,
            'lesson_id' => $lessonId ? (int) $lessonId : null,
            'started_at' => $now,
            'total_questions' => $questions->count(),
            'status' => 'in_progress',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $clientQuestions = [];
        foreach ($questions as $q) {
            $opts = DB::table('question_options')->where('question_id', $q->id)->orderBy('sort_order')->get();
            $snapshot = [
                'questionTextAr' => $q->question_text_ar,
                'questionTextEn' => $q->question_text_en,
                'explanationAr' => $q->explanation_ar,
                'explanationEn' => $q->explanation_en,
                'options' => $opts->all(),
            ];
            DB::table('quiz_attempt_answers')->insert([
                'attempt_id' => $attemptId,
                'question_id' => $q->id,
                'snapshot_json' => json_encode($snapshot),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $clientQuestions[] = [
                'questionId' => $q->id,
                'questionType' => $q->question_type,
                'questionTextAr' => $q->question_text_ar,
                'questionTextEn' => $q->question_text_en,
                'difficulty' => $q->difficulty,
                'options' => $opts->map(fn ($o) => ['id' => $o->id, 'optionTextAr' => $o->option_text_ar, 'optionTextEn' => $o->option_text_en])->values(),
            ];
        }

        return response()->json([
            'attemptId' => $attemptId,
            'requestedCount' => $count,
            'availableCount' => $questions->count(),
            'questions' => $clientQuestions,
        ], 201);
    }

    public function submitQuiz(Request $request, int $attemptId): JsonResponse
    {
        $attempt = DB::table('quiz_attempts')->where('id', $attemptId)->where('user_id', $request->user()->id)->first();
        if (! $attempt) {
            return response()->json(['error' => 'attempt_not_found'], 404);
        }
        if ($attempt->status === 'submitted') {
            return response()->json(['error' => 'attempt_already_submitted'], 409);
        }

        $answers = $request->input('answers', []);
        $rows = DB::table('quiz_attempt_answers')->where('attempt_id', $attemptId)->get();
        $correct = 0;
        $review = [];

        foreach ($rows as $r) {
            $snap = json_decode($r->snapshot_json, true);
            $selected = isset($answers[$r->question_id]) ? (int) $answers[$r->question_id] : null;
            $correctOpt = collect($snap['options'] ?? [])->firstWhere('is_correct', 1);
            $isCorr = $selected && $correctOpt && $selected === (int) $correctOpt['id'];
            if ($isCorr) {
                $correct++;
            }
            DB::table('quiz_attempt_answers')->where('id', $r->id)->update([
                'selected_option_id' => $selected,
                'is_correct' => $isCorr,
                'updated_at' => now(),
            ]);
            $review[] = [
                'questionId' => $r->question_id,
                'questionTextAr' => $snap['questionTextAr'] ?? '',
                'questionTextEn' => $snap['questionTextEn'] ?? '',
                'selectedOptionId' => $selected,
                'correctOptionId' => $correctOpt['id'] ?? null,
                'isCorrect' => $isCorr,
                'explanationAr' => $snap['explanationAr'] ?? '',
                'explanationEn' => $snap['explanationEn'] ?? '',
            ];
        }

        $total = $rows->count();
        $score = $total > 0 ? round(($correct / $total) * 100, 2) : 0;
        DB::table('quiz_attempts')->where('id', $attemptId)->update([
            'status' => 'submitted',
            'completed_at' => now(),
            'score' => $score,
            'correct_answers' => $correct,
            'updated_at' => now(),
        ]);

        return response()->json([
            'attemptId' => $attemptId,
            'score' => $score,
            'correctCount' => $correct,
            'totalQuestions' => $total,
            'review' => $review,
            'xpAwarded' => 15,
        ]);
    }

    public function generativeBlocked(): JsonResponse
    {
        return response()->json([
            'error' => 'ai_provider_not_configured',
            'message' => 'Generative AI endpoints remain disabled until an approved provider is configured.',
        ], 409);
    }

    public function notificationsIndex(Request $request): JsonResponse
    {
        $items = DB::table('notifications')->where('user_id', $request->user()->id)->orderByDesc('id')->limit(50)->get();

        return response()->json(['notifications' => $items]);
    }

    public function markNotificationRead(Request $request, int $id): JsonResponse
    {
        DB::table('notifications')->where('id', $id)->where('user_id', $request->user()->id)->update(['read_at' => now()]);

        return response()->json(['ok' => true]);
    }

    public function markAllNotificationsRead(Request $request): JsonResponse
    {
        DB::table('notifications')->where('user_id', $request->user()->id)->whereNull('read_at')->update(['read_at' => now()]);

        return response()->json(['ok' => true]);
    }

    private function detectTimeConflicts($events): array
    {
        $timed = $events->filter(fn ($e) => $e->start_at && $e->end_at)->values();
        $conflicts = [];
        for ($i = 0; $i < $timed->count(); $i++) {
            for ($j = $i + 1; $j < $timed->count(); $j++) {
                $a = $timed[$i];
                $b = $timed[$j];
                if ($a->start_at < $b->end_at && $b->start_at < $a->end_at) {
                    $conflicts[] = ['eventA' => $a->id, 'eventB' => $b->id];
                }
            }
        }

        return $conflicts;
    }
}
