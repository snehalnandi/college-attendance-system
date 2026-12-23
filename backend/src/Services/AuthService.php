<?php

declare(strict_types=1);

namespace CampusAttend\Services;

use CampusAttend\Database\Connection;
use CampusAttend\Models\Admin;
use CampusAttend\Models\Student;
use CampusAttend\Models\Teacher;
use CampusAttend\Models\User;
use CampusAttend\Security\Session;
use PDO;
use PDOException;
use RuntimeException;

/**
 * Handles user login, live session hydration, rate limiting, and password updates against MySQL 8.0.
 */
final class AuthService
{
    private const MAX_FAILED_LOGINS = 5;
    private const LOCKOUT_MINUTES = 15;
    public static function findUserModelById(int $userId): ?User
    {
        $pdo = Connection::get();

        $stmt = $pdo->prepare(
            "SELECT
                u.id,
                u.full_name,
                u.email,
                u.role,
                u.must_change_password,
                u.is_active,
                s.id AS student_id,
                s.roll_number,
                s.registration_number,
                s.class_id,
                s.status AS student_status,
                c.name AS class_name
             FROM users u
             LEFT JOIN students s ON s.user_id = u.id
             LEFT JOIN classes c ON c.id = s.class_id
             WHERE u.id = ?
             LIMIT 1"
        );
        $stmt->execute([$userId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return $row !== false ? self::hydrateUserModel($row) : null;
    }

    public static function findActiveUserById(int $userId): ?array
    {
        return self::findUserModelById($userId)?->toArray();
    }

    /**
     * Authenticates email + password and establishes a hardened PHP session.
     * Enforces optional portal-tab matching ONLY after password verification passes.
     *
     * @throws RuntimeException with semantic error code on failure.
     */
    public static function attemptLogin(string $email, string $password, ?string $loginTab = null): array
    {
        $normalizedEmail = strtolower(trim($email));
        if ($normalizedEmail === '' || $password === '') {
            throw new RuntimeException('INVALID_CREDENTIALS:Email and password are required.', 400);
        }

        if ($loginTab !== null && $loginTab !== 'student' && $loginTab !== 'admin') {
            throw new RuntimeException('INVALID_LOGIN_TAB:Invalid login portal selection.', 400);
        }

        $pdo = Connection::get();
        $attemptKey = self::buildLoginAttemptKey($normalizedEmail);
        self::assertNotRateLimited($pdo, $attemptKey);

        $stmt = $pdo->prepare(
            "SELECT
                u.id,
                u.full_name,
                u.email,
                u.password_hash,
                u.role,
                u.must_change_password,
                u.is_active,
                s.id AS student_id,
                s.roll_number,
                s.registration_number,
                s.class_id,
                s.status AS student_status,
                c.name AS class_name
             FROM users u
             LEFT JOIN students s ON s.user_id = u.id
             LEFT JOIN classes c ON c.id = s.class_id
             WHERE u.email = ?
             LIMIT 1"
        );
        $stmt->execute([$normalizedEmail]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        // Same error message whether email or password is wrong (prevents enumeration)
        if ($row === false || !password_verify($password, (string) $row['password_hash'])) {
            self::recordFailedLoginAttempt($pdo, $attemptKey);
            throw new RuntimeException('INVALID_CREDENTIALS:Invalid email or password.', 401);
        }

        self::clearLoginAttempts($pdo, $attemptKey);

        $userModel = self::hydrateUserModel($row);

        // Check login tab ONLY after verifying password so we don't leak account roles to unauthenticated callers.
        if ($loginTab === 'student' && !$userModel->isStudent()) {
            throw new RuntimeException(
                'WRONG_LOGIN_TAB:This is an Administration / Teacher account. Please switch to the Administration / Teacher login page.',
                403
            );
        }
        if ($loginTab === 'admin' && $userModel->isStudent()) {
            throw new RuntimeException(
                'WRONG_LOGIN_TAB:This is a Student account. Please switch to the Student login page.',
                403
            );
        }

        if (!$userModel->isActive()) {
            throw new RuntimeException('ACCOUNT_INACTIVE:This account has been deactivated by the administrator.', 403);
        }

        if ($userModel->isStudent() && (!($userModel instanceof Student) || !$userModel->isEnrollmentActive())) {
            throw new RuntimeException('STUDENT_INACTIVE:Your student enrollment is currently inactive.', 403);
        }

        Session::regenerate(true);
        $_SESSION['user_id'] = $userModel->getId();
        $_SESSION['role'] = $userModel->getRole();
        $_SESSION['student_id'] = $userModel instanceof Student ? $userModel->getStudentId() : null;
        $_SESSION['last_activity'] = time();

        AuditLogger::log(
            $pdo,
            $userModel->getId(),
            $userModel->getRole(),
            'USER_LOGIN',
            'users',
            $userModel->getId(),
            null,
            null,
            'Auth lifecycle event'
        );

        return $userModel->toArray();
    }

    public static function changePassword(int $userId, string $currentPassword, string $newPassword): void
    {
        if (strlen($newPassword) < 8) {
            throw new RuntimeException('WEAK_PASSWORD:New password must be at least 8 characters long.', 400);
        }

        $pdo = Connection::get();

        $stmt = $pdo->prepare('SELECT password_hash, role FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$userId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($row === false || !password_verify($currentPassword, (string) $row['password_hash'])) {
            throw new RuntimeException('INVALID_CURRENT_PASSWORD:Current password is incorrect.', 401);
        }

        $newHash = password_hash($newPassword, PASSWORD_BCRYPT);
        $upd = $pdo->prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?');
        $upd->execute([$newHash, $userId]);

        AuditLogger::log(
            $pdo,
            $userId,
            (string) $row['role'],
            'PASSWORD_CHANGED',
            'users',
            $userId,
            null,
            null,
            'Auth lifecycle event'
        );
    }

    private static function hydrateUserModel(array $row): User
    {
        $id = (int) $row['id'];
        $fullName = (string) $row['full_name'];
        $email = (string) $row['email'];
        $role = (string) $row['role'];
        $mustChange = (int) $row['must_change_password'] === 1;
        $isActive = (int) $row['is_active'] === 1;

        if ($role === 'student' && $row['student_id'] !== null) {
            return new Student(
                $id,
                $fullName,
                $email,
                $mustChange,
                $isActive,
                (int) $row['student_id'],
                (string) $row['roll_number'],
                (string) $row['registration_number'],
                (int) $row['class_id'],
                (string) ($row['class_name'] ?? ''),
                (string) $row['student_status']
            );
        }

        if ($role === 'admin') {
            return new Admin($id, $fullName, $email, 'admin', $mustChange, $isActive);
        }

        if ($role === 'teacher') {
            return new Teacher($id, $fullName, $email, 'teacher', $mustChange, $isActive);
        }

        return new User($id, $fullName, $email, $role, $mustChange, $isActive);
    }

    private static function buildLoginAttemptKey(string $normalizedEmail): string
    {
        $remoteIp = (string) ($_SERVER['REMOTE_ADDR'] ?? 'cli');
        return hash('sha256', $normalizedEmail . '|' . $remoteIp);
    }

    private static function assertNotRateLimited(PDO $pdo, string $attemptKey): void
    {
        try {
            $stmt = $pdo->prepare(
                'SELECT TIMESTAMPDIFF(SECOND, NOW(), locked_until) AS remaining_sec
                 FROM login_attempts
                 WHERE attempt_key = ? AND locked_until IS NOT NULL AND locked_until > NOW()
                 LIMIT 1'
            );
            $stmt->execute([$attemptKey]);
            $sec = $stmt->fetchColumn();
            if ($sec !== false && (int) $sec > 0) {
                $mins = (int) ceil(((int) $sec) / 60);
                throw new RuntimeException(
                    "TOO_MANY_ATTEMPTS:Too many failed sign-in attempts. Wait about {$mins} minute(s) and try again.",
                    429
                );
            }
        } catch (PDOException $e) {
            if (!self::isMissingTableException($e)) {
                throw $e;
            }
        }
    }

    private static function recordFailedLoginAttempt(PDO $pdo, string $attemptKey): void
    {
        try {
            $lockMinutes = self::LOCKOUT_MINUTES;
            $maxFailed = self::MAX_FAILED_LOGINS;
            $stmt = $pdo->prepare(
                "INSERT INTO login_attempts (attempt_key, failed_count, locked_until, last_attempt_at)
                 VALUES (?, 1, NULL, NOW())
                 ON DUPLICATE KEY UPDATE
                   failed_count = IF(locked_until IS NOT NULL AND locked_until <= NOW(), 1, failed_count + 1),
                   locked_until = IF(
                     IF(locked_until IS NOT NULL AND locked_until <= NOW(), 1, failed_count + 1) >= ?,
                     DATE_ADD(NOW(), INTERVAL ? MINUTE),
                     NULL
                   ),
                   last_attempt_at = NOW()"
            );
            $stmt->execute([$attemptKey, $maxFailed, $lockMinutes]);
        } catch (PDOException $e) {
            if (!self::isMissingTableException($e)) {
                throw $e;
            }
        }
    }

    private static function clearLoginAttempts(PDO $pdo, string $attemptKey): void
    {
        try {
            $pdo->prepare('DELETE FROM login_attempts WHERE attempt_key = ?')->execute([$attemptKey]);
        } catch (PDOException $e) {
            if (!self::isMissingTableException($e)) {
                throw $e;
            }
        }
    }

    private static function isMissingTableException(PDOException $e): bool
    {
        return ($e->errorInfo[0] ?? '') === '42S02' || str_contains($e->getMessage(), '42S02');
    }
}
