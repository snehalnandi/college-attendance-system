<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\PunchService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to verify OTP.', 405);
}

AuthMiddleware::requireCsrf();
$user = AuthMiddleware::requireRole('student');
$body = Response::readJsonBody();

try {
    $record = PunchService::verifyOtpChallenge($user, $body);
    Response::json([
        'ok' => true,
        'record' => $record,
    ], 201);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error(
        $parts[0] ?: 'OTP_REJECTED',
        $parts[1] ?? 'OTP verification failed.',
        $e->getCode() >= 400 ? $e->getCode() : 400
    );
}
