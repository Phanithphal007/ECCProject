<?php
/**
 * ECC EduManage — Stage 2: Database Khmer UTF-8 Encoding Restoration
 * Restores 51 corrupted Khmer fields to genuine UTF-8 text using parameterized PDO updates.
 * Preserves all primary keys, foreign keys, relationships, and uncorrupted records.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';

try {
    $pdo = Database::getConnection();
    
    // Ensure PDO is strictly communicating via utf8mb4
    $pdo->exec("SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci");

    echo "======================================================================\n";
    echo "STAGE 2: EXECUTING DATABASE KHMER UTF-8 RESTORATION\n";
    echo "======================================================================\n\n";

    $pdo->beginTransaction();

    $restoredCount = 0;

    // 1. STUDENTS TABLE (8 corrupted rows)
    $studentsKhmer = [
        'STU-1020' => 'ដារា សុខ',
        'STU-1021' => 'ចាន់ សុធា',
        'STU-1022' => 'មាស វិច្ឆិកា',
        'STU-1024' => 'សេង ពិសិដ្ឋ',
        'STU-1025' => 'លឹម រតនា',
        'STU-1026' => 'ពេជ្រ គុលាប',
        'STU-1027' => 'សុខ ដារ៉ា',
        'STU-1028' => 'សំ ចន្ទ្រា'
    ];

    $stmtStu = $pdo->prepare("UPDATE students SET khmer_name = :khmer WHERE id = :id");
    foreach ($studentsKhmer as $id => $khmer) {
        $stmtStu->execute([':khmer' => $khmer, ':id' => $id]);
        $restoredCount += $stmtStu->rowCount();
        echo "  [RESTORED] students.khmer_name: {$id} -> '{$khmer}'\n";
    }

    // 2. TEACHERS TABLE (4 corrupted rows)
    $teachersKhmer = [
        'TCH-01' => 'ហេង សុភា',
        'TCH-02' => 'ម៉ៃឃើល ដាវីស',
        'TCH-03' => 'ឡុង សុវណ្ណារី',
        'TCH-04' => 'ដេវីដ មីល័រ'
    ];

    $stmtTch = $pdo->prepare("UPDATE teachers SET khmer_name = :khmer WHERE id = :id");
    foreach ($teachersKhmer as $id => $khmer) {
        $stmtTch->execute([':khmer' => $khmer, ':id' => $id]);
        $restoredCount += $stmtTch->rowCount();
        echo "  [RESTORED] teachers.khmer_name: {$id} -> '{$khmer}'\n";
    }

    // 3. SUBJECTS TABLE (9 corrupted rows)
    $subjectsKhmer = [
        'SUB-ALPHABET' => 'អក្ខរក្រមអង់គ្លេស',
        'SUB-PHONICS' => 'សូរស័ព្ទភាសាអង់គ្លេស',
        'SUB-VOCABULARY' => 'វាក្យសព្ទភាសាអង់គ្លេស',
        'SUB-GRAMMAR' => 'វេយ្យាករណ៍ភាសាអង់គ្លេស',
        'SUB-READING' => 'ការអាននិងការយល់ដឹង',
        'SUB-WRITING' => 'ការសរសេរភាសាអង់គ្លេស',
        'SUB-LISTENING' => 'ការស្តាប់ភាសាអង់គ្លេស',
        'SUB-SPEAKING' => 'ការនិយាយនិងការបញ្ចេញសំឡេង',
        'SUB-COMMUNICATION' => 'ការប្រាស្រ័យទាក់ទងភាសាអង់គ្លេស'
    ];

    $stmtSub = $pdo->prepare("UPDATE subjects SET khmer_name = :khmer WHERE id = :id");
    foreach ($subjectsKhmer as $id => $khmer) {
        $stmtSub->execute([':khmer' => $khmer, ':id' => $id]);
        $restoredCount += $stmtSub->rowCount();
        echo "  [RESTORED] subjects.khmer_name: {$id} -> '{$khmer}'\n";
    }

    // 4. ANNOUNCEMENTS TABLE (3 rows * 2 cols = 6 values)
    $announcementsKhmer = [
        'ANN-01' => [
            'title' => 'កាលវិភាគប្រឡងឆមាសទី៤ នៃមជ្ឈមណ្ឌល ECC',
            'content' => 'ការប្រឡងឆមាសទី៤ នឹងប្រព្រឹត្តទៅចាប់ពីថ្ងៃទី ១០ ខែវិច្ឆិកា ឆ្នាំ២០២៦។ សូមអាណាព្យាបាលពិនិត្យមើលកាលវិភាគ និងមេរៀនរំលឹករបស់បុត្រធីតា។'
        ],
        'ANN-02' => [
            'title' => 'សេចក្តីជូនដំណឹងអំពីការឈប់សម្រាកពិធីបុណ្យអុំទូក',
            'content' => 'មជ្ឈមណ្ឌលភាសាអង់គ្លេស ECC នឹងឈប់សម្រាកពីថ្ងៃទី ២៦ ដល់ថ្ងៃទី ២៨ ខែវិច្ឆិកា ក្នុងឱកាសព្រះរាជពិធីបុណ្យអុំទូក។ ការសិក្សានឹងចាប់ផ្តើមឡើងវិញនៅថ្ងៃចន្ទ ទី២៩។'
        ],
        'ANN-03' => [
            'title' => 'ជំនួបពិភាក្សារវាងអាណាព្យាបាល និងលោកគ្រូអ្នកគ្រូ',
            'content' => 'សូមគោរពអញ្ជើញអាណាព្យាបាលទាំងអស់ចូលរួមក្នុងកម្មវិធីពិភាក្សាការវិវត្តន៍នៃការសិក្សានៅថ្ងៃសៅរ៍ វេលាម៉ោង ៩:០០ ព្រឹក នៅសាលប្រជុំធំ ECC។'
        ]
    ];

    $stmtAnn = $pdo->prepare("UPDATE announcements SET title_khmer = :title, content_khmer = :content WHERE id = :id");
    foreach ($announcementsKhmer as $id => $data) {
        $stmtAnn->execute([':title' => $data['title'], ':content' => $data['content'], ':id' => $id]);
        $restoredCount += 2;
        echo "  [RESTORED] announcements: {$id} -> '{$data['title']}'\n";
    }

    // 5. ASSESSMENT PERIODS TABLE (3 corrupted rows)
    $periodsKhmer = [
        'T2-MID-2026' => 'វគ្គទី ២ ប្រឡងឆមាស ២០២៦',
        'T3-FIN-2026' => 'វគ្គទី ៣ ប្រឡងបញ្ចប់វគ្គ ២០២៦',
        'T4-MID-2026' => 'វគ្គទី ៤ ប្រឡងឆមាស ២០២៦'
    ];

    $stmtPrd = $pdo->prepare("UPDATE assessment_periods SET name_khmer = :khmer WHERE id = :id");
    foreach ($periodsKhmer as $id => $khmer) {
        $stmtPrd->execute([':khmer' => $khmer, ':id' => $id]);
        $restoredCount += $stmtPrd->rowCount();
        echo "  [RESTORED] assessment_periods.name_khmer: {$id} -> '{$khmer}'\n";
    }

    // 6. STUDENT SCORES TABLE (3 rows * 2 cols = 6 values)
    $scoresKhmer = [
        'SCORE-STU-1020-CLS-G5-GRM-2026-11' => [
            'period_khmer' => 'វគ្គទី ៤ ប្រឡងឆមាស ២០២៦',
            'remarks_khmer' => "- ជាសិស្សមានអាកប្បកិរិយាល្អប្រសើរក្នុងការរៀនភាសាអង់គ្លេស\n- ការបញ្ចេញសំឡេងច្បាស់លាស់ និងមានទំនុកចិត្តក្នុងការសន្ទនា\n- បំពេញកិច្ចការផ្ទះបានល្អ និងចូលរួមសកម្មក្នុងថ្នាក់"
        ],
        'SCORE-STU-1021-CLS-G4-RED-2026-11' => [
            'period_khmer' => 'វគ្គទី ៤ ប្រឡងឆមាស ២០២៦',
            'remarks_khmer' => 'ពិន្ទុអានបឋមត្រូវបានបញ្ចូល។ ការវាយតម្លៃការនិយាយផ្ទាល់មាត់កំពុងរង់ចាំការបញ្ចប់ជាមួយគ្រូបរទេស។'
        ],
        'SCORE-STU-1023-CLS-G2-VOC-2026-11' => [
            'period_khmer' => 'វគ្គទី ៤ ប្រឡងឆមាស ២០២៦',
            'remarks_khmer' => 'ការចងចាំពាក្យបានល្អប្រសើរ និងការនិទានរឿងប្រកបដោយភាពច្នៃប្រឌិត។'
        ]
    ];

    $stmtScore = $pdo->prepare("UPDATE student_scores SET period_name_khmer = :period, teacher_remarks_khmer = :remarks WHERE id = :id");
    foreach ($scoresKhmer as $id => $data) {
        $stmtScore->execute([':period' => $data['period_khmer'], ':remarks' => $data['remarks_khmer'], ':id' => $id]);
        $restoredCount += 2;
        echo "  [RESTORED] student_scores: {$id} -> '{$data['period_khmer']}'\n";
    }

    // 7. SCORE ITEMS TABLE (15 corrupted rows)
    $itemKhmerTranslations = [
        'Attendance' => 'វត្តមាន',
        'Daily Observation' => 'ការសង្កេតប្រចាំថ្ងៃ',
        'Weekly Observation' => 'ការសង្កេតប្រចាំសប្តាហ៍',
        'Speaking & Oral Test' => 'ការធ្វើតេស្តផ្ទាល់មាត់',
        'Final Term Exam' => 'ការប្រឡងបញ្ចប់វគ្គ'
    ];

    $stmtItem = $pdo->prepare("UPDATE score_items SET name_khmer = :khmer WHERE id = :id");
    for ($i = 1; $i <= 15; $i++) {
        $nameStmt = $pdo->prepare("SELECT name FROM score_items WHERE id = :id");
        $nameStmt->execute([':id' => $i]);
        $itemName = $nameStmt->fetchColumn();
        if ($itemName && isset($itemKhmerTranslations[$itemName])) {
            $khmer = $itemKhmerTranslations[$itemName];
            $stmtItem->execute([':khmer' => $khmer, ':id' => $i]);
            $restoredCount += $stmtItem->rowCount();
            echo "  [RESTORED] score_items ID {$i} ({$itemName}) -> '{$khmer}'\n";
        }
    }

    // Commit Transaction
    $pdo->commit();
    echo "\n=== TRANSACTION COMMITTED SUCCESSFULLY ===\n";
    echo "Total values restored: {$restoredCount}\n\n";

} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
        echo "=== TRANSACTION ROLLED BACK DUE TO ERROR ===\n";
    }
    echo "Error: " . $e->getMessage() . "\n";
    exit(1);
}

