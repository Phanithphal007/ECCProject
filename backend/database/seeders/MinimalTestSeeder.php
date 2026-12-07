<?php
/**
 * ECC EduManage — Minimal Database Seeder
 * 
 * Idempotent script for testing missing relationships and verifying
 * period-teacher assignments without duplicating existing data.
 * 
 * Rules:
 * - Reuses existing students, teachers, classes, and subjects.
 * - Max 1 new test student (STU-9901).
 * - Max 1 new test parent (USR-PARENT-TEST).
 * - Maximum idempotency using INSERT IGNORE and transactions.
 * - Does not overwrite existing production records.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';

try {
    $pdo = Database::getConnection();
    $pdo->beginTransaction();

    echo "==> Starting ECC EduManage Minimal Test Seeder...\n";

    // 1. Link existing classes to matching teaching periods (if currently NULL)
    $periodMappings = [
        'CLS-G1-ALP' => 'PRD-MORN',
        'CLS-G1-PHO' => 'PRD-MORN',
        'CLS-G4-RED' => 'PRD-MORN',
        'CLS-G2-VOC' => 'PRD-AFTN',
        'CLS-G5-GRM' => 'PRD-AFTN',
        'CLS-G8-SPK' => 'PRD-EVEN',
    ];

    foreach ($periodMappings as $classId => $periodId) {
        $stmt = $pdo->prepare("UPDATE classes SET period_id = :pid WHERE id = :cid AND (period_id IS NULL OR period_id = '')");
        $stmt->execute([':pid' => $periodId, ':cid' => $classId]);
    }
    echo "  [✓] Linked existing classes to teaching periods.\n";

    // 2. Populate period_teachers table idempotently
    $periodTeachers = [
        ['id' => 'PT-01', 'period_id' => 'PRD-MORN', 'teacher_id' => 'TCH-03', 'assigned_days' => 'Monday – Friday'],
        ['id' => 'PT-02', 'period_id' => 'PRD-MORN', 'teacher_id' => 'TCH-01', 'assigned_days' => 'Monday – Friday'],
        ['id' => 'PT-03', 'period_id' => 'PRD-AFTN', 'teacher_id' => 'TCH-01', 'assigned_days' => 'Monday – Friday'],
        ['id' => 'PT-04', 'period_id' => 'PRD-AFTN', 'teacher_id' => 'TCH-02', 'assigned_days' => 'Monday, Wednesday, Friday'],
        ['id' => 'PT-05', 'period_id' => 'PRD-EVEN', 'teacher_id' => 'TCH-02', 'assigned_days' => 'Monday – Friday'],
        ['id' => 'PT-06', 'period_id' => 'PRD-WKND', 'teacher_id' => 'TCH-04', 'assigned_days' => 'Saturday & Sunday'],
    ];

    $ptStmt = $pdo->prepare("
        INSERT INTO period_teachers (id, period_id, teacher_id, assigned_days, status, created_at, updated_at)
        VALUES (:id, :period_id, :teacher_id, :assigned_days, 'Active', NOW(), NOW())
        ON DUPLICATE KEY UPDATE assigned_days = VALUES(assigned_days), status = 'Active'
    ");

    foreach ($periodTeachers as $pt) {
        $ptStmt->execute($pt);
    }
    echo "  [✓] Populated period_teachers relationships.\n";

    // 3. Add 1 isolated test student (STU-9901) if not already existing
    $testStudentId = 'STU-9901';
    $checkStudent = $pdo->prepare("SELECT id FROM students WHERE id = :id LIMIT 1");
    $checkStudent->execute([':id' => $testStudentId]);

    if (!$checkStudent->fetch()) {
        $insertStudent = $pdo->prepare("
            INSERT INTO students (
                id, student_id, name, khmer_name, gender, dob, grade, english_level,
                guardian_name, guardian_phone, student_phone, address, notes,
                attendance_rate, tuition_status, status, avatar, join_date, tuition_fee, created_at, updated_at
            ) VALUES (
                :id, '209901', 'Rithy Test Sok', 'សុខ រិទ្ធី (តេស្ត)', 'Male', '2015-05-10', 'Grade 1', 'Beginner',
                'Dara Test Father', '+855 12 999 001', '+855 12 999 002', 'Toul Kork, Phnom Penh', 'Test verification record',
                100.00, 'Paid', 'Active', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150', '2026-02-01', 100.00, NOW(), NOW()
            )
        ");
        $insertStudent->execute([':id' => $testStudentId]);
        echo "  [✓] Inserted test student STU-9901.\n";

        // Enroll test student into CLS-G1-ALP
        $enroll = $pdo->prepare("
            INSERT INTO enrollments (class_id, student_id, status, enrolled_at)
            VALUES ('CLS-G1-ALP', :sid, 'Active', NOW())
            ON DUPLICATE KEY UPDATE status = 'Active'
        ");
        $enroll->execute([':sid' => $testStudentId]);
        echo "  [✓] Enrolled test student into CLS-G1-ALP.\n";
    } else {
        echo "  [-] Test student STU-9901 already exists. Skipping.\n";
    }

    // 4. Add 1 isolated test parent user account if not already existing
    $testParentId = 'USR-PARENT-TEST';
    $checkParent = $pdo->prepare("SELECT id FROM users WHERE id = :id LIMIT 1");
    $checkParent->execute([':id' => $testParentId]);

    if (!$checkParent->fetch()) {
        $insertParent = $pdo->prepare("
            INSERT INTO users (
                id, username, name, khmer_name, email, phone, role, status, avatar, password_hash, created_at, updated_at
            ) VALUES (
                :id, 'test.parent', 'Dara Test Father', 'ឪពុក តេស្ត', 'test.parent@edumanage.kh', '+855 12 999 001',
                'parent', 'Active', 'https://ui-avatars.com/api/?name=Dara+Test+Father&background=4f46e5&color=fff',
                :pwd, NOW(), NOW()
            )
        ");
        $insertParent->execute([
            ':id' => $testParentId,
            ':pwd' => password_hash('123456', PASSWORD_DEFAULT),
        ]);
        echo "  [✓] Inserted test parent USR-PARENT-TEST.\n";

        // Link parent to test student in parent_students
        $link = $pdo->prepare("
            INSERT INTO parent_students (parent_user_id, student_id, relationship, created_at)
            VALUES (:pid, :sid, 'Father', NOW())
        ");
        $link->execute([':pid' => $testParentId, ':sid' => $testStudentId]);
        echo "  [✓] Linked test parent to test student in parent_students.\n";
    } else {
        echo "  [-] Test parent USR-PARENT-TEST already exists. Skipping.\n";
    }

    $pdo->commit();
    echo "==> Minimal Test Seeder completed successfully!\n";

} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    echo "[ERROR] Seeder failed: " . $e->getMessage() . "\n";
    exit(1);
}
