<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Database\Connection;
use CampusAttend\Http\Response;
use CampusAttend\Security\Session;
use CampusAttend\Services\AuthService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Use GET on /api/auth/me.php.', 405);
}

$csrf = Session::csrfToken();
$userId = $_SESSION['user_id'] ?? null;

if (!is_int($userId) || $userId <= 0 || !Connection::isConfigured(CAMPUSATTEND_ENV_PATH)) {
    Response::json([
        'ok' => true,
        'authenticated' => false,
        'db_configured' => Connection::isConfigured(CAMPUSATTEND_ENV_PATH),
        'user' => null,
        'csrf_token' => $csrf,
    ]);
}

try {
    $user = AuthService::findActiveUserById($userId);
    if ($user === null || !$user['is_active']) {
        Session::destroy();
        Response::json([
            'ok' => true,
            'authenticated' => false,
            'db_configured' => true,
            'user' => null,
            'csrf_token' => null,
        ]);
    }

    Response::json([
        'ok' => true,
        'authenticated' => true,
        'db_configured' => true,
        'user' => $user,
        'csrf_token' => $csrf,
    ]);
} catch (PDOException $e) {
    Response::error('DB_ERROR', 'Database connection failed while verifying session.', 503);
}
