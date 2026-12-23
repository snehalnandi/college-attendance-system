-- CampusAttend — Starter Class & Subjects Seed (Idempotent)
USE `campus_attend`;

INSERT IGNORE INTO `classes` (`name`, `department`, `semester`, `academic_year`, `is_active`)
VALUES ('B.Tech CSE — Section A', 'Computer Science & Engineering', 6, '2026-27', 1);

INSERT IGNORE INTO `subjects` (`class_id`, `subject_name`, `subject_code`, `is_active`)
SELECT c.id, s.subject_name, s.subject_code, 1
FROM `classes` c
CROSS JOIN (
  SELECT 'Operating Systems' AS subject_name, 'CS-601' AS subject_code
  UNION ALL SELECT 'Database Management Systems', 'CS-602'
  UNION ALL SELECT 'Computer Networks', 'CS-603'
  UNION ALL SELECT 'Software Engineering', 'CS-604'
) s
WHERE c.name = 'B.Tech CSE — Section A' AND c.academic_year = '2026-27';
