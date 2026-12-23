<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\ReportService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

$user = AuthMiddleware::requireRole('student');
$subjectId = isset($_GET['subject_id']) && is_numeric($_GET['subject_id'])
    ? (int) $_GET['subject_id']
    : 0;
$status = (string) ($_GET['status'] ?? 'all');

$data = ReportService::getStudentPortalOverview(
    (int) $user['student']['id'],
    (int) $user['student']['class_id'],
    $subjectId,
    $status
);

Response::json([
    'ok' => true,
    ...$data,
]);
