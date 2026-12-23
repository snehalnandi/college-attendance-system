<?php

declare(strict_types=1);

namespace CampusAttend\Services;

use CampusAttend\Database\Connection;
use PDO;
use PDOException;
use RuntimeException;

/**
 * Handles Module 5 capabilities:
 * 1. Live classroom roster monitoring + live 30s Google-Authenticator TOTP feed
 * 2. Teacher-assisted manual fallback marking during active sessions
 * 3. Real MySQL attendance matrix (for the Admin Attendance grid)
 * 4. Manual post-session / live corrections with mandatory audit logging
 * 5. Immutable audit log browser
 */
final class MonitorAndCorrectionService
{
    public static function getLiveSessionMonitor(int $sessionId): array
    {
        $pdo = Connection::get();
        $session = SessionService::fetchSessionRow($pdo, $sessionId);
        if ($session === null) {
            throw new RuntimeException('NOT_FOUND:Attendance session not found.', 404);
        }

        $totp = $session['status'] === 'active'
            ? SessionService::getLiveTotpPayload($pdo, $sessionId)
            : null;

        $rosterStmt = $pdo->prepare(
            "SELECT
                st.id AS student_id,
                st.roll_number,
                u.full_name,
                u.email,
                ar.id AS record_id,
                ar.attendance_status,
                ar.punch_time,
                ar.punch_method,
                ar.remarks
             FROM students st
             INNER JOIN users u ON u.id = st.user_id
             LEFT JOIN attendance_records ar
               ON ar.student_id = st.id AND ar.session_id = ?
             WHERE st.class_id = ? AND st.status = 'active'
             ORDER BY st.roll_number ASC"
        );
        $rosterStmt->execute([$sessionId, (int) $session['class_id']]);
        $roster = $rosterStmt->fetchAll(PDO::FETCH_ASSOC);

        $marked = [];
        $pending = [];

        foreach ($roster as $row) {
            $item = [
                'student_id' => (int) $row['student_id'],
                'roll_number' => (string) $row['roll_number'],
                'full_name' => (string) $row['full_name'],
                'email' => (string) $row['email'],
                'record_id' => $row['record_id'] !== null ? (int) $row['record_id'] : null,
                'attendance_status' => $row['attendance_status'],
                'punch_time' => $row['punch_time'],
                'punch_method' => $row['punch_method'],
                'remarks' => $row['remarks'],
            ];
            if ($item['attendance_status'] !== null) {
                $marked[] = $item;
            } else {
                $pending[] = $item;
            }
        }

        return [
            'session' => $session,
            'totp' => $totp,
            'marked' => $marked,
            'pending' => $pending,
        ];
    }

    public static function markManualFallback(
        int $sessionId,
        int $studentId,
        string $reason,
        int $adminId
    ): array {
        $cleanReason = trim($reason);
        if (strlen($cleanReason) < 3) {
            $cleanReason = 'Teacher-assisted classroom fallback (phone/network issue)';
        }

        $pdo = Connection::get();
        $pdo->beginTransaction();
        try {
            $sessStmt = $pdo->prepare('SELECT id, class_id, status FROM attendance_sessions WHERE id = ? FOR UPDATE');
            $sessStmt->execute([$sessionId]);
            $session = $sessStmt->fetch(PDO::FETCH_ASSOC);
            if ($session === false) {
                throw new RuntimeException('NOT_FOUND:Session not found.', 404);
            }
            if ($session['status'] !== 'active') {
                throw new RuntimeException('SESSION_NOT_ACTIVE:Manual fallback is only for active sessions; use Correction for closed sessions.', 409);
            }

            $stuStmt = $pdo->prepare('SELECT id, class_id, status FROM students WHERE id = ? FOR UPDATE');
            $stuStmt->execute([$studentId]);
            $student = $stuStmt->fetch(PDO::FETCH_ASSOC);
            if ($student === false || (int) $student['class_id'] !== (int) $session['class_id']) {
                throw new RuntimeException('INVALID_STUDENT:Student does not belong to this session class.', 422);
            }
            if ($student['status'] !== 'active') {
                throw new RuntimeException('INACTIVE_STUDENT:Cannot mark an inactive student present.', 403);
            }

            $dupStmt = $pdo->prepare('SELECT id FROM attendance_records WHERE session_id = ? AND student_id = ? LIMIT 1');
            $dupStmt->execute([$sessionId, $studentId]);
            if ($dupStmt->fetchColumn() !== false) {
                throw new RuntimeException('ALREADY_RECORDED:This student already has an attendance entry for this session.', 409);
            }

            $ins = $pdo->prepare(
                "INSERT INTO attendance_records (session_id, student_id, attendance_status, punch_time, punch_method, marked_by, remarks)
                 VALUES (?, ?, 'present', NOW(), 'manual_teacher', ?, ?)"
            );
            $ins->execute([$sessionId, $studentId, $adminId, $cleanReason]);
            $recordId = (int) $pdo->lastInsertId();

            AuditLogger::log($pdo, $adminId, 'admin', 'MANUAL_FALLBACK_MARK', 'attendance_records', $recordId, null, [
                'session_id' => $sessionId,
                'student_id' => $studentId,
                'attendance_status' => 'present',
                'punch_method' => 'manual_teacher',
            ], $cleanReason);

            $pdo->commit();
            return ['record_id' => $recordId];
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw new RuntimeException('MANUAL_FALLBACK_FAILED:Could not record manual attendance.', 500);
        } catch (RuntimeException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    /**
     * Powers the reference-themed /admin Attendance Matrix from real MySQL data.
     */
    public static function getAttendanceMatrix(array $filters): array
    {
        $pdo = Connection::get();

        $classes = $pdo->query(
            'SELECT id, name, academic_year FROM classes WHERE is_active = 1 ORDER BY semester ASC, name ASC'
        )->fetchAll(PDO::FETCH_ASSOC);

        $classId = isset($filters['class_id']) && is_numeric($filters['class_id']) && (int) $filters['class_id'] > 0
            ? (int) $filters['class_id']
            : (int) ($classes[0]['id'] ?? 0);

        $subjectId = isset($filters['subject_id']) && is_numeric($filters['subject_id'])
            ? (int) $filters['subject_id']
            : 0;
        $search = trim((string) ($filters['search'] ?? ''));

        $subjects = [];
        if ($classId > 0) {
            $subStmt = $pdo->prepare('SELECT id, subject_name, subject_code FROM subjects WHERE class_id = ? AND is_active = 1 ORDER BY subject_code ASC');
            $subStmt->execute([$classId]);
            $subjects = $subStmt->fetchAll(PDO::FETCH_ASSOC);
        }

        if ($classId <= 0) {
            return [
                'classes' => $classes,
                'subjects' => [],
                'sessions' => [],
                'students' => [],
                'summary' => ['present_pct' => 0, 'late_pct' => 0, 'absent_pct' => 0, 'cancelled_count' => 0],
            ];
        }

        // Latest up to 7 sessions (excluding draft) matching filters
        $sessWhere = ["s.class_id = ?", "s.status IN ('active', 'closed', 'cancelled')"];
        $sessParams = [$classId];
        if ($subjectId > 0) {
            $sessWhere[] = 's.subject_id = ?';
            $sessParams[] = $subjectId;
        }

        $sessSql = "SELECT
                        s.id, s.session_date, s.status, s.topic,
                        sub.subject_code, sub.subject_name
                    FROM attendance_sessions s
                    INNER JOIN subjects sub ON sub.id = s.subject_id
                    WHERE " . implode(' AND ', $sessWhere) . "
                    ORDER BY s.session_date DESC, s.id DESC
                    LIMIT 7";
        $sessStmt = $pdo->prepare($sessSql);
        $sessStmt->execute($sessParams);
        $sessions = array_reverse($sessStmt->fetchAll(PDO::FETCH_ASSOC));

        foreach ($sessions as &$s) {
            $s['id'] = (int) $s['id'];
        }

        // Students in class matching search
        $stuWhere = ['st.class_id = ?'];
        $stuParams = [$classId];
        if ($search !== '') {
            $like = '%' . $search . '%';
            $stuWhere[] = '(u.full_name LIKE ? OR st.roll_number LIKE ? OR st.registration_number LIKE ?)';
            array_push($stuParams, $like, $like, $like);
        }

        $stuSql = "SELECT st.id, st.roll_number, st.status AS enrollment_status, u.full_name
                   FROM students st
                   INNER JOIN users u ON u.id = st.user_id
                   WHERE " . implode(' AND ', $stuWhere) . "
                   ORDER BY st.roll_number ASC";
        $stuStmt = $pdo->prepare($stuSql);
        $stuStmt->execute($stuParams);
        $students = $stuStmt->fetchAll(PDO::FETCH_ASSOC);

        $sessionIds = array_column($sessions, 'id');
        $recordsMap = [];

        $presentTotal = 0;
        $lateTotal = 0;
        $absentTotal = 0;
        $excusedTotal = 0;

        if ($sessionIds !== []) {
            $placeholders = implode(',', array_fill(0, count($sessionIds), '?'));
            $recStmt = $pdo->prepare(
                "SELECT session_id, student_id, attendance_status, punch_time, punch_method, remarks
                 FROM attendance_records
                 WHERE session_id IN ($placeholders)"
            );
            $recStmt->execute($sessionIds);
            foreach ($recStmt->fetchAll(PDO::FETCH_ASSOC) as $rec) {
                $sid = (int) $rec['session_id'];
                $stid = (int) $rec['student_id'];
                $recordsMap[$stid][$sid] = $rec;

                match ($rec['attendance_status']) {
                    'present' => $presentTotal++,
                    'late' => $lateTotal++,
                    'absent' => $absentTotal++,
                    'excused' => $excusedTotal++,
                    default => null,
                };
            }
        }

        $cancelledCount = count(array_filter($sessions, static fn($s) => $s['status'] === 'cancelled'));
        $gradedTotal = $presentTotal + $lateTotal + $absentTotal + $excusedTotal;

        $rows = [];
        foreach ($students as $stu) {
            $stid = (int) $stu['id'];
            $cells = [];
            foreach ($sessions as $sess) {
                $sid = $sess['id'];
                if ($sess['status'] === 'cancelled') {
                    $cells[(string) $sid] = [
                        'status' => 'cancelled',
                        'remarks' => $sess['topic'] ?? 'Cancelled / Holiday',
                        'punch_method' => null,
                    ];
                } elseif (isset($recordsMap[$stid][$sid])) {
                    $r = $recordsMap[$stid][$sid];
                    $cells[(string) $sid] = [
                        'status' => $r['attendance_status'],
                        'remarks' => $r['remarks'],
                        'punch_time' => $r['punch_time'],
                        'punch_method' => $r['punch_method'],
                    ];
                } else {
                    $cells[(string) $sid] = [
                        'status' => $sess['status'] === 'active' ? 'pending' : 'none',
                        'remarks' => null,
                        'punch_method' => null,
                    ];
                }
            }
            $rows[] = [
                'id' => $stid,
                'roll_number' => $stu['roll_number'],
                'full_name' => $stu['full_name'],
                'enrollment_status' => $stu['enrollment_status'],
                'cells' => $cells,
            ];
        }

        return [
            'classes' => $classes,
            'selected_class_id' => $classId,
            'subjects' => $subjects,
            'sessions' => $sessions,
            'students' => $rows,
            'summary' => [
                'present_pct' => $gradedTotal > 0 ? round(($presentTotal / $gradedTotal) * 100, 1) : 0,
                'late_pct' => $gradedTotal > 0 ? round(($lateTotal / $gradedTotal) * 100, 1) : 0,
                'absent_pct' => $gradedTotal > 0 ? round(($absentTotal / $gradedTotal) * 100, 1) : 0,
                'cancelled_count' => $cancelledCount,
                'total_records' => $gradedTotal,
            ],
        ];
    }

    public static function correctAttendanceRecord(
        int $sessionId,
        int $studentId,
        string $newStatus,
        string $reason,
        int $adminId
    ): array {
        $allowed = ['present', 'late', 'absent', 'excused'];
        if (!in_array($newStatus, $allowed, true)) {
            throw new RuntimeException('INVALID_STATUS:Status must be present, late, absent, or excused.', 422);
        }

        $cleanReason = trim($reason);
        if (strlen($cleanReason) < 5) {
            throw new RuntimeException('REASON_REQUIRED:Correction reason must be at least 5 characters for audit compliance.', 422);
        }

        $pdo = Connection::get();
        $pdo->beginTransaction();

        try {
            $sessStmt = $pdo->prepare('SELECT id, class_id, status FROM attendance_sessions WHERE id = ? FOR UPDATE');
            $sessStmt->execute([$sessionId]);
            $session = $sessStmt->fetch(PDO::FETCH_ASSOC);

            if ($session === false) {
                throw new RuntimeException('NOT_FOUND:Attendance session not found.', 404);
            }
            if ($session['status'] === 'cancelled' || $session['status'] === 'draft') {
                throw new RuntimeException("INVALID_SESSION_STATE:Cannot modify records of a '{$session['status']}' session.", 409);
            }

            $stuStmt = $pdo->prepare('SELECT id, class_id FROM students WHERE id = ? FOR UPDATE');
            $stuStmt->execute([$studentId]);
            $student = $stuStmt->fetch(PDO::FETCH_ASSOC);
            if ($student === false || (int) $student['class_id'] !== (int) $session['class_id']) {
                throw new RuntimeException('INVALID_STUDENT:Student does not belong to this class.', 422);
            }

            $existingStmt = $pdo->prepare(
                'SELECT id, attendance_status, punch_method, remarks FROM attendance_records WHERE session_id = ? AND student_id = ? FOR UPDATE'
            );
            $existingStmt->execute([$sessionId, $studentId]);
            $existing = $existingStmt->fetch(PDO::FETCH_ASSOC);

            $oldValue = null;
            if ($existing !== false) {
                $recordId = (int) $existing['id'];
                $oldValue = [
                    'session_id' => $sessionId,
                    'student_id' => $studentId,
                    'attendance_status' => $existing['attendance_status'],
                    'remarks' => $existing['remarks'],
                ];

                $upd = $pdo->prepare(
                    'UPDATE attendance_records
                     SET attendance_status = ?, marked_by = ?, remarks = ?,
                         punch_time = COALESCE(punch_time, NOW())
                     WHERE id = ?'
                );
                $upd->execute([$newStatus, $adminId, $cleanReason, $recordId]);
            } else {
                $ins = $pdo->prepare(
                    "INSERT INTO attendance_records (session_id, student_id, attendance_status, punch_time, punch_method, marked_by, remarks)
                     VALUES (?, ?, ?, NOW(), 'manual_teacher', ?, ?)"
                );
                $ins->execute([$sessionId, $studentId, $newStatus, $adminId, $cleanReason]);
                $recordId = (int) $pdo->lastInsertId();
            }

            AuditLogger::log($pdo, $adminId, 'admin', 'ATTENDANCE_CORRECTED', 'attendance_records', $recordId, $oldValue, [
                'session_id' => $sessionId,
                'student_id' => $studentId,
                'attendance_status' => $newStatus,
                'remarks' => $cleanReason,
            ], $cleanReason);

            $pdo->commit();

            return [
                'record_id' => $recordId,
                'session_id' => $sessionId,
                'student_id' => $studentId,
                'attendance_status' => $newStatus,
                'remarks' => $cleanReason,
            ];
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw new RuntimeException('CORRECTION_FAILED:Could not save attendance correction.', 500);
        } catch (RuntimeException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    public static function listAuditLogs(string $actionFilter = '', string $search = ''): array
    {
        $pdo = Connection::get();
        $where = [];
        $params = [];

        if (trim($actionFilter) !== '' && $actionFilter !== 'all') {
            $where[] = 'a.action = ?';
            $params[] = trim($actionFilter);
        }
        if (trim($search) !== '') {
            $like = '%' . trim($search) . '%';
            $where[] = '(a.action LIKE ? OR a.reason LIKE ? OR u.full_name LIKE ? OR a.entity_type LIKE ?)';
            array_push($params, $like, $like, $like, $like);
        }

        $whereSql = $where !== [] ? 'WHERE ' . implode(' AND ', $where) : '';

        $stmt = $pdo->prepare(
            "SELECT
                a.id, a.actor_id, a.actor_role, a.action, a.entity_type,
                a.target_id, a.old_value, a.new_value, a.reason, a.created_at,
                u.full_name AS actor_name, u.email AS actor_email
             FROM audit_logs a
             INNER JOIN users u ON u.id = a.actor_id
             $whereSql
             ORDER BY a.id DESC
             LIMIT 150"
        );
        $stmt->execute($params);
        $logs = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $actions = $pdo->query('SELECT DISTINCT action FROM audit_logs ORDER BY action ASC')
            ->fetchAll(PDO::FETCH_COLUMN);

        return [
            'logs' => $logs,
            'actions' => $actions,
        ];
    }
}
