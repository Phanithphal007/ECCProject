-- =============================================================================
-- ECC EduManage — Student Fees, Payments & Official Receipt Migration
-- Target: MariaDB 10.4+ / MySQL 8.0+ (Local XAMPP & InfinityFree Compatible)
-- Date: 2026-12-07
-- Safe & Idempotent: Preserves all existing payment & invoice history.
-- Never backfills fake receipts for old records.
-- =============================================================================

-- 1. Atomic annual sequential receipt counter (ECC-REC-YYYY-NNNN)
CREATE TABLE IF NOT EXISTS `receipt_counters` (
  `year` INT UNSIGNED NOT NULL PRIMARY KEY COMMENT 'Receipt year e.g. 2026',
  `last_seq` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Last allocated receipt sequence',
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Extend student_payments with immutable official receipt snapshot fields
ALTER TABLE `student_payments`
  ADD COLUMN IF NOT EXISTS `invoice_id` VARCHAR(64) NULL AFTER `student_id`,
  ADD COLUMN IF NOT EXISTS `reference_no` VARCHAR(100) NULL AFTER `receipt_no`,
  ADD COLUMN IF NOT EXISTS `payer_name` VARCHAR(150) NULL AFTER `reference_no`,
  ADD COLUMN IF NOT EXISTS `currency` VARCHAR(10) NOT NULL DEFAULT 'USD' AFTER `amount`,
  ADD COLUMN IF NOT EXISTS `exchange_rate` DECIMAL(12,4) NULL AFTER `currency`,
  ADD COLUMN IF NOT EXISTS `amount_usd` DECIMAL(10,2) NULL AFTER `exchange_rate`,
  ADD COLUMN IF NOT EXISTS `tuition_fee` DECIMAL(10,2) NULL AFTER `amount_usd`,
  ADD COLUMN IF NOT EXISTS `book_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER `tuition_fee`,
  ADD COLUMN IF NOT EXISTS `registration_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER `book_fee`,
  ADD COLUMN IF NOT EXISTS `other_fee` DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER `registration_fee`,
  ADD COLUMN IF NOT EXISTS `discount` DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER `other_fee`,
  ADD COLUMN IF NOT EXISTS `net_payable` DECIMAL(10,2) NULL AFTER `discount`,
  ADD COLUMN IF NOT EXISTS `balance_after` DECIMAL(10,2) NULL AFTER `net_payable`,
  ADD COLUMN IF NOT EXISTS `payment_status_after` VARCHAR(20) NULL AFTER `balance_after`,
  ADD COLUMN IF NOT EXISTS `study_period_label` VARCHAR(120) NULL AFTER `payment_date`,
  ADD COLUMN IF NOT EXISTS `study_period_start` DATE NULL AFTER `study_period_label`,
  ADD COLUMN IF NOT EXISTS `study_period_end` DATE NULL AFTER `study_period_start`,
  ADD COLUMN IF NOT EXISTS `next_payment_date` DATE NULL AFTER `study_period_end`,
  ADD COLUMN IF NOT EXISTS `class_level` VARCHAR(150) NULL AFTER `next_payment_date`,
  ADD COLUMN IF NOT EXISTS `study_session` VARCHAR(100) NULL AFTER `class_level`,
  ADD COLUMN IF NOT EXISTS `idempotency_key` VARCHAR(80) NULL AFTER `recorded_by`,
  ADD COLUMN IF NOT EXISTS `status` ENUM('Completed', 'Reversed') NOT NULL DEFAULT 'Completed' AFTER `idempotency_key`,
  ADD COLUMN IF NOT EXISTS `reversed_at` TIMESTAMP NULL AFTER `status`,
  ADD COLUMN IF NOT EXISTS `reversed_by` VARCHAR(100) NULL AFTER `reversed_at`,
  ADD COLUMN IF NOT EXISTS `reversal_reason` VARCHAR(255) NULL AFTER `reversed_by`;

-- 3. Add idempotency unique index safely (ignores if already exists in MariaDB/MySQL)
ALTER TABLE `student_payments`
  ADD UNIQUE KEY IF NOT EXISTS `uq_student_payments_idempotency` (`idempotency_key`);

-- 4. Initialize receipt counter for current year from any existing ECC-REC-YYYY-NNNN rows
INSERT INTO `receipt_counters` (`year`, `last_seq`)
SELECT
  YEAR(CURDATE()) AS `year`,
  COALESCE(
    MAX(
      CASE
        WHEN `receipt_no` REGEXP CONCAT('^ECC-REC-', YEAR(CURDATE()), '-[0-9]+$')
          THEN CAST(SUBSTRING_INDEX(`receipt_no`, '-', -1) AS UNSIGNED)
        ELSE 0
      END
    ),
    0
  ) AS `last_seq`
FROM `student_payments`
ON DUPLICATE KEY UPDATE
  `last_seq` = GREATEST(`receipt_counters`.`last_seq`, VALUES(`last_seq`));
