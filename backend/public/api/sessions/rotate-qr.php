<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\SessionService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to rotate QR token.', 405);
}

AuthMiddleware::requireCsrf();
AuthMiddleware::requireRole('admin');
$body = Response::readJsonBody();
$sessionId = isset($body['session_id']) && is_numeric($body['session_id']) ? (int) $body['session_id'] : 0;

if ($sessionId <= 0) {
    Response::error('INVALID_ID', 'Valid session_id is required.', 400);
}

try {
    $result = SessionService::rotateSessionQr($sessionId);
    Response::json([
        'ok' => true,
        'session' => $result['session'],
        'qr' => $result['qr'],
    ]);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error($parts[0] ?: 'ROTATE_FAILED', $parts[1] ?? 'Could not rotate QR token.', $e->getCode() >= 400 ? $e->getCode() : 400);
}
