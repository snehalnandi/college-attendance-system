<?php

declare(strict_types=1);

/**
 * Applies incremental SQL migrations (`backend/sql/003_*.sql` etc.) safely using MySQL root once.
 * Uses prepared/idempotent SQL so re-running never breaks existing tables or data.
 */

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "Run from terminal: php backend/scripts/migrate_local.php\n");
    exit(1);
}

$backendDir = dirname(__DIR__);
$envPath = $backendDir . '/.env';

$host = '127.0.0.1';
$port = '3306';
if (is_file($envPath)) {
    foreach (file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        if (str_starts_with($line, 'DB_HOST=')) {
            $host = trim(substr($line, 8));
        } elseif (str_starts_with($line, 'DB_PORT=')) {
            $port = trim(substr($line, 8));
        }
    }
}

function promptSecret(string $label): string
{
    if (stripos(PHP_OS, 'WIN') === 0) {
        echo "$label (input hidden): ";
        $cmd = 'powershell -NoProfile -Command "$p = Read-Host -AsSecureString; [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p))"';
        $output = shell_exec($cmd);
        echo "\n";
        return $output !== null ? trim($output, "\r\n") : '';
    }
    echo "$label: ";
    return trim((string) fgets(STDIN));
}

echo "=== CampusAttend Database Migration ===\n";
$rootPass = promptSecret('Enter your MySQL root password');

try {
    $pdo = new PDO(
        "mysql:host=$host;port=$port;dbname=campus_attend;charset=utf8mb4",
        'root',
        $rootPass,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::MYSQL_ATTR_USE_BUFFERED_QUERY => true,
        ]
    );
} catch (PDOException $e) {
    fwrite(STDERR, "Failed to connect as MySQL root: " . $e->getMessage() . "\n");
    exit(1);
}

$migrationFiles = glob($backendDir . '/sql/00[3-9]_*.sql') ?: [];
sort($migrationFiles);

foreach ($migrationFiles as $file) {
    echo "Applying " . basename($file) . "...\n";
    $sql = file_get_contents($file);
    if ($sql === false) {
        fwrite(STDERR, "Could not read $file\n");
        exit(1);
    }
    $lines = preg_split('/\r?\n/', $sql) ?: [];
    $nonComment = array_filter($lines, static fn(string $l): bool => !str_starts_with(ltrim($l), '--'));
    $statements = preg_split('/;\s*(?:\r?\n|$)/', implode("\n", $nonComment)) ?: [];
    foreach ($statements as $stmt) {
        $clean = trim($stmt);
        if ($clean !== '') {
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
    }
}

echo "Migration complete! All database tables are up to date.\n";
