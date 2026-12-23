<?php

declare(strict_types=1);

use CampusAttend\Config\Env;
use CampusAttend\Http\Response;
use CampusAttend\Security\Session;

require_once __DIR__ . '/Config/Env.php';
require_once __DIR__ . '/Http/Response.php';
require_once __DIR__ . '/Database/Connection.php';
require_once __DIR__ . '/Security/Session.php';
require_once __DIR__ . '/Security/Totp.php';
require_once __DIR__ . '/Models/User.php';
require_once __DIR__ . '/Models/Teacher.php';
require_once __DIR__ . '/Models/Admin.php';
require_once __DIR__ . '/Models/Student.php';
require_once __DIR__ . '/Models/PunchRecord.php';
require_once __DIR__ . '/Services/AuditLogger.php';
require_once __DIR__ . '/Services/AuthService.php';
require_once __DIR__ . '/Services/StudentService.php';
require_once __DIR__ . '/Services/SessionService.php';
require_once __DIR__ . '/Services/PunchService.php';
require_once __DIR__ . '/Services/MonitorAndCorrectionService.php';
require_once __DIR__ . '/Services/ReportService.php';
require_once __DIR__ . '/Services/SettingsService.php';
require_once __DIR__ . '/Services/GateService.php';
require_once __DIR__ . '/Middleware/AuthMiddleware.php';

$envPath = dirname(__DIR__) . '/.env';
Env::load($envPath);

$timezone = Env::get('APP_TIMEZONE', 'Asia/Kolkata');
date_default_timezone_set($timezone);

define('CAMPUSATTEND_ENV_PATH', $envPath);

$appEnv = strtolower(Env::get('APP_ENV', 'local'));
if ($appEnv !== 'local') {
    @ini_set('display_errors', '0');
    @ini_set('display_startup_errors', '0');
    @ini_set('expose_php', '0');
}

if (PHP_SAPI !== 'cli') {
    set_exception_handler(static function (Throwable $e): never {
        error_log('[CampusAttend] ' . $e::class . ': ' . $e->getMessage());
        if ($e instanceof PDOException) {
            Response::error('DB_ERROR', 'Database operation failed cleanly. Please check migration or service status.', 503);
        }
        Response::error('SERVER_ERROR', 'An unexpected server error occurred. Please try again.', 500);
    });

    Session::start();
}
