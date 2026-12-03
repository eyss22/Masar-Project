<?php
declare(strict_types=1);

namespace Masar\Controllers;

use Masar\Core\Controller;
use Masar\Core\I18n;
use Masar\Models\StudySpaceModel;

final class CalendarLibraryController extends Controller
{
    public function calendar(): void
    {
        $user = $this->requireStudentToolAccess();
        $uid = (int)$user['id'];
        $model = new StudySpaceModel($this->pdo);

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $action = (string)($_POST['action'] ?? 'create');
            if ($action === 'toggle' && !empty($_POST['event_id'])) {
                $model->toggleEventComplete($uid, (int)$_POST['event_id']);
            } else {
                $title = trim((string)($_POST['title'] ?? ''));
                if ($title !== '') {
                    $model->createEvent(
                        $uid,
                        $title,
                        (string)($_POST['event_type'] ?? 'study_task'),
                        (string)($_POST['local_date'] ?? gmdate('Y-m-d')),
                        (string)($_POST['priority'] ?? 'medium')
                    );
                    $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تمت إضافة الموعد إلى التقويم.' : 'Event added to calendar.';
                }
            }
            $this->redirect('calendar');
        }

        $this->render('calendar', [
            'events' => $model->getCalendarEvents($uid),
            'pageTitle' => I18n::t('navCalendar', $this->locale()),
        ]);
    }

    public function library(): void
    {
        $user = $this->requireStudentToolAccess();
        $uid = (int)$user['id'];
        $model = new StudySpaceModel($this->pdo);

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            if (!empty($_POST['topic_id'])) {
                $model->completeTopic($uid, (int)$_POST['topic_id']);
                $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تم تسجيل إكمال الموضوع (+10 XP).' : 'Topic marked complete (+10 XP).';
            }
            $this->redirect('library');
        }

        $q = trim((string)($_GET['q'] ?? ''));
        $this->render('library', [
            'library' => $model->getLibraryOverview($uid, $q),
            'query' => $q,
            'pageTitle' => I18n::t('navLibrary', $this->locale()),
        ]);
    }
}
