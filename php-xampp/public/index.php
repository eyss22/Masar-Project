<?php
declare(strict_types=1);

// Secure session cookie parameters before session_start()
$config = require __DIR__ . '/../config/config.php';

session_name($config['security']['session_cookie_name'] ?? 'masar_php_sid');
session_set_cookie_params([
    'lifetime' => 86400 * (int)($config['security']['session_ttl_days'] ?? 14),
    'path' => '/',
    'httponly' => true,
    'samesite' => 'Lax',
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
]);
session_start();

// Simple PSR-4 Autoloader for Masar\*
spl_autoload_register(static function (string $class): void {
    $prefix = 'Masar\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }
    $rel = str_replace('\\', '/', substr($class, strlen($prefix)));
    $file = __DIR__ . '/../app/' . $rel . '.php';
    if (is_file($file)) {
        require_once $file;
    }
});

// Ensure storage/uploads exists outside public/
$uploadsDir = __DIR__ . '/../storage/uploads';
if (!is_dir($uploadsDir)) {
    @mkdir($uploadsDir, 0750, true);
}

$pdo = Masar\Core\Database::connect($config);
Masar\Core\DemoBootstrap::ensureSeeded($pdo, $config);

$router = new Masar\Core\Router($pdo, $config);
$router->dispatch();
