-- =============================================================================
-- Migration: Phase 2 Core Schema Updates
-- Date: 2026-11-07
-- Description:
--   1. Adds dob, address, and notes to the students table.
--   2. Adds 'Archived' to the students.status ENUM without data loss.
--   3. Safely fixes corrupted en-dash characters in period_teachers defaults.
-- =============================================================================

USE `edumanage_db`;
SET NAMES utf8mb4;

-- 1. Add missing student columns (idempotent checks via information_schema or ADD COLUMN IF NOT EXISTS)
ALTER TABLE `students` ADD COLUMN IF NOT EXISTS `dob` DATE NULL AFTER `gender`;
ALTER TABLE `students` ADD COLUMN IF NOT EXISTS `address` VARCHAR(255) NULL AFTER `student_phone`;
ALTER TABLE `students` ADD COLUMN IF NOT EXISTS `notes` TEXT NULL AFTER `address`;

-- 2. Expand status ENUM to include 'Archived' safely
ALTER TABLE `students` MODIFY COLUMN `status` ENUM('Active', 'Probation', 'Graduated', 'Withdrawn', 'Archived') NOT NULL DEFAULT 'Active';

-- 3. Correct period_teachers assigned_days default and existing records
ALTER TABLE `period_teachers` MODIFY COLUMN `assigned_days` VARCHAR(100) NULL DEFAULT 'Monday – Friday';
UPDATE `period_teachers` SET `assigned_days` = 'Monday – Friday' WHERE `assigned_days` LIKE '%Monday%' AND `assigned_days` LIKE '%Friday%';

