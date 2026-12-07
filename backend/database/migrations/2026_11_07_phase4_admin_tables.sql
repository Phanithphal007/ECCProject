-- ECC EduManage — Phase 4 Admin Dashboard Tables
-- Activities, Homework, Submissions, Settings

-- 1. Activities Table
CREATE TABLE IF NOT EXISTS `activities` (
  `id` VARCHAR(32) NOT NULL PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `subject` VARCHAR(120) NOT NULL DEFAULT 'Conversational English',
  `class_target` VARCHAR(120) NOT NULL DEFAULT 'Grade 4 Discovery',
  `date` VARCHAR(50) NOT NULL DEFAULT 'Today',
  `status` ENUM('Active Now', 'Scheduled', 'Completed', 'Upcoming') NOT NULL DEFAULT 'Active Now',
  `teacher` VARCHAR(120) NOT NULL DEFAULT 'Teacher Sophea Heng',
  `completed_rate` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed initial activities if empty
INSERT IGNORE INTO `activities` (`id`, `title`, `subject`, `class_target`, `date`, `status`, `teacher`, `completed_rate`)
VALUES 
  ('ACT-01', 'Interactive Phonics Matching Game', 'Phonics & Reading', 'Grade 1 Starters', 'Today', 'Active Now', 'Teacher Sovannary Long', 65),
  ('ACT-02', 'Group Roleplay: Ordering in a Restaurant', 'Speaking & Listening', 'Grade 4 Primary', 'Today', 'Active Now', 'Teacher Sophea Heng', 80),
  ('ACT-03', 'Grammar Speed Challenge: Irregular Verbs', 'Grammar & Mechanics', 'Grade 7 English', 'Tomorrow', 'Scheduled', 'Teacher Michael Davies', 0),
  ('ACT-04', 'IELTS Writing Task 2 Mock Essay Outline', 'Academic Writing', 'Grade 11 Upper Secondary', 'Yesterday', 'Completed', 'Teacher David Miller', 100);

-- 2. Homework Table
CREATE TABLE IF NOT EXISTS `homework` (
  `id` VARCHAR(32) NOT NULL PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `grade` VARCHAR(50) NOT NULL DEFAULT 'Grade 4',
  `subject` VARCHAR(120) NOT NULL DEFAULT 'English',
  `class_code` VARCHAR(50) NULL,
  `due_date` VARCHAR(100) NOT NULL DEFAULT 'Tomorrow at 05:00 PM',
  `assigned_by` VARCHAR(120) NOT NULL DEFAULT 'Teacher Sophea Heng',
  `submitted_count` INT NOT NULL DEFAULT 0,
  `total_count` INT NOT NULL DEFAULT 24,
  `status` ENUM('In Progress', 'Completed', 'Scheduled') NOT NULL DEFAULT 'In Progress',
  `max_score` DECIMAL(5,2) DEFAULT 100.00,
  `instructions` TEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed initial homework if empty
INSERT IGNORE INTO `homework` (`id`, `title`, `grade`, `subject`, `class_code`, `due_date`, `assigned_by`, `submitted_count`, `total_count`, `status`, `max_score`, `instructions`)
VALUES 
  ('HW-01', 'Grade 4 Reading Comprehension Passage: The Mekong Dolphin', 'Grade 4', 'Reading & Comprehension', 'ENG-G4-A', 'Tomorrow at 05:00 PM', 'Teacher Sophea Heng', 21, 24, 'In Progress', 25.00, 'Read the passage and answer questions 1 to 5.'),
  ('HW-02', 'Grade 8 English Essay: My Community in Phnom Penh', 'Grade 8', 'Grammar & Composition', 'ENG-G8-B', 'Friday, Nov 07', 'Teacher Michael Davies', 18, 26, 'In Progress', 50.00, 'Write a 200-word descriptive essay about your neighbourhood.'),
  ('HW-03', 'Grade 2 Phonics Letter Sound Tracing & Matching', 'Grade 2', 'Phonics & Alphabet', 'ENG-G2-PHO', 'Completed', 'Teacher Sovannary Long', 22, 22, 'Completed', 20.00, 'Complete the matching exercises on page 14.'),
  ('HW-04', 'Grade 11 Past Continuous vs Past Simple Drills', 'Grade 11', 'Grammar Lab', 'ENG-G11-ADV', 'Monday, Nov 10', 'Teacher David Miller', 8, 25, 'Scheduled', 40.00, 'Complete worksheet exercises A and B.');

-- 3. Homework Submissions Table
CREATE TABLE IF NOT EXISTS `homework_submissions` (
  `id` VARCHAR(32) NOT NULL PRIMARY KEY,
  `homework_id` VARCHAR(32) NOT NULL,
  `student_id` VARCHAR(32) NOT NULL,
  `file_name` VARCHAR(255) NULL,
  `notes` TEXT NULL,
  `score` DECIMAL(5,2) NULL,
  `status` ENUM('Pending', 'Submitted', 'Graded') NOT NULL DEFAULT 'Submitted',
  `submitted_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_hw_id` (`homework_id`),
  INDEX `idx_hw_student` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed sample submission
INSERT IGNORE INTO `homework_submissions` (`id`, `homework_id`, `student_id`, `file_name`, `notes`, `score`, `status`)
VALUES 
  ('SUB-001', 'HW-01', 'STU-1020', 'dara_mekong_dolphin.pdf', 'Completed on time.', 24.00, 'Graded');

-- 4. Settings Table
CREATE TABLE IF NOT EXISTS `settings` (
  `setting_key` VARCHAR(80) NOT NULL PRIMARY KEY,
  `setting_value` LONGTEXT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed default settings
INSERT IGNORE INTO `settings` (`setting_key`, `setting_value`)
VALUES 
  ('center_name', 'ECC English Learning Center'),
  ('center_khmer_name', 'មជ្ឈមណ្ឌលភាសាអង់គ្លេស អ៊ីស៊ីស៊ី'),
  ('academic_year', '2026-2027'),
  ('current_term', 'Term 4'),
  ('contact_phone', '+855 12 888 999'),
  ('contact_email', 'admissions@ecc.edu.kh'),
  ('address', 'St 271, Sangkat Boeng Tumpun, Khan Meanchey, Phnom Penh'),
  ('currency', 'USD'),
  ('tuition_default', '100.00');

