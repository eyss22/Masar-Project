<?php
declare(strict_types=1);

return [
    'app_name' => 'MASAR | مسار',
    'app_env' => getenv('APP_ENV') ?: 'development',
    'base_url' => rtrim((string)(getenv('MASAR_BASE_URL') ?: '/masar/public'), '/'),
    'db' => [
        'host' => getenv('DB_HOST') ?: '127.0.0.1',
        'port' => (int)(getenv('DB_PORT') ?: 3306),
        'dbname' => getenv('DB_NAME') ?: 'masar_db',
        'user' => getenv('DB_USER') ?: 'root',
        'pass' => getenv('DB_PASS') ?: '',
        'charset' => 'utf8mb4',
    ],
    'security' => [
        'app_key' => getenv('MASAR_APP_KEY') ?: 'masar-local-xampp-dev-secret-key-2026',
        'session_cookie_name' => 'masar_php_sid',
        'session_ttl_days' => 14,
    ],
    'billing' => [
        'trial_hours' => 504,
        'monthly_price_usd' => 6.00,
        'simulated_checkout_enabled' => (getenv('APP_ENV') ?: 'development') !== 'production',
    ],
    'ai' => [
        'provider_configured' => false,
    ],
];
