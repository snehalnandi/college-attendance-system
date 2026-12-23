<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\SettingsService;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    Response::error('METHOD_NOT_ALLOWED', 'Use POST to update system settings.', 405);
}

AuthMiddleware::requireCsrf();
$admin = AuthMiddleware::requireRole('admin');
$body = Response::readJsonBody();

try {
    $updated = SettingsService::updateSettings($body, (int) $admin['id']);
    Response::json([
        'ok' => true,
        'settings' => $updated,
    ]);
} catch (RuntimeException $e) {
    $parts = explode(':', $e->getMessage(), 2);
    Response::error(
        $parts[0] ?: 'SETTINGS_UPDATE_FAILED',
        $parts[1] ?? 'Failed to update system settings.',
        $e->getCode() >= 400 ? $e->getCode() : 400
    );
}
