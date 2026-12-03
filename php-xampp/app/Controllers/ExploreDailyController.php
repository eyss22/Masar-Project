<?php
declare(strict_types=1);

namespace Masar\Controllers;

use Masar\Core\Controller;
use Masar\Core\I18n;
use Masar\Models\StudySpaceModel;

final class ExploreDailyController extends Controller
{
    public function daily(): void
    {
        $user = $this->requireStudentToolAccess();
        $uid = (int)$user['id'];
        $model = new StudySpaceModel($this->pdo);

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $model->updateDailyGoal($uid, (int)($_POST['target_activities'] ?? 3));
            $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تم تحديث هدف اليوم.' : 'Daily goal updated.';
            $this->redirect('daily');
        }

        $this->render('daily', [
            'daily' => $model->getDailySummary($uid),
            'pageTitle' => I18n::t('navDaily', $this->locale()),
        ]);
    }

    public function explore(): void
    {
        $user = $this->requireStudentToolAccess();
        $uid = (int)$user['id'];
        $model = new StudySpaceModel($this->pdo);

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $action = (string)($_POST['action'] ?? '');
            if ($action === 'enroll' && !empty($_POST['path_id'])) {
                $model->enrollPath($uid, (int)$_POST['path_id']);
                $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تم الالتحاق بالمسار.' : 'Enrolled in skill path.';
            } elseif ($action === 'complete_lesson' && !empty($_POST['lesson_id'])) {
                $model->completeLesson($uid, (int)$_POST['lesson_id']);
                $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تم إكمال الدرس (+15 XP).' : 'Lesson completed (+15 XP).';
            }
            $this->redirect('explore');
        }

        $this->render('explore', [
            'explore' => $model->getExploreData($uid),
            'pageTitle' => I18n::t('navExplore', $this->locale()),
        ]);
    }
}
