<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\SessionService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to cancel a session.', 405);
}

AuthMiddleware::requireCsrf();
$admin = AuthMiddleware::requireRole('admin');
$body = Response::readJsonBody();
$sessionId = isset($body['session_id']) && is_numeric($body['session_id']) ? (int) $body['session_id'] : 0;
$reason = isset($body['reason']) && is_string($body['reason']) ? $body['reason'] : '';

if ($sessionId <= 0) {
    Response::error('INVALID_ID', 'Valid session_id is required.', 400);
}

try {
    $result = SessionService::cancelSession($sessionId, $reason, (int) $admin['id']);
    Response::json([
        'ok' => true,
        'session' => $result['session'],
    ]);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error($parts[0] ?: 'CANCEL_FAILED', $parts[1] ?? 'Could not cancel session.', $e->getCode() >= 400 ? $e->getCode() : 400);
}
