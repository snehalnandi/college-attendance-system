<?php

declare(strict_types=1);

namespace CampusAttend\Middleware;

use CampusAttend\Http\Response;
use CampusAttend\Security\Session;
use CampusAttend\Services\AuthService;

/**
 * Server-side Authentication, Role Authorization, and CSRF enforcement guards.
 */
final class AuthMiddleware
{
    private const IDLE_TIMEOUT_SECONDS = 1800; // 30 minutes of inactivity

    public static function requireAuth(): array
    {
        Session::start();
        $userId = $_SESSION['user_id'] ?? null;

        if (!is_int($userId) || $userId <= 0) {
            Response::error('UNAUTHENTICATED', 'Please sign in to continue.', 401);
        }

        $lastActivity = $_SESSION['last_activity'] ?? null;
        if (is_int($lastActivity) && (time() - $lastActivity) > self::IDLE_TIMEOUT_SECONDS) {
            Session::destroy();
            Response::error('SESSION_EXPIRED', 'Your session timed out due to inactivity. Please sign in again.', 401);
        }
        $_SESSION['last_activity'] = time();

        $user = AuthService::findActiveUserById($userId);
        if ($user === null || !$user['is_active']) {
            Session::destroy();
            Response::error('ACCOUNT_INACTIVE', 'Your account is not active.', 403);
        }

        if ($user['role'] === 'student' && ($user['student'] === null || $user['student']['status'] !== 'active')) {
            Session::destroy();
            Response::error('STUDENT_INACTIVE', 'Your student enrollment is inactive.', 403);
        }

        return $user;
    }

    public static function requireRole(string $requiredRole): array
    {
        $user = self::requireAuth();
        if ($user['role'] !== $requiredRole) {
            Response::error(
                'FORBIDDEN',
                "Access denied: this action requires '$requiredRole' privileges.",
                403
            );
        }
        return $user;
    }

    public static function requireCsrf(): void
    {
        $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null;
        if (!Session::verifyCsrf(is_string($headerToken) ? $headerToken : null)) {
            Response::error('CSRF_INVALID', 'Invalid or missing security CSRF token. Please refresh and retry.', 403);
        }
    }
}
