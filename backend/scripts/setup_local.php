<?php

declare(strict_types=1);

/**
 * Interactive local setup script for CampusAttend (Run once in your local terminal).
 *
 * What it does safely:
 * 1. Prompts for your local MySQL root password WITHOUT echoing characters (on Windows PowerShell/CMD).
 * 2. Connects to MySQL 8.0, executes sql/001_schema.sql and sql/002_seed_curriculum.sql.
 * 3. Creates a dedicated least-privilege MySQL app user (`campus_app`) with a random password
 *    (so backend/.env never even needs to store your root password!).
 * 4. Writes gitignored backend/.env.
 * 5. Creates your Admin/Teacher login + 1 synthetic test Student login (if none exist yet).
 */

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "Run this script from the command line: php backend/scripts/setup_local.php\n");
    exit(1);
}

$backendDir = dirname(__DIR__);
$envPath    = $backendDir . '/.env';

if (is_file($envPath)) {
    foreach (file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        if (preg_match('/^APP_ENV\s*=\s*production\b/i', trim($line)) === 1) {
            fwrite(STDERR, "Blocked: setup_local.php cannot be run when APP_ENV=production.\n");
            exit(1);
        }
    }
}

$seedDemo = in_array('--seed-demo', $argv ?? [], true);

function promptLine(string $label, string $default = ''): string
{
    $suffix = $default !== '' ? " [$default]" : '';
    echo "$label$suffix: ";
    $line = fgets(STDIN);
    $val = $line === false ? '' : trim($line);
    return $val !== '' ? $val : $default;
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
    return promptLine($label);
}

echo "=== CampusAttend Local MySQL Setup ===\n";
echo "Tip: Simply press ENTER on prompts with [defaults] in brackets.\n\n";
$host = promptLine('1. MySQL Host (press Enter for local PC)', '127.0.0.1');
$port = promptLine('2. MySQL Port (press Enter for default)', '3306');
$rootPass = promptSecret('3. Enter your MySQL root password');

try {
    $pdo = new PDO(
        "mysql:host=$host;port=$port;charset=utf8mb4",
        'root',
        $rootPass,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]
    );
} catch (PDOException $e) {
    fwrite(STDERR, "Failed to connect as MySQL root: " . $e->getMessage() . "\n");
    exit(1);
}

echo "Connected to MySQL successfully.\n";

$migrationFiles = glob($backendDir . '/sql/*.sql') ?: [];
sort($migrationFiles);

foreach ($migrationFiles as $sqlFile) {
    if (!is_file($sqlFile)) {
        fwrite(STDERR, "Missing SQL file: $sqlFile\n");
        exit(1);
    }
    echo "Executing " . basename($sqlFile) . "...\n";
    $sql = file_get_contents($sqlFile);
    if ($sql === false) {
        fwrite(STDERR, "Failed reading $sqlFile\n");
        exit(1);
    }
    // Remove full-line SQL comments BEFORE splitting statements so a comment above CREATE DATABASE never skips the statement
    $lines = preg_split('/\r?\n/', $sql) ?: [];
    $nonCommentLines = array_filter(
        $lines,
        static fn(string $line): bool => !str_starts_with(ltrim($line), '--')
    );
    $cleanScript = implode("\n", $nonCommentLines);

    $statements = preg_split('/;\s*(?:\r?\n|$)/', $cleanScript);
    if ($statements !== false) {
        foreach ($statements as $stmt) {
            $cleanSql = trim($stmt);
            if ($cleanSql !== '') {
                $pdo->exec($cleanSql);
            }
        }
    }
}

$pdo->exec('USE `campus_attend`');

// Create dedicated least-privilege DB user so .env does not store root password
$appDbUser = 'campus_app';
$appDbPass = bin2hex(random_bytes(16));

$pdo->exec("CREATE USER IF NOT EXISTS '$appDbUser'@'localhost' IDENTIFIED BY '$appDbPass'");
$pdo->exec("CREATE USER IF NOT EXISTS '$appDbUser'@'127.0.0.1' IDENTIFIED BY '$appDbPass'");
$pdo->exec("ALTER USER '$appDbUser'@'localhost' IDENTIFIED BY '$appDbPass'");
$pdo->exec("ALTER USER '$appDbUser'@'127.0.0.1' IDENTIFIED BY '$appDbPass'");
$pdo->exec("GRANT SELECT, INSERT, UPDATE, DELETE ON `campus_attend`.* TO '$appDbUser'@'localhost'");
$pdo->exec("GRANT SELECT, INSERT, UPDATE, DELETE ON `campus_attend`.* TO '$appDbUser'@'127.0.0.1'");
$pdo->exec('FLUSH PRIVILEGES');

$appSecret = bin2hex(random_bytes(32));

$envContents = <<<ENV
APP_ENV=local
APP_URL=http://localhost:5173
APP_TIMEZONE=Asia/Kolkata
APP_SECRET=$appSecret

DB_HOST=$host
DB_PORT=$port
DB_NAME=campus_attend
DB_USER=$appDbUser
DB_PASS=$appDbPass
ENV;

file_put_contents($envPath, $envContents . "\n");
echo "Created backend/.env with dedicated least-privilege DB user '$appDbUser'.\n";

// Seed Admin if missing
$adminCount = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn();
if ($adminCount === 0) {
    echo "\n--- Create Your Teacher/Admin Account ---\n";
    $adminName = promptLine('Admin Full Name', 'Prof. Snehal Nandi');
    $adminEmail = promptLine('Admin Email', 'admin@campusattend.local');
    $adminPass = promptSecret('Choose Admin Password (min 8 chars)');
    if (strlen($adminPass) < 8) {
        fwrite(STDERR, "Admin password must be at least 8 characters.\n");
        exit(1);
    }
    $stmt = $pdo->prepare(
        "INSERT INTO users (full_name, email, password_hash, role, must_change_password, is_active)
         VALUES (?, ?, ?, 'admin', 0, 1)"
    );
    $stmt->execute([$adminName, strtolower($adminEmail), password_hash($adminPass, PASSWORD_BCRYPT)]);
    echo "Created Admin account: $adminEmail\n";
} else {
    echo "Admin account already exists; skipping creation.\n";
}

// Seed 1 synthetic student account only when explicitly requested with --seed-demo
$studentCount = (int) $pdo->query("SELECT COUNT(*) FROM students")->fetchColumn();
if ($studentCount === 0 && $seedDemo) {
    $classId = (int) $pdo->query("SELECT id FROM classes LIMIT 1")->fetchColumn();
    $samplePass = 'Demo!' . bin2hex(random_bytes(5));
    $pdo->beginTransaction();
    $uStmt = $pdo->prepare(
        "INSERT INTO users (full_name, email, password_hash, role, must_change_password, is_active)
         VALUES (?, ?, ?, 'student', 1, 1)"
    );
    $uStmt->execute(['Aarav Roy (Sample)', 'student01@campusattend.local', password_hash($samplePass, PASSWORD_BCRYPT)]);
    $userId = (int) $pdo->lastInsertId();

    $sStmt = $pdo->prepare(
        "INSERT INTO students (user_id, class_id, roll_number, registration_number, status, enrolled_on)
         VALUES (?, ?, ?, ?, 'active', CURDATE())"
    );
    $sStmt->execute([$userId, $classId, 'CS-001', 'REG-2026-001']);
    $pdo->commit();
    echo "Created 1 synthetic test student (temporary demo login): student01@campusattend.local / $samplePass\n";
} elseif ($studentCount === 0) {
    echo "No students seeded yet. Add real students from Admin UI (or run with --seed-demo for a local test student).\n";
}

echo "\nSetup complete! Restart or start PHP & Vite to verify database connectivity.\n";
