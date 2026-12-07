-- =============================================================================
-- ECC EduManage — Class Default Pricing, Student Agreed Fees & Audit Trail
-- Target: MariaDB 10.4+ / MySQL 8.0+ (Local XAMPP & InfinityFree Compatible)
-- Date: 2026-12-07
-- Safe & Idempotent: Preserves all existing classes, enrollments, invoices & payments.
-- NULL tuition_fee = Not Configured (distinct from legitimate $0.00 fee).
-- =============================================================================

-- 1. Extend classes table with default pricing configuration
ALTER TABLE `classes`
  ADD COLUMN IF NOT EXISTS `tuition_fee` DECIMAL(10,2) NULL COMMENT 'Default class tuition fee (NULL = Not Configured)' AFTER `capacity`,
  ADD COLUMN IF NOT EXISTS `book_fee` DECIMAL(10,2) NULL DEFAULT 0.00 AFTER `tuition_fee`,
  ADD COLUMN IF NOT EXISTS `registration_fee` DECIMAL(10,2) NULL DEFAULT 0.00 AFTER `book_fee`,
  ADD COLUMN IF NOT EXISTS `other_fee` DECIMAL(10,2) NULL DEFAULT 0.00 AFTER `registration_fee`,
  ADD COLUMN IF NOT EXISTS `fee_currency` VARCHAR(10) NOT NULL DEFAULT 'USD' AFTER `other_fee`,
  ADD COLUMN IF NOT EXISTS `fee_period` VARCHAR(30) NOT NULL DEFAULT 'Per Term' AFTER `fee_currency`,
  ADD COLUMN IF NOT EXISTS `payment_due_rule` VARCHAR(120) NULL AFTER `fee_period`;

-- 2. Class pricing change audit log (future enrollments only; never rewrites existing students)
CREATE TABLE IF NOT EXISTS `class_pricing_audit` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `class_id` VARCHAR(50) NOT NULL,
  `old_tuition_fee` DECIMAL(10,2) NULL,
  `new_tuition_fee` DECIMAL(10,2) NULL,
  `old_book_fee` DECIMAL(10,2) NULL,
  `new_book_fee` DECIMAL(10,2) NULL,
  `old_registration_fee` DECIMAL(10,2) NULL,
  `new_registration_fee` DECIMAL(10,2) NULL,
  `old_other_fee` DECIMAL(10,2) NULL,
  `new_other_fee` DECIMAL(10,2) NULL,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
  `fee_period` VARCHAR(30) NULL,
  `changed_by` VARCHAR(100) NOT NULL,
  `changed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_cpa_class` (`class_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Extend invoices table with student-specific agreed fee breakdown
ALTER TABLE `invoices`
  ADD COLUMN IF NOT EXISTS `tuition_fee` DECIMAL(10,2) NULL AFTER `fee_type`,
  ADD COLUMN IF NOT EXISTS `book_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER `tuition_fee`,
  ADD COLUMN IF NOT EXISTS `registration_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER `book_fee`,
  ADD COLUMN IF NOT EXISTS `other_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER `registration_fee`,
  ADD COLUMN IF NOT EXISTS `discount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER `other_fee`,
  ADD COLUMN IF NOT EXISTS `fee_items_json` LONGTEXT NULL AFTER `discount`,
  ADD COLUMN IF NOT EXISTS `fee_currency` VARCHAR(10) NOT NULL DEFAULT 'USD' AFTER `fee_items_json`,
  ADD COLUMN IF NOT EXISTS `fee_period` VARCHAR(30) NULL AFTER `fee_currency`,
  ADD COLUMN IF NOT EXISTS `pricing_source` ENUM('class_default', 'student_override', 'manual_adjustment') NOT NULL DEFAULT 'class_default' AFTER `fee_period`,
  ADD COLUMN IF NOT EXISTS `source_class_id` VARCHAR(50) NULL AFTER `pricing_source`;

-- 4. Student agreed fee adjustment audit trail (Action A: Save Fee Changes)
CREATE TABLE IF NOT EXISTS `student_fee_audit` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `student_id` VARCHAR(32) NOT NULL,
  `invoice_id` VARCHAR(64) NULL,
  `old_amount_due` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `new_amount_due` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `old_discount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `new_discount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `old_items_json` LONGTEXT NULL,
  `new_items_json` LONGTEXT NULL,
  `reason` VARCHAR(255) NOT NULL,
  `changed_by` VARCHAR(100) NOT NULL,
  `changed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_sfa_student` (`student_id`),
  INDEX `idx_sfa_invoice` (`invoice_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
