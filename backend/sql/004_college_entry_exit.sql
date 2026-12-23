-- CampusAttend — Daily College Entry / Exit Gate Module
USE `campus_attend`;

-- 1. Authorized Gate Kiosk Devices (activated once by Admin via HttpOnly device cookie)
CREATE TABLE IF NOT EXISTS `gate_devices` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `device_name` VARCHAR(80) NOT NULL,
  `device_token_hash` CHAR(64) NOT NULL,
  `totp_secret_hex` CHAR(40) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `activated_by` INT UNSIGNED NOT NULL,
  `activated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `deactivated_by` INT UNSIGNED NULL,
  `deactivated_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_gate_device_token` (`device_token_hash`),
  KEY `idx_gate_active` (`is_active`),
  CONSTRAINT `fk_gate_activated_by` FOREIGN KEY (`activated_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_gate_deactivated_by` FOREIGN KEY (`deactivated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Daily Student College Entry / Exit Log (max 1 entry and 1 exit per student per date)
CREATE TABLE IF NOT EXISTS `college_gate_logs` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `student_id` INT UNSIGNED NOT NULL,
  `gate_date` DATE NOT NULL,
  `entry_time` DATETIME NULL,
  `exit_time` DATETIME NULL,
  `entry_device_id` INT UNSIGNED NULL,
  `exit_device_id` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_gate_student_date` (`student_id`, `gate_date`),
  KEY `idx_gate_date` (`gate_date`),
  CONSTRAINT `fk_gate_log_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_gate_entry_device` FOREIGN KEY (`entry_device_id`) REFERENCES `gate_devices` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_gate_exit_device` FOREIGN KEY (`exit_device_id`) REFERENCES `gate_devices` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
