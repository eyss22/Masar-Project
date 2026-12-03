<?php
declare(strict_types=1);

namespace Masar\Controllers;

use Masar\Core\Controller;
use Masar\Core\I18n;
use Masar\Models\AdminModel;

final class AdminController extends Controller
{
    public function index(): void
    {
        $admin = $this->requireAdmin();
        $model = new AdminModel($this->pdo);

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $action = (string)($_POST['action'] ?? '');
            if ($action === 'toggle_flag') {
                // Strictly locked without configured provider (409 invariant)
                $_SESSION['flash_error'] = I18n::errorText('ai_provider_not_configured', $this->locale());
            } elseif ($action === 'user_status' && !empty($_POST['user_id'])) {
                $model->setUserStatus((int)$admin['id'], (int)$_POST['user_id'], (string)($_POST['status'] ?? 'active'));
                $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تم تحديث حالة الحساب.' : 'Account status updated.';
            } elseif ($action === 'request_status' && !empty($_POST['request_id'])) {
                $model->updateRequestStatus((int)$admin['id'], (int)$_POST['request_id'], (string)($_POST['status'] ?? 'resolved'));
                $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تمت معالجة الطلب.' : 'Request updated.';
            } elseif ($action === 'add_uni') {
                $ar = trim((string)($_POST['name_ar'] ?? ''));
                $en = trim((string)($_POST['name_en'] ?? ''));
                if ($ar !== '' && $en !== '') {
                    $model->addUniversity((int)$admin['id'], $ar, $en);
                    $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تمت إضافة الجامعة.' : 'University added.';
                }
            }
            $this->redirect('admin');
        }

        $this->render('admin', [
            'reports' => $model->getAggregateReports(),
            'users' => $model->listUsers(),
            'requests' => $model->listRequests(),
            'flags' => $model->listFeatureFlags(),
            'logs' => $model->listAuditLogs(),
            'pageTitle' => I18n::t('navAdmin', $this->locale()),
        ]);
    }
}
