<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\MonitorAndCorrectionService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to correct attendance.', 405);
}

AuthMiddleware::requireCsrf();
$admin = AuthMiddleware::requireRole('admin');
$body = Response::readJsonBody();

$sessionId = isset($body['session_id']) && is_numeric($body['session_id']) ? (int) $body['session_id'] : 0;
$studentId = isset($body['student_id']) && is_numeric($body['student_id']) ? (int) $body['student_id'] : 0;
$status = isset($body['attendance_status']) && is_string($body['attendance_status']) ? $body['attendance_status'] : '';
$reason = isset($body['reason']) && is_string($body['reason']) ? $body['reason'] : '';

if ($sessionId <= 0 || $studentId <= 0) {
    Response::error('INVALID_IDS', 'Valid session_id and student_id are required.', 400);
}

try {
    $res = MonitorAndCorrectionService::correctAttendanceRecord($sessionId, $studentId, $status, $reason, (int) $admin['id']);
    Response::json(['ok' => true, 'correction' => $res]);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error($parts[0] ?: 'CORRECTION_FAILED', $parts[1] ?? 'Attendance correction failed.', $e->getCode() >= 400 ? $e->getCode() : 400);
}
