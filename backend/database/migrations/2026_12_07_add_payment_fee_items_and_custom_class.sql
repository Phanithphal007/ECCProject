-- =============================================================================
-- ECC EduManage — Editable Fee Items & Custom Receipt Class Snapshot Migration
-- Target: MariaDB 10.4+ / MySQL 8.0+ (Local XAMPP & InfinityFree Compatible)
-- Date: 2026-12-07
-- Safe & Idempotent: Preserves all existing payment history & student enrollments.
-- =============================================================================

ALTER TABLE `student_payments`
  ADD COLUMN IF NOT EXISTS `class_id` VARCHAR(50) NULL AFTER `next_payment_date`,
  ADD COLUMN IF NOT EXISTS `class_source` ENUM('enrollment', 'custom', 'none') NOT NULL DEFAULT 'enrollment' AFTER `class_id`,
  ADD COLUMN IF NOT EXISTS `fee_items_json` LONGTEXT NULL AFTER `study_session`;
