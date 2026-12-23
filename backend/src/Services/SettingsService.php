<?php

declare(strict_types=1);

namespace CampusAttend\Services;

use CampusAttend\Database\Connection;
use PDO;
use RuntimeException;

/**
 * Reads and updates the single-row college system_settings table with audit trail logging.
 */
final class SettingsService
{
    public static function getSettings(): array
    {
        return SessionService::getSystemSettings(Connection::get());
    }

    public static function updateSettings(array $data, int $adminId): array
    {
        $collegeName = trim((string) ($data['college_name'] ?? ''));
        $threshold = isset($data['attendance_threshold_pct']) && is_numeric($data['attendance_threshold_pct'])
            ? (float) $data['attendance_threshold_pct']
            : 0.0;
        $rotationSec = isset($data['default_qr_rotation_seconds']) && is_numeric($data['default_qr_rotation_seconds'])
            ? (int) $data['default_qr_rotation_seconds']
            : -1;
        $graceSec = isset($data['qr_grace_seconds']) && is_numeric($data['qr_grace_seconds'])
            ? (int) $data['qr_grace_seconds']
            : -1;
        $requireTotp = !empty($data['require_totp_on_punch']) ? 1 : 0;
        $countLate = !empty($data['count_late_as_present']) ? 1 : 0;
        $excusedPolicy = (string) ($data['excused_policy'] ?? '');

        if (strlen($collegeName) < 2) {
            throw new RuntimeException('VALIDATION_ERROR:College name must be at least 2 characters.', 422);
        }
        if ($threshold < 1.0 || $threshold > 100.0) {
            throw new RuntimeException('VALIDATION_ERROR:Attendance threshold must be between 1% and 100%.', 422);
        }
        if (!in_array($rotationSec, [0, 15, 20, 30, 60], true)) {
            throw new RuntimeException('VALIDATION_ERROR:QR rotation interval must be 0, 15, 20, 30, or 60 seconds.', 422);
        }
        if ($graceSec < 0 || $graceSec > 30) {
            throw new RuntimeException('VALIDATION_ERROR:QR grace overlap must be between 0 and 30 seconds.', 422);
        }
        if (!in_array($excusedPolicy, ['exclude', 'count_present', 'count_absent'], true)) {
            throw new RuntimeException('VALIDATION_ERROR:Invalid excused absence policy.', 422);
        }

        $pdo = Connection::get();
        $pdo->beginTransaction();

        $old = SessionService::getSystemSettings($pdo);

        $stmt = $pdo->prepare(
            'UPDATE system_settings
             SET college_name = ?,
                 attendance_threshold_pct = ?,
                 default_qr_rotation_seconds = ?,
                 qr_grace_seconds = ?,
                 require_totp_on_punch = ?,
                 count_late_as_present = ?,
                 excused_policy = ?,
                 updated_by = ?
             WHERE id = 1'
        );
        $stmt->execute([
            $collegeName,
            round($threshold, 2),
            $rotationSec,
            $graceSec,
            $requireTotp,
            $countLate,
            $excusedPolicy,
            $adminId,
        ]);

        $new = SessionService::getSystemSettings($pdo);

        AuditLogger::log(
            $pdo,
            $adminId,
            'admin',
            'SETTINGS_UPDATED',
            'system_settings',
            1,
            $old,
            $new,
            'System configuration updated'
        );

        $pdo->commit();
        return $new;
    }
}
