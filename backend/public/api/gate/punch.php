<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\GateService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to record gate entry or exit.', 405);
}

AuthMiddleware::requireCsrf();
$user = AuthMiddleware::requireRole('student');
$body = Response::readJsonBody();

try {
    $record = GateService::punchGate($user, $body);
    Response::json([
        'ok' => true,
        'record' => $record,
    ], 201);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error(
        $parts[0] ?: 'GATE_PUNCH_REJECTED',
        $parts[1] ?? 'Gate entry/exit punch could not be recorded.',
        $e->getCode() >= 400 ? $e->getCode() : 400
    );
}
