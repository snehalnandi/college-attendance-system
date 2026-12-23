<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\SessionService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

AuthMiddleware::requireRole('admin');
$data = SessionService::getControlBootstrap();

Response::json([
    'ok' => true,
    ...$data,
]);
