<?php

declare(strict_types=1);

namespace CampusAttend\Services;

use CampusAttend\Database\Connection;
use PDO;

/**
 * Centralized SQL calculation engine for Dashboards, Student History,
 * Daily/Monthly/Subject/Student Reports, and Excel-safe UTF-8 CSV Exports.
 *
 * All percentages obey system_settings:
 * - Only `closed` sessions count in finalized numerator & denominator
 * - `cancelled` sessions are excluded completely
 * - `late` counts toward numerator iff count_late_as_present = 1
 * - `excused` obeys excused_policy ('exclude' | 'count_present' | 'count_absent')
 */
final class ReportService
{
    /**
     * Returns parameterized SQL aggregation fragments + bound named/positional helpers.
     *
     * @return array{attendedExpr: string, eligibleExpr: string, settings: array}
     */
    private static function getCalcConfig(PDO $pdo): array
    {
        $settings = SessionService::getSystemSettings($pdo);
        $lateAsPresent = ((int) $settings['count_late_as_present']) === 1 ? 1 : 0;
        $excusedPolicy = (string) $settings['excused_policy'];

        $attendedParts = ["ar.attendance_status = 'present'"];
        if ($lateAsPresent === 1) {
            $attendedParts[] = "ar.attendance_status = 'late'";
        }
        if ($excusedPolicy === 'count_present') {
            $attendedParts[] = "ar.attendance_status = 'excused'";
        }

        $eligibleParts = ["ar.attendance_status IN ('present', 'late', 'absent')"];
        if ($excusedPolicy === 'count_present' || $excusedPolicy === 'count_absent') {
            $eligibleParts[] = "ar.attendance_status = 'excused'";
        }

        $attendedExpr = "SUM(CASE WHEN s.status = 'closed' AND (" . implode(' OR ', $attendedParts) . ") THEN 1 ELSE 0 END)";
        $eligibleExpr = "SUM(CASE WHEN s.status = 'closed' AND (" . implode(' OR ', $eligibleParts) . ") THEN 1 ELSE 0 END)";

        return [
            'attendedExpr' => $attendedExpr,
            'eligibleExpr' => $eligibleExpr,
            'settings' => $settings,
        ];
    }

    public static function getAdminDashboard(): array
    {
        $pdo = Connection::get();
        $cfg = self::getCalcConfig($pdo);
        $attendedExpr = $cfg['attendedExpr'];
        $eligibleExpr = $cfg['eligibleExpr'];
        $settings = $cfg['settings'];
        $threshold = (float) $settings['attendance_threshold_pct'];

        $studentCounts = $pdo->query(
            "SELECT
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_count,
                SUM(CASE WHEN status = 'inactive' THEN 1 ELSE 0 END) AS inactive_count
             FROM students"
        )->fetch(PDO::FETCH_ASSOC);

        $today = date('Y-m-d');
        $todayStats = $pdo->prepare(
            "SELECT
                COUNT(DISTINCT s.id) AS today_sessions,
                SUM(CASE WHEN ar.attendance_status IN ('present', 'late') THEN 1 ELSE 0 END) AS today_present,
                SUM(CASE WHEN ar.attendance_status = 'absent' THEN 1 ELSE 0 END) AS today_absent
             FROM attendance_sessions s
             LEFT JOIN attendance_records ar ON ar.session_id = s.id
             WHERE s.session_date = ? AND s.status IN ('active', 'closed')"
        );
        $todayStats->execute([$today]);
        $todayRow = $todayStats->fetch(PDO::FETCH_ASSOC);

        $overallStmt = $pdo->query(
            "SELECT
                COALESCE($attendedExpr, 0) AS total_attended,
                COALESCE($eligibleExpr, 0) AS total_eligible
             FROM attendance_records ar
             INNER JOIN attendance_sessions s ON s.id = ar.session_id"
        )->fetch(PDO::FETCH_ASSOC);

        $totalAttended = (int) ($overallStmt['total_attended'] ?? 0);
        $totalEligible = (int) ($overallStmt['total_eligible'] ?? 0);
        $overallPct = $totalEligible > 0 ? round(($totalAttended / $totalEligible) * 100, 1) : 0.0;

        $activeSessions = $pdo->query(
            "SELECT
                s.id, s.session_date, s.start_time, c.name AS class_name,
                sub.subject_code, sub.subject_name,
                (SELECT COUNT(*) FROM students st WHERE st.class_id = s.class_id AND st.status = 'active') AS enrolled_count,
                (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.attendance_status IN ('present', 'late')) AS present_count
             FROM attendance_sessions s
             INNER JOIN classes c ON c.id = s.class_id
             INNER JOIN subjects sub ON sub.id = s.subject_id
             WHERE s.status = 'active'
             ORDER BY s.start_time DESC"
        )->fetchAll(PDO::FETCH_ASSOC);

        // Trend across up to 14 latest closed sessions
        $trendStmt = $pdo->query(
            "SELECT
                s.id,
                s.session_date,
                sub.subject_code,
                COALESCE($attendedExpr, 0) AS attended_count,
                COALESCE($eligibleExpr, 0) AS eligible_count
             FROM attendance_sessions s
             INNER JOIN subjects sub ON sub.id = s.subject_id
             LEFT JOIN attendance_records ar ON ar.session_id = s.id
             WHERE s.status = 'closed'
             GROUP BY s.id, s.session_date, sub.subject_code
             ORDER BY s.session_date DESC, s.id DESC
             LIMIT 14"
        )->fetchAll(PDO::FETCH_ASSOC);
        $trendRows = array_reverse($trendStmt);
        foreach ($trendRows as &$t) {
            $el = (int) $t['eligible_count'];
            $at = (int) $t['attended_count'];
            $t['id'] = (int) $t['id'];
            $t['attended_count'] = $at;
            $t['eligible_count'] = $el;
            $t['pct'] = $el > 0 ? round(($at / $el) * 100, 1) : 0.0;
        }

        // Subject standings
        $subjectStandings = $pdo->query(
            "SELECT
                sub.id,
                sub.subject_code,
                sub.subject_name,
                COUNT(DISTINCT CASE WHEN s.status = 'closed' THEN s.id END) AS closed_sessions,
                COALESCE($attendedExpr, 0) AS attended_total,
                COALESCE($eligibleExpr, 0) AS eligible_total
             FROM subjects sub
             LEFT JOIN attendance_sessions s ON s.subject_id = sub.id
             LEFT JOIN attendance_records ar ON ar.session_id = s.id
             WHERE sub.is_active = 1
             GROUP BY sub.id, sub.subject_code, sub.subject_name
             ORDER BY sub.subject_code ASC"
        )->fetchAll(PDO::FETCH_ASSOC);
        foreach ($subjectStandings as &$sub) {
            $el = (int) $sub['eligible_total'];
            $at = (int) $sub['attended_total'];
            $sub['id'] = (int) $sub['id'];
            $sub['closed_sessions'] = (int) $sub['closed_sessions'];
            $sub['attendance_pct'] = $el > 0 ? round(($at / $el) * 100, 1) : 0.0;
        }

        // At-risk active students below threshold
        $studentStats = $pdo->query(
            "SELECT
                st.id,
                st.roll_number,
                u.full_name,
                c.name AS class_name,
                COALESCE($attendedExpr, 0) AS attended,
                COALESCE($eligibleExpr, 0) AS eligible
             FROM students st
             INNER JOIN users u ON u.id = st.user_id
             INNER JOIN classes c ON c.id = st.class_id
             LEFT JOIN attendance_records ar ON ar.student_id = st.id
             LEFT JOIN attendance_sessions s ON s.id = ar.session_id
             WHERE st.status = 'active'
             GROUP BY st.id, st.roll_number, u.full_name, c.name
             ORDER BY st.roll_number ASC"
        )->fetchAll(PDO::FETCH_ASSOC);

        $atRisk = [];
        foreach ($studentStats as $st) {
            $el = (int) $st['eligible'];
            $at = (int) $st['attended'];
            if ($el === 0) {
                continue;
            }
            $pct = round(($at / $el) * 100, 1);
            if ($pct < $threshold) {
                $atRisk[] = [
                    'id' => (int) $st['id'],
                    'roll_number' => $st['roll_number'],
                    'full_name' => $st['full_name'],
                    'class_name' => $st['class_name'],
                    'attended' => $at,
                    'eligible' => $el,
                    'pct' => $pct,
                ];
            }
        }
        usort($atRisk, static fn($a, $b) => $a['pct'] <=> $b['pct']);

        // Recent activity (latest 8 audit log entries)
        $recentActivity = $pdo->query(
            "SELECT a.id, a.action, a.entity_type, a.target_id, a.reason, a.created_at, u.full_name AS actor_name
             FROM audit_logs a
             INNER JOIN users u ON u.id = a.actor_id
             ORDER BY a.id DESC
             LIMIT 8"
        )->fetchAll(PDO::FETCH_ASSOC);

        return [
            'overview' => [
                'active_students' => (int) ($studentCounts['active_count'] ?? 0),
                'inactive_students' => (int) ($studentCounts['inactive_count'] ?? 0),
                'today_sessions' => (int) ($todayRow['today_sessions'] ?? 0),
                'today_present' => (int) ($todayRow['today_present'] ?? 0),
                'today_absent' => (int) ($todayRow['today_absent'] ?? 0),
                'active_sessions_count' => count($activeSessions),
                'overall_attendance_pct' => $overallPct,
                'at_risk_count' => count($atRisk),
                'threshold_pct' => $threshold,
                'college_name' => (string) $settings['college_name'],
            ],
            'active_sessions' => $activeSessions,
            'trend' => $trendRows,
            'subject_standings' => $subjectStandings,
            'at_risk_students' => array_slice($atRisk, 0, 10),
            'recent_activity' => $recentActivity,
        ];
    }

    public static function getStudentPortalOverview(int $studentId, int $classId, int $filterSubjectId = 0, string $filterStatus = 'all'): array
    {
        $pdo = Connection::get();
        $cfg = self::getCalcConfig($pdo);
        $attendedExpr = $cfg['attendedExpr'];
        $eligibleExpr = $cfg['eligibleExpr'];
        $threshold = (float) $cfg['settings']['attendance_threshold_pct'];

        // Overall & Subject-wise breakdown
        $subStmt = $pdo->prepare(
            "SELECT
                sub.id AS subject_id,
                sub.subject_code,
                sub.subject_name,
                COALESCE($attendedExpr, 0) AS attended,
                COALESCE($eligibleExpr, 0) AS eligible
             FROM subjects sub
             LEFT JOIN attendance_sessions s
               ON s.subject_id = sub.id AND s.class_id = ?
             LEFT JOIN attendance_records ar
               ON ar.session_id = s.id AND ar.student_id = ?
             WHERE sub.class_id = ? AND sub.is_active = 1
             GROUP BY sub.id, sub.subject_code, sub.subject_name
             ORDER BY sub.subject_code ASC"
        );
        $subStmt->execute([$classId, $studentId, $classId]);
        $subjects = $subStmt->fetchAll(PDO::FETCH_ASSOC);

        $totAtt = 0;
        $totEl = 0;
        foreach ($subjects as &$sub) {
            $at = (int) $sub['attended'];
            $el = (int) $sub['eligible'];
            $totAtt += $at;
            $totEl += $el;
            $sub['subject_id'] = (int) $sub['subject_id'];
            $sub['attended'] = $at;
            $sub['eligible'] = $el;
            $sub['pct'] = $el > 0 ? round(($at / $el) * 100, 1) : null;
        }

        $overallPct = $totEl > 0 ? round(($totAtt / $totEl) * 100, 1) : null;

        // Chronological history (only sessions where student has a record OR cancelled sessions after enrollment)
        $where = ["s.class_id = ?", "s.status IN ('active', 'closed', 'cancelled')"];
        $params = [$studentId, $classId];

        if ($filterSubjectId > 0) {
            $where[] = 's.subject_id = ?';
            $params[] = $filterSubjectId;
        }
        if (in_array($filterStatus, ['present', 'late', 'absent', 'excused', 'cancelled'], true)) {
            if ($filterStatus === 'cancelled') {
                $where[] = "s.status = 'cancelled'";
            } else {
                $where[] = 'ar.attendance_status = ?';
                $params[] = $filterStatus;
            }
        }

        $histSql = "SELECT
                        s.id AS session_id,
                        s.session_date,
                        s.topic,
                        s.status AS session_status,
                        sub.subject_code,
                        sub.subject_name,
                        ar.attendance_status,
                        ar.punch_time,
                        ar.punch_method,
                        ar.remarks
                    FROM attendance_sessions s
                    INNER JOIN subjects sub ON sub.id = s.subject_id
                    LEFT JOIN attendance_records ar
                      ON ar.session_id = s.id AND ar.student_id = ?
                    WHERE " . implode(' AND ', $where) . "
                      AND (ar.id IS NOT NULL OR s.status IN ('active', 'cancelled'))
                    ORDER BY s.session_date DESC, s.id DESC
                    LIMIT 120";
        $histStmt = $pdo->prepare($histSql);
        $histStmt->execute($params);
        $history = $histStmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            'overall' => [
                'attended' => $totAtt,
                'eligible' => $totEl,
                'pct' => $overallPct,
                'threshold_pct' => $threshold,
                'below_threshold' => $overallPct !== null && $overallPct < $threshold,
            ],
            'subjects' => $subjects,
            'history' => $history,
        ];
    }

    public static function getReport(string $type, array $filters): array
    {
        $pdo = Connection::get();
        $cfg = self::getCalcConfig($pdo);
        $attendedExpr = $cfg['attendedExpr'];
        $eligibleExpr = $cfg['eligibleExpr'];
        $threshold = (float) $cfg['settings']['attendance_threshold_pct'];

        $classes = StudentService::listClasses();
        $classId = isset($filters['class_id']) && is_numeric($filters['class_id']) && (int) $filters['class_id'] > 0
            ? (int) $filters['class_id']
            : (int) ($classes[0]['id'] ?? 0);
        $date = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($filters['date'] ?? ''))
            ? (string) $filters['date']
            : date('Y-m-d');
        $month = preg_match('/^\d{4}-\d{2}$/', (string) ($filters['month'] ?? ''))
            ? (string) $filters['month']
            : date('Y-m');
        $subjectId = isset($filters['subject_id']) && is_numeric($filters['subject_id']) ? (int) $filters['subject_id'] : 0;

        $subjects = [];
        if ($classId > 0) {
            $sStmt = $pdo->prepare('SELECT id, subject_code, subject_name FROM subjects WHERE class_id = ? AND is_active = 1 ORDER BY subject_code ASC');
            $sStmt->execute([$classId]);
            $subjects = $sStmt->fetchAll(PDO::FETCH_ASSOC);
        }

        $rows = [];
        if ($type === 'daily') {
            $stmt = $pdo->prepare(
                "SELECT
                    s.id AS session_id,
                    s.session_date,
                    s.status AS session_status,
                    sub.subject_code,
                    sub.subject_name,
                    s.topic,
                    SUM(CASE WHEN ar.attendance_status = 'present' THEN 1 ELSE 0 END) AS present_count,
                    SUM(CASE WHEN ar.attendance_status = 'late' THEN 1 ELSE 0 END) AS late_count,
                    SUM(CASE WHEN ar.attendance_status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
                    SUM(CASE WHEN ar.attendance_status = 'excused' THEN 1 ELSE 0 END) AS excused_count
                 FROM attendance_sessions s
                 INNER JOIN subjects sub ON sub.id = s.subject_id
                 LEFT JOIN attendance_records ar ON ar.session_id = s.id
                 WHERE s.class_id = ? AND s.session_date = ?
                 GROUP BY s.id, s.session_date, s.status, sub.subject_code, sub.subject_name, s.topic
                 ORDER BY s.id DESC"
            );
            $stmt->execute([$classId, $date]);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } elseif ($type === 'monthly') {
            $subCond = $subjectId > 0 ? 'AND s.subject_id = ?' : '';
            $params = [$month, $classId];
            if ($subjectId > 0) {
                $params[] = $subjectId;
            }
            $stmt = $pdo->prepare(
                "SELECT
                    st.id AS student_id,
                    st.roll_number,
                    st.registration_number,
                    u.full_name,
                    st.status AS enrollment_status,
                    SUM(CASE WHEN s.status = 'closed' AND ar.attendance_status = 'present' THEN 1 ELSE 0 END) AS present_count,
                    SUM(CASE WHEN s.status = 'closed' AND ar.attendance_status = 'late' THEN 1 ELSE 0 END) AS late_count,
                    SUM(CASE WHEN s.status = 'closed' AND ar.attendance_status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
                    SUM(CASE WHEN s.status = 'closed' AND ar.attendance_status = 'excused' THEN 1 ELSE 0 END) AS excused_count,
                    COALESCE($attendedExpr, 0) AS attended_sessions,
                    COALESCE($eligibleExpr, 0) AS eligible_sessions
                 FROM students st
                 INNER JOIN users u ON u.id = st.user_id
                 LEFT JOIN attendance_records ar ON ar.student_id = st.id
                 LEFT JOIN attendance_sessions s ON s.id = ar.session_id AND DATE_FORMAT(s.session_date, '%Y-%m') = ? $subCond
                 WHERE st.class_id = ?
                 GROUP BY st.id, st.roll_number, st.registration_number, u.full_name, st.status
                 ORDER BY st.roll_number ASC"
            );
            $stmt->execute($params);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            foreach ($rows as &$r) {
                $at = (int) $r['attended_sessions'];
                $el = (int) $r['eligible_sessions'];
                $pct = $el > 0 ? round(($at / $el) * 100, 1) : 0.0;
                $r['attendance_pct'] = $pct;
                $r['below_threshold'] = $el > 0 && $pct < $threshold;
            }
        } elseif ($type === 'subject') {
            $stmt = $pdo->prepare(
                "SELECT
                    sub.id AS subject_id,
                    sub.subject_code,
                    sub.subject_name,
                    COUNT(DISTINCT CASE WHEN s.status = 'closed' THEN s.id END) AS closed_sessions,
                    COUNT(DISTINCT CASE WHEN s.status = 'cancelled' THEN s.id END) AS cancelled_sessions,
                    COALESCE($attendedExpr, 0) AS attended_total,
                    COALESCE($eligibleExpr, 0) AS eligible_total
                 FROM subjects sub
                 LEFT JOIN attendance_sessions s ON s.subject_id = sub.id AND s.class_id = ?
                 LEFT JOIN attendance_records ar ON ar.session_id = s.id
                 WHERE sub.class_id = ? AND sub.is_active = 1
                 GROUP BY sub.id, sub.subject_code, sub.subject_name
                 ORDER BY sub.subject_code ASC"
            );
            $stmt->execute([$classId, $classId]);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            foreach ($rows as &$r) {
                $at = (int) $r['attended_total'];
                $el = (int) $r['eligible_total'];
                $r['attendance_pct'] = $el > 0 ? round(($at / $el) * 100, 1) : 0.0;
            }
        } else {
            // student-wise overall
            $stmt = $pdo->prepare(
                "SELECT
                    st.id AS student_id,
                    st.roll_number,
                    st.registration_number,
                    u.full_name,
                    u.email,
                    st.status AS enrollment_status,
                    SUM(CASE WHEN s.status = 'closed' AND ar.attendance_status = 'present' THEN 1 ELSE 0 END) AS present_count,
                    SUM(CASE WHEN s.status = 'closed' AND ar.attendance_status = 'late' THEN 1 ELSE 0 END) AS late_count,
                    SUM(CASE WHEN s.status = 'closed' AND ar.attendance_status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
                    SUM(CASE WHEN s.status = 'closed' AND ar.attendance_status = 'excused' THEN 1 ELSE 0 END) AS excused_count,
                    COALESCE($attendedExpr, 0) AS attended_sessions,
                    COALESCE($eligibleExpr, 0) AS eligible_sessions
                 FROM students st
                 INNER JOIN users u ON u.id = st.user_id
                 LEFT JOIN attendance_records ar ON ar.student_id = st.id
                 LEFT JOIN attendance_sessions s ON s.id = ar.session_id
                 WHERE st.class_id = ?
                 GROUP BY st.id, st.roll_number, st.registration_number, u.full_name, u.email, st.status
                 ORDER BY st.roll_number ASC"
            );
            $stmt->execute([$classId]);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            foreach ($rows as &$r) {
                $at = (int) $r['attended_sessions'];
                $el = (int) $r['eligible_sessions'];
                $pct = $el > 0 ? round(($at / $el) * 100, 1) : 0.0;
                $r['attendance_pct'] = $pct;
                $r['below_threshold'] = $el > 0 && $pct < $threshold;
            }
        }

        return [
            'type' => $type,
            'classes' => $classes,
            'selected_class_id' => $classId,
            'subjects' => $subjects,
            'threshold_pct' => $threshold,
            'date' => $date,
            'month' => $month,
            'subject_id' => $subjectId,
            'rows' => $rows,
        ];
    }

    /**
     * Neutralizes spreadsheet formula injection (=, +, -, @) on free-text CSV fields.
     */
    public static function sanitizeCsvCell(mixed $value): string
    {
        $str = (string) ($value ?? '');
        if ($str !== '' && preg_match('/^[=+\-@\t\r]/', $str) === 1 && !is_numeric($str)) {
            return "'" . $str;
        }
        return $str;
    }
}
