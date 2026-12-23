<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\StudentService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST for CSV bulk import.', 405);
}

AuthMiddleware::requireCsrf();
$admin = AuthMiddleware::requireRole('admin');
$body = Response::readJsonBody();

$classId = isset($body['class_id']) && is_numeric($body['class_id']) ? (int) $body['class_id'] : 0;
$rows = isset($body['rows']) && is_array($body['rows']) ? $body['rows'] : [];

try {
    $result = StudentService::bulkImport($classId, $rows, (int) $admin['id']);
    Response::json([
        'ok' => true,
        'imported_count' => $result['imported_count'],
        'credentials' => $result['credentials'],
    ], 201);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error($parts[0] ?: 'IMPORT_FAILED', $parts[1] ?? 'Bulk import failed.', $e->getCode() >= 400 ? $e->getCode() : 400);
}
