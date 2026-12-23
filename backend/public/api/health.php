<?php

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/src/bootstrap.php';

use CampusAttend\Config\Env;
use CampusAttend\Database\Connection;
use CampusAttend\Http\Response;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed on health check.', 405);
}

$dbHealth = Connection::checkHealth(CAMPUSATTEND_ENV_PATH);
$isLocal = strtolower(Env::get('APP_ENV', 'local')) === 'local';

if (!$isLocal) {
    Response::json([
        'ok' => true,
        'service' => 'campusattend-php-api',
        'status' => $dbHealth['connected'] ? 'healthy' : 'degraded',
        'database' => [
            'configured' => $dbHealth['configured'],
            'connected' => $dbHealth['connected'],
        ],
    ]);
}

Response::json([
    'ok' => true,
    'service' => 'campusattend-php-api',
    'php_version' => PHP_VERSION,
    'environment' => Env::get('APP_ENV', 'local'),
    'timezone' => date_default_timezone_get(),
    'server_time' => date(DATE_ATOM),
    'database' => $dbHealth,
]);
