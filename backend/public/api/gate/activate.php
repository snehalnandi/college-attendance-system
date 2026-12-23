<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Security\Session;
use CampusAttend\Services\GateService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to activate a gate monitor device.', 405);
}

AuthMiddleware::requireCsrf();
$admin = AuthMiddleware::requireRole('admin');
$body = Response::readJsonBody();
$deviceName = isset($body['device_name']) && is_string($body['device_name']) ? $body['device_name'] : 'Main College Gate';
$signOutAdmin = !empty($body['sign_out_admin']);

try {
    $device = GateService::activateDevice((int) $admin['id'], $deviceName);
    if ($signOutAdmin) {
        Session::destroy();
    }
    Response::json([
        'ok' => true,
        'device' => $device,
        'signed_out_admin' => $signOutAdmin,
    ], 201);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error(
        $parts[0] ?: 'GATE_ACTIVATE_FAILED',
        $parts[1] ?? 'Could not activate gate device.',
        $e->getCode() >= 400 ? $e->getCode() : 400
    );
}
