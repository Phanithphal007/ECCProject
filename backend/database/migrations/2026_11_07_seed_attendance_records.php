<?php
/**
 * Seed realistic attendance history for enrolled students
 * ECC EduManage — Stage 4
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';

try {
    $pdo = Database::getConnection();

    $dates = ['2026-11-06', '2026-11-05', '2026-11-04', '2026-11-03', '2026-11-02', '2026-10-31', '2026-10-30', '2026-10-29', '2026-10-28', '2026-10-27'];

    $records = [
        // STU-1020 (Dara Sok) - CLS-G1-ALP
        ['STU-1020', 'CLS-G1-ALP', '2026-11-06', 'Present', 'Active engagement in reading circle', 'Teacher Sovannary Long'],
        ['STU-1020', 'CLS-G1-ALP', '2026-11-05', 'Present', 'Mastered alphabet flashcard review', 'Teacher Sovannary Long'],
        ['STU-1020', 'CLS-G1-ALP', '2026-11-04', 'Present', 'Arrived on time and completed warmup', 'Teacher Sovannary Long'],
        ['STU-1020', 'CLS-G1-ALP', '2026-11-03', 'Late', '10 min traffic delay, caught up quickly', 'Teacher Sovannary Long'],
        ['STU-1020', 'CLS-G1-ALP', '2026-11-02', 'Present', 'Excellent pronunciation in phonics drill', 'Teacher Sovannary Long'],
        ['STU-1020', 'CLS-G1-ALP', '2026-10-31', 'Present', 'Completed letter handwriting practice', 'Teacher Sovannary Long'],
        ['STU-1020', 'CLS-G1-ALP', '2026-10-30', 'Present', 'Helpful with peer reading activities', 'Teacher Sovannary Long'],
        ['STU-1020', 'CLS-G1-ALP', '2026-10-29', 'Present', 'Full participation in song & story', 'Teacher Sovannary Long'],

        // STU-1021 (Sothea Chan) - CLS-G4-RED
        ['STU-1021', 'CLS-G4-RED', '2026-11-06', 'Present', 'Answered comprehension questions well', 'Teacher Sophea Heng'],
        ['STU-1021', 'CLS-G4-RED', '2026-11-05', 'Present', 'Active in group reading discussion', 'Teacher Sophea Heng'],
        ['STU-1021', 'CLS-G4-RED', '2026-11-04', 'Present', 'Completed workbook chapter 4', 'Teacher Sophea Heng'],
        ['STU-1021', 'CLS-G4-RED', '2026-11-03', 'Present', 'On time and very focused', 'Teacher Sophea Heng'],
        ['STU-1021', 'CLS-G4-RED', '2026-11-02', 'Late', '5 min rain delay', 'Teacher Sophea Heng'],
        ['STU-1021', 'CLS-G4-RED', '2026-10-31', 'Present', 'Shared vocabulary definitions', 'Teacher Sophea Heng'],

        // STU-1022 (Vicheka Meas) - CLS-G8-SPK
        ['STU-1022', 'CLS-G8-SPK', '2026-11-06', 'Present', 'Delivered 2-minute speech presentation', 'Teacher Michael Davies'],
        ['STU-1022', 'CLS-G8-SPK', '2026-11-05', 'Absent', 'Guardian informed center of illness', 'Teacher Michael Davies'],
        ['STU-1022', 'CLS-G8-SPK', '2026-11-04', 'Present', 'Practiced debate rebuttal arguments', 'Teacher Michael Davies'],
        ['STU-1022', 'CLS-G8-SPK', '2026-11-03', 'Present', 'Good vocabulary usage in conversation', 'Teacher Michael Davies'],
    ];

    $stmt = $pdo->prepare("
        INSERT INTO attendance (student_id, class_id, attendance_date, status, remarks, recorded_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())
        ON DUPLICATE KEY UPDATE status = VALUES(status), remarks = VALUES(remarks)
    ");

    $count = 0;
    foreach ($records as $r) {
        // Check if existing record on this date
        $chk = $pdo->prepare("SELECT id FROM attendance WHERE student_id = ? AND class_id = ? AND attendance_date = ?");
        $chk->execute([$r[0], $r[1], $r[2]]);
        if (!$chk->fetchColumn()) {
            $stmt->execute($r);
            $count++;
        }
    }

    echo "SUCCESS: Seeded {$count} attendance records into MySQL.\n";
} catch (Throwable $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    exit(1);
}

