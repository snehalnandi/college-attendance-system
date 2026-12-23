<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\ReportService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

AuthMiddleware::requireRole('admin');

$rawType = (string) ($_GET['type'] ?? 'student');
$type = in_array($rawType, ['daily', 'monthly', 'subject', 'student'], true) ? $rawType : 'student';

$data = ReportService::getReport($type, $_GET);

Response::json([
    'ok' => true,
    ...$data,
]);
