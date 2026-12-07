-- =============================================================================
-- Migration: Create Inquiries Table for Public Enrollment Forms
-- ECC EduManage — Stage 3
-- =============================================================================

CREATE TABLE IF NOT EXISTS `inquiries` (
  `id` VARCHAR(32) NOT NULL,
  `parent_name` VARCHAR(150) NOT NULL,
  `phone` VARCHAR(50) NOT NULL,
  `email` VARCHAR(120) NULL,
  `child_name` VARCHAR(150) NULL,
  `child_age` VARCHAR(30) NULL,
  `course_name` VARCHAR(150) NOT NULL,
  `preferred_shift` VARCHAR(100) NULL DEFAULT 'Morning (8:00 AM - 10:00 AM)',
  `english_level` VARCHAR(100) NULL DEFAULT 'Complete Beginner',
  `notes` TEXT NULL,
  `status` ENUM('New', 'Contacted', 'Enrolled', 'Closed') NOT NULL DEFAULT 'New',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_inq_phone` (`phone`),
  INDEX `idx_inq_status` (`status`),
  INDEX `idx_inq_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

