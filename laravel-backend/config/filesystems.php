<?php

return [
    'default' => env('FILESYSTEM_DISK', 'private_uploads'),
    'disks' => [
        'local' => [
            'driver' => 'local',
            'root' => storage_path('app/private'),
            'serve' => false,
            'throw' => false,
        ],
        'private_uploads' => [
            'driver' => 'local',
            'root' => storage_path('app/private/uploads'),
            'serve' => false,
            'throw' => false,
        ],
    ],
    'links' => [],
];
