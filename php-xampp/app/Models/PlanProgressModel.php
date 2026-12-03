<?php
declare(strict_types=1);

namespace Masar\Models;

use Masar\Core\AcademicMath;
use Masar\Core\Security;
use PDO;

final class PlanProgressModel
{
    public function __construct(private PDO $pdo) {}

    public function getPlanData(int $profileId, ?int $programId): array
    {
        $stPlan = $this->pdo->prepare('SELECT * FROM personal_plans WHERE academic_profile_id = ? LIMIT 1');
        $stPlan->execute([$profileId]);
        $plan = $stPlan->fetch();
        if (!$plan) {
            $now = Security::utcNow();
            $this->pdo->prepare("INSERT INTO personal_plans (academic_profile_id, title, created_at, updated_at) VALUES (?, 'خطتي الدراسية', ?, ?)")->execute([$profileId, $now, $now]);
            $stPlan->execute([$profileId]);
            $plan = $stPlan->fetch();
        }

        $stTerms = $this->pdo->prepare('SELECT * FROM personal_plan_terms WHERE personal_plan_id = ? ORDER BY year_number, term_number');
        $stTerms->execute([(int)$plan['id']]);
        $terms = $stTerms->fetchAll();

        $stCourses = $this->pdo->prepare(
            'SELECT pc.* FROM personal_courses pc
             INNER JOIN personal_plan_terms ppt ON ppt.id = pc.personal_plan_term_id
             WHERE ppt.personal_plan_id = ? ORDER BY pc.sort_order, pc.id'
        );
        $stCourses->execute([(int)$plan['id']]);
        $courses = $stCourses->fetchAll();

        $refCourses = [];
        if ($programId) {
            $stRef = $this->pdo->prepare(
                "SELECT rpc.*, c.code, c.title_ar, c.title_en
                 FROM reference_plan_courses rpc
                 INNER JOIN reference_plans rp ON rp.id = rpc.reference_plan_id
                 INNER JOIN courses c ON c.id = rpc.course_id
                 WHERE rp.program_id = ? AND rp.status = 'published'
                 ORDER BY rpc.year_number, rpc.term_number, rpc.sort_order"
            );
            $stRef->execute([$programId]);
            $refCourses = $stRef->fetchAll();
        }

        return ['plan' => $plan, 'terms' => $terms, 'courses' => $courses, 'referenceCourses' => $refCourses];
    }

    public function addTermCourse(int $planId, int $year, int $term, string $courseName, float $credits): void
    {
        $now = Security::utcNow();
        $st = $this->pdo->prepare('SELECT id FROM personal_plan_terms WHERE personal_plan_id = ? AND year_number = ? AND term_number = ? LIMIT 1');
        $st->execute([$planId, $year, $term]);
        $termId = $st->fetchColumn();
        if (!$termId) {
            $ins = $this->pdo->prepare('INSERT INTO personal_plan_terms (personal_plan_id, year_number, term_number, title, sort_order) VALUES (?, ?, ?, ?, ?)');
            $ins->execute([$planId, $year, $term, "Y{$year} T{$term}", $year * 10 + $term]);
            $termId = (int)$this->pdo->lastInsertId();
        }
        $this->pdo->prepare('INSERT INTO personal_courses (personal_plan_term_id, course_name, credits, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([(int)$termId, $courseName, max(0, $credits), $now, $now]);
    }

    public function getProgressData(int $profileId): array
    {
        $stSet = $this->pdo->prepare('SELECT * FROM academic_progress_settings WHERE academic_profile_id = ? LIMIT 1');
        $stSet->execute([$profileId]);
        $settings = $stSet->fetch() ?: [
            'target_credits' => 130,
            'initial_completed_credits' => 0,
            'initial_gpa' => null,
            'initial_gpa_credits' => 0,
            'grading_scale' => 'percentage',
        ];

        $stTerms = $this->pdo->prepare('SELECT * FROM academic_terms WHERE academic_profile_id = ? ORDER BY academic_year DESC, id DESC');
        $stTerms->execute([$profileId]);
        $terms = $stTerms->fetchAll();

        $closed = array_values(array_filter($terms, static fn($t) => $t['tracking_state'] === 'closed'));
        $open = array_values(array_filter($terms, static fn($t) => $t['tracking_state'] === 'open'));

        $summary = AcademicMath::summarizeProgress(
            isset($settings['target_credits']) ? (float)$settings['target_credits'] : 0.0,
            (float)($settings['initial_completed_credits'] ?? 0),
            $closed,
            $open
        );

        return ['settings' => $settings, 'terms' => $terms, 'summary' => $summary];
    }

    public function saveProgressSettings(int $profileId, float $target, float $initCreds, ?float $initGpa, string $scale): void
    {
        $now = Security::utcNow();
        $this->pdo->prepare(
            "INSERT INTO academic_progress_settings (academic_profile_id, target_credits, initial_completed_credits, initial_gpa, initial_gpa_credits, grading_scale, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE target_credits = VALUES(target_credits), initial_completed_credits = VALUES(initial_completed_credits), initial_gpa = VALUES(initial_gpa), grading_scale = VALUES(grading_scale), updated_at = VALUES(updated_at)"
        )->execute([$profileId, $target, $initCreds, $initGpa, $initCreds, $scale, $now]);
    }

    public function upsertTerm(int $profileId, int $year, string $termCode, string $state, ?float $regCreds, ?float $compCreds, ?float $semGpa, string $scale): void
    {
        $now = Security::utcNow();
        $this->pdo->prepare(
            "INSERT INTO academic_terms (academic_profile_id, academic_year, term_code, tracking_state, registered_credits, completed_credits, semester_gpa, grading_scale, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE tracking_state = VALUES(tracking_state), registered_credits = VALUES(registered_credits), completed_credits = VALUES(completed_credits), semester_gpa = VALUES(semester_gpa), grading_scale = VALUES(grading_scale), updated_at = VALUES(updated_at)"
        )->execute([$profileId, $year, $termCode, $state, $regCreds, $compCreds, $semGpa, $scale, $now, $now]);
    }

    public function saveGpaCalculation(int $userId, ?int $profileId, string $scale, ?float $prevGpa, ?float $prevCreds, array $courses): array
    {
        $calc = AcademicMath::calculateGpa($scale, $prevGpa, $prevCreds, null, $courses);
        $now = Security::utcNow();
        $this->pdo->beginTransaction();
        try {
            $st = $this->pdo->prepare(
                "INSERT INTO gpa_calculations (user_id, academic_profile_id, grading_scale, previous_gpa, previous_credits, semester_result, cumulative_result, is_estimated, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
            );
            $st->execute([
                $userId,
                $profileId,
                $scale,
                $prevGpa,
                $prevCreds,
                $calc['semesterGpa'],
                $calc['cumulativeGpa'],
                $calc['isEstimated'] ? 1 : 0,
                $now,
            ]);
            $calcId = (int)$this->pdo->lastInsertId();
            $itemSt = $this->pdo->prepare("INSERT INTO gpa_calculation_items (calculation_id, course_name, credits, grade) VALUES (?, ?, ?, ?)");
            foreach ($courses as $c) {
                $itemSt->execute([
                    $calcId,
                    (string)($c['courseName'] ?? 'Course'),
                    (float)($c['credits'] ?? 0),
                    ($c['grade'] === '' || $c['grade'] === null) ? null : (float)$c['grade'],
                ]);
            }
            $this->pdo->commit();
            return $calc;
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }
    }

    public function getGpaHistory(int $userId): array
    {
        $st = $this->pdo->prepare('SELECT * FROM gpa_calculations WHERE user_id = ? ORDER BY id DESC LIMIT 10');
        $st->execute([$userId]);
        return $st->fetchAll();
    }
}
