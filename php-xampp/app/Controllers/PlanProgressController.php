<?php
declare(strict_types=1);

namespace Masar\Controllers;

use Masar\Core\AcademicMath;
use Masar\Core\Controller;
use Masar\Core\I18n;
use Masar\Models\PlanProgressModel;

final class PlanProgressController extends Controller
{
    public function plan(): void
    {
        $user = $this->requireStudentToolAccess();
        $profile = $this->currentProfile((int)$user['id']);
        if (!$profile) {
            $this->redirect('onboarding');
        }
        $model = new PlanProgressModel($this->pdo);
        $data = $model->getPlanData((int)$profile['id'], $profile['program_id'] ? (int)$profile['program_id'] : null);

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $year = max(1, min(8, (int)($_POST['year_number'] ?? 1)));
            $term = max(1, min(3, (int)($_POST['term_number'] ?? 1)));
            $name = trim((string)($_POST['course_name'] ?? ''));
            $credits = max(0.0, (float)($_POST['credits'] ?? 3));
            if ($name !== '') {
                $model->addTermCourse((int)$data['plan']['id'], $year, $term, $name, $credits);
                $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تمت إضافة المقرر إلى خطتك.' : 'Course added to your plan.';
            }
            $this->redirect('plan');
        }

        $this->render('plan', [
            'profile' => $profile,
            'planData' => $data,
            'pageTitle' => I18n::t('navPlan', $this->locale()),
        ]);
    }

    public function progress(): void
    {
        $user = $this->requireStudentToolAccess();
        $profile = $this->currentProfile((int)$user['id']);
        if (!$profile) {
            $this->redirect('onboarding');
        }
        $model = new PlanProgressModel($this->pdo);

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $action = (string)($_POST['action'] ?? '');
            if ($action === 'settings') {
                $model->saveProgressSettings(
                    (int)$profile['id'],
                    (float)($_POST['target_credits'] ?? 130),
                    (float)($_POST['initial_completed_credits'] ?? 0),
                    $_POST['initial_gpa'] !== '' ? (float)$_POST['initial_gpa'] : null,
                    ($_POST['grading_scale'] ?? 'percentage') === 'gpa4' ? 'gpa4' : 'percentage'
                );
                $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تم حفظ إعدادات خط الأساس.' : 'Baseline settings saved.';
            } elseif ($action === 'term') {
                $model->upsertTerm(
                    (int)$profile['id'],
                    (int)($_POST['academic_year'] ?? (int)gmdate('Y')),
                    (string)($_POST['term_code'] ?? 'fall'),
                    ($_POST['tracking_state'] ?? 'open') === 'closed' ? 'closed' : 'open',
                    $_POST['registered_credits'] !== '' ? (float)$_POST['registered_credits'] : null,
                    $_POST['completed_credits'] !== '' ? (float)$_POST['completed_credits'] : null,
                    $_POST['semester_gpa'] !== '' ? (float)$_POST['semester_gpa'] : null,
                    ($_POST['grading_scale'] ?? 'percentage') === 'gpa4' ? 'gpa4' : 'percentage'
                );
                $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تم تحديث بيانات الفصل.' : 'Term updated.';
            }
            $this->redirect('progress');
        }

        $this->render('progress', [
            'progress' => $model->getProgressData((int)$profile['id']),
            'pageTitle' => I18n::t('navProgress', $this->locale()),
        ]);
    }

    public function gpa(): void
    {
        $user = $this->requireStudentToolAccess();
        $uid = (int)$user['id'];
        $profile = $this->currentProfile($uid);
        $model = new PlanProgressModel($this->pdo);
        $result = null;

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $scale = ($_POST['grading_scale'] ?? 'percentage') === 'gpa4' ? 'gpa4' : 'percentage';
            $prevGpa = ($_POST['previous_gpa'] ?? '') !== '' ? (float)$_POST['previous_gpa'] : null;
            $prevCreds = ($_POST['previous_credits'] ?? '') !== '' ? (float)$_POST['previous_credits'] : null;
            $names = $_POST['course_name'] ?? [];
            $creditsArr = $_POST['credits'] ?? [];
            $gradesArr = $_POST['grade'] ?? [];
            $courses = [];
            foreach ($names as $i => $nm) {
                $courses[] = [
                    'courseName' => trim((string)$nm) ?: ('Course ' . ($i + 1)),
                    'credits' => (float)($creditsArr[$i] ?? 3),
                    'grade' => $gradesArr[$i] ?? null,
                ];
            }
            $result = $model->saveGpaCalculation($uid, $profile ? (int)$profile['id'] : null, $scale, $prevGpa, $prevCreds, $courses);
            $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تم حساب وحفظ المعدل في السجل.' : 'GPA calculated and saved.';
        }

        $this->render('gpa', [
            'history' => $model->getGpaHistory($uid),
            'latestResult' => $result,
            'pageTitle' => I18n::t('navGpa', $this->locale()),
        ]);
    }

    public function apiCalculateGpa(): void
    {
        $this->requireStudentToolAccess();
        $raw = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $calc = AcademicMath::calculateGpa(
            ($raw['scale'] ?? 'percentage') === 'gpa4' ? 'gpa4' : 'percentage',
            isset($raw['previousGpa']) && $raw['previousGpa'] !== '' ? (float)$raw['previousGpa'] : null,
            isset($raw['previousCredits']) && $raw['previousCredits'] !== '' ? (float)$raw['previousCredits'] : null,
            null,
            is_array($raw['courses'] ?? null) ? $raw['courses'] : []
        );
        $this->json($calc);
    }
}
