<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\StudentService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to change student status.', 405);
}

AuthMiddleware::requireCsrf();
$admin = AuthMiddleware::requireRole('admin');
$body = Response::readJsonBody();

$studentId = isset($body['id']) && is_numeric($body['id']) ? (int) $body['id'] : 0;
$status = isset($body['status']) && is_string($body['status']) ? $body['status'] : '';
$reason = isset($body['reason']) && is_string($body['reason']) ? $body['reason'] : '';

if ($studentId <= 0) {
    Response::error('INVALID_ID', 'Valid student id is required.', 400);
}

try {
    $updated = StudentService::setStudentStatus($studentId, $status, $reason, (int) $admin['id']);
    Response::json([
        'ok' => true,
        'student' => $updated,
    ]);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error($parts[0] ?: 'STATUS_FAILED', $parts[1] ?? 'Failed to change student status.', $e->getCode() >= 400 ? $e->getCode() : 400);
}
