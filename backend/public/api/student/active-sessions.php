<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\PunchService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

$user = AuthMiddleware::requireRole('student');
$student = $user['student'];

$sessions = PunchService::getStudentActiveSessions(
    (int) $student['id'],
    (int) $student['class_id']
);

Response::json([
    'ok' => true,
    'require_totp_on_punch' => PunchService::isTotpRequiredOnPunch(),
    'sessions' => $sessions,
]);
