<?php

namespace App\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MasarDomainService
{
    public function evaluateSubscription(int $userId): array
    {
        $sub = DB::table('subscriptions')->where('user_id', $userId)->first();
        if (! $sub) {
            return [
                'status' => 'expired',
                'hasToolAccess' => false,
                'trialEndsAt' => null,
                'paidUntil' => null,
                'daysRemaining' => 0,
            ];
        }

        $now = Carbon::now('UTC');
        $trialEnd = Carbon::parse($sub->trial_ends_at, 'UTC');
        $paidEnd = $sub->paid_until ? Carbon::parse($sub->paid_until, 'UTC') : null;

        if ($paidEnd && $now->lt($paidEnd)) {
            return [
                'status' => 'paid_active',
                'hasToolAccess' => true,
                'trialEndsAt' => $trialEnd->toIso8601String(),
                'paidUntil' => $paidEnd->toIso8601String(),
                'daysRemaining' => max(1, (int) ceil($now->diffInSeconds($paidEnd) / 86400)),
            ];
        }

        // SUB-03: Exclusive boundary (now < trial_ends_at)
        if ($now->lt($trialEnd)) {
            return [
                'status' => 'trial_active',
                'hasToolAccess' => true,
                'trialEndsAt' => $trialEnd->toIso8601String(),
                'paidUntil' => $paidEnd?->toIso8601String(),
                'daysRemaining' => max(1, (int) ceil($now->diffInSeconds($trialEnd) / 86400)),
            ];
        }

        return [
            'status' => $paidEnd ? 'paid_expired' : 'trial_expired',
            'hasToolAccess' => false,
            'trialEndsAt' => $trialEnd->toIso8601String(),
            'paidUntil' => $paidEnd?->toIso8601String(),
            'daysRemaining' => 0,
        ];
    }

    /**
     * Exact parity with src/shared/academicMath.ts:
     * Blank/null grade is unknown (excluded from numerator/denominator and sets isEstimated = true), never 0.
     */
    public function calculateGpa(string $scale, ?float $previousGpa, ?float $previousCredits, array $courses): array
    {
        if (! in_array($scale, ['percentage', 'gpa4'], true)) {
            throw ValidationException::withMessages(['gradingScale' => ['invalid_grading_scale']]);
        }

        $maxGrade = $scale === 'percentage' ? 100.0 : 4.0;
        $weightedPoints = 0.0;
        $gradedCredits = 0.0;
        $totalRegisteredCredits = 0.0;
        $hasUnknown = false;

        foreach ($courses as $course) {
            $credits = (float) ($course['credits'] ?? 0);
            if ($credits <= 0) {
                throw ValidationException::withMessages(['courses' => ['invalid_credits']]);
            }
            $totalRegisteredCredits += $credits;
            $rawGrade = $course['grade'] ?? null;
            if ($rawGrade === null || $rawGrade === '') {
                $hasUnknown = true;
                continue;
            }
            $grade = (float) $rawGrade;
            if ($grade < 0 || $grade > $maxGrade) {
                throw ValidationException::withMessages(['courses' => ['invalid_grade_range']]);
            }
            $weightedPoints += $credits * $grade;
            $gradedCredits += $credits;
        }

        if ($gradedCredits <= 0) {
            throw ValidationException::withMessages(['courses' => ['gpa_zero_graded_credits']]);
        }

        $semesterResult = round($weightedPoints / $gradedCredits, 2);
        $prevCredits = max(0.0, (float) ($previousCredits ?? 0));
        if ($prevCredits > 0 && $previousGpa !== null) {
            if ($previousGpa < 0 || $previousGpa > $maxGrade) {
                throw ValidationException::withMessages(['previousGpa' => ['invalid_previous_gpa']]);
            }
            $cumResult = round((($previousGpa * $prevCredits) + $weightedPoints) / ($prevCredits + $gradedCredits), 2);
        } else {
            $cumResult = $semesterResult;
        }

        return [
            'gradingScale' => $scale,
            'semesterResult' => $semesterResult,
            'cumulativeResult' => $cumResult,
            'gradedCredits' => $gradedCredits,
            'totalRegisteredCredits' => $totalRegisteredCredits,
            'isEstimated' => $hasUnknown,
        ];
    }

    public function isMedicalProgram(?string $majorAr, ?string $majorEn, ?string $facultyAr, ?string $facultyEn): bool
    {
        $haystack = mb_strtolower(trim("{$majorAr} {$majorEn} {$facultyAr} {$facultyEn}"), 'UTF-8');
        foreach (['طب', 'تمريض', 'صيدل', 'medicine', 'nursing', 'medical', 'clinical', 'doctor of medicine'] as $kw) {
            if (str_contains($haystack, $kw)) {
                return true;
            }
        }

        return false;
    }

    public function audit(?int $actorUserId, string $action, string $entityType, string|int $entityId, array $changes = []): void
    {
        $sanitized = [];
        foreach ($changes as $k => $v) {
            $lk = strtolower((string) $k);
            if (str_contains($lk, 'password') || str_contains($lk, 'token') || str_contains($lk, 'secret')) {
                $sanitized[$k] = '[REDACTED]';
            } else {
                $sanitized[$k] = $v;
            }
        }

        DB::table('audit_logs')->insert([
            'actor_user_id' => $actorUserId,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => (string) $entityId,
            'changes_json' => json_encode($sanitized, JSON_UNESCAPED_UNICODE),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
