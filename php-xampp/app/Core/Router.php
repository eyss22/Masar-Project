<?php
declare(strict_types=1);

namespace Masar\Core;

use PDO;

final class Router
{
    public function __construct(
        private PDO $pdo,
        private array $config
    ) {}

    public function dispatch(): void
    {
        $route = trim((string)($_GET['route'] ?? ''), '/');
        if ($route === '') {
            $route = !empty($_SESSION['user_id']) ? 'dashboard' : 'landing';
        }

        // Switch language strictly via CSRF-protected POST
        if ($route === 'lang') {
            if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !Security::verifyCsrf($_POST['_csrf'] ?? null)) {
                $_SESSION['flash_error'] = I18n::errorText('csrf_invalid', I18n::getLocale());
                header('Location: ' . $this->config['base_url'] . '/index.php?route=' . (!empty($_SESSION['user_id']) ? 'dashboard' : 'landing'));
                exit;
            }
            $next = ($_POST['to'] ?? 'ar') === 'en' ? 'en' : 'ar';
            $_SESSION['locale'] = $next;
            setcookie('masar_locale', $next, [
                'expires' => time() + 86400 * 365,
                'path' => '/',
                'httponly' => true,
                'samesite' => 'Lax',
                'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
            ]);
            if (!empty($_SESSION['user_id'])) {
                $st = $this->pdo->prepare('UPDATE users SET locale = ?, updated_at = ? WHERE id = ?');
                $st->execute([$next, Security::utcNow(), (int)$_SESSION['user_id']]);
            }
            $rawBack = trim((string)($_POST['back'] ?? ''), '/');
            $back = preg_match('/^[a-z0-9_\/-]+$/i', $rawBack) ? $rawBack : (!empty($_SESSION['user_id']) ? 'dashboard' : 'landing');
            header('Location: ' . $this->config['base_url'] . '/index.php?route=' . urlencode($back));
            exit;
        }

        $routes = [
            'landing'      => [\Masar\Controllers\AuthController::class, 'landing'],
            'auth'         => [\Masar\Controllers\AuthController::class, 'auth'],
            'login'        => [\Masar\Controllers\AuthController::class, 'login'],
            'register'     => [\Masar\Controllers\AuthController::class, 'register'],
            'logout'       => [\Masar\Controllers\AuthController::class, 'logout'],
            'admin-mfa'    => [\Masar\Controllers\AuthController::class, 'adminMfa'],
            'onboarding'   => [\Masar\Controllers\DashboardController::class, 'onboarding'],
            'dashboard'    => [\Masar\Controllers\DashboardController::class, 'index'],
            'plan'         => [\Masar\Controllers\PlanProgressController::class, 'plan'],
            'progress'     => [\Masar\Controllers\PlanProgressController::class, 'progress'],
            'gpa'          => [\Masar\Controllers\PlanProgressController::class, 'gpa'],
            'calendar'     => [\Masar\Controllers\CalendarLibraryController::class, 'calendar'],
            'library'      => [\Masar\Controllers\CalendarLibraryController::class, 'library'],
            'daily'        => [\Masar\Controllers\ExploreDailyController::class, 'daily'],
            'explore'      => [\Masar\Controllers\ExploreDailyController::class, 'explore'],
            'intelligence' => [\Masar\Controllers\GuidanceIntelligenceController::class, 'intelligence'],
            'guidance'     => [\Masar\Controllers\GuidanceIntelligenceController::class, 'guidance'],
            'notifications'=> [\Masar\Controllers\AccountController::class, 'notifications'],
            'profile'      => [\Masar\Controllers\AccountController::class, 'profile'],
            'export'       => [\Masar\Controllers\AccountController::class, 'exportJson'],
            'subscription' => [\Masar\Controllers\AccountController::class, 'subscription'],
            'admin'        => [\Masar\Controllers\AdminController::class, 'index'],
            'api/gpa'      => [\Masar\Controllers\PlanProgressController::class, 'apiCalculateGpa'],
        ];

        if (!isset($routes[$route])) {
            http_response_code(404);
            $ctrl = new \Masar\Controllers\DashboardController($this->pdo, $this->config);
            $ctrl->notFound();
            return;
        }

        [$class, $method] = $routes[$route];
        $controller = new $class($this->pdo, $this->config);
        $controller->$method();
    }
}
