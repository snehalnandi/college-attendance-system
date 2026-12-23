<?php

declare(strict_types=1);

namespace CampusAttend\Database;

use CampusAttend\Config\Env;
use PDO;
use PDOException;

/**
 * PDO MySQL 8.0 singleton connector with native prepared statements enabled.
 * Supports both local backend/.env configuration and cloud environment variables (e.g. Railway MySQL).
 */
final class Connection
{
    private static ?PDO $pdo = null;

    public static function isConfigured(string $envPath): bool
    {
        if (is_file($envPath)) {
            return true;
        }
        $creds = self::resolveCredentials();
        return $creds['from_env'] && $creds['host'] !== '' && $creds['name'] !== '' && $creds['user'] !== '';
    }

    public static function get(): PDO
    {
        if (self::$pdo instanceof PDO) {
            return self::$pdo;
        }

        $creds = self::resolveCredentials();
        $dsn = sprintf(
            'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
            $creds['host'],
            $creds['port'],
            $creds['name']
        );

        self::$pdo = new PDO($dsn, $creds['user'], $creds['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            // Force MySQL to prepare statements natively (stronger SQL injection protection)
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::MYSQL_ATTR_USE_BUFFERED_QUERY => true,
        ]);

        // Keep SQL NOW() and UNIX_TIMESTAMP() aligned with PHP Asia/Kolkata (+05:30).
        self::$pdo->exec("SET time_zone = '+05:30'");

        return self::$pdo;
    }

    /**
     * Resolves MySQL connection credentials from DB_* env vars, Railway MYSQL* vars, MYSQL_URL, or local defaults.
     *
     * @return array{host: string, port: string, name: string, user: string, pass: string, from_env: bool}
     */
    public static function resolveCredentials(): array
    {
        $dbHost = Env::get('DB_HOST');
        $dbPort = Env::get('DB_PORT');
        $dbName = Env::get('DB_NAME');
        $dbUser = Env::get('DB_USER');
        $dbPass = Env::get('DB_PASS');

        if ($dbHost !== '' || $dbName !== '' || $dbUser !== '') {
            return [
                'host' => $dbHost !== '' ? $dbHost : '127.0.0.1',
                'port' => $dbPort !== '' ? $dbPort : '3306',
                'name' => $dbName !== '' ? $dbName : 'campus_attend',
                'user' => $dbUser !== '' ? $dbUser : 'root',
                'pass' => $dbPass,
                'from_env' => true,
            ];
        }

        $mysqlHost = Env::get('MYSQLHOST');
        $mysqlName = Env::get('MYSQLDATABASE');
        $mysqlUser = Env::get('MYSQLUSER');
        if ($mysqlHost !== '' || $mysqlName !== '' || $mysqlUser !== '') {
            return [
                'host' => $mysqlHost !== '' ? $mysqlHost : '127.0.0.1',
                'port' => Env::get('MYSQLPORT', '3306'),
                'name' => $mysqlName !== '' ? $mysqlName : 'railway',
                'user' => $mysqlUser !== '' ? $mysqlUser : 'root',
                'pass' => Env::get('MYSQLPASSWORD', ''),
                'from_env' => true,
            ];
        }

        $mysqlUrl = Env::get('MYSQL_URL') ?: Env::get('DATABASE_URL');
        if ($mysqlUrl !== '' && str_starts_with(strtolower($mysqlUrl), 'mysql://')) {
            $parsed = parse_url($mysqlUrl);
            if (is_array($parsed) && isset($parsed['host'])) {
                return [
                    'host' => (string) $parsed['host'],
                    'port' => isset($parsed['port']) ? (string) $parsed['port'] : '3306',
                    'name' => isset($parsed['path']) ? ltrim((string) $parsed['path'], '/') : 'railway',
                    'user' => isset($parsed['user']) ? urldecode((string) $parsed['user']) : 'root',
                    'pass' => isset($parsed['pass']) ? urldecode((string) $parsed['pass']) : '',
                    'from_env' => true,
                ];
            }
        }

        return [
            'host' => '127.0.0.1',
            'port' => '3306',
            'name' => 'campus_attend',
            'user' => 'root',
            'pass' => '',
            'from_env' => false,
        ];
    }

    /**
     * Safely probes database connectivity without leaking secrets or throwing raw traces.
     *
     * @return array{configured: bool, connected: bool, detail: string}
     */
    public static function checkHealth(string $envPath): array
    {
        if (!self::isConfigured($envPath)) {
            return [
                'configured' => false,
                'connected' => false,
                'detail' => 'Database environment is not configured yet.',
            ];
        }

        try {
            $pdo = self::get();
            $version = (string) $pdo->query('SELECT VERSION()')->fetchColumn();
            return [
                'configured' => true,
                'connected' => true,
                'detail' => "Connected to MySQL $version",
            ];
        } catch (PDOException $e) {
            return [
                'configured' => true,
                'connected' => false,
                'detail' => 'Database configured but connection failed (verify host, DB name, and credentials).',
            ];
        }
    }
}
