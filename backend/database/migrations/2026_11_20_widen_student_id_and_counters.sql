-- =============================================================================
-- ECC EduManage — Production Database Migration (InfinityFree MariaDB)
-- Purpose: Fix Student Registration Failure & Missing `student_id_counters` Table
-- Target Database: `if0_43399472_edumanage_db`
-- Engine: MariaDB 10.4+ / MySQL 8.0+
-- Migration Date: 2026-11-20
-- =============================================================================

-- Step 1: Widen `student_id` in `students` to support YYYYNNNN format (8+ digits)
--         Preserves all existing 6-digit student IDs (e.g. 201021) without modifying records.
ALTER TABLE `students`
  MODIFY COLUMN `student_id` VARCHAR(20) NULL COMMENT 'Official Student ID (Legacy 6-digit or New YYYYNNNN)';

-- Step 2: Widen `avatar` column to support full Cloudinary HTTPS URLs (up to 500 characters)
ALTER TABLE `students`
  MODIFY COLUMN `avatar` VARCHAR(500) NULL COMMENT 'Student profile photo URL or Cloudinary asset reference';

-- Step 3: Create atomic annual sequence counter table for thread-safe Student ID generation
CREATE TABLE IF NOT EXISTS `student_id_counters` (
  `year` INT UNSIGNED NOT NULL PRIMARY KEY COMMENT 'Registration year e.g. 2026, 2027',
  `last_seq` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Last allocated annual sequence number',
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Step 4: Safe Dynamic Counter Initialization for current year (2026)
--         Finds the maximum sequence currently assigned for 2026, starting at baseline 746 (for first ID 2026747).
--         Ensures the counter starts at or above 746 or any existing 2026 student records.
INSERT INTO `student_id_counters` (`year`, `last_seq`)
SELECT 
    2026 AS `year`,
    GREATEST(
        746,
        COALESCE(
            MAX(
                CASE 
                    WHEN `student_id` REGEXP '^2026[0-9]{3,}$' THEN CAST(SUBSTRING(`student_id`, 5) AS UNSIGNED)
                    WHEN `id` REGEXP '^STU-2026[0-9]{3,}$' THEN CAST(SUBSTRING(`id`, 9) AS UNSIGNED)
                    ELSE 0
                END
            ),
            0
        )
    ) AS `last_seq`
FROM `students`
ON DUPLICATE KEY UPDATE 
    `last_seq` = GREATEST(
        `student_id_counters`.`last_seq`,
        746,
        VALUES(`last_seq`)
    );
