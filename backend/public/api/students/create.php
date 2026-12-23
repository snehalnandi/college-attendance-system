<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\StudentService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to create a student.', 405);
}

AuthMiddleware::requireCsrf();
$admin = AuthMiddleware::requireRole('admin');
$body = Response::readJsonBody();

try {
    $created = StudentService::createStudent($body, (int) $admin['id']);
    Response::json([
        'ok' => true,
        'student' => $created['student'],
        'generated_password' => $created['generated_password'],
    ], 201);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error($parts[0] ?: 'CREATE_FAILED', $parts[1] ?? 'Failed to create student.', $e->getCode() >= 400 ? $e->getCode() : 400);
}
