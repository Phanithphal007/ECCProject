-- =============================================================================
-- Migration: Create Courses Table for ECC EduManage Public Curriculum
-- =============================================================================

CREATE TABLE IF NOT EXISTS `courses` (
  `id` VARCHAR(32) NOT NULL,
  `slug` VARCHAR(100) NOT NULL,
  `code` VARCHAR(50) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `name_khmer` VARCHAR(150) NOT NULL,
  `category` VARCHAR(100) NOT NULL,
  `level` VARCHAR(100) NOT NULL,
  `duration` VARCHAR(100) NOT NULL,
  `monthly_price` DECIMAL(10,2) NOT NULL,
  `price_note` VARCHAR(255) NULL,
  `featured` TINYINT(1) NOT NULL DEFAULT 0,
  `rating` DECIMAL(3,1) NOT NULL DEFAULT 5.0,
  `enrolled_count` INT NOT NULL DEFAULT 0,
  `badge` VARCHAR(50) NULL,
  `image` VARCHAR(500) NOT NULL,
  `description` TEXT NOT NULL,
  `objectives` JSON NULL,
  `curriculum` JSON NULL,
  `suitable_age` VARCHAR(50) NOT NULL,
  `schedule_options` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_courses_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

