-- =============================================================================
-- ECC EduManage — Production Database Migration (InfinityFree MariaDB)
-- Purpose: Final 8-Digit Student ID Standardization (YYYYNNNN) Starting at 20260747
-- Target Database: `if0_43399472_edumanage_db`
-- Engine: MariaDB 10.4+ / MySQL 8.0+
-- Migration Date: 2026-11-22
-- =============================================================================

-- Step 1: Ensure `student_id` column is VARCHAR(20) NULL to store 8-digit (or legacy) IDs cleanly
ALTER TABLE `students`
  MODIFY COLUMN `student_id` VARCHAR(20) NULL COMMENT 'Official Student ID (8-digit standard YYYYNNNN e.g. 20260747, or preserved legacy/historical)';

-- Step 2: Normalize empty strings to NULL so they do not collide with the UNIQUE index
UPDATE `students` 
SET `student_id` = NULL 
WHERE `student_id` = '' OR TRIM(`student_id`) = '';

-- Step 3: Ensure database-level UNIQUE constraint on official `student_id`
SET @exist_idx := (
    SELECT COUNT(*) 
    FROM information_schema.statistics 
    WHERE table_schema = DATABASE() 
      AND table_name = 'students' 
      AND index_name = 'uq_student_numeric_id'
);
SET @sql_create_idx := IF(
    @exist_idx = 0,
    'ALTER TABLE `students` ADD UNIQUE KEY `uq_student_numeric_id` (`student_id`)',
    'SELECT "Index uq_student_numeric_id already verified." AS notice'
);
PREPARE stmt_idx FROM @sql_create_idx;
EXECUTE stmt_idx;
DEALLOCATE PREPARE stmt_idx;

-- Step 4: Ensure atomic counter table `student_id_counters` exists
CREATE TABLE IF NOT EXISTS `student_id_counters` (
  `year` INT UNSIGNED NOT NULL PRIMARY KEY COMMENT 'Registration year e.g. 2026, 2027',
  `last_seq` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Last allocated annual sequence number',
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Step 5: Safe Baseline Counter Synchronization for Year 2026
--         - Requirement: Preferred starting Student ID is 20260747 (sequence 747 with 4-digit padding).
--         - Counter baseline before 747 is issued must be 746 (746 + 1 = 747 -> formatted as 20260747).
--         - If existing students already have sequence >= 747, baseline preserves the highest sequence.
--         - Robust against historical 7-digit (2026747), new 8-digit (20260747), and suffixed internal IDs (STU-20260747-12).
--         - Idempotent: Never decreases existing sequence; safely advances to at least 746.
INSERT INTO `student_id_counters` (`year`, `last_seq`)
SELECT 
    2026 AS `year`,
    GREATEST(
        746,
        COALESCE(
            MAX(
                CASE 
                    WHEN `student_id` REGEXP '^2026[0-9]{3,}$' 
                        THEN CAST(SUBSTRING(TRIM(`student_id`), 5) AS UNSIGNED)
                    WHEN `id` REGEXP '^STU-2026[0-9]{3,}' 
                        THEN CAST(SUBSTRING(SUBSTRING_INDEX(SUBSTRING_INDEX(`id`, '-', 2), 'STU-', -1), 5) AS UNSIGNED)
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
