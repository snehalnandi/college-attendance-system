<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

$admin = AuthMiddleware::requireRole('admin');

Response::json([
    'ok' => true,
    'scope' => 'admin',
    'verified_user' => [
        'id' => $admin['id'],
        'full_name' => $admin['full_name'],
        'role' => $admin['role'],
    ],
]);
