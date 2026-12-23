<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\MonitorAndCorrectionService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

AuthMiddleware::requireRole('admin');
$sessionId = isset($_GET['session_id']) && is_numeric($_GET['session_id']) ? (int) $_GET['session_id'] : 0;

if ($sessionId <= 0) {
    Response::error('INVALID_ID', 'Valid session_id is required.', 400);
}

try {
    $data = MonitorAndCorrectionService::getLiveSessionMonitor($sessionId);
    Response::json([
        'ok' => true,
        ...$data,
    ]);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error($parts[0] ?: 'FETCH_FAILED', $parts[1] ?? 'Could not fetch live session monitor.', $e->getCode() >= 400 ? $e->getCode() : 400);
}
