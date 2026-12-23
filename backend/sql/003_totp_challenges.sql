-- CampusAttend — Module 4.5 / 5 Migration: RFC 6238 30s TOTP & Challenge Table
USE `campus_attend`;

-- 1. Per-session 20-byte TOTP secret (stored hex server-side only; never exposed to students)
SET @has_totp_col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = 'campus_attend'
    AND TABLE_NAME = 'session_qr_tokens'
    AND COLUMN_NAME = 'totp_secret_hex'
);
SET @sql_totp_col := IF(
  @has_totp_col = 0,
  'ALTER TABLE `session_qr_tokens` ADD COLUMN `totp_secret_hex` CHAR(40) NULL AFTER `session_id`',
  'SELECT 1'
);
PREPARE stmt1 FROM @sql_totp_col;
EXECUTE stmt1;
DEALLOCATE PREPARE stmt1;

-- 2. Strict 30-second stateful OTP punch challenges (max 3 wrong attempts, single-use)
CREATE TABLE IF NOT EXISTS `attendance_otp_challenges` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `session_id` INT UNSIGNED NOT NULL,
  `student_id` INT UNSIGNED NOT NULL,
  `challenge_token_hash` CHAR(64) NOT NULL,
  `punch_method` ENUM('qr_scan', 'manual_code') NOT NULL,
  `attempts` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `max_attempts` TINYINT UNSIGNED NOT NULL DEFAULT 3,
  `expires_at` DATETIME NOT NULL,
  `consumed_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_challenge_hash` (`challenge_token_hash`),
  KEY `idx_challenge_lookup` (`student_id`, `session_id`, `expires_at`),
  CONSTRAINT `fk_challenge_session` FOREIGN KEY (`session_id`) REFERENCES `attendance_sessions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_challenge_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Toggle in system_settings (default enabled = 1)
SET @has_totp_setting := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = 'campus_attend'
    AND TABLE_NAME = 'system_settings'
    AND COLUMN_NAME = 'require_totp_on_punch'
);
SET @sql_totp_setting := IF(
  @has_totp_setting = 0,
  'ALTER TABLE `system_settings` ADD COLUMN `require_totp_on_punch` TINYINT(1) NOT NULL DEFAULT 1 AFTER `qr_grace_seconds`',
  'SELECT 1'
);
PREPARE stmt2 FROM @sql_totp_setting;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;
