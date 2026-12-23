<?php

declare(strict_types=1);

namespace CampusAttend\Services;

use CampusAttend\Config\Env;
use CampusAttend\Database\Connection;
use CampusAttend\Security\Totp;
use PDO;
use PDOException;
use RuntimeException;

/**
 * Manages daily College Entry / Exit gate device activation, server-time rotating
 * HMAC/TOTP QR tokens (secret never leaves PHP/MySQL), student scan-only entry/exit
 * punching, and Teacher/Admin daily entry/exit monitoring.
 */
final class GateService
{
    public const GATE_COOKIE_NAME = 'CAMPUSATTEND_GATE';
    public const QR_TYPE = 'campus_gate';
    public const STUDENT_PASS_TYPE = 'campus_student_pass';
    public const STEP_SECONDS = Totp::DEFAULT_STEP;
    public const BOUNDARY_GRACE_SECONDS = 3;
    public const DEVICE_COOKIE_TTL = 2592000; // 30 days

    public static function getCookieToken(): string
    {
        $val = $_COOKIE[self::GATE_COOKIE_NAME] ?? '';
        return is_string($val) ? trim($val) : '';
    }

    public static function activateDevice(int $adminId, string $deviceName): array
    {
        $cleanName = trim($deviceName);
        if ($cleanName === '') {
            $cleanName = 'Main College Gate';
        }
        if (strlen($cleanName) > 80) {
            throw new RuntimeException('VALIDATION_ERROR:Gate device name must be 80 characters or fewer.', 422);
        }

        $rawToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $rawToken);
        $secretHex = Totp::generateSecretHex(20);

        $pdo = Connection::get();
        $pdo->beginTransaction();

        try {
            $ins = $pdo->prepare(
                'INSERT INTO gate_devices (device_name, device_token_hash, totp_secret_hex, is_active, activated_by)
                 VALUES (?, ?, ?, 1, ?)'
            );
            $ins->execute([$cleanName, $tokenHash, $secretHex, $adminId]);
            $deviceId = (int) $pdo->lastInsertId();

            AuditLogger::log(
                $pdo,
                $adminId,
                'admin',
                'GATE_DEVICE_ACTIVATED',
                'gate_devices',
                $deviceId,
                null,
                ['device_name' => $cleanName, 'is_active' => true],
                'Gate QR display device activated'
            );

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw new RuntimeException('GATE_ACTIVATE_FAILED:Could not activate gate device.', 500);
        }

        self::setGateCookie($rawToken, time() + self::DEVICE_COOKIE_TTL);

        $rowStmt = $pdo->prepare(
            'SELECT id, device_name, is_active, activated_at FROM gate_devices WHERE id = ? LIMIT 1'
        );
        $rowStmt->execute([$deviceId]);
        $row = $rowStmt->fetch(PDO::FETCH_ASSOC);

        return [
            'id' => (int) ($row['id'] ?? $deviceId),
            'device_name' => (string) ($row['device_name'] ?? $cleanName),
            'is_active' => true,
            'activated_at' => (string) ($row['activated_at'] ?? ''),
        ];
    }

    public static function deactivateDevice(int $adminId, int $deviceId, string $currentBrowserCookie = ''): array
    {
        if ($deviceId <= 0) {
            throw new RuntimeException('VALIDATION_ERROR:Valid gate device ID is required.', 422);
        }

        $pdo = Connection::get();
        $pdo->beginTransaction();

        try {
            $stmt = $pdo->prepare(
                'SELECT id, device_name, device_token_hash, is_active FROM gate_devices WHERE id = ? FOR UPDATE'
            );
            $stmt->execute([$deviceId]);
            $device = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($device === false) {
                throw new RuntimeException('GATE_NOT_FOUND:Gate device not found.', 404);
            }
            if ((int) $device['is_active'] === 0) {
                throw new RuntimeException('ALREADY_INACTIVE:This gate device is already deactivated.', 409);
            }

            $pdo->prepare(
                'UPDATE gate_devices SET is_active = 0, deactivated_by = ?, deactivated_at = NOW() WHERE id = ?'
            )->execute([$adminId, $deviceId]);

            AuditLogger::log(
                $pdo,
                $adminId,
                'admin',
                'GATE_DEVICE_DEACTIVATED',
                'gate_devices',
                $deviceId,
                ['is_active' => true],
                ['is_active' => false],
                'Gate QR display device deactivated by admin'
            );

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw new RuntimeException('GATE_DEACTIVATE_FAILED:Could not deactivate gate device.', 500);
        } catch (RuntimeException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        if (
            $currentBrowserCookie !== '' &&
            hash_equals((string) $device['device_token_hash'], hash('sha256', $currentBrowserCookie))
        ) {
            self::clearGateCookie();
        }

        return [
            'id' => $deviceId,
            'device_name' => (string) $device['device_name'],
            'is_active' => false,
        ];
    }

    public static function listDevices(string $currentBrowserCookie = ''): array
    {
        $pdo = Connection::get();
        $rows = $pdo->query(
            'SELECT
                g.id,
                g.device_name,
                g.device_token_hash,
                g.is_active,
                g.activated_at,
                g.deactivated_at,
                u1.full_name AS activated_by_name,
                u2.full_name AS deactivated_by_name
             FROM gate_devices g
             INNER JOIN users u1 ON u1.id = g.activated_by
             LEFT JOIN users u2 ON u2.id = g.deactivated_by
             ORDER BY g.is_active DESC, g.id DESC
             LIMIT 30'
        )->fetchAll(PDO::FETCH_ASSOC);

        $browserHash = $currentBrowserCookie !== '' ? hash('sha256', $currentBrowserCookie) : '';
        $devices = [];

        foreach ($rows as $row) {
            $isCurrent = $browserHash !== '' && hash_equals((string) $row['device_token_hash'], $browserHash);
            $devices[] = [
                'id' => (int) $row['id'],
                'device_name' => (string) $row['device_name'],
                'is_active' => (int) $row['is_active'] === 1,
                'is_this_browser' => $isCurrent,
                'activated_by_name' => (string) $row['activated_by_name'],
                'activated_at' => (string) $row['activated_at'],
                'deactivated_by_name' => $row['deactivated_by_name'] !== null ? (string) $row['deactivated_by_name'] : null,
                'deactivated_at' => $row['deactivated_at'] !== null ? (string) $row['deactivated_at'] : null,
            ];
        }

        return $devices;
    }

    /**
     * Generates the time-based rotating QR payload for an activated gate device cookie.
     * Secret key stays strictly in MySQL and PHP — never returned in the QR or JSON response.
     */
    public static function getActiveDeviceQrPayload(string $rawCookieToken): array
    {
        if ($rawCookieToken === '') {
            throw new RuntimeException('GATE_NOT_ACTIVATED:This browser is not activated as a college gate display.', 403);
        }

        $pdo = Connection::get();
        $stmt = $pdo->prepare(
            "SELECT
                id,
                device_name,
                totp_secret_hex,
                is_active,
                UNIX_TIMESTAMP() AS db_unix,
                DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s') AS server_time,
                DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS server_date
             FROM gate_devices
             WHERE device_token_hash = ?
             LIMIT 1"
        );
        $stmt->execute([hash('sha256', $rawCookieToken)]);
        $device = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($device === false || (int) $device['is_active'] !== 1) {
            self::clearGateCookie();
            throw new RuntimeException(
                'GATE_NOT_ACTIVATED:Gate device is missing or was deactivated by the administrator.',
                403
            );
        }

        $dbUnix = (int) $device['db_unix'];
        $deviceId = (int) $device['id'];
        $slice = intdiv($dbUnix, self::STEP_SECONDS);
        $token = self::computeSliceToken((string) $device['totp_secret_hex'], $deviceId, $slice);

        $qrPayload = json_encode([
            'v' => 1,
            'type' => self::QR_TYPE,
            'gid' => $deviceId,
            'sl' => $slice,
            'tok' => $token,
        ], JSON_UNESCAPED_SLASHES);

        return [
            'device_id' => $deviceId,
            'device_name' => (string) $device['device_name'],
            'qr_payload' => (string) $qrPayload,
            'seconds_remaining' => Totp::secondsRemaining($dbUnix, self::STEP_SECONDS),
            'step_seconds' => self::STEP_SECONDS,
            'server_time' => (string) $device['server_time'],
            'server_date' => (string) $device['server_date'],
        ];
    }

    public static function getStudentGateStatus(int $studentId): array
    {
        $pdo = Connection::get();
        $clock = $pdo->query(
            "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS server_date,
                    DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s') AS server_time,
                    UNIX_TIMESTAMP() AS db_unix"
        )->fetch(PDO::FETCH_ASSOC);

        $todayStmt = $pdo->prepare(
            "SELECT
                l.id,
                DATE_FORMAT(l.gate_date, '%Y-%m-%d') AS gate_date,
                l.entry_time,
                l.exit_time,
                d1.device_name AS entry_device_name,
                d2.device_name AS exit_device_name
             FROM college_gate_logs l
             LEFT JOIN gate_devices d1 ON d1.id = l.entry_device_id
             LEFT JOIN gate_devices d2 ON d2.id = l.exit_device_id
             WHERE l.student_id = ? AND l.gate_date = CURDATE()
             LIMIT 1"
        );
        $todayStmt->execute([$studentId]);
        $todayRow = $todayStmt->fetch(PDO::FETCH_ASSOC);

        $entryTime = $todayRow !== false ? ($todayRow['entry_time'] !== null ? (string) $todayRow['entry_time'] : null) : null;
        $exitTime = $todayRow !== false ? ($todayRow['exit_time'] !== null ? (string) $todayRow['exit_time'] : null) : null;

        $nextAction = 'entry';
        if ($entryTime !== null && $exitTime === null) {
            $nextAction = 'exit';
        } elseif ($entryTime !== null && $exitTime !== null) {
            $nextAction = 'completed';
        }

        $histStmt = $pdo->prepare(
            "SELECT
                l.id,
                DATE_FORMAT(l.gate_date, '%Y-%m-%d') AS gate_date,
                l.entry_time,
                l.exit_time,
                d1.device_name AS entry_device_name,
                d2.device_name AS exit_device_name
             FROM college_gate_logs l
             LEFT JOIN gate_devices d1 ON d1.id = l.entry_device_id
             LEFT JOIN gate_devices d2 ON d2.id = l.exit_device_id
             WHERE l.student_id = ?
             ORDER BY l.gate_date DESC, l.id DESC
             LIMIT 60"
        );
        $histStmt->execute([$studentId]);
        $history = $histStmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            'server_date' => (string) ($clock['server_date'] ?? date('Y-m-d')),
            'server_time' => (string) ($clock['server_time'] ?? date('Y-m-d H:i:s')),
            'today' => [
                'gate_date' => (string) ($clock['server_date'] ?? date('Y-m-d')),
                'entry_time' => $entryTime,
                'exit_time' => $exitTime,
                'entry_device_name' => $todayRow !== false && $todayRow['entry_device_name'] !== null
                    ? (string) $todayRow['entry_device_name']
                    : null,
                'exit_device_name' => $todayRow !== false && $todayRow['exit_device_name'] !== null
                    ? (string) $todayRow['exit_device_name']
                    : null,
            ],
            'next_action' => $nextAction,
            'student_pass' => self::buildStudentPassQr($studentId, (int) ($clock['db_unix'] ?? time())),
            'history' => $history,
        ];
    }

    /**
     * Verifies a scan-only Gate QR against server India time and records once-per-day Entry or Exit.
     * Rejects Class Attendance QRs explicitly and rejects expired rotating QRs.
     *
     * @param array<string, mixed> $studentUser
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public static function punchGate(array $studentUser, array $input): array
    {
        $studentInfo = $studentUser['student'] ?? null;
        if (!is_array($studentInfo) || $studentInfo['status'] !== 'active') {
            throw new RuntimeException('INACTIVE_STUDENT:Your student enrollment is not active.', 403);
        }
        $studentId = (int) $studentInfo['id'];

        $action = (string) ($input['action'] ?? '');
        if ($action !== 'entry' && $action !== 'exit') {
            throw new RuntimeException('VALIDATION_ERROR:Gate scan action must be entry or exit.', 422);
        }

        $qrRaw = trim((string) ($input['qr_payload'] ?? ''));
        if ($qrRaw === '') {
            throw new RuntimeException('VALIDATION_ERROR:No QR payload was scanned.', 422);
        }

        $decoded = json_decode($qrRaw, true);
        if (!is_array($decoded)) {
            throw new RuntimeException('MALFORMED_QR:Scanned QR code is not a valid CampusAttend Gate QR.', 400);
        }
        if (($decoded['type'] ?? '') === self::STUDENT_PASS_TYPE) {
            throw new RuntimeException(
                'WRONG_QR_TYPE:That is your personal Student Entry/Exit ID QR. Please scan the College Gate Monitor QR.',
                400
            );
        }
        if (isset($decoded['sid']) && ($decoded['type'] ?? '') !== self::QR_TYPE) {
            throw new RuntimeException(
                'WRONG_QR_TYPE:This is a Class Attendance QR code. Use "Punch Attendance" for class sessions.',
                400
            );
        }
        if (
            ($decoded['type'] ?? '') !== self::QR_TYPE ||
            !isset($decoded['gid'], $decoded['sl'], $decoded['tok']) ||
            !is_numeric($decoded['gid']) ||
            !is_numeric($decoded['sl']) ||
            !is_string($decoded['tok'])
        ) {
            throw new RuntimeException('MALFORMED_QR:Scanned QR code is not a valid College Gate QR.', 400);
        }

        $deviceId = (int) $decoded['gid'];
        $submittedSlice = (int) $decoded['sl'];
        $submittedTok = trim((string) $decoded['tok']);

        if ($deviceId <= 0 || $submittedSlice <= 0 || $submittedTok === '') {
            throw new RuntimeException('MALFORMED_QR:Invalid College Gate QR fields.', 400);
        }

        $pdo = Connection::get();
        $pdo->beginTransaction();

        try {
            $stuStmt = $pdo->prepare('SELECT status FROM students WHERE id = ? FOR UPDATE');
            $stuStmt->execute([$studentId]);
            $stuRow = $stuStmt->fetch(PDO::FETCH_ASSOC);
            if ($stuRow === false || $stuRow['status'] !== 'active') {
                throw new RuntimeException('INACTIVE_STUDENT:Your student account is inactive.', 403);
            }

            $devStmt = $pdo->prepare(
                "SELECT id, device_name, totp_secret_hex, is_active,
                        UNIX_TIMESTAMP() AS db_unix,
                        DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today_str
                 FROM gate_devices
                 WHERE id = ?
                 LIMIT 1"
            );
            $devStmt->execute([$deviceId]);
            $device = $devStmt->fetch(PDO::FETCH_ASSOC);

            if ($device === false || (int) $device['is_active'] !== 1) {
                throw new RuntimeException(
                    'GATE_INACTIVE:This College Gate QR monitor is no longer active. Please scan an active gate screen.',
                    403
                );
            }

            $dbUnix = (int) $device['db_unix'];
            $currentSlice = intdiv($dbUnix, self::STEP_SECONDS);
            $withinBoundaryGrace =
                ($dbUnix % self::STEP_SECONDS) < self::BOUNDARY_GRACE_SECONDS &&
                $submittedSlice === ($currentSlice - 1);

            if ($submittedSlice !== $currentSlice && !$withinBoundaryGrace) {
                throw new RuntimeException(
                    'EXPIRED_GATE_QR:This Gate QR expired. Please scan the current QR shown on the gate monitor.',
                    410
                );
            }

            $expectedTok = self::computeSliceToken((string) $device['totp_secret_hex'], $deviceId, $submittedSlice);
            if (!hash_equals($expectedTok, $submittedTok)) {
                throw new RuntimeException(
                    'INVALID_GATE_QR:Invalid College Gate QR signature. Please re-scan the gate monitor.',
                    401
                );
            }

            $lockLog = $pdo->prepare(
                'SELECT id, entry_time, exit_time
                 FROM college_gate_logs
                 WHERE student_id = ? AND gate_date = CURDATE()
                 FOR UPDATE'
            );
            $lockLog->execute([$studentId]);
            $existing = $lockLog->fetch(PDO::FETCH_ASSOC);

            if ($action === 'entry') {
                if ($existing !== false && $existing['entry_time'] !== null) {
                    throw new RuntimeException(
                        "ALREADY_ENTERED:Today's College Entry was already punched at {$existing['entry_time']}.",
                        409
                    );
                }

                $ins = $pdo->prepare(
                    'INSERT INTO college_gate_logs (student_id, gate_date, entry_time, exit_time, entry_device_id, exit_device_id)
                     VALUES (?, CURDATE(), NOW(), NULL, ?, NULL)'
                );
                $ins->execute([$studentId, $deviceId]);
                $logId = (int) $pdo->lastInsertId();
            } else {
                if ($existing === false || $existing['entry_time'] === null) {
                    throw new RuntimeException(
                        'ENTRY_REQUIRED:You must punch College Entry first before punching Exit.',
                        409
                    );
                }
                if ($existing['exit_time'] !== null) {
                    throw new RuntimeException(
                        "ALREADY_EXITED:Today's Entry ({$existing['entry_time']}) and Exit ({$existing['exit_time']}) are both already recorded.",
                        409
                    );
                }

                $logId = (int) $existing['id'];
                $upd = $pdo->prepare(
                    'UPDATE college_gate_logs SET exit_time = NOW(), exit_device_id = ? WHERE id = ?'
                );
                $upd->execute([$deviceId, $logId]);
            }

            $recStmt = $pdo->prepare(
                "SELECT
                    DATE_FORMAT(gate_date, '%Y-%m-%d') AS gate_date,
                    entry_time,
                    exit_time
                 FROM college_gate_logs
                 WHERE id = ?
                 LIMIT 1"
            );
            $recStmt->execute([$logId]);
            $saved = $recStmt->fetch(PDO::FETCH_ASSOC);

            $pdo->commit();

            return [
                'action' => $action,
                'gate_date' => (string) ($saved['gate_date'] ?? $device['today_str']),
                'entry_time' => $saved['entry_time'] !== null ? (string) $saved['entry_time'] : null,
                'exit_time' => $saved['exit_time'] !== null ? (string) $saved['exit_time'] : null,
                'device_name' => (string) $device['device_name'],
                'next_action' => $action === 'entry' ? 'exit' : 'completed',
            ];
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if (str_contains($e->getMessage(), 'uq_gate_student_date')) {
                throw new RuntimeException('ALREADY_ENTERED:Today\'s College Entry has already been punched.', 409);
            }
            throw new RuntimeException('GATE_PUNCH_FAILED:Could not save gate entry/exit record.', 500);
        } catch (RuntimeException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    /**
     * Teacher/Admin daily report: all active students paired with their daily entry/exit times,
     * filterable by All / Hasn't Punched Out / Completed / Not Entered.
     *
     * @param array<string, mixed> $filters
     * @return array<string, mixed>
     */
    public static function getDailyLogsForAdmin(array $filters, string $currentBrowserCookie = ''): array
    {
        $pdo = Connection::get();
        $serverDate = (string) $pdo->query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d')")->fetchColumn();

        $date = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($filters['date'] ?? ''))
            ? (string) $filters['date']
            : $serverDate;

        $filter = (string) ($filters['filter'] ?? 'all');
        if (!in_array($filter, ['all', 'pending_exit', 'completed', 'not_entered'], true)) {
            $filter = 'all';
        }

        $classId = isset($filters['class_id']) && is_numeric($filters['class_id'])
            ? (int) $filters['class_id']
            : 0;
        $search = trim((string) ($filters['search'] ?? ''));

        $baseWhere = ["st.status = 'active'"];
        $baseParams = [$date];

        if ($classId > 0) {
            $baseWhere[] = 'st.class_id = ?';
            $baseParams[] = $classId;
        }
        if ($search !== '') {
            $like = '%' . $search . '%';
            $baseWhere[] = '(u.full_name LIKE ? OR st.roll_number LIKE ? OR st.registration_number LIKE ?)';
            array_push($baseParams, $like, $like, $like);
        }

        $baseSql = implode(' AND ', $baseWhere);

        $summaryStmt = $pdo->prepare(
            "SELECT
                COUNT(*) AS total_students,
                SUM(CASE WHEN gl.entry_time IS NOT NULL THEN 1 ELSE 0 END) AS entered_count,
                SUM(CASE WHEN gl.entry_time IS NOT NULL AND gl.exit_time IS NULL THEN 1 ELSE 0 END) AS pending_exit_count,
                SUM(CASE WHEN gl.entry_time IS NOT NULL AND gl.exit_time IS NOT NULL THEN 1 ELSE 0 END) AS completed_count,
                SUM(CASE WHEN gl.entry_time IS NULL THEN 1 ELSE 0 END) AS not_entered_count
             FROM students st
             INNER JOIN users u ON u.id = st.user_id
             LEFT JOIN college_gate_logs gl ON gl.student_id = st.id AND gl.gate_date = ?
             WHERE $baseSql"
        );
        $summaryStmt->execute($baseParams);
        $sum = $summaryStmt->fetch(PDO::FETCH_ASSOC);

        $filterClause = '';
        if ($filter === 'pending_exit') {
            $filterClause = 'AND gl.entry_time IS NOT NULL AND gl.exit_time IS NULL';
        } elseif ($filter === 'completed') {
            $filterClause = 'AND gl.entry_time IS NOT NULL AND gl.exit_time IS NOT NULL';
        } elseif ($filter === 'not_entered') {
            $filterClause = 'AND gl.entry_time IS NULL';
        }

        $listStmt = $pdo->prepare(
            "SELECT
                st.id AS student_id,
                st.roll_number,
                st.registration_number,
                u.full_name,
                c.name AS class_name,
                gl.entry_time,
                gl.exit_time,
                d1.device_name AS entry_device_name,
                d2.device_name AS exit_device_name
             FROM students st
             INNER JOIN users u ON u.id = st.user_id
             INNER JOIN classes c ON c.id = st.class_id
             LEFT JOIN college_gate_logs gl ON gl.student_id = st.id AND gl.gate_date = ?
             LEFT JOIN gate_devices d1 ON d1.id = gl.entry_device_id
             LEFT JOIN gate_devices d2 ON d2.id = gl.exit_device_id
             WHERE $baseSql
             $filterClause
             ORDER BY
               CASE
                 WHEN gl.entry_time IS NOT NULL AND gl.exit_time IS NULL THEN 0
                 WHEN gl.entry_time IS NOT NULL AND gl.exit_time IS NOT NULL THEN 1
                 ELSE 2
               END,
               gl.entry_time DESC,
               st.roll_number ASC"
        );
        $listStmt->execute($baseParams);
        $rows = $listStmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as &$r) {
            $r['student_id'] = (int) $r['student_id'];
            if ($r['entry_time'] === null) {
                $r['gate_status'] = 'not_entered';
            } elseif ($r['exit_time'] === null) {
                $r['gate_status'] = 'inside';
            } else {
                $r['gate_status'] = 'exited';
            }
        }
        unset($r);

        return [
            'date' => $date,
            'server_date' => $serverDate,
            'filter' => $filter,
            'classes' => StudentService::listClasses(),
            'summary' => [
                'total_students' => (int) ($sum['total_students'] ?? 0),
                'entered_count' => (int) ($sum['entered_count'] ?? 0),
                'pending_exit_count' => (int) ($sum['pending_exit_count'] ?? 0),
                'completed_count' => (int) ($sum['completed_count'] ?? 0),
                'not_entered_count' => (int) ($sum['not_entered_count'] ?? 0),
            ],
            'rows' => $rows,
            'devices' => self::listDevices($currentBrowserCookie),
        ];
    }

    /**
     * Combines RFC 6238 TOTP time-slice code with an HMAC-SHA256 signature over the secret.
     * The resulting 32-char token changes every 30s and reveals zero bits of totp_secret_hex.
     */
    private static function computeSliceToken(string $secretHex, int $deviceId, int $timeSlice): string
    {
        $binarySecret = hex2bin($secretHex);
        if ($binarySecret === false || $binarySecret === '') {
            throw new RuntimeException('GATE_KEY_ERROR:Invalid server gate secret.', 500);
        }

        $sliceUnix = $timeSlice * self::STEP_SECONDS;
        $totpCode = Totp::codeForTimestamp($secretHex, $sliceUnix, self::STEP_SECONDS);
        $message = "campus_gate_v1|{$deviceId}|{$timeSlice}|{$totpCode}";

        return substr(hash_hmac('sha256', $message, $binarySecret), 0, 32);
    }

    /**
     * Builds a server-signed rotating 30s personal Student Entry/Exit ID QR (no secret in QR).
     *
     * @return array{qr_payload: string, seconds_remaining: int, step_seconds: int}
     */
    private static function buildStudentPassQr(int $studentId, int $dbUnix): array
    {
        $slice = intdiv($dbUnix, self::STEP_SECONDS);
        $appSeed = Env::get('APP_SECRET', '');
        if ($appSeed === '' && strtolower(Env::get('APP_ENV', 'local')) === 'local') {
            $appSeed = Env::get('DB_PASS', '');
        }
        if ($appSeed === '') {
            throw new RuntimeException('APP_SECRET_MISSING:Configure APP_SECRET in backend/.env before issuing Student Pass QR codes.', 500);
        }
        $derivedKey = hash_hmac('sha256', 'campus_student_pass_key', $appSeed, true);
        $token = substr(hash_hmac('sha256', "pass_v1|{$studentId}|{$slice}", $derivedKey), 0, 28);

        $payload = json_encode([
            'v' => 1,
            'type' => self::STUDENT_PASS_TYPE,
            'sid' => $studentId,
            'sl' => $slice,
            'tok' => $token,
        ], JSON_UNESCAPED_SLASHES);

        return [
            'qr_payload' => (string) $payload,
            'seconds_remaining' => Totp::secondsRemaining($dbUnix, self::STEP_SECONDS),
            'step_seconds' => self::STEP_SECONDS,
        ];
    }

    private static function setGateCookie(string $rawToken, int $expiresAt): void
    {
        if (PHP_SAPI === 'cli') {
            return;
        }
        setcookie(
            self::GATE_COOKIE_NAME,
            $rawToken,
            [
                'expires' => $expiresAt,
                'path' => '/',
                'domain' => '',
                'secure' => self::isHttpsRequest(),
                'httponly' => true,
                'samesite' => 'Lax',
            ]
        );
    }

    private static function clearGateCookie(): void
    {
        if (PHP_SAPI === 'cli') {
            return;
        }
        setcookie(
            self::GATE_COOKIE_NAME,
            '',
            [
                'expires' => time() - 42000,
                'path' => '/',
                'domain' => '',
                'secure' => self::isHttpsRequest(),
                'httponly' => true,
                'samesite' => 'Lax',
            ]
        );
    }

    private static function isHttpsRequest(): bool
    {
        $forwardedProto = strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''));
        return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
            (($_SERVER['SERVER_PORT'] ?? '') === '443') ||
            $forwardedProto === 'https' ||
            str_starts_with(strtolower(Env::get('APP_URL', '')), 'https://');
    }
}
