<?php

declare(strict_types=1);

/**
 * Non-interactive idempotent schema initializer for cloud container startup (e.g. Railway/Docker).
 * - Connects to the configured cloud database (DB_NAME / MYSQLDATABASE / MYSQL_URL).
 * - Applies sql/001..005 cleanly without assuming database name `campus_attend` or root CREATE DATABASE privileges.
 * - Creates an initial Admin user from ADMIN_EMAIL + ADMIN_PASSWORD env vars ONLY if no admin exists yet.
 */

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "CLI only.\n");
    exit(1);
}

$backendDir = dirname(__DIR__);
require_once $backendDir . '/src/Config/Env.php';
require_once $backendDir . '/src/Database/Connection.php';

use CampusAttend\Config\Env;
use CampusAttend\Database\Connection;

Env::load($backendDir . '/.env');

if (!Connection::isConfigured($backendDir . '/.env')) {
    fwrite(STDERR, "[deploy_init] Database environment variables not set yet; skipping auto-migration.\n");
    exit(0);
}

$pdo = null;
for ($attempt = 1; $attempt <= 10; $attempt++) {
    try {
        $pdo = Connection::get();
        break;
    } catch (PDOException $e) {
        fwrite(STDERR, "[deploy_init] Waiting for MySQL ({$attempt}/10): " . $e->getMessage() . "\n");
        sleep(2);
    }
}

if (!$pdo instanceof PDO) {
    fwrite(STDERR, "[deploy_init] Could not connect to MySQL after retries.\n");
    exit(1);
}

$sqlFiles = glob($backendDir . '/sql/00[1-9]_*.sql') ?: [];
sort($sqlFiles);

foreach ($sqlFiles as $file) {
    $raw = file_get_contents($file);
    if ($raw === false) {
        continue;
    }
    $lines = preg_split('/\r?\n/', $raw) ?: [];
    $filtered = array_filter($lines, static function (string $line): bool {
        $trim = ltrim($line);
        return !str_starts_with($trim, '--');
    });
    $statements = preg_split('/;\s*(?:\r?\n|$)/', implode("\n", $filtered)) ?: [];
    foreach ($statements as $stmt) {
        $clean = trim($stmt);
        if ($clean === '') {
            continue;
        }
        // Skip CREATE DATABASE and USE statements so managed databases (like Railway `railway`) work seamlessly
        if (preg_match('/^\s*(CREATE\s+DATABASE|USE\s+`?\w+`?)/i', $clean)) {
            continue;
        }
        $res = $pdo->query($clean);
        if ($res instanceof PDOStatement) {
            do {
                if ($res->columnCount() > 0) {
                    $res->fetchAll();
                }
            } while ($res->nextRowset());
            $res->closeCursor();
        }
    }
    fwrite(STDOUT, "[deploy_init] Applied " . basename($file) . "\n");
}

$adminCount = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn();
if ($adminCount === 0) {
    $adminEmail = strtolower(trim(Env::get('ADMIN_EMAIL')));
    $adminPass = Env::get('ADMIN_PASSWORD');
    $adminName = trim(Env::get('ADMIN_NAME', 'CampusAttend Admin'));
    if ($adminEmail !== '' && strlen($adminPass) >= 8) {
        $stmt = $pdo->prepare(
            "INSERT INTO users (full_name, email, password_hash, role, must_change_password, is_active)
             VALUES (?, ?, ?, 'admin', 0, 1)"
        );
        $stmt->execute([$adminName !== '' ? $adminName : 'CampusAttend Admin', $adminEmail, password_hash($adminPass, PASSWORD_BCRYPT)]);
        fwrite(STDOUT, "[deploy_init] Seeded initial admin user from ADMIN_EMAIL.\n");
    } else {
        fwrite(STDOUT, "[deploy_init] No admin user exists yet. Set ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) to seed one cleanly.\n");
    }
}

exit(0);
