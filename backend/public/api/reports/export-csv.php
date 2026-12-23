<?php

declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/src/bootstrap.php';

use CampusAttend\Http\Response;
use CampusAttend\Middleware\AuthMiddleware;
use CampusAttend\Services\ReportService;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    Response::error('METHOD_NOT_ALLOWED', 'Only GET is allowed.', 405);
}

AuthMiddleware::requireRole('admin');

$rawType = (string) ($_GET['type'] ?? 'student');
$type = in_array($rawType, ['daily', 'monthly', 'subject', 'student'], true) ? $rawType : 'student';
$report = ReportService::getReport($type, $_GET);

$stamp = match ($type) {
    'daily' => (string) $report['date'],
    'monthly' => (string) $report['month'],
    default => date('Y-m-d'),
};
$safeStamp = preg_replace('/[^0-9A-Za-z_-]/', '_', $stamp) ?: date('Y-m-d');
$filename = "campusattend_{$type}_{$safeStamp}.csv";

header('Content-Type: text/csv; charset=UTF-8');
header('Content-Disposition: attachment; filename="' . $filename . '"');
header('Cache-Control: no-store, no-cache, must-revalidate');

// UTF-8 BOM lets Microsoft Excel open accented characters cleanly.
echo "\xEF\xBB\xBF";

$out = fopen('php://output', 'wb');
if ($out === false) {
    exit(1);
}

$writeRow = static function (array $cells) use ($out): void {
    fputcsv(
        $out,
        array_map(static fn($cell): string => ReportService::sanitizeCsvCell($cell), $cells)
    );
};

if ($type === 'daily') {
    $writeRow(['Session ID', 'Session Date', 'Status', 'Subject Code', 'Subject Name', 'Topic', 'Present', 'Late', 'Absent', 'Excused']);
    foreach ($report['rows'] as $row) {
        $writeRow([
            $row['session_id'] ?? '',
            $row['session_date'] ?? '',
            $row['session_status'] ?? '',
            $row['subject_code'] ?? '',
            $row['subject_name'] ?? '',
            $row['topic'] ?? '',
            (int) ($row['present_count'] ?? 0),
            (int) ($row['late_count'] ?? 0),
            (int) ($row['absent_count'] ?? 0),
            (int) ($row['excused_count'] ?? 0),
        ]);
    }
} elseif ($type === 'monthly') {
    $writeRow(['Roll Number', 'Registration No', 'Student Name', 'Status', 'Present', 'Late', 'Absent', 'Excused', 'Attended', 'Eligible', 'Attendance %', 'Below Threshold']);
    foreach ($report['rows'] as $row) {
        $writeRow([
            $row['roll_number'] ?? '',
            $row['registration_number'] ?? '',
            $row['full_name'] ?? '',
            $row['enrollment_status'] ?? '',
            (int) ($row['present_count'] ?? 0),
            (int) ($row['late_count'] ?? 0),
            (int) ($row['absent_count'] ?? 0),
            (int) ($row['excused_count'] ?? 0),
            (int) ($row['attended_sessions'] ?? 0),
            (int) ($row['eligible_sessions'] ?? 0),
            $row['attendance_pct'] ?? 0,
            !empty($row['below_threshold']) ? 'YES' : 'NO',
        ]);
    }
} elseif ($type === 'subject') {
    $writeRow(['Subject Code', 'Subject Name', 'Closed Sessions', 'Cancelled Sessions', 'Attended Total', 'Eligible Total', 'Attendance %']);
    foreach ($report['rows'] as $row) {
        $writeRow([
            $row['subject_code'] ?? '',
            $row['subject_name'] ?? '',
            (int) ($row['closed_sessions'] ?? 0),
            (int) ($row['cancelled_sessions'] ?? 0),
            (int) ($row['attended_total'] ?? 0),
            (int) ($row['eligible_total'] ?? 0),
            $row['attendance_pct'] ?? 0,
        ]);
    }
} else {
    $writeRow(['Roll Number', 'Registration No', 'Student Name', 'Email', 'Status', 'Present', 'Late', 'Absent', 'Excused', 'Attended', 'Eligible', 'Attendance %', 'Below Threshold']);
    foreach ($report['rows'] as $row) {
        $writeRow([
            $row['roll_number'] ?? '',
            $row['registration_number'] ?? '',
            $row['full_name'] ?? '',
            $row['email'] ?? '',
            $row['enrollment_status'] ?? '',
            (int) ($row['present_count'] ?? 0),
            (int) ($row['late_count'] ?? 0),
            (int) ($row['absent_count'] ?? 0),
            (int) ($row['excused_count'] ?? 0),
            (int) ($row['attended_sessions'] ?? 0),
            (int) ($row['eligible_sessions'] ?? 0),
            $row['attendance_pct'] ?? 0,
            !empty($row['below_threshold']) ? 'YES' : 'NO',
        ]);
    }
}

fclose($out);
exit;
