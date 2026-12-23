<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\AuthService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to change password.', 405);
}

AuthMiddleware::requireCsrf();
$user = AuthMiddleware::requireAuth();

$body = Response::readJsonBody();
$current = isset($body['current_password']) && is_string($body['current_password']) ? $body['current_password'] : '';
$next = isset($body['new_password']) && is_string($body['new_password']) ? $body['new_password'] : '';

try {
    AuthService::changePassword((int) $user['id'], $current, $next);
    Response::json([
        'ok' => true,
        'message' => 'Password updated successfully.',
    ]);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    $code = $parts[0] ?: 'PASSWORD_UPDATE_FAILED';
    $msg = $parts[1] ?? 'Could not update password.';
    $status = $e->getCode() >= 400 ? $e->getCode() : 400;
    Response::error($code, $msg, $status);
}
