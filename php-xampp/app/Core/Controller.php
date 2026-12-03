<?php
declare(strict_types=1);

namespace Masar\Core;

use PDO;

abstract class Controller
{
    public function __construct(
        protected PDO $pdo,
        protected array $config
    ) {}

    protected function locale(): string
    {
        return I18n::getLocale();
    }

    protected function baseUrl(): string
    {
        return $this->config['base_url'];
    }

    protected function url(string $route): string
    {
        $clean = ltrim($route, '/');
        return $this->baseUrl() . '/index.php?route=' . urlencode($clean);
    }

    protected function redirect(string $route): never
    {
        header('Location: ' . $this->url($route));
        exit;
    }

    protected function json(array $payload, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    protected function currentUser(): ?array
    {
        $uid = $_SESSION['user_id'] ?? null;
        if (!$uid) {
            return null;
        }
        $stmt = $this->pdo->prepare('SELECT * FROM users WHERE id = ?');
        $stmt->execute([(int)$uid]);
        $user = $stmt->fetch();
        if (!$user || $user['status'] !== 'active' || (int)$user['session_version'] !== (int)($_SESSION['session_version'] ?? 0)) {
            unset($_SESSION['user_id'], $_SESSION['session_version'], $_SESSION['mfa_verified']);
            return null;
        }
        if ($user['role'] === 'super_admin' && empty($_SESSION['mfa_verified'])) {
            return null;
        }
        return $user;
    }

    protected function currentProfile(int $userId): ?array
    {
        $stmt = $this->pdo->prepare(
            "SELECT ap.*, p.name_ar AS program_name_ar, p.name_en AS program_name_en,
                    c.name_ar AS college_name_ar, c.name_en AS college_name_en,
                    u.name_ar AS university_name_ar, u.name_en AS university_name_en,
                    ad.code AS degree_code, ad.name_ar AS degree_name_ar, ad.name_en AS degree_name_en
             FROM academic_profiles ap
             LEFT JOIN programs p ON p.id = ap.program_id
             LEFT JOIN colleges c ON c.id = p.college_id
             LEFT JOIN universities u ON u.id = c.university_id
             LEFT JOIN academic_degrees ad ON ad.id = ap.degree_id
             WHERE ap.user_id = ? AND ap.status = 'current'
             ORDER BY ap.id DESC LIMIT 1"
        );
        $stmt->execute([$userId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    protected function currentSubscription(int $userId): array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM subscriptions WHERE user_id = ? LIMIT 1');
        $stmt->execute([$userId]);
        $sub = $stmt->fetch();
        return AcademicMath::evaluateSubscription($sub ?: null);
    }

    protected function unreadNotificationsCount(int $userId): int
    {
        $stmt = $this->pdo->prepare('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND read_at IS NULL');
        $stmt->execute([$userId]);
        return (int)$stmt->fetchColumn();
    }

    protected function requireAuth(): array
    {
        $user = $this->currentUser();
        if (!$user) {
            $this->redirect('auth');
        }
        return $user;
    }

    protected function requireStudentToolAccess(): array
    {
        $user = $this->requireAuth();
        if ($user['role'] === 'super_admin') {
            $this->redirect('admin');
        }
        $sub = $this->currentSubscription((int)$user['id']);
        if (!$sub['hasToolAccess']) {
            $_SESSION['flash_error'] = I18n::errorText('subscription_expired', $this->locale());
            $this->redirect('subscription');
        }
        return $user;
    }

    protected function requireAdmin(): array
    {
        $user = $this->requireAuth();
        if ($user['role'] !== 'super_admin' || empty($_SESSION['mfa_verified'])) {
            http_response_code(403);
            exit('403 Forbidden: Super Admin MFA Required');
        }
        return $user;
    }

    protected function verifyPostCsrf(): void
    {
        $token = $_POST['_csrf'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null;
        if (!Security::verifyCsrf($token)) {
            $_SESSION['flash_error'] = I18n::errorText('csrf_invalid', $this->locale());
            $this->redirect($_GET['route'] ?? 'dashboard');
        }
    }

    protected function render(string $view, array $data = []): void
    {
        $locale = $this->locale();
        $user = $this->currentUser();
        $subscription = ($user && $user['role'] === 'student') ? $this->currentSubscription((int)$user['id']) : null;
        $unreadCount = $user ? $this->unreadNotificationsCount((int)$user['id']) : 0;
        $csrf = Security::csrfToken();
        $flashSuccess = $_SESSION['flash_success'] ?? null;
        $flashError = $_SESSION['flash_error'] ?? null;
        unset($_SESSION['flash_success'], $_SESSION['flash_error']);

        $baseUrl = $this->baseUrl();
        $route = (string)($_GET['route'] ?? ($user ? ($user['role'] === 'super_admin' ? 'admin' : 'dashboard') : 'landing'));

        extract($data, EXTR_SKIP);
        $viewPath = __DIR__ . '/../Views/' . $view . '.php';
        ob_start();
        require $viewPath;
        $content = ob_get_clean();

        require __DIR__ . '/../Views/layouts/app.php';
    }
}
