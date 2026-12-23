<?php

declare(strict_types=1);

namespace CampusAttend\Database;

use CampusAttend\Config\Env;
use PDO;
use PDOException;

/**
 * PDO MySQL 8.0 singleton connector with native prepared statements enabled.
 */
final class Connection
{
    private static ?PDO $pdo = null;

    public static function isConfigured(string $envPath): bool
    {
        return is_file($envPath);
    }

    public static function get(): PDO
    {
        if (self::$pdo instanceof PDO) {
            return self::$pdo;
        }

        $host = Env::get('DB_HOST', '127.0.0.1');
        $port = Env::get('DB_PORT', '3306');
        $name = Env::get('DB_NAME', 'campus_attend');
        $user = Env::get('DB_USER', 'root');
        $pass = Env::get('DB_PASS', '');

        $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $name);

        self::$pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            // Force MySQL to prepare statements natively (stronger SQL injection protection)
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);

        // Keep SQL NOW() and UNIX_TIMESTAMP() aligned with PHP Asia/Kolkata (+05:30).
        self::$pdo->exec("SET time_zone = '+05:30'");

        return self::$pdo;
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
                'detail' => 'backend/.env not yet created (expected in Module 1 after MySQL password confirmation).',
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
