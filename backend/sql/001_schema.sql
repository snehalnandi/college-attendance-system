-- CampusAttend — Module 1 Normalized MySQL 8.0 Schema (3NF, InnoDB)
-- Safe to run on a fresh `campus_attend` database.

CREATE DATABASE IF NOT EXISTS `campus_attend`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `campus_attend`;

-- 1. Authentication & Role Identities
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `full_name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('admin', 'student') NOT NULL DEFAULT 'student',
  `must_change_password` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Academic Classes / Cohorts
CREATE TABLE IF NOT EXISTS `classes` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `department` VARCHAR(120) NOT NULL DEFAULT 'Computer Science & Engineering',
  `semester` TINYINT UNSIGNED NOT NULL,
  `academic_year` VARCHAR(20) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_class_year` (`name`, `academic_year`),
  CONSTRAINT `chk_classes_semester` CHECK (`semester` BETWEEN 1 AND 10)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Student Academic Profiles (1:1 with student users)
CREATE TABLE IF NOT EXISTS `students` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `class_id` INT UNSIGNED NOT NULL,
  `roll_number` VARCHAR(30) NOT NULL,
  `registration_number` VARCHAR(50) NOT NULL,
  `phone` VARCHAR(20) NULL,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `enrolled_on` DATE NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_students_user` (`user_id`),
  UNIQUE KEY `uq_students_reg` (`registration_number`),
  UNIQUE KEY `uq_class_roll` (`class_id`, `roll_number`),
  KEY `idx_students_class_status` (`class_id`, `status`),
  CONSTRAINT `fk_students_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_students_class` FOREIGN KEY (`class_id`) REFERENCES `classes` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Subjects Offered per Class
CREATE TABLE IF NOT EXISTS `subjects` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `class_id` INT UNSIGNED NOT NULL,
  `subject_name` VARCHAR(120) NOT NULL,
  `subject_code` VARCHAR(30) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_class_subject_code` (`class_id`, `subject_code`),
  UNIQUE KEY `uq_subject_id_class` (`id`, `class_id`),
  CONSTRAINT `fk_subjects_class` FOREIGN KEY (`class_id`) REFERENCES `classes` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Attendance Sessions (Lecture Roll Calls)
CREATE TABLE IF NOT EXISTS `attendance_sessions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `class_id` INT UNSIGNED NOT NULL,
  `subject_id` INT UNSIGNED NOT NULL,
  `teacher_id` INT UNSIGNED NOT NULL,
  `session_date` DATE NOT NULL,
  `topic` VARCHAR(200) NULL,
  `start_time` DATETIME NULL,
  `end_time` DATETIME NULL,
  `status` ENUM('draft', 'active', 'closed', 'cancelled') NOT NULL DEFAULT 'draft',
  `qr_mode` ENUM('rotating', 'static') NOT NULL DEFAULT 'rotating',
  `qr_ttl_seconds` INT UNSIGNED NOT NULL DEFAULT 25,
  `active_guard` TINYINT(1) GENERATED ALWAYS AS (IF(`status` = 'active', 1, NULL)) VIRTUAL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_one_active_session` (`class_id`, `subject_id`, `active_guard`),
  KEY `idx_sessions_date` (`class_id`, `session_date` DESC),
  KEY `idx_sessions_status` (`status`),
  CONSTRAINT `fk_session_subject_class` FOREIGN KEY (`subject_id`, `class_id`) REFERENCES `subjects` (`id`, `class_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_session_teacher` FOREIGN KEY (`teacher_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_qr_ttl` CHECK (`qr_ttl_seconds` BETWEEN 10 AND 3600)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Server-Only QR Secret Hashes (Never returned to student endpoints)
CREATE TABLE IF NOT EXISTS `session_qr_tokens` (
  `session_id` INT UNSIGNED NOT NULL,
  `current_token_hash` CHAR(64) NULL,
  `current_manual_code_hash` CHAR(64) NULL,
  `current_expires_at` DATETIME NULL,
  `previous_token_hash` CHAR(64) NULL,
  `previous_manual_code_hash` CHAR(64) NULL,
  `previous_expires_at` DATETIME NULL,
  `rotation_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`session_id`),
  CONSTRAINT `fk_qr_session` FOREIGN KEY (`session_id`) REFERENCES `attendance_sessions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Student Attendance Records (Duplicate punch blocked by uq_session_student)
CREATE TABLE IF NOT EXISTS `attendance_records` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `session_id` INT UNSIGNED NOT NULL,
  `student_id` INT UNSIGNED NOT NULL,
  `attendance_status` ENUM('present', 'absent', 'late', 'excused') NOT NULL,
  `punch_time` DATETIME NULL,
  `punch_method` ENUM('qr_scan', 'manual_code', 'manual_teacher', 'auto_close') NOT NULL,
  `marked_by` INT UNSIGNED NULL,
  `remarks` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_session_student` (`session_id`, `student_id`),
  KEY `idx_records_student` (`student_id`),
  KEY `idx_records_session_status` (`session_id`, `attendance_status`),
  CONSTRAINT `fk_records_session` FOREIGN KEY (`session_id`) REFERENCES `attendance_sessions` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_records_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_records_marked_by` FOREIGN KEY (`marked_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Immutable Audit Trail
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `actor_id` INT UNSIGNED NOT NULL,
  `actor_role` VARCHAR(20) NOT NULL,
  `action` VARCHAR(60) NOT NULL,
  `entity_type` VARCHAR(40) NOT NULL,
  `target_id` INT UNSIGNED NULL,
  `old_value` JSON NULL,
  `new_value` JSON NULL,
  `reason` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_created` (`created_at` DESC),
  KEY `idx_audit_target` (`entity_type`, `target_id`),
  CONSTRAINT `fk_audit_actor` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Enforce append-only audit_logs at the MySQL engine level
DROP TRIGGER IF EXISTS `trg_audit_logs_no_update`;
CREATE TRIGGER `trg_audit_logs_no_update`
BEFORE UPDATE ON `audit_logs`
FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only and cannot be updated';

DROP TRIGGER IF EXISTS `trg_audit_logs_no_delete`;
CREATE TRIGGER `trg_audit_logs_no_delete`
BEFORE DELETE ON `audit_logs`
FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only and cannot be deleted';

-- 9. Single-Row College Configuration
CREATE TABLE IF NOT EXISTS `system_settings` (
  `id` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `college_name` VARCHAR(150) NOT NULL DEFAULT 'CampusAttend Institute of Technology',
  `attendance_threshold_pct` DECIMAL(5,2) NOT NULL DEFAULT 75.00,
  `default_qr_rotation_seconds` INT UNSIGNED NOT NULL DEFAULT 20,
  `qr_grace_seconds` INT UNSIGNED NOT NULL DEFAULT 10,
  `count_late_as_present` TINYINT(1) NOT NULL DEFAULT 1,
  `excused_policy` ENUM('exclude', 'count_present', 'count_absent') NOT NULL DEFAULT 'exclude',
  `updated_by` INT UNSIGNED NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_settings_single_row` CHECK (`id` = 1),
  CONSTRAINT `chk_settings_threshold` CHECK (`attendance_threshold_pct` BETWEEN 1.00 AND 100.00),
  CONSTRAINT `fk_settings_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `system_settings` (`id`, `college_name`)
VALUES (1, 'CampusAttend Institute of Technology');
