<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Database\Connection;
use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Security\Session;
use CampusAttend\Services\AuthService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST for login.', 405);
}

if (!Connection::isConfigured(CAMPUSATTEND_ENV_PATH)) {
    Response::error(
        'DB_NOT_CONFIGURED',
        'Database is not configured yet. Run php backend/scripts/setup_local.php in your terminal first.',
        503
    );
}

AuthMiddleware::requireCsrf();

$body = Response::readJsonBody();
$email = isset($body['email']) && is_string($body['email']) ? $body['email'] : '';
$password = isset($body['password']) && is_string($body['password']) ? $body['password'] : '';
$loginTab = isset($body['login_tab']) && is_string($body['login_tab']) ? strtolower(trim($body['login_tab'])) : null;
if ($loginTab === 'teacher') {
    $loginTab = 'admin';
}
if ($loginTab === '') {
    $loginTab = null;
}

try {
    $user = AuthService::attemptLogin($email, $password, $loginTab);
    Response::json([
        'ok' => true,
        'user' => $user,
        'csrf_token' => Session::csrfToken(),
    ]);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    $code = $parts[0] ?: 'LOGIN_FAILED';
    $msg = $parts[1] ?? 'Authentication failed.';
    $status = $e->getCode() >= 400 ? $e->getCode() : 401;
    Response::error($code, $msg, $status);
} catch (PDOException $e) {
    Response::error('DB_ERROR', 'Unable to reach MySQL database. Verify MySQL80 is running and backend/.env is valid.', 503);
}
