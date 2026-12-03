<?php
declare(strict_types=1);

namespace Masar\Controllers;

use Masar\Core\Controller;
use Masar\Core\I18n;
use Masar\Models\CatalogModel;
use Masar\Models\PlanProgressModel;
use Masar\Models\StudySpaceModel;

final class DashboardController extends Controller
{
    public function index(): void
    {
        $user = $this->requireAuth();
        if ($user['role'] === 'super_admin') {
            $this->redirect('admin');
        }

        $uid = (int)$user['id'];
        $profile = $this->currentProfile($uid);
        $planModel = new PlanProgressModel($this->pdo);
        $studyModel = new StudySpaceModel($this->pdo);

        $progress = $profile ? $planModel->getProgressData((int)$profile['id']) : null;
        $daily = $studyModel->getDailySummary($uid);
        $events = array_slice($studyModel->getCalendarEvents($uid), 0, 5);

        $this->render('dashboard', [
            'profile' => $profile,
            'progress' => $progress,
            'daily' => $daily,
            'events' => $events,
            'pageTitle' => I18n::t('navDashboard', $this->locale()),
        ]);
    }

    public function onboarding(): void
    {
        $user = $this->requireAuth();
        $uid = (int)$user['id'];
        $catalog = new CatalogModel($this->pdo);

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $switchMode = !empty($_POST['switch_mode']);
            $catalog->saveAcademicProfile($uid, [
                'program_id' => !empty($_POST['program_id']) ? (int)$_POST['program_id'] : null,
                'degree_id' => !empty($_POST['degree_id']) ? (int)$_POST['degree_id'] : null,
                'university_custom' => trim((string)($_POST['university_custom'] ?? '')),
                'college_custom' => trim((string)($_POST['college_custom'] ?? '')),
                'major_custom' => trim((string)($_POST['major_custom'] ?? '')),
                'admission_year' => !empty($_POST['admission_year']) ? (int)$_POST['admission_year'] : (int)gmdate('Y'),
                'current_level' => !empty($_POST['current_level']) ? (int)$_POST['current_level'] : 1,
                'current_term' => !empty($_POST['current_term']) ? (int)$_POST['current_term'] : 1,
            ], $switchMode);
            $_SESSION['flash_success'] = $this->locale() === 'ar'
                ? 'تم حفظ السياق الأكاديمي وتهيئة خطتك الدراسية.'
                : 'Academic context saved and personal plan initialized.';
            $this->redirect('dashboard');
        }

        $this->render('onboarding', [
            'catalog' => $catalog->getOnboardingCatalog(),
            'profile' => $this->currentProfile($uid),
            'pageTitle' => $this->locale() === 'ar' ? 'الإعداد الأكاديمي' : 'Academic Onboarding',
        ]);
    }

    public function notFound(): void
    {
        $this->render('not_found', ['pageTitle' => '404']);
    }
}
