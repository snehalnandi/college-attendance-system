<?php

declare(strict_types=1);

namespace CampusAttend\Security;

use CampusAttend\Config\Env;

/**
 * Manages PHP server-side sessions and CSRF protection tokens.
 */
final class Session
{
    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }

        $forwardedProto = strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''));
        $isHttps =
            (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
            (($_SERVER['SERVER_PORT'] ?? '') === '443') ||
            $forwardedProto === 'https' ||
            str_starts_with(strtolower(Env::get('APP_URL', '')), 'https://');

        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');

        session_name('CAMPUSATTEND_SID');
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'domain' => '',
            'secure' => $isHttps,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);

        session_start();

        if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
    }

    public static function csrfToken(): string
    {
        self::start();
        return (string) $_SESSION['csrf_token'];
    }

    public static function verifyCsrf(?string $submitted): bool
    {
        self::start();
        if ($submitted === null || $submitted === '') {
            return false;
        }
        return hash_equals((string) $_SESSION['csrf_token'], $submitted);
    }

    public static function regenerate(bool $rotateCsrf = true): void
    {
        self::start();
        session_regenerate_id(true);
        if ($rotateCsrf) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
    }

    public static function destroy(): void
    {
        self::start();
        $_SESSION = [];

        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                [
                    'expires' => time() - 42000,
                    'path' => $params['path'],
                    'domain' => $params['domain'],
                    'secure' => (bool) $params['secure'],
                    'httponly' => (bool) $params['httponly'],
                    'samesite' => $params['samesite'] ?? 'Lax',
                ]
            );
        }

        session_destroy();
    }
}
