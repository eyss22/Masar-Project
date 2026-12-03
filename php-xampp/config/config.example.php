<?php
declare(strict_types=1);

return [
    'app_name' => 'MASAR | مسار',
    'app_env' => 'development', // 'development' | 'production'
    'base_url' => '/masar/public', // Adjust if placed in XAMPP htdocs/masar/public
    'db' => [
        'host' => '127.0.0.1',
        'port' => 3306,
        'dbname' => 'masar_db',
        'user' => 'root',
        'pass' => '',
        'charset' => 'utf8mb4',
    ],
    'security' => [
        'app_key' => 'change-this-32-byte-local-xampp-key-2026',
        'session_cookie_name' => 'masar_php_sid',
        'session_ttl_days' => 14,
    ],
    'billing' => [
        'trial_hours' => 504, // 21 full days UTC
        'monthly_price_usd' => 6.00,
        'simulated_checkout_enabled' => true,
    ],
    'ai' => [
        'provider_configured' => false, // Strictly locked off in v1
    ],
];
