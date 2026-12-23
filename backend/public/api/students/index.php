<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\StudentService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

AuthMiddleware::requireRole('admin');

$result = StudentService::listStudents([
    'search' => $_GET['search'] ?? '',
    'status' => $_GET['status'] ?? 'all',
    'class_id' => $_GET['class_id'] ?? 0,
]);

Response::json([
    'ok' => true,
    'students' => $result['students'],
    'summary' => $result['summary'],
    'classes' => StudentService::listClasses(),
]);
