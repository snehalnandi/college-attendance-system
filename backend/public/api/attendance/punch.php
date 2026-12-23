<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\PunchService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to submit an attendance punch.', 405);
}

AuthMiddleware::requireCsrf();
$user = AuthMiddleware::requireRole('student');
$body = Response::readJsonBody();

try {
    $result = PunchService::punchWithSecret($user, $body);
    $statusCode = ($result['step'] ?? '') === 'recorded' ? 201 : 200;
    Response::json([
        'ok' => true,
        ...$result,
    ], $statusCode);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error(
        $parts[0] ?: 'PUNCH_REJECTED',
        $parts[1] ?? 'Attendance punch could not be recorded.',
        $e->getCode() >= 400 ? $e->getCode() : 400
    );
}
