<?php

declare(strict_types=1);

namespace CampusAttend\Services;

use CampusAttend\Database\Connection;
use PDO;
use PDOException;
use RuntimeException;

/**
 * Manages Student CRUD, soft deactivation, and atomic bulk CSV provisioning.
 */
final class StudentService
{
    public static function listClasses(): array
    {
        $pdo = Connection::get();
        $stmt = $pdo->query(
            'SELECT id, name, department, semester, academic_year, is_active
             FROM classes
             WHERE is_active = 1
             ORDER BY semester ASC, name ASC'
        );
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public static function listStudents(array $filters = []): array
    {
        $pdo = Connection::get();

        $search = trim((string) ($filters['search'] ?? ''));
        $status = trim((string) ($filters['status'] ?? 'all'));
        $classId = isset($filters['class_id']) && is_numeric($filters['class_id'])
            ? (int) $filters['class_id']
            : 0;

        $where = [];
        $params = [];

        if ($status === 'active' || $status === 'inactive') {
            $where[] = 's.status = ?';
            $params[] = $status;
        }

        if ($classId > 0) {
            $where[] = 's.class_id = ?';
            $params[] = $classId;
        }

        if ($search !== '') {
            $like = '%' . $search . '%';
            $where[] = '(u.full_name LIKE ? OR s.roll_number LIKE ? OR s.registration_number LIKE ? OR u.email LIKE ?)';
            array_push($params, $like, $like, $like, $like);
        }

        $whereSql = $where !== [] ? 'WHERE ' . implode(' AND ', $where) : '';

        $sql = "SELECT
                    s.id,
                    s.user_id,
                    s.class_id,
                    s.roll_number,
                    s.registration_number,
                    s.phone,
                    s.status,
                    s.enrolled_on,
                    s.created_at,
                    u.full_name,
                    u.email,
                    u.must_change_password,
                    c.name AS class_name
                FROM students s
                INNER JOIN users u ON u.id = s.user_id
                INNER JOIN classes c ON c.id = s.class_id
                $whereSql
                ORDER BY c.name ASC, s.roll_number ASC";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id'];
            $row['user_id'] = (int) $row['user_id'];
            $row['class_id'] = (int) $row['class_id'];
            $row['must_change_password'] = (int) $row['must_change_password'] === 1;
        }

        $countsRow = $pdo->query(
            "SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_count,
                SUM(CASE WHEN status = 'inactive' THEN 1 ELSE 0 END) AS inactive_count
             FROM students"
        )->fetch(PDO::FETCH_ASSOC);

        return [
            'students' => $rows,
            'summary' => [
                'total' => (int) ($countsRow['total'] ?? 0),
                'active' => (int) ($countsRow['active_count'] ?? 0),
                'inactive' => (int) ($countsRow['inactive_count'] ?? 0),
            ],
        ];
    }

    public static function getStudentById(int $studentId): ?array
    {
        $pdo = Connection::get();
        $stmt = $pdo->prepare(
            "SELECT
                s.id,
                s.user_id,
                s.class_id,
                s.roll_number,
                s.registration_number,
                s.phone,
                s.status,
                s.enrolled_on,
                s.created_at,
                s.updated_at,
                u.full_name,
                u.email,
                u.must_change_password,
                u.is_active,
                c.name AS class_name,
                c.department,
                c.semester,
                c.academic_year
             FROM students s
             INNER JOIN users u ON u.id = s.user_id
             INNER JOIN classes c ON c.id = s.class_id
             WHERE s.id = ?
             LIMIT 1"
        );
        $stmt->execute([$studentId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($row === false) {
            return null;
        }

        $row['id'] = (int) $row['id'];
        $row['user_id'] = (int) $row['user_id'];
        $row['class_id'] = (int) $row['class_id'];
        $row['semester'] = (int) $row['semester'];
        $row['must_change_password'] = (int) $row['must_change_password'] === 1;
        $row['is_active'] = (int) $row['is_active'] === 1;

        $auditStmt = $pdo->prepare(
            "SELECT a.id, a.action, a.old_value, a.new_value, a.reason, a.created_at, u.full_name AS actor_name
             FROM audit_logs a
             INNER JOIN users u ON u.id = a.actor_id
             WHERE a.entity_type = 'students' AND a.target_id = ?
             ORDER BY a.created_at DESC
             LIMIT 15"
        );
        $auditStmt->execute([$studentId]);
        $auditLogs = $auditStmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            'student' => $row,
            'audit_logs' => $auditLogs,
        ];
    }

    public static function createStudent(array $data, int $actorId): array
    {
        $clean = self::validateStudentInput($data, true);
        $pdo = Connection::get();

        self::assertClassExists($pdo, $clean['class_id']);

        $plainPassword = $clean['password'] !== ''
            ? $clean['password']
            : self::generateReadablePassword();
        $mustChange = $clean['password'] === '' ? 1 : 0;

        $pdo->beginTransaction();
        try {
            $uStmt = $pdo->prepare(
                "INSERT INTO users (full_name, email, password_hash, role, must_change_password, is_active)
                 VALUES (?, ?, ?, 'student', ?, 1)"
            );
            $uStmt->execute([
                $clean['full_name'],
                $clean['email'],
                password_hash($plainPassword, PASSWORD_BCRYPT),
                $mustChange,
            ]);
            $userId = (int) $pdo->lastInsertId();

            $sStmt = $pdo->prepare(
                "INSERT INTO students (user_id, class_id, roll_number, registration_number, phone, status, enrolled_on)
                 VALUES (?, ?, ?, ?, ?, 'active', ?)"
            );
            $sStmt->execute([
                $userId,
                $clean['class_id'],
                $clean['roll_number'],
                $clean['registration_number'],
                $clean['phone'],
                $clean['enrolled_on'],
            ]);
            $studentId = (int) $pdo->lastInsertId();

            AuditLogger::log($pdo, $actorId, 'admin', 'STUDENT_CREATED', 'students', $studentId, null, [
                'full_name' => $clean['full_name'],
                'email' => $clean['email'],
                'roll_number' => $clean['roll_number'],
                'registration_number' => $clean['registration_number'],
                'class_id' => $clean['class_id'],
            ], 'Single student added via Admin portal');

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw self::mapDuplicateException($e);
        }

        $profile = self::getStudentById($studentId);
        return [
            'student' => $profile['student'] ?? null,
            'generated_password' => $mustChange === 1 ? $plainPassword : null,
        ];
    }

    public static function updateStudent(int $studentId, array $data, int $actorId): array
    {
        $clean = self::validateStudentInput($data, false);
        $pdo = Connection::get();

        self::assertClassExists($pdo, $clean['class_id']);

        $existing = self::getStudentById($studentId);
        if ($existing === null) {
            throw new RuntimeException('NOT_FOUND:Student record not found.', 404);
        }
        $oldStudent = $existing['student'];

        $pdo->beginTransaction();
        try {
            $uStmt = $pdo->prepare('UPDATE users SET full_name = ?, email = ? WHERE id = ?');
            $uStmt->execute([$clean['full_name'], $clean['email'], $oldStudent['user_id']]);

            $sStmt = $pdo->prepare(
                'UPDATE students
                 SET class_id = ?, roll_number = ?, registration_number = ?, phone = ?, enrolled_on = ?
                 WHERE id = ?'
            );
            $sStmt->execute([
                $clean['class_id'],
                $clean['roll_number'],
                $clean['registration_number'],
                $clean['phone'],
                $clean['enrolled_on'],
                $studentId,
            ]);

            AuditLogger::log($pdo, $actorId, 'admin', 'STUDENT_UPDATED', 'students', $studentId, [
                'full_name' => $oldStudent['full_name'],
                'email' => $oldStudent['email'],
                'roll_number' => $oldStudent['roll_number'],
                'registration_number' => $oldStudent['registration_number'],
                'class_id' => $oldStudent['class_id'],
            ], [
                'full_name' => $clean['full_name'],
                'email' => $clean['email'],
                'roll_number' => $clean['roll_number'],
                'registration_number' => $clean['registration_number'],
                'class_id' => $clean['class_id'],
            ], 'Student profile edited by Admin');

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw self::mapDuplicateException($e);
        }

        $updated = self::getStudentById($studentId);
        return $updated['student'];
    }

    public static function setStudentStatus(int $studentId, string $newStatus, string $reason, int $actorId): array
    {
        if ($newStatus !== 'active' && $newStatus !== 'inactive') {
            throw new RuntimeException('INVALID_STATUS:Status must be active or inactive.', 400);
        }

        $cleanReason = trim($reason);
        if (strlen($cleanReason) < 3) {
            $cleanReason = $newStatus === 'inactive' ? 'Deactivated by administrator' : 'Reactivated by administrator';
        }

        $pdo = Connection::get();
        $existing = self::getStudentById($studentId);
        if ($existing === null) {
            throw new RuntimeException('NOT_FOUND:Student record not found.', 404);
        }
        $oldStudent = $existing['student'];

        $isActiveUser = $newStatus === 'active' ? 1 : 0;

        $pdo->beginTransaction();
        try {
            $pdo->prepare('UPDATE students SET status = ? WHERE id = ?')->execute([$newStatus, $studentId]);
            $pdo->prepare('UPDATE users SET is_active = ? WHERE id = ?')->execute([$isActiveUser, $oldStudent['user_id']]);

            $action = $newStatus === 'inactive' ? 'STUDENT_DEACTIVATED' : 'STUDENT_REACTIVATED';
            AuditLogger::log(
                $pdo,
                $actorId,
                'admin',
                $action,
                'students',
                $studentId,
                ['status' => $oldStudent['status'], 'is_active' => $oldStudent['is_active']],
                ['status' => $newStatus, 'is_active' => $isActiveUser === 1],
                $cleanReason
            );

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw new RuntimeException('UPDATE_FAILED:Could not change student status.', 500);
        }

        $updated = self::getStudentById($studentId);
        return $updated['student'];
    }

    /**
     * Atomically provisions up to 200 students from parsed CSV rows inside a single InnoDB transaction.
     *
     * @param array<int, array<string, mixed>> $rows
     */
    public static function bulkImport(int $classId, array $rows, int $actorId): array
    {
        if ($rows === []) {
            throw new RuntimeException('EMPTY_CSV:No student rows were supplied.', 400);
        }
        if (count($rows) > 200) {
            throw new RuntimeException('BATCH_TOO_LARGE:Maximum 200 students per CSV import.', 400);
        }

        $pdo = Connection::get();
        self::assertClassExists($pdo, $classId);

        $validated = [];
        $seenEmails = [];
        $seenRolls = [];
        $seenRegs = [];
        $errors = [];

        foreach ($rows as $idx => $rawRow) {
            $rowNum = $idx + 1;
            if (!is_array($rawRow)) {
                $errors[] = "Row $rowNum: Invalid row format.";
                continue;
            }

            $fullName = trim((string) ($rawRow['full_name'] ?? ''));
            $email = strtolower(trim((string) ($rawRow['email'] ?? '')));
            $roll = strtoupper(trim((string) ($rawRow['roll_number'] ?? '')));
            $reg = strtoupper(trim((string) ($rawRow['registration_number'] ?? '')));
            $phone = trim((string) ($rawRow['phone'] ?? ''));
            $enrolledOn = trim((string) ($rawRow['enrolled_on'] ?? date('Y-m-d')));

            if (strlen($fullName) < 2) {
                $errors[] = "Row $rowNum: full_name must be at least 2 characters.";
            }
            if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
                $errors[] = "Row $rowNum: Invalid email '$email'.";
            }
            if ($roll === '') {
                $errors[] = "Row $rowNum: roll_number is required.";
            }
            if ($reg === '') {
                $errors[] = "Row $rowNum: registration_number is required.";
            }
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $enrolledOn)) {
                $enrolledOn = date('Y-m-d');
            }

            if (isset($seenEmails[$email])) {
                $errors[] = "Row $rowNum: Duplicate email '$email' inside CSV.";
            }
            if (isset($seenRolls[$roll])) {
                $errors[] = "Row $rowNum: Duplicate roll_number '$roll' inside CSV.";
            }
            if (isset($seenRegs[$reg])) {
                $errors[] = "Row $rowNum: Duplicate registration_number '$reg' inside CSV.";
            }

            $seenEmails[$email] = true;
            $seenRolls[$roll] = true;
            $seenRegs[$reg] = true;

            $validated[] = [
                'row_num' => $rowNum,
                'full_name' => $fullName,
                'email' => $email,
                'roll_number' => $roll,
                'registration_number' => $reg,
                'phone' => $phone !== '' ? $phone : null,
                'enrolled_on' => $enrolledOn,
            ];
        }

        if ($errors !== []) {
            throw new RuntimeException('CSV_VALIDATION_FAILED:' . implode(' | ', array_slice($errors, 0, 5)), 422);
        }

        // Pre-check existing DB conflicts so admin sees exact conflicting row numbers
        $checkEmail = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
        $checkRoll = $pdo->prepare('SELECT id FROM students WHERE class_id = ? AND roll_number = ? LIMIT 1');
        $checkReg = $pdo->prepare('SELECT id FROM students WHERE registration_number = ? LIMIT 1');

        foreach ($validated as $item) {
            $n = $item['row_num'];
            $checkEmail->execute([$item['email']]);
            if ($checkEmail->fetchColumn() !== false) {
                $errors[] = "Row $n: Email '{$item['email']}' already exists in database.";
            }
            $checkRoll->execute([$classId, $item['roll_number']]);
            if ($checkRoll->fetchColumn() !== false) {
                $errors[] = "Row $n: Roll number '{$item['roll_number']}' already exists in this class.";
            }
            $checkReg->execute([$item['registration_number']]);
            if ($checkReg->fetchColumn() !== false) {
                $errors[] = "Row $n: Registration '{$item['registration_number']}' already exists in database.";
            }
        }

        if ($errors !== []) {
            throw new RuntimeException('CSV_CONFLICT:' . implode(' | ', array_slice($errors, 0, 5)), 409);
        }

        // Bcrypt hashing for ~50 students takes ~4 seconds; ensure PHP won't time out on slow laptops
        if (function_exists('set_time_limit')) {
            @set_time_limit(90);
        }

        $credentials = [];
        $pdo->beginTransaction();
        try {
            $uStmt = $pdo->prepare(
                "INSERT INTO users (full_name, email, password_hash, role, must_change_password, is_active)
                 VALUES (?, ?, ?, 'student', 1, 1)"
            );
            $sStmt = $pdo->prepare(
                "INSERT INTO students (user_id, class_id, roll_number, registration_number, phone, status, enrolled_on)
                 VALUES (?, ?, ?, ?, ?, 'active', ?)"
            );

            foreach ($validated as $item) {
                $tempPass = self::generateReadablePassword();
                $uStmt->execute([
                    $item['full_name'],
                    $item['email'],
                    password_hash($tempPass, PASSWORD_BCRYPT),
                ]);
                $userId = (int) $pdo->lastInsertId();

                $sStmt->execute([
                    $userId,
                    $classId,
                    $item['roll_number'],
                    $item['registration_number'],
                    $item['phone'],
                    $item['enrolled_on'],
                ]);

                $credentials[] = [
                    'full_name' => $item['full_name'],
                    'email' => $item['email'],
                    'roll_number' => $item['roll_number'],
                    'registration_number' => $item['registration_number'],
                    'temp_password' => $tempPass,
                ];
            }

            AuditLogger::log($pdo, $actorId, 'admin', 'BULK_IMPORT', 'students', $classId, null, [
                'class_id' => $classId,
                'imported_count' => count($credentials),
            ], 'Bulk CSV student provisioning');

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw self::mapDuplicateException($e);
        }

        return [
            'imported_count' => count($credentials),
            'credentials' => $credentials,
        ];
    }

    private static function validateStudentInput(array $data, bool $isCreate): array
    {
        $fullName = trim((string) ($data['full_name'] ?? ''));
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        $roll = strtoupper(trim((string) ($data['roll_number'] ?? '')));
        $reg = strtoupper(trim((string) ($data['registration_number'] ?? '')));
        $classId = isset($data['class_id']) && is_numeric($data['class_id']) ? (int) $data['class_id'] : 0;
        $phone = trim((string) ($data['phone'] ?? ''));
        $enrolledOn = trim((string) ($data['enrolled_on'] ?? date('Y-m-d')));
        $password = $isCreate ? (string) ($data['password'] ?? '') : '';

        if (strlen($fullName) < 2) {
            throw new RuntimeException('VALIDATION_ERROR:Full name must be at least 2 characters.', 422);
        }
        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw new RuntimeException('VALIDATION_ERROR:Please enter a valid email address.', 422);
        }
        if ($classId <= 0) {
            throw new RuntimeException('VALIDATION_ERROR:Please select a valid class.', 422);
        }
        if ($roll === '') {
            throw new RuntimeException('VALIDATION_ERROR:Roll number is required.', 422);
        }
        if ($reg === '') {
            throw new RuntimeException('VALIDATION_ERROR:Registration number is required.', 422);
        }
        if ($password !== '' && strlen($password) < 8) {
            throw new RuntimeException('VALIDATION_ERROR:Initial password must be at least 8 characters if specified.', 422);
        }
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $enrolledOn)) {
            $enrolledOn = date('Y-m-d');
        }

        return [
            'full_name' => $fullName,
            'email' => $email,
            'roll_number' => $roll,
            'registration_number' => $reg,
            'class_id' => $classId,
            'phone' => $phone !== '' ? $phone : null,
            'enrolled_on' => $enrolledOn,
            'password' => $password,
        ];
    }

    private static function assertClassExists(PDO $pdo, int $classId): void
    {
        $stmt = $pdo->prepare('SELECT id FROM classes WHERE id = ? AND is_active = 1 LIMIT 1');
        $stmt->execute([$classId]);
        if ($stmt->fetchColumn() === false) {
            throw new RuntimeException('INVALID_CLASS:Selected class was not found or is inactive.', 404);
        }
    }

    private static function mapDuplicateException(PDOException $e): RuntimeException
    {
        $msg = $e->getMessage();
        if (str_contains($msg, 'uq_users_email')) {
            return new RuntimeException('DUPLICATE_EMAIL:A user with this email already exists.', 409);
        }
        if (str_contains($msg, 'uq_class_roll')) {
            return new RuntimeException('DUPLICATE_ROLL:This roll number already exists in the selected class.', 409);
        }
        if (str_contains($msg, 'uq_students_reg')) {
            return new RuntimeException('DUPLICATE_REG:This registration number already exists.', 409);
        }
        return new RuntimeException('DB_WRITE_ERROR:Database rejected the student change.', 500);
    }

    private static function generateReadablePassword(): string
    {
        // Unambiguous alphanumeric set (excludes 0/O, 1/l/I) for clean paper/classroom distribution
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
        $max = strlen($alphabet) - 1;
        $out = '';
        for ($i = 0; $i < 10; $i++) {
            $out .= $alphabet[random_int(0, $max)];
        }
        return $out;
    }
}
