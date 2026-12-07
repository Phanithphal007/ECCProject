<?php
/**
 * EduManage ECC — Student Scores & Teacher Remarks API
 * 
 * Production-ready for hosting on InfinityFree with MySQL.
 * Fully supports permanent storage of English & Khmer teacher remarks,
 * assessment scores, and evaluation history.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/cors.php';
require_once dirname(__DIR__) . '/middleware/AuthMiddleware.php';

class ScoresController {
    private ?PDO $db;

    public function __construct() {
        require_once dirname(__DIR__) . '/config/database.php';
        try {
            $this->db = Database::getConnection();
        } catch (Throwable $e) {
            $this->db = null;
        }
    }

    private function getCurrentUser(): ?array {
        return AuthMiddleware::user();
    }

    private function requireAuthenticatedUser(): ?array {
        $user = $this->getCurrentUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['success' => false, 'error' => '401 Unauthorized: Authentication required.']);
            return null;
        }
        return $user;
    }

    private function requireStaffUser(): ?array {
        $user = $this->requireAuthenticatedUser();
        if (!$user) {
            return null;
        }
        if (!in_array($user['role'] ?? '', ['admin', 'teacher'], true)) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => '403 Forbidden: Only administrators and teachers can perform this action.']);
            return null;
        }
        return $user;
    }

    private function checkStudentAccess(string $studentId): bool {
        $user = $this->getCurrentUser();
        if (!$user) {
            return false;
        }

        if (in_array($user['role'], ['admin', 'teacher'], true)) {
            return true;
        }

        if ($user['role'] === 'student') {
            $ownId = $user['studentId'] ?? $user['student_id'] ?? '';
            if (!empty($ownId) && $studentId === $ownId) {
                return true;
            }
            $st = $this->db->prepare("SELECT id, student_id FROM students WHERE id = :id OR student_id = :sid LIMIT 1");
            $st->execute([':id' => $ownId, ':sid' => $ownId]);
            $sRow = $st->fetch(PDO::FETCH_ASSOC);
            if ($sRow) {
                if ($studentId === $sRow['id'] || $studentId === $sRow['student_id']) {
                    return true;
                }
            }
            return false;
        }

        if ($user['role'] === 'parent') {
            $st = $this->db->prepare("
                SELECT s.id, s.student_id 
                FROM parent_students ps
                JOIN students s ON (ps.student_id = s.id OR ps.student_id = s.student_id)
                WHERE ps.parent_user_id = :puid
            ");
            $st->execute([':puid' => $user['id']]);
            $children = $st->fetchAll(PDO::FETCH_ASSOC);

            foreach ($children as $c) {
                if ($c['id'] === $studentId || $c['student_id'] === $studentId) {
                    return true;
                }
            }
            return false;
        }

        return false;
    }

    public function handleRequest(): void {
        $method = $_SERVER['REQUEST_METHOD'];
        $rawAction = $_GET['action'] ?? ($_GET['id'] ?? '');
        $action = strtolower(str_replace('.php', '', trim((string)$rawAction)));

        try {
            if (!$this->db) {
                http_response_code(500);
                echo json_encode(['success' => false, 'error' => 'Database connection unavailable']);
                return;
            }

            if ($method === 'GET') {
                if ($action === 'periods') {
                    $this->getPeriods();
                } elseif ($action === 'history') {
                    $this->getStudentHistory();
                } elseif ($action === 'detail') {
                    $this->getScoreDetail();
                } elseif ($action === 'summary' || $action === 'roster') {
                    $this->getScoresSummary();
                } else {
                    $this->getStudentScores();
                }
            } elseif ($method === 'POST' || $method === 'PUT') {
                if ($action === 'generate-template') {
                    $this->generateTemplate();
                } elseif ($action === 'generate-missing') {
                    $this->generateMissingTemplates();
                } elseif ($action === 'create-period' || $action === 'periods') {
                    $this->createPeriod();
                } else {
                    $this->saveStudentScores();
                }
            } elseif ($method === 'DELETE') {
                if ($action === 'delete-period' || $action === 'periods') {
                    $this->deletePeriod();
                } else {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'error' => 'Unsupported DELETE action']);
                }
            } else {
                http_response_code(405);
                echo json_encode(['success' => false, 'error' => 'Method not allowed']);
            }
        } catch (Throwable $e) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
    }

    /**
     * Retrieve student scores & saved remarks
     */
    public function getStudentScores(): void {
        if (!$this->requireAuthenticatedUser()) {
            return;
        }
        $studentId = $_GET['studentId'] ?? '';
        $periodId = $_GET['periodId'] ?? null;
        $classId = $_GET['classId'] ?? null;

        if (empty($studentId)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'studentId is required']);
            return;
        }

        if (!$this->checkStudentAccess($studentId)) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => "403 Forbidden: You do not have permission to view scores for student '{$studentId}'."]);
            return;
        }

        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database connection unavailable']);
            return;
        }

        // Resolve canonical student id and student_id code
        $st = $this->db->prepare("SELECT id, student_id FROM students WHERE id = ? OR student_id = ? LIMIT 1");
        $st->execute([$studentId, $studentId]);
        $sRow = $st->fetch(PDO::FETCH_ASSOC);
        $canonicalId = $sRow ? $sRow['id'] : $studentId;
        $altId = $sRow ? ($sRow['student_id'] ?? '') : '';

        // If classId is omitted, find student's active enrollment class
        if (empty($classId)) {
            $eStmt = $this->db->prepare("
                SELECT class_id FROM enrollments
                WHERE (student_id = ? OR student_id = ?) AND status = 'Active'
                ORDER BY id DESC LIMIT 1
            ");
            $eStmt->execute([$canonicalId, $altId]);
            $classId = $eStmt->fetchColumn() ?: null;
        }

        $sql = "SELECT * FROM student_scores WHERE (student_id = :cid OR student_id = :aid)";
        $params = [':cid' => $canonicalId, ':aid' => $altId ?: $canonicalId];

        if ($periodId) {
            $sql .= " AND period_id = :period_id";
            $params[':period_id'] = $periodId;
        }
        if ($classId) {
            $sql .= " AND class_id = :class_id";
            $params[':class_id'] = $classId;
        }

        $sql .= " ORDER BY date_recorded DESC LIMIT 1";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $score = $stmt->fetch();

        if (!$score) {
            // Automatically generate template for student if enrolled
            require_once dirname(__DIR__) . '/services/AssessmentTemplateService.php';
            $generated = AssessmentTemplateService::generateTemplateForStudent($this->db, $canonicalId, $classId, $periodId);
            if ($generated) {
                echo json_encode(['success' => true, 'data' => $generated]);
                return;
            }

            echo json_encode(['success' => true, 'data' => null]);
            return;
        }

        // Fetch score items
        $itemStmt = $this->db->prepare("SELECT * FROM score_items WHERE score_id = :score_id ORDER BY sort_order ASC, id ASC");
        $itemStmt->execute([':score_id' => $score['id']]);
        $items = $itemStmt->fetchAll();

        if (empty($items)) {
            require_once dirname(__DIR__) . '/services/AssessmentTemplateService.php';
            $generated = AssessmentTemplateService::generateTemplateForStudent($this->db, $canonicalId, $score['class_id'], $score['period_id']);
            if ($generated) {
                echo json_encode(['success' => true, 'data' => $generated]);
                return;
            }
        }

        $formattedItems = array_map(function ($it) {
            $max = (float)($it['max_score'] ?? 0);
            $hasObt = $it['obtained_score'] !== null && $it['obtained_score'] !== '';
            $obtained = $hasObt ? (float)$it['obtained_score'] : null;
            $pct = null;
            $grade = null;
            if ($hasObt && $max > 0) {
                $pct = round(($obtained / $max) * 100, 2);
                if ($pct >= 90) $grade = 'A';
                elseif ($pct >= 80) $grade = 'B';
                elseif ($pct >= 70) $grade = 'C';
                elseif ($pct >= 60) $grade = 'D';
                else $grade = 'F';
            }
            return [
                'id' => (string)$it['id'],
                'name' => $it['name'],
                'nameKhmer' => $it['name_khmer'],
                'maxScore' => $max,
                'obtainedScore' => $obtained,
                'percentage' => $pct,
                'grade' => $grade,
                'isEntered' => $hasObt
            ];
        }, $items);

        $itemCount = count($formattedItems);
        $enteredCount = count(array_filter($formattedItems, fn($it) => $it['isEntered']));
        $isComplete = ($itemCount > 0 && $enteredCount === $itemCount);
        $hasAnyEntered = $enteredCount > 0;

        $totalMax = (float)($score['max_score'] ?? 100.00);
        $totalObtained = null;
        $percentage = null;
        $grade = null;
        $status = 'Pending';
        $scoreText = 'Not Recorded';

        if ($isComplete) {
            $totalObtained = array_sum(array_column($formattedItems, 'obtainedScore'));
            $percentage = $totalMax > 0 ? round(($totalObtained / $totalMax) * 100, 2) : 0.0;
            if ($percentage >= 90) $grade = 'A';
            elseif ($percentage >= 80) $grade = 'B';
            elseif ($percentage >= 70) $grade = 'C';
            elseif ($percentage >= 60) $grade = 'D';
            else $grade = 'F';
            $status = 'Evaluated';
            $scoreText = "{$totalObtained}/{$totalMax}";
        } elseif ($hasAnyEntered) {
            $status = 'Incomplete';
            $scoreText = 'Incomplete';
        }

        echo json_encode([
            'success' => true,
            'data' => [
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
            ]
        ]);
    }

    /**
     * Retrieve single score detail by score ID
     */
    public function getScoreDetail(): void {
        if (!$this->requireAuthenticatedUser()) {
            return;
        }
        $id = $_GET['id'] ?? '';
        if (empty($id)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'id is required']);
            return;
        }

        if (!$this->db) {
            echo json_encode(['success' => true, 'data' => null]);
            return;
        }

        $stmt = $this->db->prepare("SELECT * FROM student_scores WHERE id = :id LIMIT 1");
        $stmt->execute([':id' => $id]);
        $score = $stmt->fetch();

        if (!$score) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => "Score record '{$id}' not found"]);
            return;
        }

        if (!$this->checkStudentAccess($score['student_id'])) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => "403 Forbidden: You do not have permission to view this score record."]);
            return;
        }

        $itemStmt = $this->db->prepare("SELECT * FROM score_items WHERE score_id = :score_id ORDER BY sort_order ASC, id ASC");
        $itemStmt->execute([':score_id' => $score['id']]);
        $items = $itemStmt->fetchAll();

        $formattedItems = array_map(function ($it) {
            $max = (float)($it['max_score'] ?? 0);
            $hasObt = $it['obtained_score'] !== null && $it['obtained_score'] !== '';
            $obtained = $hasObt ? (float)$it['obtained_score'] : null;
            $pct = null;
            $grade = null;
            if ($hasObt && $max > 0) {
                $pct = round(($obtained / $max) * 100, 2);
                if ($pct >= 90) $grade = 'A';
                elseif ($pct >= 80) $grade = 'B';
                elseif ($pct >= 70) $grade = 'C';
                elseif ($pct >= 60) $grade = 'D';
                else $grade = 'F';
            }
            return [
                'id' => (string)$it['id'],
                'name' => $it['name'],
                'nameKhmer' => $it['name_khmer'],
                'maxScore' => $max,
                'obtainedScore' => $obtained,
                'percentage' => $pct,
                'grade' => $grade,
                'isEntered' => $hasObt
            ];
        }, $items);

        $itemCount = count($formattedItems);
        $enteredCount = count(array_filter($formattedItems, fn($it) => $it['isEntered']));
        $isComplete = ($itemCount > 0 && $enteredCount === $itemCount);
        $hasAnyEntered = $enteredCount > 0;

        $totalMax = (float)($score['max_score'] ?? 100.00);
        $totalObtained = null;
        $percentage = null;
        $grade = null;
        $status = 'Pending';
        $scoreText = 'Not Recorded';

        if ($isComplete) {
            $totalObtained = array_sum(array_column($formattedItems, 'obtainedScore'));
            $percentage = $totalMax > 0 ? round(($totalObtained / $totalMax) * 100, 2) : 0.0;
            if ($percentage >= 90) $grade = 'A';
            elseif ($percentage >= 80) $grade = 'B';
            elseif ($percentage >= 70) $grade = 'C';
            elseif ($percentage >= 60) $grade = 'D';
            else $grade = 'F';
            $status = 'Evaluated';
            $scoreText = "{$totalObtained}/{$totalMax}";
        } elseif ($hasAnyEntered) {
            $status = 'Incomplete';
            $scoreText = 'Incomplete';
        }

        echo json_encode([
            'success' => true,
            'data' => [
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
            ]
        ]);
    }

    /**
     * Get summary/roster of scores
     */
    public function getScoresSummary(): void {
        if (!$this->requireStaffUser()) {
            return;
        }
        $classId = $_GET['classId'] ?? null;
        $periodId = $_GET['periodId'] ?? null;

        if (!$this->db) {
            echo json_encode(['success' => true, 'data' => []]);
            return;
        }

        $sql = "
            SELECT 
                ss.id,
                ss.student_id as studentId,
                ss.class_id as classId,
                ss.period_id as periodId,
                ss.period_name as periodName,
                ss.total_score as totalScore,
                ss.max_score as maxScore,
                ss.percentage,
                ss.grade,
                ss.status,
                ss.date_recorded as dateRecorded
            FROM student_scores ss
            WHERE 1=1
        ";
        $params = [];
        if (!empty($classId)) {
            $sql .= " AND ss.class_id = :class_id";
            $params[':class_id'] = $classId;
        }
        if (!empty($periodId)) {
            $sql .= " AND ss.period_id = :period_id";
            $params[':period_id'] = $periodId;
        }
        $sql .= " ORDER BY ss.date_recorded DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $data = array_map(function($r) {
            $hasScore = $r['totalScore'] !== null;
            $totalMax = (float)($r['maxScore'] ?? 0);
            $totalObtained = $hasScore ? (float)$r['totalScore'] : null;
            return [
                'id' => $r['id'],
                'studentId' => $r['studentId'],
                'classId' => $r['classId'],
                'periodId' => $r['periodId'],
                'periodName' => $r['periodName'],
                'totalObtained' => $totalObtained,
                'totalMax' => $totalMax,
                'percentage' => $hasScore ? (float)($r['percentage'] ?? 0) : null,
                'grade' => $hasScore ? ($r['grade'] ?: '-') : null,
                'status' => $r['status'] ?: ($hasScore ? 'Evaluated' : 'Pending'),
                'hasScore' => $hasScore,
                'scoreText' => $hasScore ? "{$totalObtained}/{$totalMax}" : 'Not Recorded',
                'dateRecorded' => $r['dateRecorded']
            ];
        }, $rows);

        echo json_encode(['success' => true, 'data' => $data]);
    }

    /**
     * Save student scores & English/Khmer teacher remarks
     */
    public function saveStudentScores(): void {
        if (!$this->requireStaffUser()) {
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true);
        if (!$input) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid JSON payload']);
            return;
        }

        $studentId = trim((string)($input['studentId'] ?? ''));
        $periodId = trim((string)($input['periodId'] ?? 'T4-MID-2026'));
        $classId = trim((string)($input['classId'] ?? ''));

        if (empty($studentId)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'studentId is required']);
            return;
        }

        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database connection unavailable']);
            return;
        }

        // Validate student exists in students table
        $stChk = $this->db->prepare("SELECT id, name FROM students WHERE id = ? OR student_id = ? LIMIT 1");
        $stChk->execute([$studentId, $studentId]);
        $studentRow = $stChk->fetch(PDO::FETCH_ASSOC);
        if (!$studentRow) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => "Student '{$studentId}' not found."]);
            return;
        }
        $studentId = $studentRow['id'];

        // If classId is empty or default, resolve from enrollments
        if (empty($classId) || $classId === 'CLS-G1-ALP') {
            $enrChk = $this->db->prepare("SELECT class_id FROM enrollments WHERE student_id = ? ORDER BY id ASC LIMIT 1");
            $enrChk->execute([$studentId]);
            $enrClass = $enrChk->fetchColumn();
            if ($enrClass) {
                $classId = $enrClass;
            } elseif (empty($classId)) {
                $classId = 'CLS-G1-ALP';
            }
        }

        // Calculate score metrics from items
        $totalMax = 0.0;
        $totalObtained = 0.0;
        $itemCount = 0;
        $allEvaluated = true;
        $hasAnyEntered = false;
        $processedItems = [];

        if (!empty($input['items']) && is_array($input['items'])) {
            foreach ($input['items'] as $idx => $it) {
                $name = trim((string)($it['name'] ?? ("Assessment " . ($idx + 1))));
                $nameKhmer = trim((string)($it['nameKhmer'] ?? $it['name_khmer'] ?? ''));
                $m = (float)($it['maxScore'] ?? $it['max_score'] ?? 0);
                
                $hasObtained = false;
                $o = null;
                if (array_key_exists('obtainedScore', $it) && $it['obtainedScore'] !== null && $it['obtainedScore'] !== '') {
                    $hasObtained = true;
                    $o = (float)$it['obtainedScore'];
                } elseif (array_key_exists('obtained_score', $it) && $it['obtained_score'] !== null && $it['obtained_score'] !== '') {
                    $hasObtained = true;
                    $o = (float)$it['obtained_score'];
                }
                
                if ($m > 0) {
                    $totalMax += $m;
                    if ($hasObtained) {
                        $totalObtained += $o;
                        $itemCount++;
                        $hasAnyEntered = true;
                        $itemRatio = ($o / $m) * 100;
                        if ($itemRatio >= 90) $itemGrade = 'A';
                        elseif ($itemRatio >= 80) $itemGrade = 'B';
                        elseif ($itemRatio >= 70) $itemGrade = 'C';
                        elseif ($itemRatio >= 60) $itemGrade = 'D';
                        else $itemGrade = 'F';
                    } else {
                        $itemGrade = null;
                        $allEvaluated = false;
                    }
                } else {
                    $itemGrade = $it['grade'] ?? '-';
                    $allEvaluated = false;
                }

                $processedItems[] = [
                    'name' => $name,
                    'nameKhmer' => $nameKhmer,
                    'maxScore' => $m,
                    'obtainedScore' => $o,
                    'grade' => $itemGrade,
                    'sortOrder' => $idx + 1
                ];
            }
        }

        $totalInputItems = !empty($input['items']) && is_array($input['items']) ? count($input['items']) : 0;
        $isComplete = ($totalInputItems > 0 && $allEvaluated && $itemCount === $totalInputItems);

        if ($isComplete && $totalMax > 0) {
            $percentage = round(($totalObtained / $totalMax) * 100, 2);
            if ($percentage >= 90) $grade = 'A';
            elseif ($percentage >= 80) $grade = 'B';
            elseif ($percentage >= 70) $grade = 'C';
            elseif ($percentage >= 60) $grade = 'D';
            else $grade = 'F';
            $finalTotalScore = $totalObtained;
            $status = 'Evaluated';
        } else {
            // Missing score(s): Mark as In Progress. Never treat NULL as zero or failing grade!
            $percentage = null;
            $grade = null;
            $finalTotalScore = null;
            $status = $hasAnyEntered ? 'In Progress' : 'Pending';
        }

        $this->db->beginTransaction();

        try {
            $scoreId = $input['id'] ?? null;
            if (!$scoreId || str_starts_with($scoreId, 'NEW-') || str_starts_with($scoreId, 'PREVIEW-')) {
                $scoreId = "SCORE-{$studentId}-" . ($classId ?: 'GEN') . "-{$periodId}";
            }

            $stmt = $this->db->prepare("
                INSERT INTO student_scores (
                    id, student_id, class_id, period_id, period_name, period_name_khmer,
                    academic_year, class_name, course, teacher, date_recorded,
                    total_score, max_score, percentage, grade, status, submission_date,
                    teacher_remarks, teacher_remarks_khmer
                ) VALUES (
                    :id, :student_id, :class_id, :period_id, :period_name, :period_name_khmer,
                    :academic_year, :class_name, :course, :teacher, :date_recorded,
                    :total_score, :max_score, :percentage, :grade, :status, :submission_date,
                    :teacher_remarks, :teacher_remarks_khmer
                ) ON DUPLICATE KEY UPDATE
                    period_name = VALUES(period_name),
                    period_name_khmer = VALUES(period_name_khmer),
                    academic_year = VALUES(academic_year),
                    class_name = VALUES(class_name),
                    course = VALUES(course),
                    teacher = VALUES(teacher),
                    date_recorded = VALUES(date_recorded),
                    total_score = VALUES(total_score),
                    max_score = VALUES(max_score),
                    percentage = VALUES(percentage),
                    grade = VALUES(grade),
                    status = VALUES(status),
                    submission_date = VALUES(submission_date),
                    teacher_remarks = VALUES(teacher_remarks),
                    teacher_remarks_khmer = VALUES(teacher_remarks_khmer),
                    updated_at = CURRENT_TIMESTAMP
            ");

            $stmt->execute([
                ':id' => $scoreId,
                ':student_id' => $studentId,
                ':class_id' => $classId,
                ':period_id' => $periodId,
                ':period_name' => $input['periodName'] ?? 'Term 4 Mid-Term Assessment 2026',
                ':period_name_khmer' => $input['periodNameKhmer'] ?? 'វគ្គទី ៤ ប្រឡងឆមាស ២០២៦',
                ':academic_year' => $input['academicYear'] ?? '2026-2027',
                ':class_name' => $input['className'] ?? '',
                ':course' => $input['course'] ?? '',
                ':teacher' => $input['teacher'] ?? '',
                ':date_recorded' => $input['dateRecorded'] ?? date('Y-m-d'),
                ':total_score' => $finalTotalScore,
                ':max_score' => $totalMax,
                ':percentage' => $percentage,
                ':grade' => $grade,
                ':status' => $status,
                ':submission_date' => date('Y-m-d'),
                ':teacher_remarks' => $input['teacherRemarks'] ?? '',
                ':teacher_remarks_khmer' => $input['teacherRemarksKhmer'] ?? ''
            ]);

            // Replace items
            $delStmt = $this->db->prepare("DELETE FROM score_items WHERE score_id = :score_id");
            $delStmt->execute([':score_id' => $scoreId]);

            if (!empty($processedItems)) {
                $insItem = $this->db->prepare("
                    INSERT INTO score_items (
                        score_id, name, name_khmer, max_score, obtained_score, grade, sort_order
                    ) VALUES (
                        :score_id, :name, :name_khmer, :max_score, :obtained_score, :grade, :sort_order
                    )
                ");

                foreach ($processedItems as $it) {
                    $insItem->execute([
                        ':score_id' => $scoreId,
                        ':name' => $it['name'],
                        ':name_khmer' => $it['nameKhmer'],
                        ':max_score' => $it['maxScore'],
                        ':obtained_score' => $it['obtainedScore'],
                        ':grade' => $it['grade'],
                        ':sort_order' => $it['sortOrder']
                    ]);
                }
            }

            $this->db->commit();

            echo json_encode([
                'success' => true,
                'message' => 'Scores and teacher remarks saved successfully',
                'data' => array_merge($input, [
                    'id' => $scoreId,
                    'studentId' => $studentId,
                    'classId' => $classId,
                    'totalScore' => $finalTotalScore,
                    'maxScore' => $totalMax,
                    'percentage' => $percentage,
                    'grade' => $grade,
                    'status' => $status,
                    'hasScore' => ($finalTotalScore !== null),
                    'scoreText' => ($finalTotalScore !== null) ? "{$finalTotalScore}/{$totalMax}" : 'Not Recorded',
                    'metrics' => [
                        'totalMax' => $totalMax,
                        'totalObtained' => $finalTotalScore,
                        'percentage' => $percentage,
                        'grade' => $grade,
                        'isValid' => ($finalTotalScore !== null),
                        'itemCount' => $itemCount
                    ]
                ])
            ]);
        } catch (Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    /**
     * Get student score history
     */
    public function getStudentHistory(): void {
        if (!$this->requireAuthenticatedUser()) {
            return;
        }
        $studentId = $_GET['studentId'] ?? '';
        $classId = $_GET['classId'] ?? null;

        if (empty($studentId)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'studentId is required']);
            return;
        }

        if (!$this->checkStudentAccess($studentId)) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => "403 Forbidden: You do not have permission to view score history for student '{$studentId}'."]);
            return;
        }

        if (!$this->db) {
            echo json_encode(['success' => true, 'data' => []]);
            return;
        }

        $sql = "SELECT * FROM student_scores WHERE student_id = :student_id";
        $params = [':student_id' => $studentId];
        if ($classId) {
            $sql .= " AND class_id = :class_id";
            $params[':class_id'] = $classId;
        }
        $sql .= " ORDER BY date_recorded DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $scores = $stmt->fetchAll();

        $history = [];
        foreach ($scores as $s) {
            $itemStmt = $this->db->prepare("SELECT * FROM score_items WHERE score_id = :score_id ORDER BY sort_order ASC, id ASC");
            $itemStmt->execute([':score_id' => $s['id']]);
            $items = $itemStmt->fetchAll();

            $hasScoresEntered = $s['total_score'] !== null;
            $totalObtained = $hasScoresEntered ? (float)$s['total_score'] : null;
            $totalMax = (float)($s['max_score'] ?? 0);
            $percentage = $hasScoresEntered ? (float)$s['percentage'] : null;

            $history[] = [
                'id' => $s['id'],
                'studentId' => $s['student_id'],
                'classId' => $s['class_id'],
                'periodId' => $s['period_id'],
                'periodName' => $s['period_name'],
                'periodNameKhmer' => $s['period_name_khmer'],
                'academicYear' => $s['academic_year'],
                'className' => $s['class_name'],
                'course' => $s['course'],
                'teacher' => $s['teacher'],
                'dateRecorded' => $s['date_recorded'],
                'totalScore' => $totalObtained,
                'maxScore' => $totalMax,
                'percentage' => $percentage,
                'grade' => $hasScoresEntered ? $s['grade'] : null,
                'status' => $s['status'] ?? ($hasScoresEntered ? 'Evaluated' : 'Pending'),
                'hasScore' => $hasScoresEntered,
                'scoreText' => $hasScoresEntered ? "{$totalObtained}/{$totalMax}" : 'Not Recorded',
                'teacherRemarks' => $s['teacher_remarks'] ?? '',
                'teacherRemarksKhmer' => $s['teacher_remarks_khmer'] ?? '',
                'items' => array_map(function ($it) {
                    return [
                        'id' => (string)$it['id'],
                        'name' => $it['name'],
                        'nameKhmer' => $it['name_khmer'],
                        'maxScore' => (float)$it['max_score'],
                        'obtainedScore' => $it['obtained_score'] !== null ? (float)$it['obtained_score'] : null
                    ];
                }, $items)
            ];
        }

        echo json_encode(['success' => true, 'data' => $history]);
    }

    /**
     * Generate template for student on demand (Admin/Teacher only)
     * Strictly protects historical evaluated scores.
     */
    public function generateTemplate(): void {
        if (!$this->requireStaffUser()) {
            return;
        }

        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database connection unavailable']);
            return;
        }

        require_once dirname(__DIR__) . '/services/AssessmentTemplateService.php';

        $input = json_decode(file_get_contents('php://input'), true) ?? [];
        $studentId = trim((string)($input['studentId'] ?? ($_GET['studentId'] ?? '')));
        $classId = trim((string)($input['classId'] ?? ($_GET['classId'] ?? '')));
        $periodId = trim((string)($input['periodId'] ?? ($_GET['periodId'] ?? '')));
        $force = !empty($input['force']);

        if (empty($studentId)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'studentId is required']);
            return;
        }

        // Resolve student
        $st = $this->db->prepare("SELECT id, student_id FROM students WHERE id = ? OR student_id = ? LIMIT 1");
        $st->execute([$studentId, $studentId]);
        $sRow = $st->fetch(PDO::FETCH_ASSOC);
        $canonicalId = $sRow ? $sRow['id'] : $studentId;
        $altId = $sRow ? ($sRow['student_id'] ?? '') : '';

        // If classId is omitted, find student's active enrollment class
        if (empty($classId)) {
            $eStmt = $this->db->prepare("
                SELECT class_id FROM enrollments
                WHERE (student_id = ? OR student_id = ?) AND status = 'Active'
                ORDER BY id DESC LIMIT 1
            ");
            $eStmt->execute([$canonicalId, $altId]);
            $classId = $eStmt->fetchColumn() ?: null;
        }

        $period = !empty($periodId) ? null : AssessmentTemplateService::getCurrentPeriod($this->db);
        $resolvedPeriodId = $periodId ?: ($period['id'] ?? 'T4-MID-2026');

        if (empty($classId)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => "Cannot generate assessment template: Student '{$canonicalId}' is not enrolled in an active class."]);
            return;
        }

        // Check if existing score record exists
        $chk = $this->db->prepare("
            SELECT * FROM student_scores 
            WHERE (student_id = ? OR student_id = ?) AND class_id = ? AND period_id = ?
            LIMIT 1
        ");
        $chk->execute([$canonicalId, $altId ?: $canonicalId, $classId, $resolvedPeriodId]);
        $existing = $chk->fetch(PDO::FETCH_ASSOC);

        if ($existing) {
            // Check if scores have been entered
            $hasEvaluatedScores = $existing['total_score'] !== null;
            if (!$hasEvaluatedScores) {
                $itemChk = $this->db->prepare("SELECT COUNT(*) FROM score_items WHERE score_id = ? AND obtained_score IS NOT NULL");
                $itemChk->execute([$existing['id']]);
                $hasEvaluatedScores = ((int)$itemChk->fetchColumn()) > 0;
            }

            if ($hasEvaluatedScores) {
                // If historical scores exist: PRESERVE! Do not overwrite!
                http_response_code(409);
                echo json_encode([
                    'success' => false,
                    'error' => 'Cannot overwrite assessment: This student already has saved evaluation records. Historical scores are protected and preserved.'
                ]);
                return;
            }

            // Existing unentered score record: reset to standard 5 rows totaling 100
            $template = AssessmentTemplateService::resetUnenteredTemplate($this->db, $existing['id']);
        } else {
            // No score header exists yet: generate default template
            $template = AssessmentTemplateService::generateTemplateForStudent($this->db, $canonicalId, $classId, $resolvedPeriodId);
        }

        if (!$template) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => "Could not generate assessment template for student '{$canonicalId}'."]);
            return;
        }

        echo json_encode([
            'success' => true,
            'message' => 'Standard 5-row assessment template (100 pts) generated successfully',
            'data' => $template
        ]);
    }

    /**
     * Generate missing assessment templates for all enrolled students
     */
    public function generateMissingTemplates(): void {
        if (!$this->requireStaffUser()) {
            return;
        }

        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database connection unavailable']);
            return;
        }

        require_once dirname(__DIR__) . '/services/AssessmentTemplateService.php';
        $result = AssessmentTemplateService::generateMissingTemplatesForEnrolledStudents($this->db);

        echo json_encode([
            'success' => true,
            'message' => "Generated {$result['count']} missing assessment templates for current period {$result['periodId']}.",
            'data' => $result
        ]);
    }

    /**
     * Get assessment periods enriched with live score statistics
     */
    public function getPeriods(): void {
        if (!$this->requireAuthenticatedUser()) {
            return;
        }

        $totalStudents = (int)$this->db->query("SELECT COUNT(*) FROM students WHERE status = 'Active'")->fetchColumn();
        $stmt = $this->db->query("
            SELECT 
                ap.*,
                COALESCE(stats.tested_count, 0) AS tested_count,
                stats.avg_score
            FROM assessment_periods ap
            LEFT JOIN (
                SELECT 
                    period_id,
                    COUNT(DISTINCT CASE WHEN total_score IS NOT NULL THEN student_id END) AS tested_count,
                    ROUND(AVG(CASE WHEN total_score IS NOT NULL THEN percentage END), 1) AS avg_score
                FROM student_scores
                GROUP BY period_id
            ) stats ON stats.period_id = ap.id
            ORDER BY ap.is_current DESC, ap.created_at DESC
        ");
        $periods = $stmt->fetchAll();

        echo json_encode([
            'success' => true,
            'data' => array_map(function ($p) use ($totalStudents) {
                $tested = (int)($p['tested_count'] ?? 0);
                $isCurrent = (bool)($p['is_current'] ?? false);
                return [
                    'id' => $p['id'],
                    'name' => $p['name'],
                    'nameKhmer' => $p['name_khmer'],
                    'academicYear' => $p['academic_year'],
                    'isCurrent' => $isCurrent,
                    'testedStudents' => $tested,
                    'totalStudents' => $totalStudents,
                    'avgScore' => $p['avg_score'] !== null ? (float)$p['avg_score'] : null,
                    'status' => $isCurrent ? 'Ongoing' : ($tested > 0 ? 'Graded' : 'Scheduled'),
                    'createdAt' => $p['created_at'] ?? null
                ];
            }, $periods)
        ]);
    }

    /**
     * Create a new assessment period (Admin/Teacher)
     */
    public function createPeriod(): void {
        if (!$this->requireStaffUser()) {
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?? [];
        $name = trim((string)($input['name'] ?? $input['title'] ?? ''));
        if ($name === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Assessment period title is required.']);
            return;
        }

        $nameKhmer = trim((string)($input['nameKhmer'] ?? $input['name_khmer'] ?? $name));
        $academicYear = trim((string)($input['academicYear'] ?? $input['academic_year'] ?? '2026-2027'));
        $isCurrent = !empty($input['isCurrent']) ? 1 : 0;

        $slug = strtoupper(preg_replace('/[^A-Za-z0-9]+/', '-', substr($name, 0, 12)));
        $id = !empty($input['id']) ? trim((string)$input['id']) : ('PRD-' . trim($slug, '-') . '-' . rand(100, 999));

        $this->db->beginTransaction();
        try {
            if ($isCurrent === 1) {
                $this->db->exec("UPDATE assessment_periods SET is_current = 0");
            }
            $stmt = $this->db->prepare("
                INSERT INTO assessment_periods (id, name, name_khmer, academic_year, is_current, created_at)
                VALUES (?, ?, ?, ?, ?, NOW())
            ");
            $stmt->execute([$id, $name, $nameKhmer, $academicYear, $isCurrent]);
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }

        $totalStudents = (int)$this->db->query("SELECT COUNT(*) FROM students WHERE status = 'Active'")->fetchColumn();
        http_response_code(201);
        echo json_encode([
            'success' => true,
            'message' => 'Assessment period created successfully.',
            'data' => [
                'id' => $id,
                'name' => $name,
                'nameKhmer' => $nameKhmer,
                'academicYear' => $academicYear,
                'isCurrent' => (bool)$isCurrent,
                'testedStudents' => 0,
                'totalStudents' => $totalStudents,
                'avgScore' => null,
                'status' => $isCurrent ? 'Ongoing' : 'Scheduled',
                'createdAt' => date('Y-m-d H:i:s')
            ]
        ]);
    }

    /**
     * Delete an assessment period safely if no recorded scores depend on it
     */
    public function deletePeriod(): void {
        $user = $this->requireAuthenticatedUser();
        if (!$user) return;
        if (($user['role'] ?? '') !== 'admin') {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => '403 Forbidden: Only administrators can delete assessment periods.']);
            return;
        }

        $id = trim((string)($_GET['id'] ?? ''));
        if ($id === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Period ID is required.']);
            return;
        }

        $cntStmt = $this->db->prepare("SELECT COUNT(*) FROM student_scores WHERE period_id = ? AND total_score IS NOT NULL");
        $cntStmt->execute([$id]);
        if ((int)$cntStmt->fetchColumn() > 0) {
            http_response_code(409);
            echo json_encode(['success' => false, 'error' => 'Cannot delete assessment period with recorded student scores.']);
            return;
        }

        $this->db->prepare("DELETE FROM assessment_periods WHERE id = ?")->execute([$id]);
        echo json_encode(['success' => true, 'message' => 'Assessment period removed successfully.']);
    }
}

$controller = new ScoresController();
$controller->handleRequest();

