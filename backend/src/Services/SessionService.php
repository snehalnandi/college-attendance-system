<?php

declare(strict_types=1);

namespace CampusAttend\Services;

use CampusAttend\Database\Connection;
use CampusAttend\Security\Totp;
use PDO;
use PDOException;
use RuntimeException;

/**
 * Manages Attendance Session lifecycle (draft -> active -> closed | cancelled),
 * SHA-256 QR token rotation, and per-session RFC 6238 30-second TOTP generation.
 */
final class SessionService
{
    public static function getControlBootstrap(): array
    {
        $pdo = Connection::get();

        $classes = $pdo->query(
            'SELECT id, name, department, semester, academic_year
             FROM classes WHERE is_active = 1 ORDER BY semester ASC, name ASC'
        )->fetchAll(PDO::FETCH_ASSOC);

        $subjects = $pdo->query(
            'SELECT id, class_id, subject_name, subject_code
             FROM subjects WHERE is_active = 1 ORDER BY subject_code ASC'
        )->fetchAll(PDO::FETCH_ASSOC);

        $settings = self::getSystemSettings($pdo);

        $sessionsStmt = $pdo->query(
            "SELECT
                s.id,
                s.class_id,
                s.subject_id,
                s.teacher_id,
                s.session_date,
                s.topic,
                s.start_time,
                s.end_time,
                s.status,
                s.qr_mode,
                s.qr_ttl_seconds,
                s.created_at,
                c.name AS class_name,
                sub.subject_name,
                sub.subject_code,
                u.full_name AS teacher_name,
                (SELECT COUNT(*) FROM students st WHERE st.class_id = s.class_id AND st.status = 'active') AS active_enrolled_count,
                (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.attendance_status IN ('present', 'late')) AS present_count,
                (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.attendance_status = 'absent') AS absent_count
             FROM attendance_sessions s
             INNER JOIN classes c ON c.id = s.class_id
             INNER JOIN subjects sub ON sub.id = s.subject_id
             INNER JOIN users u ON u.id = s.teacher_id
             ORDER BY
               CASE s.status WHEN 'active' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END,
               s.session_date DESC,
               s.id DESC
             LIMIT 40"
        );
        $sessions = $sessionsStmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($sessions as &$row) {
            $row['id'] = (int) $row['id'];
            $row['class_id'] = (int) $row['class_id'];
            $row['subject_id'] = (int) $row['subject_id'];
            $row['qr_ttl_seconds'] = (int) $row['qr_ttl_seconds'];
            $row['active_enrolled_count'] = (int) $row['active_enrolled_count'];
            $row['present_count'] = (int) $row['present_count'];
            $row['absent_count'] = (int) $row['absent_count'];
        }

        return [
            'classes' => $classes,
            'subjects' => $subjects,
            'settings' => $settings,
            'sessions' => $sessions,
        ];
    }

    public static function createSession(array $data, int $teacherId): array
    {
        $classId = isset($data['class_id']) && is_numeric($data['class_id']) ? (int) $data['class_id'] : 0;
        $subjectId = isset($data['subject_id']) && is_numeric($data['subject_id']) ? (int) $data['subject_id'] : 0;
        $topic = trim((string) ($data['topic'] ?? ''));
        $sessionDate = trim((string) ($data['session_date'] ?? date('Y-m-d')));
        $qrMode = ($data['qr_mode'] ?? 'rotating') === 'static' ? 'static' : 'rotating';
        $startNow = (bool) ($data['start_now'] ?? false);

        if ($classId <= 0 || $subjectId <= 0) {
            throw new RuntimeException('VALIDATION_ERROR:Please select both a class and a subject.', 422);
        }
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $sessionDate)) {
            $sessionDate = date('Y-m-d');
        }

        $pdo = Connection::get();
        $settings = self::getSystemSettings($pdo);

        $subCheck = $pdo->prepare('SELECT id FROM subjects WHERE id = ? AND class_id = ? AND is_active = 1 LIMIT 1');
        $subCheck->execute([$subjectId, $classId]);
        if ($subCheck->fetchColumn() === false) {
            throw new RuntimeException('INVALID_SUBJECT:Selected subject does not belong to the selected class.', 422);
        }

        $rotationSec = (int) $settings['default_qr_rotation_seconds'];
        $ttlSeconds = $qrMode === 'static'
            ? 3600
            : max(15, ($rotationSec > 0 ? $rotationSec + 5 : 25));

        $pdo->beginTransaction();
        try {
            $ins = $pdo->prepare(
                "INSERT INTO attendance_sessions (class_id, subject_id, teacher_id, session_date, topic, status, qr_mode, qr_ttl_seconds)
                 VALUES (?, ?, ?, ?, ?, 'draft', ?, ?)"
            );
            $ins->execute([
                $classId,
                $subjectId,
                $teacherId,
                $sessionDate,
                $topic !== '' ? $topic : null,
                $qrMode,
                $ttlSeconds,
            ]);
            $sessionId = (int) $pdo->lastInsertId();

            AuditLogger::log($pdo, $teacherId, 'admin', 'SESSION_CREATED', 'attendance_sessions', $sessionId, null, [
                'class_id' => $classId,
                'subject_id' => $subjectId,
                'session_date' => $sessionDate,
                'qr_mode' => $qrMode,
            ], 'Attendance session prepared');

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw new RuntimeException('CREATE_SESSION_FAILED:Could not create session.', 500);
        }

        if ($startNow) {
            return self::startSession($sessionId, $teacherId);
        }

        return [
            'session' => self::fetchSessionRow($pdo, $sessionId),
            'qr' => null,
        ];
    }

    public static function startSession(int $sessionId, int $teacherId): array
    {
        $pdo = Connection::get();
        $pdo->beginTransaction();

        try {
            $lockStmt = $pdo->prepare(
                'SELECT id, class_id, subject_id, status, qr_mode, qr_ttl_seconds
                 FROM attendance_sessions WHERE id = ? FOR UPDATE'
            );
            $lockStmt->execute([$sessionId]);
            $session = $lockStmt->fetch(PDO::FETCH_ASSOC);

            if ($session === false) {
                throw new RuntimeException('NOT_FOUND:Attendance session not found.', 404);
            }
            if ($session['status'] !== 'draft') {
                throw new RuntimeException(
                    "INVALID_TRANSITION:Only draft sessions can be started (current: {$session['status']}).",
                    409
                );
            }

            $upd = $pdo->prepare(
                "UPDATE attendance_sessions SET status = 'active', start_time = NOW() WHERE id = ?"
            );
            $upd->execute([$sessionId]);

            $qrData = self::issueNewToken($pdo, $sessionId, (int) $session['qr_ttl_seconds'], 0, false);

            AuditLogger::log($pdo, $teacherId, 'admin', 'SESSION_STARTED', 'attendance_sessions', $sessionId, ['status' => 'draft'], [
                'status' => 'active',
                'qr_mode' => $session['qr_mode'],
            ], 'Session opened for QR + 30s TOTP punching');

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if (str_contains($e->getMessage(), 'uq_one_active_session')) {
                throw new RuntimeException(
                    'SESSION_ALREADY_ACTIVE:Another active session already exists for this class and subject. Close or cancel it first.',
                    409
                );
            }
            throw new RuntimeException('START_SESSION_FAILED:Unable to start attendance session.', 500);
        } catch (RuntimeException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'session' => self::fetchSessionRow($pdo, $sessionId),
            'qr' => $qrData,
        ];
    }

    public static function rotateSessionQr(int $sessionId): array
    {
        $pdo = Connection::get();
        $settings = self::getSystemSettings($pdo);
        $graceSeconds = (int) $settings['qr_grace_seconds'];

        $pdo->beginTransaction();
        try {
            $lockStmt = $pdo->prepare(
                'SELECT id, status, qr_mode, qr_ttl_seconds
                 FROM attendance_sessions WHERE id = ? FOR UPDATE'
            );
            $lockStmt->execute([$sessionId]);
            $session = $lockStmt->fetch(PDO::FETCH_ASSOC);

            if ($session === false) {
                throw new RuntimeException('NOT_FOUND:Session not found.', 404);
            }
            if ($session['status'] !== 'active') {
                throw new RuntimeException('SESSION_NOT_ACTIVE:Cannot rotate QR for a non-active session.', 409);
            }

            $qrData = self::issueNewToken($pdo, $sessionId, (int) $session['qr_ttl_seconds'], $graceSeconds, true);
            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw new RuntimeException('ROTATE_FAILED:Could not rotate session QR token.', 500);
        } catch (RuntimeException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'session' => self::fetchSessionRow($pdo, $sessionId),
            'qr' => $qrData,
        ];
    }

    /**
     * Computes the live 6-digit RFC 6238 TOTP for an active session (Admin Control Centre only).
     */
    public static function getLiveTotpPayload(PDO $pdo, int $sessionId): ?array
    {
        $stmt = $pdo->prepare(
            'SELECT totp_secret_hex, UNIX_TIMESTAMP() AS db_unix
             FROM session_qr_tokens WHERE session_id = ? LIMIT 1'
        );
        $stmt->execute([$sessionId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($row === false || empty($row['totp_secret_hex'])) {
            return null;
        }

        $secretHex = (string) $row['totp_secret_hex'];
        $unixTs = (int) $row['db_unix'];

        return [
            'code' => Totp::codeForTimestamp($secretHex, $unixTs, Totp::DEFAULT_STEP),
            'seconds_remaining' => Totp::secondsRemaining($unixTs, Totp::DEFAULT_STEP),
            'step_seconds' => Totp::DEFAULT_STEP,
        ];
    }

    public static function closeSession(int $sessionId, int $teacherId): array
    {
        $pdo = Connection::get();
        $pdo->beginTransaction();

        try {
            $lockStmt = $pdo->prepare(
                'SELECT id, class_id, status FROM attendance_sessions WHERE id = ? FOR UPDATE'
            );
            $lockStmt->execute([$sessionId]);
            $session = $lockStmt->fetch(PDO::FETCH_ASSOC);

            if ($session === false) {
                throw new RuntimeException('NOT_FOUND:Session not found.', 404);
            }
            if ($session['status'] !== 'active') {
                throw new RuntimeException('INVALID_TRANSITION:Only active sessions can be closed.', 409);
            }

            $pdo->prepare(
                "UPDATE attendance_sessions SET status = 'closed', end_time = NOW() WHERE id = ?"
            )->execute([$sessionId]);

            $pdo->prepare(
                'UPDATE session_qr_tokens
                 SET totp_secret_hex = NULL,
                     current_token_hash = NULL,
                     current_manual_code_hash = NULL,
                     current_expires_at = NULL,
                     previous_token_hash = NULL,
                     previous_manual_code_hash = NULL,
                     previous_expires_at = NULL
                 WHERE session_id = ?'
            )->execute([$sessionId]);

            // Expire any pending OTP challenges immediately
            $pdo->prepare(
                'UPDATE attendance_otp_challenges SET expires_at = NOW() WHERE session_id = ? AND consumed_at IS NULL'
            )->execute([$sessionId]);

            $absentStmt = $pdo->prepare(
                "INSERT INTO attendance_records (session_id, student_id, attendance_status, punch_time, punch_method, marked_by, remarks)
                 SELECT ?, st.id, 'absent', NULL, 'auto_close', ?, 'Auto-marked absent when session closed'
                 FROM students st
                 WHERE st.class_id = ?
                   AND st.status = 'active'
                   AND NOT EXISTS (
                     SELECT 1 FROM attendance_records ar
                     WHERE ar.session_id = ? AND ar.student_id = st.id
                   )"
            );
            $absentStmt->execute([$sessionId, $teacherId, (int) $session['class_id'], $sessionId]);
            $autoAbsentCount = $absentStmt->rowCount();

            AuditLogger::log($pdo, $teacherId, 'admin', 'SESSION_CLOSED', 'attendance_sessions', $sessionId, ['status' => 'active'], [
                'status' => 'closed',
                'auto_marked_absent' => $autoAbsentCount,
            ], 'Session closed by teacher');

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw new RuntimeException('CLOSE_FAILED:Could not close session cleanly.', 500);
        } catch (RuntimeException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'session' => self::fetchSessionRow($pdo, $sessionId),
            'auto_marked_absent' => $autoAbsentCount,
        ];
    }

    public static function cancelSession(int $sessionId, string $reason, int $teacherId): array
    {
        $cleanReason = trim($reason);
        if (strlen($cleanReason) < 3) {
            throw new RuntimeException('REASON_REQUIRED:Please provide a short reason (at least 3 characters) to cancel a session.', 422);
        }

        $pdo = Connection::get();
        $pdo->beginTransaction();

        try {
            $lockStmt = $pdo->prepare('SELECT id, status FROM attendance_sessions WHERE id = ? FOR UPDATE');
            $lockStmt->execute([$sessionId]);
            $session = $lockStmt->fetch(PDO::FETCH_ASSOC);

            if ($session === false) {
                throw new RuntimeException('NOT_FOUND:Session not found.', 404);
            }
            if ($session['status'] !== 'draft' && $session['status'] !== 'active') {
                throw new RuntimeException('INVALID_TRANSITION:Only draft or active sessions can be cancelled.', 409);
            }

            $oldStatus = (string) $session['status'];

            $pdo->prepare(
                "UPDATE attendance_sessions SET status = 'cancelled', end_time = NOW() WHERE id = ?"
            )->execute([$sessionId]);

            $pdo->prepare(
                'UPDATE session_qr_tokens
                 SET totp_secret_hex = NULL,
                     current_token_hash = NULL,
                     current_manual_code_hash = NULL,
                     current_expires_at = NULL,
                     previous_token_hash = NULL,
                     previous_manual_code_hash = NULL,
                     previous_expires_at = NULL
                 WHERE session_id = ?'
            )->execute([$sessionId]);

            $pdo->prepare(
                'UPDATE attendance_otp_challenges SET expires_at = NOW() WHERE session_id = ? AND consumed_at IS NULL'
            )->execute([$sessionId]);

            AuditLogger::log($pdo, $teacherId, 'admin', 'SESSION_CANCELLED', 'attendance_sessions', $sessionId, ['status' => $oldStatus], [
                'status' => 'cancelled',
            ], $cleanReason);

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw new RuntimeException('CANCEL_FAILED:Could not cancel session.', 500);
        } catch (RuntimeException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'session' => self::fetchSessionRow($pdo, $sessionId),
        ];
    }

    private static function issueNewToken(
        PDO $pdo,
        int $sessionId,
        int $ttlSeconds,
        int $graceSeconds,
        bool $shiftPrevious
    ): array {
        $rawToken = bin2hex(random_bytes(16));
        $manualCode = self::generateManualCode(6);
        $tokenHash = hash('sha256', $rawToken);
        $codeHash = hash('sha256', $manualCode);

        if ($shiftPrevious) {
            // Keep existing totp_secret_hex if present; initialize if somehow missing
            $stmt = $pdo->prepare(
                'UPDATE session_qr_tokens
                 SET totp_secret_hex = COALESCE(totp_secret_hex, ?),
                     previous_token_hash = current_token_hash,
                     previous_manual_code_hash = current_manual_code_hash,
                     previous_expires_at = IF(current_token_hash IS NOT NULL, DATE_ADD(NOW(), INTERVAL ? SECOND), NULL),
                     current_token_hash = ?,
                     current_manual_code_hash = ?,
                     current_expires_at = DATE_ADD(NOW(), INTERVAL ? SECOND),
                     rotation_count = rotation_count + 1
                 WHERE session_id = ?'
            );
            $stmt->execute([
                Totp::generateSecretHex(20),
                $graceSeconds,
                $tokenHash,
                $codeHash,
                $ttlSeconds,
                $sessionId,
            ]);
        } else {
            $totpSecretHex = Totp::generateSecretHex(20);
            $stmt = $pdo->prepare(
                'INSERT INTO session_qr_tokens (
                    session_id, totp_secret_hex, current_token_hash, current_manual_code_hash, current_expires_at,
                    previous_token_hash, previous_manual_code_hash, previous_expires_at, rotation_count
                 ) VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? SECOND), NULL, NULL, NULL, 1)
                 ON DUPLICATE KEY UPDATE
                    totp_secret_hex = VALUES(totp_secret_hex),
                    current_token_hash = VALUES(current_token_hash),
                    current_manual_code_hash = VALUES(current_manual_code_hash),
                    current_expires_at = VALUES(current_expires_at),
                    previous_token_hash = NULL,
                    previous_manual_code_hash = NULL,
                    previous_expires_at = NULL,
                    rotation_count = rotation_count + 1'
            );
            $stmt->execute([$sessionId, $totpSecretHex, $tokenHash, $codeHash, $ttlSeconds]);
        }

        $metaStmt = $pdo->prepare(
            'SELECT current_expires_at, rotation_count, TIMESTAMPDIFF(SECOND, NOW(), current_expires_at) AS ttl_remaining
             FROM session_qr_tokens WHERE session_id = ?'
        );
        $metaStmt->execute([$sessionId]);
        $meta = $metaStmt->fetch(PDO::FETCH_ASSOC);

        return [
            'session_id' => $sessionId,
            'token' => $rawToken,
            'manual_code' => $manualCode,
            'qr_payload' => json_encode(['v' => 1, 'sid' => $sessionId, 'tok' => $rawToken], JSON_UNESCAPED_SLASHES),
            'expires_at' => (string) ($meta['current_expires_at'] ?? ''),
            'ttl_seconds' => (int) ($meta['ttl_remaining'] ?? $ttlSeconds),
            'rotation_count' => (int) ($meta['rotation_count'] ?? 1),
            'totp' => self::getLiveTotpPayload($pdo, $sessionId),
        ];
    }

    public static function fetchSessionRow(PDO $pdo, int $sessionId): ?array
    {
        $stmt = $pdo->prepare(
            "SELECT
                s.id, s.class_id, s.subject_id, s.teacher_id, s.session_date, s.topic,
                s.start_time, s.end_time, s.status, s.qr_mode, s.qr_ttl_seconds, s.created_at,
                c.name AS class_name, sub.subject_name, sub.subject_code, u.full_name AS teacher_name,
                (SELECT COUNT(*) FROM students st WHERE st.class_id = s.class_id AND st.status = 'active') AS active_enrolled_count,
                (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.attendance_status IN ('present', 'late')) AS present_count,
                (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.attendance_status = 'absent') AS absent_count
             FROM attendance_sessions s
             INNER JOIN classes c ON c.id = s.class_id
             INNER JOIN subjects sub ON sub.id = s.subject_id
             INNER JOIN users u ON u.id = s.teacher_id
             WHERE s.id = ?
             LIMIT 1"
        );
        $stmt->execute([$sessionId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row === false) {
            return null;
        }
        $row['id'] = (int) $row['id'];
        $row['class_id'] = (int) $row['class_id'];
        $row['subject_id'] = (int) $row['subject_id'];
        $row['qr_ttl_seconds'] = (int) $row['qr_ttl_seconds'];
        $row['active_enrolled_count'] = (int) $row['active_enrolled_count'];
        $row['present_count'] = (int) $row['present_count'];
        $row['absent_count'] = (int) $row['absent_count'];
        return $row;
    }

    public static function getSystemSettings(PDO $pdo): array
    {
        $row = $pdo->query(
            'SELECT college_name, attendance_threshold_pct, default_qr_rotation_seconds, qr_grace_seconds, require_totp_on_punch, count_late_as_present, excused_policy
             FROM system_settings WHERE id = 1 LIMIT 1'
        )->fetch(PDO::FETCH_ASSOC);

        if ($row === false) {
            return [
                'college_name' => 'CampusAttend Institute of Technology',
                'attendance_threshold_pct' => 75.0,
                'default_qr_rotation_seconds' => 20,
                'qr_grace_seconds' => 10,
                'require_totp_on_punch' => 1,
                'count_late_as_present' => 1,
                'excused_policy' => 'exclude',
            ];
        }

        $row['attendance_threshold_pct'] = (float) $row['attendance_threshold_pct'];
        $row['default_qr_rotation_seconds'] = (int) $row['default_qr_rotation_seconds'];
        $row['qr_grace_seconds'] = (int) $row['qr_grace_seconds'];
        $row['require_totp_on_punch'] = (int) ($row['require_totp_on_punch'] ?? 1);
        $row['count_late_as_present'] = (int) $row['count_late_as_present'];
        return $row;
    }

    private static function generateManualCode(int $length = 6): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $max = strlen($alphabet) - 1;
        $code = '';
        for ($i = 0; $i < $length; $i++) {
            $code .= $alphabet[random_int(0, $max)];
        }
        return $code;
    }
}
