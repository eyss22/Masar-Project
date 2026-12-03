<?php
declare(strict_types=1);

namespace Masar\Controllers;

use Masar\Core\Controller;
use Masar\Core\I18n;
use Masar\Core\Security;

final class AccountController extends Controller
{
    public function notifications(): void
    {
        $user = $this->requireAuth();
        $uid = (int)$user['id'];

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $this->pdo->prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL')
                ->execute([Security::utcNow(), $uid]);
            $this->redirect('notifications');
        }

        $st = $this->pdo->prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 40');
        $st->execute([$uid]);
        $this->render('notifications', [
            'notifications' => $st->fetchAll(),
            'pageTitle' => I18n::t('navNotifications', $this->locale()),
        ]);
    }

    public function profile(): void
    {
        $user = $this->requireAuth();
        $uid = (int)$user['id'];

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $action = (string)($_POST['action'] ?? 'profile');
            if ($action === 'profile') {
                $fullName = trim((string)($_POST['full_name'] ?? $user['full_name']));
                $loc = ($_POST['locale'] ?? 'ar') === 'en' ? 'en' : 'ar';
                $tz = trim((string)($_POST['timezone'] ?? 'Asia/Gaza')) ?: 'UTC';
                $this->pdo->prepare('UPDATE users SET full_name = ?, locale = ?, timezone = ?, updated_at = ? WHERE id = ?')
                    ->execute([$fullName, $loc, $tz, Security::utcNow(), $uid]);
                $_SESSION['locale'] = $loc;
                $_SESSION['flash_success'] = $loc === 'ar' ? 'تم حفظ الملف الشخصي.' : 'Profile saved.';
            } elseif ($action === 'request') {
                $this->pdo->prepare(
                    "INSERT INTO user_requests (user_id, request_type, subject, description, status, created_at, updated_at)
                     VALUES (?, ?, ?, ?, 'open', ?, ?)"
                )->execute([
                    $uid,
                    (string)($_POST['request_type'] ?? 'support'),
                    trim((string)($_POST['subject'] ?? '')),
                    trim((string)($_POST['description'] ?? '')),
                    Security::utcNow(),
                    Security::utcNow(),
                ]);
                $_SESSION['flash_success'] = $this->locale() === 'ar' ? 'تم إرسال الطلب بنجاح.' : 'Request submitted.';
            }
            $this->redirect('profile');
        }

        $stReq = $this->pdo->prepare('SELECT * FROM user_requests WHERE user_id = ? ORDER BY id DESC LIMIT 20');
        $stReq->execute([$uid]);
        $this->render('profile', [
            'user' => $user,
            'profile' => $this->currentProfile($uid),
            'requests' => $stReq->fetchAll(),
            'pageTitle' => I18n::t('navProfile', $this->locale()),
        ]);
    }

    public function exportJson(): void
    {
        $user = $this->requireAuth();
        $uid = (int)$user['id'];
        $payload = [
            'exportedAtUtc' => Security::utcNow(),
            'user' => [
                'fullName' => $user['full_name'],
                'email' => $user['email'],
                'locale' => $user['locale'],
                'timezone' => $user['timezone'],
            ],
            'academicProfile' => $this->currentProfile($uid),
            'subscription' => $this->currentSubscription($uid),
        ];
        header('Content-Type: application/json; charset=utf-8');
        header('Content-Disposition: attachment; filename="masar-export-' . $uid . '.json"');
        echo json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        exit;
    }

    public function subscription(): void
    {
        $user = $this->requireAuth();
        $uid = (int)$user['id'];

        $stSub = $this->pdo->prepare('SELECT * FROM subscriptions WHERE user_id = ? LIMIT 1');
        $stSub->execute([$uid]);
        $subRow = $stSub->fetch();

        if ($_SERVER['REQUEST_METHOD'] === 'POST' && $subRow) {
            $this->verifyPostCsrf();
            if (empty($this->config['billing']['simulated_checkout_enabled'])) {
                $_SESSION['flash_error'] = 'Simulated checkout disabled in production.';
                $this->redirect('subscription');
            }
            $consent = !empty($_POST['explicit_consent']);
            if (!$consent) {
                $_SESSION['flash_error'] = $this->locale() === 'ar' ? 'يلزم تأكيد الموافقة الصريحة أولًا.' : 'Explicit consent required.';
                $this->redirect('subscription');
            }
            $now = Security::utcNow();
            $nextPaid = gmdate('Y-m-d H:i:s', max(time(), strtotime(($subRow['paid_until'] ?? $subRow['trial_ends_at']) . ' UTC') ?: time()) + 30 * 86400);
            $idem = 'php-sim-' . bin2hex(random_bytes(8));
            $this->pdo->prepare("UPDATE subscriptions SET paid_until = ?, updated_at = ? WHERE id = ?")->execute([$nextPaid, $now, (int)$subRow['id']]);
            $this->pdo->prepare(
                "INSERT INTO payment_transactions (subscription_id, provider, provider_transaction_id, idempotency_key, transaction_type, amount, currency, status, is_simulated, paid_at, created_at)
                 VALUES (?, 'simulated_local', ?, ?, 'charge', 6.00, 'USD', 'succeeded', 1, ?, ?)"
            )->execute([(int)$subRow['id'], 'SIM-' . strtoupper(bin2hex(random_bytes(4))), $idem, $now, $now]);
            $_SESSION['flash_success'] = $this->locale() === 'ar'
                ? 'تم تمديد الاشتراك الاختباري 30 يومًا ($6 USD محاكاة).'
                : 'Simulated checkout succeeded — extended for 30 days.';
            $this->redirect('subscription');
        }

        $txs = [];
        if ($subRow) {
            $stTx = $this->pdo->prepare('SELECT * FROM payment_transactions WHERE subscription_id = ? ORDER BY id DESC LIMIT 20');
            $stTx->execute([(int)$subRow['id']]);
            $txs = $stTx->fetchAll();
        }

        $this->render('subscription', [
            'sub' => $this->currentSubscription($uid),
            'transactions' => $txs,
            'simulatedEnabled' => !empty($this->config['billing']['simulated_checkout_enabled']),
            'pageTitle' => I18n::t('navSubscription', $this->locale()),
        ]);
    }
}
