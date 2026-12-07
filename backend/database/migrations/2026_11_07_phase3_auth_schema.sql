-- ECC EduManage — Phase 3 Auth Schema Updates
-- Compatible with MariaDB / MySQL and InfinityFree shared hosting

-- 1. Support 'user' role in users table
ALTER TABLE `users` 
  MODIFY COLUMN `role` ENUM('admin','teacher','parent','student','user') NOT NULL DEFAULT 'user';

-- 2. Add khmer_name to users table if missing
SET @col_exists = 0;
SELECT COUNT(*) INTO @col_exists 
FROM information_schema.COLUMNS 
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'khmer_name';

SET @query = IF(@col_exists = 0, 
  'ALTER TABLE `users` ADD COLUMN `khmer_name` VARCHAR(150) NULL AFTER `name`', 
  'SELECT "Column khmer_name already exists"');
PREPARE stmt FROM @query;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Create user_tokens table for persistent Bearer session tokens
CREATE TABLE IF NOT EXISTS `user_tokens` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` VARCHAR(32) NOT NULL,
  `token` VARCHAR(64) NOT NULL UNIQUE,
  `expires_at` DATETIME NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_user_tokens_user` (`user_id`),
  INDEX `idx_user_tokens_token` (`token`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Create password_resets table for OTP and password recovery
CREATE TABLE IF NOT EXISTS `password_resets` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `email` VARCHAR(120) NOT NULL,
  `otp` VARCHAR(10) NOT NULL,
  `reset_token` VARCHAR(64) NULL,
  `expires_at` DATETIME NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_pwd_resets_email_otp` (`email`, `otp`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Seed Teacher User if not exists
INSERT INTO `users` (`id`, `username`, `name`, `khmer_name`, `email`, `phone`, `role`, `status`, `avatar`, `created_at`, `updated_at`)
VALUES 
  ('USR-TEACHER-01', 'michael.teacher', 'Teacher Michael Davies', 'ម៉ៃឃើល ដាវីស', 'm.davies@edumanage.kh', '+855 17 444 890', 'teacher', 'Active', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80', NOW(), NOW())
ON DUPLICATE KEY UPDATE `updated_at` = NOW();

-- 6. Link parent USR-PARENT-01 to children in parent_students
INSERT IGNORE INTO `parent_students` (`parent_user_id`, `student_id`, `relationship`)
VALUES 
  ('USR-PARENT-01', 'STU-1020', 'Mother'),
  ('USR-PARENT-01', 'STU-1021', 'Mother');

