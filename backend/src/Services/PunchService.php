<?php

declare(strict_types=1);

namespace CampusAttend\Services;

use CampusAttend\Database\Connection;
use CampusAttend\Models\PunchRecord;
use CampusAttend\Security\Totp;
use PDO;
use PDOException;
use RuntimeException;

/**
 * Handles student active-session discovery, QR/code punch verification,
 * and 30-second classroom TOTP challenge completion.
 */
final class PunchService
{
    public const CHALLENGE_TTL_SECONDS = 30;
    public const MAX_OTP_ATTEMPTS = 3;

    public static function getStudentActiveSessions(int $studentId, int $classId): array
    {
        $pdo = Connection::get();
        $stmt = $pdo->prepare(
            "SELECT
                s.id,
                s.session_date,
                s.topic,
                s.start_time,
                s.qr_mode,
                c.name AS class_name,
                sub.subject_name,
                sub.subject_code,
                u.full_name AS teacher_name,
                ar.attendance_status,
                ar.punch_time,
                ar.punch_method
             FROM attendance_sessions s
             INNER JOIN classes c ON c.id = s.class_id
             INNER JOIN subjects sub ON sub.id = s.subject_id
             INNER JOIN users u ON u.id = s.teacher_id
             LEFT JOIN attendance_records ar
               ON ar.session_id = s.id AND ar.student_id = ?
             WHERE s.class_id = ?
               AND s.status = 'active'
             ORDER BY s.start_time DESC, s.id DESC"
        );
        $stmt->execute([$studentId, $classId]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id'];
            $row['already_punched'] = $row['attendance_status'] !== null;
        }
        unset($row);

        return $rows;
    }

    public static function isTotpRequiredOnPunch(): bool
    {
        $settings = SessionService::getSystemSettings(Connection::get());
        return ((int) ($settings['require_totp_on_punch'] ?? 1)) === 1;
    }

    /**
     * Step 1: Verifies student eligibility, active session, QR/manual code hash & expiry.
     * Issues a 30-second stateful OTP challenge when require_totp_on_punch is enabled.
     *
     * @param array<string, mixed> $studentUser
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public static function punchWithSecret(array $studentUser, array $input): array
    {
        $studentInfo = self::requireActiveStudentInfo($studentUser);
        $studentId = (int) $studentInfo['id'];
        $studentClassId = (int) $studentInfo['class_id'];

        $parsed = self::parsePunchInput($input);
        $method = $parsed['method'];
        $sessionId = $parsed['session_id'];
        $presentedHash = hash('sha256', $parsed['secret']);

        $pdo = Connection::get();
        $pdo->beginTransaction();

        try {
            $stuRow = self::lockActiveStudentRow($pdo, $studentId);
            $session = self::lockActiveSession($pdo, $sessionId, (int) $stuRow['class_id'], $studentClassId);
            self::assertNoExistingPunch($pdo, $sessionId, $studentId);
            $tokRow = self::verifySessionQrToken($pdo, $sessionId, $method, $presentedHash);

            $settings = SessionService::getSystemSettings($pdo);
            $requireTotp = ((int) ($settings['require_totp_on_punch'] ?? 1)) === 1 && !empty($tokRow['totp_secret_hex']);

            if ($requireTotp) {
                $rawChallenge = self::issueOtpChallenge($pdo, $sessionId, $studentId, $method);
                $pdo->commit();

                return [
                    'step' => 'otp_required',
                    'challenge_token' => $rawChallenge,
                    'expires_in_seconds' => self::CHALLENGE_TTL_SECONDS,
                    'max_attempts' => self::MAX_OTP_ATTEMPTS,
                    'session_id' => $sessionId,
                    'subject_name' => (string) $session['subject_name'],
                    'subject_code' => (string) $session['subject_code'],
                    'punch_method' => $method,
                ];
            }

            $punchRecord = self::createPunchRecord($pdo, $sessionId, $studentId, $method, $session, false);
            $pdo->commit();

            return [
                'step' => 'recorded',
                'record' => $punchRecord->toArray(),
            ];
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if (str_contains($e->getMessage(), 'uq_session_student')) {
                throw new RuntimeException('ALREADY_PUNCHED:Attendance has already been recorded for this session.', 409);
            }
            throw new RuntimeException('PUNCH_FAILED:Unable to record attendance.', 500);
        } catch (RuntimeException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    /**
     * Step 2: Verifies the 6-digit RFC 6238 TOTP against the 30-second stateful challenge.
     * Commits failed attempt increments immediately so brute-force guesses lock cleanly at 3 strikes.
     *
     * @param array<string, mixed> $studentUser
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public static function verifyOtpChallenge(array $studentUser, array $input): array
    {
        $studentInfo = self::requireActiveStudentInfo($studentUser);
        $studentId = (int) $studentInfo['id'];

        $challengeToken = trim((string) ($input['challenge_token'] ?? ''));
        $submittedOtp = preg_replace('/\s+/', '', (string) ($input['otp'] ?? '')) ?? '';

        if ($challengeToken === '' || !preg_match('/^\d{6}$/', $submittedOtp)) {
            throw new RuntimeException('VALIDATION_ERROR:Please enter the 6-digit classroom authenticator OTP.', 422);
        }

        $challengeHash = hash('sha256', $challengeToken);
        $pdo = Connection::get();

        $pdo->beginTransaction();
        try {
            $chStmt = $pdo->prepare(
                'SELECT
                    c.id,
                    c.session_id,
                    c.student_id,
                    c.punch_method,
                    c.attempts,
                    c.max_attempts,
                    c.consumed_at,
                    (c.expires_at >= NOW()) AS not_expired
                 FROM attendance_otp_challenges c
                 WHERE c.challenge_token_hash = ? AND c.student_id = ?
                 FOR UPDATE'
            );
            $chStmt->execute([$challengeHash, $studentId]);
            $challenge = $chStmt->fetch(PDO::FETCH_ASSOC);

            if ($challenge === false) {
                throw new RuntimeException('CHALLENGE_NOT_FOUND:Punch challenge not found. Please scan the QR again.', 404);
            }
            if ($challenge['consumed_at'] !== null) {
                throw new RuntimeException('CHALLENGE_CONSUMED:This OTP challenge was already used.', 409);
            }
            if ((int) $challenge['attempts'] >= (int) $challenge['max_attempts']) {
                throw new RuntimeException('OTP_ATTEMPTS_EXCEEDED:Too many incorrect OTP guesses. Please re-scan the QR code.', 429);
            }
            if ((int) $challenge['not_expired'] !== 1) {
                throw new RuntimeException('OTP_CHALLENGE_EXPIRED:30-second OTP window expired. Your punch failed—please re-scan the QR.', 410);
            }

            $sessionId = (int) $challenge['session_id'];

            $sessStmt = $pdo->prepare(
                "SELECT s.id, s.status, sub.subject_name, sub.subject_code, t.totp_secret_hex, UNIX_TIMESTAMP() AS db_unix
                 FROM attendance_sessions s
                 INNER JOIN subjects sub ON sub.id = s.subject_id
                 INNER JOIN session_qr_tokens t ON t.session_id = s.id
                 WHERE s.id = ?
                 FOR UPDATE"
            );
            $sessStmt->execute([$sessionId]);
            $session = $sessStmt->fetch(PDO::FETCH_ASSOC);

            if ($session === false || $session['status'] !== 'active' || empty($session['totp_secret_hex'])) {
                throw new RuntimeException('SESSION_NOT_ACTIVE:Attendance session is no longer active.', 409);
            }

            $isValidOtp = Totp::verifyCode(
                (string) $session['totp_secret_hex'],
                $submittedOtp,
                (int) $session['db_unix'],
                Totp::DEFAULT_STEP,
                3
            );

            if (!$isValidOtp) {
                $nextAttempts = (int) $challenge['attempts'] + 1;
                $maxAttempts = (int) $challenge['max_attempts'];
                $pdo->prepare('UPDATE attendance_otp_challenges SET attempts = ? WHERE id = ?')
                    ->execute([$nextAttempts, (int) $challenge['id']]);
                // Commit failed attempt counter before rejecting so 3-attempt lock persists.
                $pdo->commit();

                $remaining = max(0, $maxAttempts - $nextAttempts);
                if ($remaining === 0) {
                    throw new RuntimeException('OTP_ATTEMPTS_EXCEEDED:3 incorrect OTP attempts. Challenge locked—please re-scan QR.', 429);
                }
                throw new RuntimeException(
                    "INVALID_OTP:Incorrect 6-digit OTP ($remaining attempt(s) left before lock).",
                    401
                );
            }

            $pdo->prepare('UPDATE attendance_otp_challenges SET consumed_at = NOW() WHERE id = ?')
                ->execute([(int) $challenge['id']]);

            $punchRecord = self::createPunchRecord(
                $pdo,
                $sessionId,
                $studentId,
                (string) $challenge['punch_method'],
                $session,
                true
            );

            $pdo->commit();
            return $punchRecord->toArray();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if (str_contains($e->getMessage(), 'uq_session_student')) {
                throw new RuntimeException('ALREADY_PUNCHED:Attendance already recorded for this session.', 409);
            }
            throw new RuntimeException('OTP_VERIFY_FAILED:Unable to complete OTP verification.', 500);
        } catch (RuntimeException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    /**
     * @param array<string, mixed> $studentUser
     * @return array<string, mixed>
     */
    private static function requireActiveStudentInfo(array $studentUser): array
    {
        $studentInfo = $studentUser['student'] ?? null;
        if (!is_array($studentInfo) || $studentInfo['status'] !== 'active') {
            throw new RuntimeException('INACTIVE_STUDENT:Your student account is not active.', 403);
        }
        return $studentInfo;
    }

    /**
     * @param array<string, mixed> $input
     * @return array{method: string, session_id: int, secret: string}
     */
    private static function parsePunchInput(array $input): array
    {
        $method = ($input['method'] ?? 'qr_scan') === 'manual_code' ? 'manual_code' : 'qr_scan';
        $sessionId = isset($input['session_id']) && is_numeric($input['session_id']) ? (int) $input['session_id'] : 0;
        $secret = trim((string) ($input['secret'] ?? ''));

        if ($method === 'qr_scan' && isset($input['qr_payload']) && is_string($input['qr_payload'])) {
            $decoded = json_decode(trim($input['qr_payload']), true);
            if (is_array($decoded) && isset($decoded['type'])) {
                throw new RuntimeException(
                    'WRONG_QR_TYPE:This is a College Gate / ID QR code, not a Class Attendance QR. Open "College Entry / Exit" in the Student Portal.',
                    400
                );
            }
            if (!is_array($decoded) || !isset($decoded['sid'], $decoded['tok'])) {
                throw new RuntimeException('MALFORMED_QR:Scanned QR code is not a valid CampusAttend session code.', 400);
            }
            $sessionId = (int) $decoded['sid'];
            $secret = trim((string) $decoded['tok']);
        }

        if ($method === 'manual_code') {
            $secret = strtoupper(preg_replace('/\s+/', '', $secret) ?? '');
        }

        if ($sessionId <= 0 || $secret === '') {
            throw new RuntimeException('VALIDATION_ERROR:Session ID and QR/fallback secret are required.', 422);
        }

        return [
            'method' => $method,
            'session_id' => $sessionId,
            'secret' => $secret,
        ];
    }

    private static function lockActiveStudentRow(PDO $pdo, int $studentId): array
    {
        $stuStmt = $pdo->prepare('SELECT status, class_id FROM students WHERE id = ? FOR UPDATE');
        $stuStmt->execute([$studentId]);
        $stuRow = $stuStmt->fetch(PDO::FETCH_ASSOC);

        if ($stuRow === false || $stuRow['status'] !== 'active') {
            throw new RuntimeException('INACTIVE_STUDENT:Your student enrollment is inactive.', 403);
        }

        return $stuRow;
    }

    private static function lockActiveSession(PDO $pdo, int $sessionId, int $dbClassId, int $expectedClassId): array
    {
        $sessStmt = $pdo->prepare(
            "SELECT s.id, s.class_id, s.status, sub.subject_name, sub.subject_code
             FROM attendance_sessions s
             INNER JOIN subjects sub ON sub.id = s.subject_id
             WHERE s.id = ?
             FOR UPDATE"
        );
        $sessStmt->execute([$sessionId]);
        $session = $sessStmt->fetch(PDO::FETCH_ASSOC);

        if ($session === false) {
            throw new RuntimeException('SESSION_NOT_FOUND:Attendance session was not found.', 404);
        }

        if ((int) $session['class_id'] !== $dbClassId || (int) $session['class_id'] !== $expectedClassId) {
            throw new RuntimeException('WRONG_CLASS:You are not enrolled in the class for this attendance session.', 403);
        }

        if ($session['status'] !== 'active') {
            throw new RuntimeException(
                "SESSION_NOT_ACTIVE:This session is currently '{$session['status']}' and no longer accepts punches.",
                409
            );
        }

        return $session;
    }

    private static function assertNoExistingPunch(PDO $pdo, int $sessionId, int $studentId): void
    {
        $dupStmt = $pdo->prepare(
            'SELECT attendance_status, punch_time FROM attendance_records WHERE session_id = ? AND student_id = ? LIMIT 1'
        );
        $dupStmt->execute([$sessionId, $studentId]);
        $existing = $dupStmt->fetch(PDO::FETCH_ASSOC);
        if ($existing !== false) {
            throw new RuntimeException(
                "ALREADY_PUNCHED:Attendance already recorded ({$existing['attendance_status']}) at {$existing['punch_time']}.",
                409
            );
        }
    }

    private static function verifySessionQrToken(PDO $pdo, int $sessionId, string $method, string $presentedHash): array
    {
        $tokStmt = $pdo->prepare(
            'SELECT
                totp_secret_hex,
                current_token_hash,
                current_manual_code_hash,
                (current_expires_at IS NOT NULL AND current_expires_at >= NOW()) AS current_unexpired,
                previous_token_hash,
                previous_manual_code_hash,
                (previous_expires_at IS NOT NULL AND previous_expires_at >= NOW()) AS previous_unexpired
             FROM session_qr_tokens
             WHERE session_id = ?
             LIMIT 1'
        );
        $tokStmt->execute([$sessionId]);
        $tokRow = $tokStmt->fetch(PDO::FETCH_ASSOC);

        if ($tokRow === false) {
            throw new RuntimeException('EXPIRED_QR:No active QR token exists for this session.', 410);
        }

        $currExpected = $method === 'manual_code'
            ? (string) ($tokRow['current_manual_code_hash'] ?? '')
            : (string) ($tokRow['current_token_hash'] ?? '');
        $prevExpected = $method === 'manual_code'
            ? (string) ($tokRow['previous_manual_code_hash'] ?? '')
            : (string) ($tokRow['previous_token_hash'] ?? '');

        $matchesCurrent = $currExpected !== '' && hash_equals($currExpected, $presentedHash);
        $matchesPrev = $prevExpected !== '' && hash_equals($prevExpected, $presentedHash);

        $currentUnexpired = (int) $tokRow['current_unexpired'] === 1;
        $prevUnexpired = (int) $tokRow['previous_unexpired'] === 1;

        if ($matchesCurrent) {
            if (!$currentUnexpired) {
                throw new RuntimeException('EXPIRED_QR:This QR code expired. Scan the current code on the classroom screen.', 410);
            }
        } elseif ($matchesPrev) {
            if (!$prevUnexpired) {
                throw new RuntimeException('EXPIRED_QR:This rotated QR code expired past the grace window. Please scan the latest QR.', 410);
            }
        } else {
            throw new RuntimeException('INVALID_QR:Invalid QR code or classroom code. Please try again.', 401);
        }

        return $tokRow;
    }

    private static function issueOtpChallenge(PDO $pdo, int $sessionId, int $studentId, string $method): string
    {
        // Invalidate prior open challenges for this student+session before issuing a fresh 30s challenge.
        $pdo->prepare(
            'UPDATE attendance_otp_challenges SET expires_at = NOW() WHERE session_id = ? AND student_id = ? AND consumed_at IS NULL'
        )->execute([$sessionId, $studentId]);

        $rawChallenge = bin2hex(random_bytes(24));
        $challengeHash = hash('sha256', $rawChallenge);

        $chIns = $pdo->prepare(
            'INSERT INTO attendance_otp_challenges
                (session_id, student_id, challenge_token_hash, punch_method, attempts, max_attempts, expires_at)
             VALUES (?, ?, ?, ?, 0, ?, DATE_ADD(NOW(), INTERVAL ? SECOND))'
        );
        $chIns->execute([
            $sessionId,
            $studentId,
            $challengeHash,
            $method,
            self::MAX_OTP_ATTEMPTS,
            self::CHALLENGE_TTL_SECONDS,
        ]);

        return $rawChallenge;
    }

    private static function createPunchRecord(
        PDO $pdo,
        int $sessionId,
        int $studentId,
        string $method,
        array $session,
        bool $totpVerified = false
    ): PunchRecord {
        $ins = $pdo->prepare(
            "INSERT INTO attendance_records (session_id, student_id, attendance_status, punch_time, punch_method, marked_by, remarks)
             VALUES (?, ?, 'present', NOW(), ?, NULL, NULL)"
        );
        $ins->execute([$sessionId, $studentId, $method]);
        $recordId = (int) $pdo->lastInsertId();

        $recStmt = $pdo->prepare(
            'SELECT id, session_id, attendance_status, punch_time, punch_method
             FROM attendance_records WHERE id = ? LIMIT 1'
        );
        $recStmt->execute([$recordId]);
        $record = $recStmt->fetch(PDO::FETCH_ASSOC);

        return new PunchRecord(
            (int) ($record['id'] ?? $recordId),
            $sessionId,
            $studentId,
            (string) $session['subject_name'],
            (string) $session['subject_code'],
            (string) ($record['attendance_status'] ?? 'present'),
            (string) ($record['punch_time'] ?? ''),
            (string) ($record['punch_method'] ?? $method),
            $totpVerified
        );
    }
}
