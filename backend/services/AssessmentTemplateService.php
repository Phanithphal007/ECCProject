<?php
/**
 * EduManage ECC — Assessment Template Service
 * 
 * Automatically generates standard 5-row assessment breakdown templates (total 100 max score)
 * upon student registration, class enrollment, or on-demand template initialization.
 * 
 * Guarantees:
 * 1. Default 5 items matching ECC standards totaling 100 maximum score.
 * 2. Unentered scores store obtained_score = NULL (never treated as 0 or failing grade).
 * 3. Idempotent: Never overwrites or duplicates existing score records or items.
 * 4. Preserves Khmer Unicode characters cleanly in UTF-8.
 */

declare(strict_types=1);

class AssessmentTemplateService {

    /**
     * Standard grade scale:
     * 90–100% = A
     * 80–89.99% = B
     * 70–79.99% = C
     * 60–69.99% = D
     * Below 60% = F
     */
    public static function getGradeFromPercentage(?float $percentage): ?string {
        if ($percentage === null) {
            return null;
        }
        if ($percentage >= 90.0) return 'A';
        if ($percentage >= 80.0) return 'B';
        if ($percentage >= 70.0) return 'C';
        if ($percentage >= 60.0) return 'D';
        return 'F';
    }

    /**
     * Standard 5-row default assessment breakdown template
     * Total Maximum Score: 10 + 15 + 20 + 30 + 25 = 100
     */
    public static function getDefaultTemplateItems(): array {
        return [
            [
                'name' => 'Attendance',
                'name_khmer' => 'វត្តមាន',
                'max_score' => 10.00,
                'sort_order' => 1
            ],
            [
                'name' => 'Daily Conversation',
                'name_khmer' => 'ការសន្ទនាជាប្រចាំថ្ងៃ',
                'max_score' => 15.00,
                'sort_order' => 2
            ],
            [
                'name' => 'Weekly Conversation',
                'name_khmer' => 'ការសន្ទនាជាប្រចាំសប្តាហ៍',
                'max_score' => 20.00,
                'sort_order' => 3
            ],
            [
                'name' => 'Test with Foreign Teacher',
                'name_khmer' => 'ការធ្វើតេស្តជាមួយបរទេស',
                'max_score' => 30.00,
                'sort_order' => 4
            ],
            [
                'name' => 'Final Exam',
                'name_khmer' => 'ប្រឡងបញ្ចប់',
                'max_score' => 25.00,
                'sort_order' => 5
            ]
        ];
    }

    /**
     * Get active current assessment period or latest
     */
    public static function getCurrentPeriod(PDO $db): ?array {
        $stmt = $db->query("SELECT * FROM assessment_periods WHERE is_current = 1 LIMIT 1");
        $period = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$period) {
            $stmt = $db->query("SELECT * FROM assessment_periods ORDER BY created_at DESC LIMIT 1");
            $period = $stmt->fetch(PDO::FETCH_ASSOC);
        }
        return $period ?: [
            'id' => 'T4-MID-2026',
            'name' => 'Term 4 Mid-Term Assessment 2026',
            'name_khmer' => 'វគ្គទី ៤ ប្រឡងឆមាស ២០២៦',
            'academic_year' => '2026-2027',
            'is_current' => 1
        ];
    }

    /**
     * Generate template for a single student and class
     * 
     * @return array|null Returns score record array or null on failure
     */
    public static function generateTemplateForStudent(
        PDO $db,
        string $studentId,
        ?string $classId = null,
        ?string $periodId = null
    ): ?array {
        // 1. Resolve student
        $st = $db->prepare("SELECT id, student_id, name, khmer_name FROM students WHERE id = ? OR student_id = ? LIMIT 1");
        $st->execute([$studentId, $studentId]);
        $student = $st->fetch(PDO::FETCH_ASSOC);
        if (!$student) {
            return null;
        }
        $actualStudentId = $student['id'];

        // 2. Resolve assessment period
        if (!empty($periodId)) {
            $pStmt = $db->prepare("SELECT * FROM assessment_periods WHERE id = ? LIMIT 1");
            $pStmt->execute([$periodId]);
            $period = $pStmt->fetch(PDO::FETCH_ASSOC);
        }
        if (empty($period)) {
            $period = self::getCurrentPeriod($db);
        }
        $resolvedPeriodId = $period['id'] ?? 'T4-MID-2026';

        // 3. Resolve class information
        $classRow = null;
        if (!empty($classId)) {
            $cStmt = $db->prepare("
                SELECT c.id, c.name, c.academic_year, c.grade_level,
                       s.name AS subject_name,
                       t.name AS teacher_name
                FROM classes c
                LEFT JOIN subjects s ON c.subject_id = s.id
                LEFT JOIN teachers t ON c.teacher_id = t.id
                WHERE c.id = ?
                LIMIT 1
            ");
            $cStmt->execute([$classId]);
            $classRow = $cStmt->fetch(PDO::FETCH_ASSOC);
        }

        if (!$classRow) {
            // Find student's active enrollment
            $eStmt = $db->prepare("
                SELECT c.id, c.name, c.academic_year, c.grade_level,
                       s.name AS subject_name,
                       t.name AS teacher_name
                FROM enrollments e
                INNER JOIN classes c ON e.class_id = c.id
                LEFT JOIN subjects s ON c.subject_id = s.id
                LEFT JOIN teachers t ON c.teacher_id = t.id
                WHERE (e.student_id = ? OR e.student_id = ?) AND e.status = 'Active'
                ORDER BY e.id DESC
                LIMIT 1
            ");
            $eStmt->execute([$actualStudentId, $studentId]);
            $classRow = $eStmt->fetch(PDO::FETCH_ASSOC);
        }

        // If no valid class found or enrolled, do NOT create an incorrectly linked record
        if (!$classRow) {
            return null;
        }

        $resolvedClassId = $classRow['id'];
        $className = $classRow['name'] ?? 'Class ' . $resolvedClassId;
        $courseName = $classRow['subject_name'] ?? $className;
        $teacherName = $classRow['teacher_name'] ?? 'Class Teacher';
        $academicYear = $classRow['academic_year'] ?? ($period['academic_year'] ?? '2026-2027');

        // 4. Check for existing score header
        $checkStmt = $db->prepare("
            SELECT * FROM student_scores 
            WHERE (student_id = :student_id OR student_id = :student_code) 
              AND class_id = :class_id 
              AND period_id = :period_id 
            LIMIT 1
        ");
        $checkStmt->execute([
            ':student_id' => $actualStudentId,
            ':student_code' => $student['student_id'] ?? $actualStudentId,
            ':class_id' => $resolvedClassId,
            ':period_id' => $resolvedPeriodId
        ]);
        $existingScore = $checkStmt->fetch(PDO::FETCH_ASSOC);

        $defaultItems = self::getDefaultTemplateItems();
        $totalMax = array_sum(array_column($defaultItems, 'max_score')); // 100.00

        if ($existingScore) {
            $scoreId = $existingScore['id'];

            // Check if score items exist
            $itemCountStmt = $db->prepare("SELECT COUNT(*) FROM score_items WHERE score_id = ?");
            $itemCountStmt->execute([$scoreId]);
            $itemCount = (int)$itemCountStmt->fetchColumn();

            if ($itemCount === 0) {
                // Populate default template items if empty
                $insItem = $db->prepare("
                    INSERT INTO score_items (
                        score_id, name, name_khmer, max_score, obtained_score, grade, sort_order
                    ) VALUES (
                        :score_id, :name, :name_khmer, :max_score, NULL, NULL, :sort_order
                    )
                ");
                foreach ($defaultItems as $it) {
                    $insItem->execute([
                        ':score_id' => $scoreId,
                        ':name' => $it['name'],
                        ':name_khmer' => $it['name_khmer'],
                        ':max_score' => $it['max_score'],
                        ':sort_order' => $it['sort_order']
                    ]);
                }
            }

            return self::fetchFormattedScore($db, $scoreId);
        }

        // 5. Create new score header with Pending status and NULL obtained score
        $scoreId = "SCORE-{$actualStudentId}-{$resolvedClassId}-{$resolvedPeriodId}";

        $insHeader = $db->prepare("
            INSERT INTO student_scores (
                id, student_id, class_id, period_id, period_name, period_name_khmer,
                academic_year, class_name, course, teacher, date_recorded,
                total_score, max_score, percentage, grade, status, submission_date,
                teacher_remarks, teacher_remarks_khmer, created_at, updated_at
            ) VALUES (
                :id, :student_id, :class_id, :period_id, :period_name, :period_name_khmer,
                :academic_year, :class_name, :course, :teacher, :date_recorded,
                NULL, :max_score, NULL, NULL, 'Pending', NULL,
                NULL, NULL, NOW(), NOW()
            )
        ");

        $insHeader->execute([
            ':id' => $scoreId,
            ':student_id' => $actualStudentId,
            ':class_id' => $resolvedClassId,
            ':period_id' => $resolvedPeriodId,
            ':period_name' => $period['name'] ?? 'Term 4 Mid-Term Assessment 2026',
            ':period_name_khmer' => $period['name_khmer'] ?? 'វគ្គទី ៤ ប្រឡងឆមាស ២០២៦',
            ':academic_year' => $academicYear,
            ':class_name' => $className,
            ':course' => $courseName,
            ':teacher' => $teacherName,
            ':date_recorded' => date('Y-m-d'),
            ':max_score' => $totalMax
        ]);

        // Insert the 5 default items with obtained_score = NULL
        $insItem = $db->prepare("
            INSERT INTO score_items (
                score_id, name, name_khmer, max_score, obtained_score, grade, sort_order
            ) VALUES (
                :score_id, :name, :name_khmer, :max_score, NULL, NULL, :sort_order
            )
        ");

        foreach ($defaultItems as $it) {
            $insItem->execute([
                ':score_id' => $scoreId,
                ':name' => $it['name'],
                ':name_khmer' => $it['name_khmer'],
                ':max_score' => $it['max_score'],
                ':sort_order' => $it['sort_order']
            ]);
        }

        return self::fetchFormattedScore($db, $scoreId);
    }

    /**
     * Generate missing assessment templates for all currently enrolled students
     */
    public static function generateMissingTemplatesForEnrolledStudents(PDO $db): array {
        $period = self::getCurrentPeriod($db);
        $periodId = $period['id'] ?? 'T4-MID-2026';

        // Find all active enrollments without an assessment record for the current period
        $query = "
            SELECT DISTINCT e.student_id, e.class_id, s.name as student_name, c.name as class_name
            FROM enrollments e
            INNER JOIN students s ON e.student_id = s.id
            INNER JOIN classes c ON e.class_id = c.id
            WHERE e.status = 'Active'
              AND NOT EXISTS (
                  SELECT 1 FROM student_scores ss
                  WHERE ss.student_id = e.student_id
                    AND ss.class_id = e.class_id
                    AND ss.period_id = :period_id
              )
            ORDER BY s.name ASC
        ";

        $stmt = $db->prepare($query);
        $stmt->execute([':period_id' => $periodId]);
        $missing = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $generated = [];
        foreach ($missing as $row) {
            $res = self::generateTemplateForStudent($db, $row['student_id'], $row['class_id'], $periodId);
            if ($res) {
                $generated[] = [
                    'studentId' => $row['student_id'],
                    'studentName' => $row['student_name'],
                    'classId' => $row['class_id'],
                    'className' => $row['class_name'],
                    'scoreId' => $res['id']
                ];
            }
        }

        return [
            'periodId' => $periodId,
            'count' => count($generated),
            'generated' => $generated
        ];
    }

    /**
     * Safe Admin action: Reset or regenerate default 5-row template for unentered score records.
     * STRICTLY PRESERVES evaluated scores. Returns null if historical scores exist.
     */
    public static function resetUnenteredTemplate(PDO $db, string $scoreId): ?array {
        $stmt = $db->prepare("SELECT * FROM student_scores WHERE id = ? LIMIT 1");
        $stmt->execute([$scoreId]);
        $score = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$score) {
            return null;
        }

        // Check if any evaluation scores exist
        if ($score['total_score'] !== null) {
            // Evaluated score: strictly preserve!
            return null;
        }

        // Check if any score items have entered scores
        $itemStmt = $db->prepare("SELECT COUNT(*) FROM score_items WHERE score_id = ? AND obtained_score IS NOT NULL");
        $itemStmt->execute([$scoreId]);
        if ((int)$itemStmt->fetchColumn() > 0) {
            // Evaluated score items exist: strictly preserve!
            return null;
        }

        // Safe to reset template to standard 5 rows
        $db->beginTransaction();
        try {
            $delStmt = $db->prepare("DELETE FROM score_items WHERE score_id = ?");
            $delStmt->execute([$scoreId]);

            $defaultItems = self::getDefaultTemplateItems();
            $totalMax = array_sum(array_column($defaultItems, 'max_score')); // 100.00

            $updStmt = $db->prepare("
                UPDATE student_scores 
                SET max_score = :max_score, total_score = NULL, percentage = NULL, grade = NULL, status = 'Pending', updated_at = NOW()
                WHERE id = :id
            ");
            $updStmt->execute([':max_score' => $totalMax, ':id' => $scoreId]);

            $insItem = $db->prepare("
                INSERT INTO score_items (
                    score_id, name, name_khmer, max_score, obtained_score, grade, sort_order
                ) VALUES (
                    :score_id, :name, :name_khmer, :max_score, NULL, NULL, :sort_order
                )
            ");

            foreach ($defaultItems as $it) {
                $insItem->execute([
                    ':score_id' => $scoreId,
                    ':name' => $it['name'],
                    ':name_khmer' => $it['name_khmer'],
                    ':max_score' => $it['max_score'],
                    ':sort_order' => $it['sort_order']
                ]);
            }

            $db->commit();
            return self::fetchFormattedScore($db, $scoreId);
        } catch (Throwable $e) {
            $db->rollBack();
            return null;
        }
    }

    /**
     * Fetch formatted score object with items
     */
    public static function fetchFormattedScore(PDO $db, string $scoreId): ?array {
        $stmt = $db->prepare("SELECT * FROM student_scores WHERE id = ? LIMIT 1");
        $stmt->execute([$scoreId]);
        $score = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$score) {
            return null;
        }

        $itemStmt = $db->prepare("SELECT * FROM score_items WHERE score_id = ? ORDER BY sort_order ASC, id ASC");
        $itemStmt->execute([$scoreId]);
        $items = $itemStmt->fetchAll(PDO::FETCH_ASSOC);

        $formattedItems = array_map(function ($it) {
            $max = (float)($it['max_score'] ?? 0);
            $hasObt = $it['obtained_score'] !== null && $it['obtained_score'] !== '';
            $obtained = $hasObt ? (float)$it['obtained_score'] : null;
            $percentage = null;
            $grade = null;

            if ($hasObt && $max > 0) {
                $percentage = round(($obtained / $max) * 100, 2);
                $grade = self::getGradeFromPercentage($percentage);
            }

            return [
                'id' => (string)$it['id'],
                'name' => $it['name'],
                'nameKhmer' => $it['name_khmer'],
                'maxScore' => $max,
                'obtainedScore' => $obtained,
                'percentage' => $percentage,
                'grade' => $grade,
                'isEntered' => $hasObt
            ];
        }, $items);

        $itemCount = count($formattedItems);
        $enteredCount = count(array_filter($formattedItems, fn($it) => $it['isEntered']));
        $hasAnyEntered = $enteredCount > 0;
        $isComplete = ($itemCount > 0 && $enteredCount === $itemCount);

        $totalMax = (float)($score['max_score'] ?? 100.0);
        if ($totalMax <= 0 && $itemCount > 0) {
            $totalMax = array_sum(array_column($formattedItems, 'maxScore'));
        }

        $totalObtained = null;
        $percentage = null;
        $grade = null;
        $status = 'Pending';
        $scoreText = 'Not Recorded';

        if ($isComplete) {
            $totalObtained = array_sum(array_column($formattedItems, 'obtainedScore'));
            $percentage = $totalMax > 0 ? round(($totalObtained / $totalMax) * 100, 2) : 0.0;
            $grade = self::getGradeFromPercentage($percentage);
            $status = 'Evaluated';
            $scoreText = "{$totalObtained}/{$totalMax}";
        } elseif ($hasAnyEntered) {
            $status = 'Incomplete';
            $scoreText = 'Incomplete';
        }

        return [
            'id' => $score['id'],
            'studentId' => $score['student_id'],
            'classId' => $score['class_id'],
            'periodId' => $score['period_id'],
            'periodName' => $score['period_name'],
            'periodNameKhmer' => $score['period_name_khmer'],
            'academicYear' => $score['academic_year'],
            'className' => $score['class_name'],
            'course' => $score['course'],
            'teacher' => $score['teacher'],
            'dateRecorded' => $score['date_recorded'],
            'totalScore' => $totalObtained,
            'maxScore' => $totalMax,
            'percentage' => $percentage,
            'grade' => $grade,
            'status' => $status,
            'hasScore' => $isComplete,
            'isComplete' => $isComplete,
            'scoreText' => $scoreText,
            'teacherRemarks' => $score['teacher_remarks'] ?? '',
            'teacherRemarksKhmer' => $score['teacher_remarks_khmer'] ?? '',
            'items' => $formattedItems
        ];
    }
}

