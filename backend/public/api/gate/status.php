<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\GateService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

$user = AuthMiddleware::requireRole('student');
$data = GateService::getStudentGateStatus((int) $user['student']['id']);

Response::json([
    'ok' => true,
    ...$data,
]);
