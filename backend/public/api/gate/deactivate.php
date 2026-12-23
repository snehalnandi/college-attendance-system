<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\GateService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to deactivate a gate device.', 405);
}

AuthMiddleware::requireCsrf();
$admin = AuthMiddleware::requireRole('admin');
$body = Response::readJsonBody();
$deviceId = isset($body['device_id']) && is_numeric($body['device_id']) ? (int) $body['device_id'] : 0;

try {
    $device = GateService::deactivateDevice((int) $admin['id'], $deviceId, GateService::getCookieToken());
    Response::json([
        'ok' => true,
        'device' => $device,
    ]);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error(
        $parts[0] ?: 'GATE_DEACTIVATE_FAILED',
        $parts[1] ?? 'Could not deactivate gate device.',
        $e->getCode() >= 400 ? $e->getCode() : 400
    );
}
