-- =============================================================================
-- ECC EduManage — Production Database Migration (InfinityFree MariaDB)
-- Purpose: Repair Automatic Student ID Allocation & Synchronize Counters
-- Target Database: `if0_43399472_edumanage_db`
-- Engine: MariaDB 10.4+ / MySQL 8.0+
-- Migration Date: 2026-11-22
-- =============================================================================

-- Step 1: Ensure `students.student_id` is VARCHAR(20) NULL to store 8-digit IDs cleanly
ALTER TABLE `students`
  MODIFY COLUMN `student_id` VARCHAR(20) NULL COMMENT 'Official Student ID (8-digit standard YYYYNNNN e.g. 20260747, or preserved legacy/historical)';

-- Step 2: Restore any student records whose student_id was truncated to 6 digits (e.g. '202607') due to earlier VARCHAR(6) column limit
UPDATE `students` 
SET `student_id` = SUBSTRING(`id`, 5) 
WHERE `student_id` REGEXP '^2026[0-9]{2}$' 
  AND `id` REGEXP '^STU-2026[0-9]{4}$';

-- Step 3: Ensure empty strings are normalized to NULL so they never collide with the UNIQUE index
UPDATE `students` 
SET `student_id` = NULL 
WHERE `student_id` = '' OR TRIM(`student_id`) = '';

-- Step 4: Ensure database-level UNIQUE constraint on official `student_id`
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

-- Step 5: Ensure atomic counter table `student_id_counters` exists
CREATE TABLE IF NOT EXISTS `student_id_counters` (
  `year` INT UNSIGNED NOT NULL PRIMARY KEY COMMENT 'Registration year e.g. 2026, 2027',
  `last_seq` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Last allocated annual sequence number',
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Step 6: Safe Baseline Counter Synchronization for Year 2026
--         - Requirements:
--           1. Starting Student ID for 2026 is 20260747 (sequence 747 with 4-digit zero-padding).
--           2. Baseline counter before sequence 747 is issued is 746 (746 + 1 = 747).
--           3. Never decrease an already-higher sequence if students have already been registered.
--           4. Inspect all existing records (both student_id and id) to guarantee no counter rollback.
--           5. Fully idempotent: safe to execute multiple times in phpMyAdmin.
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
