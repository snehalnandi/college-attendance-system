<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

$student = AuthMiddleware::requireRole('student');

Response::json([
    'ok' => true,
    'scope' => 'student',
    'verified_student' => $student['student'],
]);
