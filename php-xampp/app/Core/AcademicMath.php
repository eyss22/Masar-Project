<?php
declare(strict_types=1);

namespace Masar\Core;

final class AcademicMath
{
    public static function isMedicalProgram(?string $programNameAr, ?string $programNameEn, ?string $collegeAr = null, ?string $collegeEn = null): bool
    {
        $haystack = mb_strtolower(
            implode(' ', array_filter([$programNameAr, $programNameEn, $collegeAr, $collegeEn])),
            'UTF-8'
        );
        foreach (['medicine', 'nursing', 'الطب', 'التمريض', 'medical', 'طبي'] as $kw) {
            if (str_contains($haystack, $kw)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Blank GPA grades remain NULL / unknown (isEstimated = true), never coerced to 0.
     *
     * @param array<int, array{courseName?:string, credits:float, grade:float|string|null}> $courses
     * @return array{semesterGpa:float, cumulativeGpa:float, isEstimated:bool, validTermCredits:float, totalCreditsForDisplay:float}
     */
    public static function calculateGpa(
        string $scale,
        ?float $previousGpa,
        ?float $previousCredits,
        ?float $expectedCredits,
        array $courses
    ): array {
        $prevGpa = $previousGpa ?? 0.0;
        $prevCreds = max(0.0, $previousCredits ?? 0.0);
        $validPoints = 0.0;
        $validCreds = 0.0;
        $totalListedCreds = 0.0;
        $isEstimated = false;

        foreach ($courses as $c) {
            $cr = max(0.0, (float)($c['credits'] ?? 0));
            $totalListedCreds += $cr;
            $rawGrade = $c['grade'] ?? null;
            if ($rawGrade === null || $rawGrade === '') {
                $isEstimated = true;
                continue;
            }
            $grade = (float)$rawGrade;
            if ($scale === 'gpa4') {
                $grade = max(0.0, min(4.0, $grade));
            } else {
                $grade = max(0.0, min(100.0, $grade));
            }
            $validPoints += $grade * $cr;
            $validCreds += $cr;
        }

        if ($expectedCredits !== null && $expectedCredits > $validCreds) {
            $isEstimated = true;
        }

        $semesterGpa = $validCreds > 0 ? round($validPoints / $validCreds, 2) : 0.0;
        $cumDenom = $prevCreds + $validCreds;
        $cumulativeGpa = $cumDenom > 0
            ? round((($prevGpa * $prevCreds) + $validPoints) / $cumDenom, 2)
            : 0.0;

        return [
            'semesterGpa' => $semesterGpa,
            'cumulativeGpa' => $cumulativeGpa,
            'isEstimated' => $isEstimated,
            'validTermCredits' => $validCreds,
            'totalCreditsForDisplay' => $totalListedCreds,
        ];
    }

    /**
     * Visual progress bars cap cleanly at 100%, while exact numeric ratio remains preserved.
     *
     * @return array{completedCredits:float, registeredCredits:float, targetCredits:float, remainingCredits:float, completionPercent:float, visualBarPercent:int}
     */
    public static function summarizeProgress(?float $targetCredits, float $initialCompleted, array $closedTerms, array $openTerms): array
    {
        $completed = $initialCompleted;
        foreach ($closedTerms as $t) {
            $completed += (float)($t['completed_credits'] ?? 0);
        }
        $registered = 0.0;
        foreach ($openTerms as $t) {
            $registered += (float)($t['registered_credits'] ?? 0);
        }
        $target = max(0.0, (float)($targetCredits ?? 0));
        $remaining = max(0.0, $target - $completed);
        $pct = $target > 0 ? round(($completed / $target) * 100, 1) : 0.0;
        $visualPct = (int)min(100, max(0, round($pct)));

        return [
            'completedCredits' => round($completed, 2),
            'registeredCredits' => round($registered, 2),
            'targetCredits' => round($target, 2),
            'remainingCredits' => round($remaining, 2),
            'completionPercent' => $pct,
            'visualBarPercent' => $visualPct,
        ];
    }

    /**
     * Computes 21-day (504h) trial + paid status in UTC.
     */
    public static function evaluateSubscription(?array $sub): array
    {
        if (!$sub) {
            return [
                'accessState' => 'expired',
                'hasToolAccess' => false,
                'remainingDays' => 0,
                'remainingHours' => 0,
                'activeUntil' => Security::utcNow(),
            ];
        }
        $nowTs = time();
        $trialEnd = strtotime($sub['trial_ends_at'] . ' UTC') ?: 0;
        $paidEnd = !empty($sub['paid_until']) ? (strtotime($sub['paid_until'] . ' UTC') ?: 0) : 0;

        if ($paidEnd > $nowTs) {
            $secs = $paidEnd - $nowTs;
            return [
                'accessState' => 'active_paid',
                'hasToolAccess' => true,
                'remainingDays' => (int)ceil($secs / 86400),
                'remainingHours' => (int)ceil($secs / 3600),
                'activeUntil' => $sub['paid_until'],
            ];
        }
        if ($trialEnd > $nowTs) {
            $secs = $trialEnd - $nowTs;
            return [
                'accessState' => 'active_trial',
                'hasToolAccess' => true,
                'remainingDays' => (int)ceil($secs / 86400),
                'remainingHours' => (int)ceil($secs / 3600),
                'activeUntil' => $sub['trial_ends_at'],
            ];
        }
        return [
            'accessState' => 'expired',
            'hasToolAccess' => false,
            'remainingDays' => 0,
            'remainingHours' => 0,
            'activeUntil' => $paidEnd > $trialEnd ? (string)$sub['paid_until'] : (string)$sub['trial_ends_at'],
        ];
    }
}
