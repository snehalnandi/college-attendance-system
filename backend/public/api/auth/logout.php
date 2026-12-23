<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Security\Session;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST for logout.', 405);
}

AuthMiddleware::requireCsrf();
Session::destroy();

Response::json([
    'ok' => true,
    'message' => 'Signed out cleanly.',
]);
