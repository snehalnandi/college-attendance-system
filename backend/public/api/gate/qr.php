<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Security\Session;
use CampusAttend\Services\GateService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

Session::start();
// Explicitly block any logged-in student from retrieving Gate QR payloads.
if (($_SESSION['role'] ?? null) === 'student') {
    Response::error('FORBIDDEN', 'Students cannot open or fetch the Gate QR Monitor.', 403);
}

try {
    $qr = GateService::getActiveDeviceQrPayload(GateService::getCookieToken());
    Response::json([
        'ok' => true,
        ...$qr,
    ]);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error(
        $parts[0] ?: 'GATE_NOT_ACTIVATED',
        $parts[1] ?? 'Gate monitor is not activated.',
        $e->getCode() >= 400 ? $e->getCode() : 403
    );
}
