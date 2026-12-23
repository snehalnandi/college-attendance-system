<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\ReportService;
use CampusAttend\Services\StudentService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

AuthMiddleware::requireRole('admin');

$id = isset($_GET['id']) && is_numeric($_GET['id']) ? (int) $_GET['id'] : 0;
if ($id <= 0) {
    Response::error('INVALID_ID', 'Valid student id is required.', 400);
}

$profile = StudentService::getStudentById($id);
if ($profile === null) {
    Response::error('NOT_FOUND', 'Student not found.', 404);
}

Response::json([
    'ok' => true,
    'student' => $profile['student'],
    'audit_logs' => $profile['audit_logs'],
    'classes' => StudentService::listClasses(),
    'attendance' => ReportService::getStudentPortalOverview(
        (int) $profile['student']['id'],
        (int) $profile['student']['class_id']
    ),
]);
