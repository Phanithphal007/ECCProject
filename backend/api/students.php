<?php
/**
 * EduManage ECC — Students API Endpoint
 * Handles GET, POST, PUT, DELETE, and Bulk Operations for student administration.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/cors.php';
require_once dirname(__DIR__) . '/config/cloudinary.php';
require_once dirname(__DIR__) . '/services/StudentIdService.php';

class StudentController {
    private ?PDO $db;

    public function __construct() {
        require_once dirname(__DIR__) . '/config/database.php';
        try {
            $this->db = Database::getConnection();
        } catch (Throwable $e) {
            $this->db = null; // graceful fallback for offline/client state
        }
    }

    public function handleRequest(): void {
        require_once dirname(__DIR__) . '/middleware/RoleMiddleware.php';
        
        $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        $id = $_GET['id'] ?? null;
        $action = $_GET['action'] ?? null;

        // Dedicated sub-actions
        if ($action === 'next-id') {
            RoleMiddleware::requireStaff();
            $this->getNextStudentId();
            return;
        }

        if ($action === 'upload-signature') {
            // Only authenticated Staff (Admin or Teacher) can obtain Cloudinary upload signatures
            RoleMiddleware::requireStaff();
            if ($method !== 'POST' && $method !== 'GET') {
                http_response_code(405);
                header('Content-Type: application/json; charset=UTF-8');
                echo json_encode(['success' => false, 'error' => 'Method not allowed for upload signature. Use POST or GET.']);
                return;
            }
            $this->getUploadSignature();
            return;
        }

        if ($method === 'GET') {
            RoleMiddleware::requireStaff();
        } else {
            RoleMiddleware::requireAdmin();
        }

        try {
            if (!$this->db) {
                http_response_code(500);
                echo json_encode(['success' => false, 'error' => 'Database service temporarily unavailable.']);
                return;
            }

            switch ($method) {
                case 'GET':
                    $this->getStudents($id);
                    break;
                case 'POST':
                    $this->createStudent();
                    break;
                case 'PUT':
                    if ($action === 'bulk-status') {
                        $this->bulkUpdateStatus();
                    } elseif ($action === 'bulk-assign') {
                        $this->bulkAssignClass();
                    } elseif ($action === 'archive') {
                        $this->archiveStudent($id);
                    } else {
                        $this->updateStudent($id);
                    }
                    break;
                case 'DELETE':
                    if ($action === 'bulk-delete') {
                        $this->bulkDeleteStudents();
                    } else {
                        $this->deleteStudent($id);
                    }
                    break;
                default:
                    http_response_code(405);
                    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
            }
        } catch (Throwable $e) {
            error_log("[Student Next ID Error] " . $e->getMessage());
            http_response_code(500);
            $isDev = defined('APP_ENV') && APP_ENV === 'development';
            $errorMsg = $isDev ? $e->getMessage() : 'Unable to generate next Student ID. Please refresh and try again.';
            echo json_encode(['success' => false, 'error' => $errorMsg]);
        }
    }

    private static function normalizeStudentStatus(?string $status): ?string {
        if ($status === null || $status === '') return null;
        if ($status === 'Inactive') return 'Withdrawn';
        $allowed = ['Active', 'Probation', 'Graduated', 'Withdrawn', 'Archived'];
        return in_array($status, $allowed, true) ? $status : 'Active';
    }

    private function buildBaseStudentQuery(): string {
        return "
            SELECT 
                s.*,
                COALESCE(pay.total_paid, 0) AS total_paid,
                pay.last_payment_date,
                enr.primary_class_id,
                enr.enrolled_class_ids,
                cls.name AS primary_class_name,
                cls.code AS primary_class_code,
                cls.subject_id AS primary_subject_id,
                subj.name AS primary_subject_name,
                cls.teacher_id AS primary_teacher_id,
                tch.name AS primary_teacher_name,
                ls.score_id, ls.score_class_id, ls.score_period_id, ls.score_period_name,
                ls.total_score, ls.max_score, ls.score_percentage, ls.score_grade, ls.score_status,
                ls.score_date_recorded,
                (
                    SELECT COUNT(*) FROM `attendance` a
                    WHERE a.student_id = s.id OR (s.student_id IS NOT NULL AND a.student_id = s.student_id)
                ) AS att_total,
                (
                    SELECT COALESCE(SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END), 0) FROM `attendance` a
                    WHERE a.student_id = s.id OR (s.student_id IS NOT NULL AND a.student_id = s.student_id)
                ) AS att_present,
                (
                    SELECT COALESCE(SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END), 0) FROM `attendance` a
                    WHERE a.student_id = s.id OR (s.student_id IS NOT NULL AND a.student_id = s.student_id)
                ) AS att_late,
                (
                    SELECT COALESCE(SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END), 0) FROM `attendance` a
                    WHERE a.student_id = s.id OR (s.student_id IS NOT NULL AND a.student_id = s.student_id)
                ) AS att_absent,
                (
                    SELECT COALESCE(SUM(CASE WHEN a.status IN ('Excused', 'Permission') THEN 1 ELSE 0 END), 0) FROM `attendance` a
                    WHERE a.student_id = s.id OR (s.student_id IS NOT NULL AND a.student_id = s.student_id)
                ) AS att_excused
            FROM `students` s
            LEFT JOIN (
                SELECT student_id, SUM(amount) AS total_paid, MAX(payment_date) AS last_payment_date
                FROM `student_payments`
                GROUP BY student_id
            ) pay ON pay.student_id = s.id
            LEFT JOIN (
                SELECT e.student_id,
                       SUBSTRING_INDEX(GROUP_CONCAT(e.class_id ORDER BY e.enrolled_at DESC, e.id DESC), ',', 1) AS primary_class_id,
                       GROUP_CONCAT(DISTINCT e.class_id ORDER BY e.enrolled_at DESC, e.id DESC) AS enrolled_class_ids
                FROM `enrollments` e
                WHERE e.status = 'Active'
                GROUP BY e.student_id
            ) enr ON enr.student_id = s.id
            LEFT JOIN `classes` cls ON cls.id = enr.primary_class_id
            LEFT JOIN `subjects` subj ON subj.id = cls.subject_id
            LEFT JOIN `teachers` tch ON tch.id = cls.teacher_id
            LEFT JOIN (
                SELECT 
                    ss.student_id,
                    ss.id AS score_id,
                    ss.class_id AS score_class_id,
                    ss.period_id AS score_period_id,
                    ss.period_name AS score_period_name,
                    ss.total_score,
                    ss.max_score,
                    ss.percentage AS score_percentage,
                    ss.grade AS score_grade,
                    ss.status AS score_status,
                    ss.date_recorded AS score_date_recorded
                FROM `student_scores` ss
                WHERE ss.id = (
                    SELECT ss2.id 
                    FROM `student_scores` ss2 
                    WHERE ss2.student_id = ss.student_id 
                    ORDER BY ss2.date_recorded DESC, ss2.created_at DESC, ss2.id DESC 
                    LIMIT 1
                )
            ) ls ON s.id = ls.student_id
        ";
    }

    private function formatStudentRow(array $s): array {
        $s['studentId'] = $s['student_id'] ?? $s['id'];
        $s['studentCode'] = $s['student_id'] ?? $s['id'];
        $tuitionFee = (float)($s['tuition_fee'] ?: 100.00);
        $totalPaid = (float)$s['total_paid'];
        $balance = max(0.00, $tuitionFee - $totalPaid);

        if ($totalPaid >= $tuitionFee && $tuitionFee > 0) {
            $payStatus = 'Paid';
        } elseif ($totalPaid > 0) {
            $payStatus = 'Partial';
        } else {
            $payStatus = ($s['tuition_status'] === 'Overdue') ? 'Overdue' : 'Unpaid';
        }

        $s['khmerName'] = $s['khmer_name'];
        $s['guardianName'] = $s['guardian_name'];
        $s['guardianPhone'] = $s['guardian_phone'];
        $s['studentPhone'] = $s['student_phone'];
        $s['englishLevel'] = $s['english_level'];
        $s['joinDate'] = $s['join_date'];
        $s['tuitionFee'] = $tuitionFee;
        $s['totalTuition'] = $tuitionFee;
        $s['totalPaid'] = $totalPaid;
        $s['outstandingBalance'] = $balance;
        $s['lastPaymentDate'] = $s['last_payment_date'];
        $s['tuitionStatus'] = $payStatus;
        $s['paymentStatus'] = $payStatus;

        // Linked Class, Subject & Teacher from active enrollments
        $s['classId'] = $s['primary_class_id'] ?? null;
        $s['className'] = $s['primary_class_name'] ?? '';
        $s['classCode'] = $s['primary_class_code'] ?? null;
        $s['enrolledClassIds'] = !empty($s['enrolled_class_ids']) ? explode(',', $s['enrolled_class_ids']) : [];
        $s['subjectId'] = $s['primary_subject_id'] ?? null;
        $s['subject'] = $s['primary_subject_name'] ?? '';
        $s['teacherId'] = $s['primary_teacher_id'] ?? null;
        $s['teacher'] = $s['primary_teacher_name'] ?? '';

        $hasScore = !empty($s['score_id']) && $s['total_score'] !== null && isset($s['max_score']) && (float)$s['max_score'] > 0;
        $isInProgress = !empty($s['score_id']) && !$hasScore && ($s['score_status'] === 'In Progress');
        $totalObtained = $hasScore ? (float)$s['total_score'] : null;
        $totalMax = (float)($s['max_score'] ?? 100.00);
        $scorePercentage = $hasScore ? (float)$s['score_percentage'] : null;
        $scoreGrade = $hasScore ? ($s['score_grade'] ?: null) : null;
        $resolvedScoreStatus = $hasScore ? 'Evaluated' : ($isInProgress ? 'Incomplete' : 'Pending');
        $resolvedScoreText = $hasScore ? "{$totalObtained}/{$totalMax}" : ($isInProgress ? 'Incomplete' : 'Not Recorded');

        $s['scoreSummary'] = [
            'hasScore' => $hasScore,
            'isComplete' => $hasScore,
            'scoreId' => $s['score_id'] ?? null,
            'classId' => $s['score_class_id'] ?? $s['classId'],
            'periodId' => $s['score_period_id'] ?? null,
            'periodName' => $s['score_period_name'] ?? null,
            'totalObtained' => $totalObtained,
            'totalMax' => $totalMax,
            'percentage' => $scorePercentage,
            'grade' => $scoreGrade,
            'status' => $resolvedScoreStatus,
            'scoreText' => $resolvedScoreText,
            'dateRecorded' => $s['score_date_recorded'] ?? null
        ];
        $s['evaluationStatus'] = $resolvedScoreStatus;
        $s['scoreText'] = $resolvedScoreText;
        $s['scoreGrade'] = $scoreGrade;
        $s['scorePercentage'] = $scorePercentage;

        $attTotal = (int)($s['att_total'] ?? 0);
        if ($attTotal > 0) {
            $attPres = (int)($s['att_present'] ?? 0);
            $attLate = (int)($s['att_late'] ?? 0);
            $attExc = (int)($s['att_excused'] ?? 0);
            $s['attendanceRate'] = round((($attPres + ($attLate * 0.8) + ($attExc * 0.9)) / $attTotal) * 100, 1);
        } else {
            $s['attendanceRate'] = (float)($s['attendance_rate'] ?? 100.0);
        }
        $s['attendanceTotalSessions'] = $attTotal;

        // Optimized Cloudinary thumbnail URL (150x150 face-crop) for list & table views
        $s['avatarThumbnail'] = CloudinaryConfig::getThumbnailUrl($s['avatar'] ?? null, 150, 150);
        $s['avatar_thumbnail'] = $s['avatarThumbnail'];

        return $s;
    }

    /**
     * Read-only preview endpoint: Returns proposed next Student ID (YYYYNNNN)
     */
    private function getNextStudentId(): void {
        header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');
        header('Pragma: no-cache');
        header('Expires: 0');
        header('Content-Type: application/json; charset=UTF-8');
        try {
            $proposed = StudentIdService::peekNextStudentId($this->db);
            $year = StudentIdService::getCurrentYear();
            echo json_encode([
                'success' => true,
                'data' => [
                    'proposedStudentId' => $proposed,
                    'year' => $year,
                ]
            ]);
        } catch (Throwable $e) {
            error_log("[Student Next ID Error] " . $e->getMessage());
            http_response_code(500);
            $isDev = defined('APP_ENV') && APP_ENV === 'development';
            $errorMsg = $isDev ? $e->getMessage() : 'Unable to generate next Student ID. Please refresh and try again.';
            echo json_encode(['success' => false, 'error' => $errorMsg]);
        }
    }

    /**
     * Authorizes and signs direct client-to-Cloudinary upload for student photographs
     */
    private function getUploadSignature(): void {
        header('Content-Type: application/json; charset=UTF-8');
        try {
            $sig = CloudinaryConfig::createUploadSignature();
            echo json_encode(['success' => true, 'data' => $sig]);
        } catch (Throwable $e) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
    }

    private function getStudents(?string $id): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode([
                'success' => false,
                'error' => 'Database service temporarily unavailable.'
            ]);
            return;
        }

        if ($id) {
            $stmt = $this->db->prepare($this->buildBaseStudentQuery() . " WHERE s.id = ? OR s.student_id = ? LIMIT 1");
            $stmt->execute([$id, $id]);
            $student = $stmt->fetch();
            if ($student) {
                echo json_encode(['success' => true, 'data' => $this->formatStudentRow($student)]);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'error' => 'Student not found']);
            }
            return;
        }

        $query = $this->buildBaseStudentQuery() . " WHERE 1=1";
        $params = [];

        if (!empty($_GET['grade']) && $_GET['grade'] !== 'All') {
            $query .= " AND s.`grade` = ?";
            $params[] = $_GET['grade'];
        }
        if (!empty($_GET['status']) && $_GET['status'] !== 'All') {
            $normStatus = self::normalizeStudentStatus($_GET['status']);
            $query .= " AND s.`status` = ?";
            $params[] = $normStatus;
        }
        if (!empty($_GET['gender']) && $_GET['gender'] !== 'All') {
            $query .= " AND s.`gender` = ?";
            $params[] = $_GET['gender'];
        }
        if (!empty($_GET['class_id']) && $_GET['class_id'] !== 'All') {
            $query .= " AND EXISTS (SELECT 1 FROM `enrollments` ef WHERE ef.student_id = s.id AND ef.class_id = ? AND ef.status = 'Active')";
            $params[] = $_GET['class_id'];
        }
        if (!empty($_GET['search'])) {
            $q = '%' . trim($_GET['search']) . '%';
            $query .= " AND (s.`name` LIKE ? OR s.`khmer_name` LIKE ? OR s.`id` LIKE ? OR s.`student_id` LIKE ? OR s.`guardian_phone` LIKE ?)";
            $params[] = $q;
            $params[] = $q;
            $params[] = $q;
            $params[] = $q;
            $params[] = $q;
        }

        $query .= " ORDER BY s.`join_date` DESC, s.`name` ASC";
        $stmt = $this->db->prepare($query);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $students = array_map([$this, 'formatStudentRow'], $rows);
        echo json_encode(['success' => true, 'data' => $students]);
    }

    private function createStudent(): void {
        $input = json_decode(file_get_contents('php://input'), true);
        if (!$input) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid JSON payload']);
            return;
        }

        $firstName = trim($input['firstName'] ?? '');
        $lastName = trim($input['lastName'] ?? '');
        $name = trim($input['name'] ?? "$firstName $lastName");
        if (empty($name)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Student English name is required']);
            return;
        }

        $khmerFirstName = trim($input['khmerFirstName'] ?? '');
        $khmerLastName = trim($input['khmerLastName'] ?? '');
        $khmerName = trim($input['khmerName'] ?? $input['khmer_name'] ?? "$khmerFirstName $khmerLastName");

        $joinDate = $input['joinDate'] ?? date('Y-m-d');
        $gender = $input['gender'] ?? 'Male';
        $grade = $input['grade'] ?? 'Grade 1';
        $englishLevel = $input['englishLevel'] ?? $input['english_level'] ?? 'Beginner';
        $guardianName = $input['guardianName'] ?? $input['guardian_name'] ?? null;
        $guardianPhone = $input['guardianPhone'] ?? $input['guardian_phone'] ?? null;
        $studentPhone = $input['studentPhone'] ?? $input['student_phone'] ?? ($input['phone'] ?? null);
        $dob = !empty($input['dob']) ? $input['dob'] : (!empty($input['dateOfBirth']) ? $input['dateOfBirth'] : null);
        $address = $input['address'] ?? null;
        $notes = $input['notes'] ?? $input['academicRemarks'] ?? null;
        $status = self::normalizeStudentStatus($input['status'] ?? 'Active') ?? 'Active';
        $rawTuition = $input['paymentStatus'] ?? $input['payment_status'] ?? $input['tuitionStatus'] ?? $input['tuition_status'] ?? 'Unpaid';
        $tuitionStatus = in_array($rawTuition, ['Paid', 'Partial', 'Unpaid'], true) ? $rawTuition : 'Unpaid';
        $avatar = (!empty($input['avatar']) && is_string($input['avatar']) && trim($input['avatar']) !== '') ? trim($input['avatar']) : null;
        $attendanceRate = (float)($input['attendanceRate'] ?? 100.00);

        $classId = $input['classId'] ?? $input['class_id'] ?? null;
        if (empty($classId)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'An active English Class must be selected before registering a student.']);
            return;
        }

        // 1. Validate class status & load default class pricing columns
        $classStmt = $this->db->prepare("SELECT * FROM `classes` WHERE `id` = ?");
        $classStmt->execute([$classId]);
        $classRow = $classStmt->fetch();

        if (!$classRow) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Selected English Class was not found.']);
            return;
        }

        if ($classRow['status'] !== 'Active') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => "Cannot register student: Class '{$classRow['name']}' is not active."]);
            return;
        }

        // 2. Validate available capacity
        $countStmt = $this->db->prepare("SELECT COUNT(*) AS total FROM `enrollments` WHERE `class_id` = ? AND `status` = 'Active'");
        $countStmt->execute([$classId]);
        $currentEnrollment = (int)$countStmt->fetchColumn();
        $maxCapacity = (int)($classRow['capacity'] ?: 25);

        if ($currentEnrollment >= $maxCapacity) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => "Cannot register student: Class '{$classRow['name']}' has reached its maximum capacity of {$maxCapacity} students."]);
            return;
        }

        // 3. Begin database transaction with automatic retry on Student ID race collision
        $maxAttempts = 3;
        $attempt = 0;
        $success = false;
        $lastError = null;
        $studentId = null;
        $id = null;
        $lastCollidedSeq = null;

        // Ensure schema and counters table are ready before allocation
        StudentIdService::ensureSchemaReady($this->db);

        while ($attempt < $maxAttempts && !$success) {
            $attempt++;
            try {
                // If a previous attempt collided, ensure the next sequence starts strictly above it
                $minSeqOverride = ($lastCollidedSeq !== null) ? ($lastCollidedSeq + 1) : null;

                // Allocate official atomic Student ID (YYYYNNNN) with exclusive row locking.
                // Runs outside the registration transaction so the sequence increment is committed
                // immediately and never rolled back by downstream relational errors.
                $idAlloc = StudentIdService::allocateNextStudentId($this->db, null, $minSeqOverride);
                $studentId = $idAlloc['student_id'];
                $allocatedSeq = $idAlloc['sequence'];
                $id = 'STU-' . $studentId;

                // Primary key collision safety loop
                while (true) {
                    $chkId = $this->db->prepare("SELECT COUNT(*) FROM `students` WHERE `id` = ?");
                    $chkId->execute([$id]);
                    if ((int)$chkId->fetchColumn() === 0) {
                        break;
                    }
                    $id = 'STU-' . $studentId . '-' . rand(10, 99);
                }

                // Begin database transaction for student and relational tables
                $this->db->beginTransaction();

                // Prevent duplicate enrollment in the same class
                $dupStmt = $this->db->prepare("SELECT COUNT(*) FROM `enrollments` WHERE `class_id` = ? AND `student_id` = ?");
                $dupStmt->execute([$classId, $id]);
                if ((int)$dupStmt->fetchColumn() > 0) {
                    $this->db->rollBack();
                    http_response_code(409);
                    echo json_encode(['success' => false, 'error' => "This student is already enrolled in this English Class ({$classRow['name']})."]);
                    return;
                }
                $grade = $classRow['grade_level'] ?: ($input['grade'] ?? 'Grade 1');

                // Resolve agreed student fees: use explicit student input if provided, else class default pricing
                $clsTuition = (isset($classRow['tuition_fee']) && $classRow['tuition_fee'] !== null && $classRow['tuition_fee'] !== '')
                    ? round((float)$classRow['tuition_fee'], 2)
                    : null;
                $clsBook = isset($classRow['book_fee']) ? round((float)$classRow['book_fee'], 2) : 0.00;
                $clsReg = isset($classRow['registration_fee']) ? round((float)$classRow['registration_fee'], 2) : 0.00;
                $clsOther = isset($classRow['other_fee']) ? round((float)$classRow['other_fee'], 2) : 0.00;

                $hasInputTuition = array_key_exists('tuitionFee', $input) && $input['tuitionFee'] !== '' && $input['tuitionFee'] !== null;
                $tuitionFeeItem = $hasInputTuition ? round((float)$input['tuitionFee'], 2) : ($clsTuition !== null ? $clsTuition : 100.00);
                $bookFeeItem = array_key_exists('bookFee', $input) && $input['bookFee'] !== '' && $input['bookFee'] !== null ? round((float)$input['bookFee'], 2) : $clsBook;
                $regFeeItem = array_key_exists('registrationFee', $input) && $input['registrationFee'] !== '' && $input['registrationFee'] !== null ? round((float)$input['registrationFee'], 2) : $clsReg;
                $otherFeeItem = array_key_exists('otherFee', $input) && $input['otherFee'] !== '' && $input['otherFee'] !== null ? round((float)$input['otherFee'], 2) : $clsOther;
                $discountItem = array_key_exists('discount', $input) && $input['discount'] !== '' && $input['discount'] !== null ? round((float)$input['discount'], 2) : 0.00;

                if ($tuitionFeeItem < 0 || $bookFeeItem < 0 || $regFeeItem < 0 || $otherFeeItem < 0 || $discountItem < 0) {
                    $this->db->rollBack();
                    http_response_code(400);
                    echo json_encode(['success' => false, 'error' => 'Student tuition and fee amounts cannot be negative.']);
                    return;
                }

                $totalCharges = round($tuitionFeeItem + $bookFeeItem + $regFeeItem + $otherFeeItem, 2);
                $agreedNetPayable = max(0.00, round($totalCharges - $discountItem, 2));
                $tuitionFee = $agreedNetPayable;

                $feeCurrency = strtoupper(trim((string)($input['feeCurrency'] ?? ($classRow['fee_currency'] ?? 'USD'))));
                if (!in_array($feeCurrency, ['USD', 'KHR'], true)) $feeCurrency = 'USD';
                $feePeriod = trim((string)($input['feePeriod'] ?? ($classRow['fee_period'] ?? 'Per Term')));
                $pricingSource = trim((string)($input['pricingSource'] ?? 'class_default'));
                if (!in_array($pricingSource, ['class_default', 'student_override', 'manual_adjustment'], true)) {
                    $pricingSource = 'class_default';
                }

                $agreedFeeItems = [
                    ['no' => 1, 'key' => 'tuition', 'descriptionEn' => 'Tuition Fee', 'descriptionKh' => 'ថ្លៃសិក្សា', 'quantity' => 1, 'unitPrice' => $tuitionFeeItem, 'amount' => $tuitionFeeItem],
                    ['no' => 2, 'key' => 'book', 'descriptionEn' => 'Book Fee', 'descriptionKh' => 'ថ្លៃសៀវភៅ', 'quantity' => 1, 'unitPrice' => $bookFeeItem, 'amount' => $bookFeeItem],
                    ['no' => 3, 'key' => 'registration', 'descriptionEn' => 'Registration Fee', 'descriptionKh' => 'ថ្លៃចុះឈ្មោះ', 'quantity' => 1, 'unitPrice' => $regFeeItem, 'amount' => $regFeeItem],
                    ['no' => 4, 'key' => 'other', 'descriptionEn' => 'Other Fees', 'descriptionKh' => 'ផ្សេងៗ', 'quantity' => 1, 'unitPrice' => $otherFeeItem, 'amount' => $otherFeeItem]
                ];
                $agreedFeeItemsJson = json_encode($agreedFeeItems, JSON_UNESCAPED_UNICODE);

                // Optional initial payment ONLY when explicitly checked (recordInitialPayment = true)
                $recordInitialPayment = !empty($input['recordInitialPayment']);
                $initialPaid = 0.00;
                $initialMethod = trim((string)($input['initialPaymentMethod'] ?? 'Cash'));
                $initialPayDate = trim((string)($input['initialPaymentDate'] ?? date('Y-m-d')));
                $initialPayerName = trim((string)($input['initialPayerName'] ?? ($guardianName ?: $name)));
                $initialRefNo = trim((string)($input['initialReferenceNo'] ?? ''));

                if ($recordInitialPayment) {
                    $rawInitAmt = $input['initialPaymentAmount'] ?? $input['paidAmount'] ?? 0;
                    $initialPaid = round((float)$rawInitAmt, 2);
                    if ($initialPaid <= 0) {
                        $this->db->rollBack();
                        http_response_code(400);
                        echo json_encode(['success' => false, 'error' => 'Initial payment amount must be greater than zero when recording an initial payment.']);
                        return;
                    }
                    if ($agreedNetPayable > 0 && $initialPaid > $agreedNetPayable + 0.001) {
                        $this->db->rollBack();
                        http_response_code(400);
                        echo json_encode(['success' => false, 'error' => sprintf('Initial payment ($%.2f) cannot exceed agreed net payable ($%.2f).', $initialPaid, $agreedNetPayable)]);
                        return;
                    }
                }

                $initialBalance = max(0.00, round($agreedNetPayable - $initialPaid, 2));
                if ($agreedNetPayable > 0 && $initialBalance <= 0.00) {
                    $tuitionStatus = 'Paid';
                } elseif ($initialPaid > 0) {
                    $tuitionStatus = 'Partial';
                } else {
                    $tuitionStatus = 'Unpaid';
                }

                $stmt = $this->db->prepare("
                    INSERT INTO `students` (
                        `id`, `student_id`, `name`, `khmer_name`, `gender`, `dob`, `grade`, `english_level`,
                        `guardian_name`, `guardian_phone`, `student_phone`, `address`, `notes`, `attendance_rate`,
                        `tuition_status`, `tuition_fee`, `status`, `avatar`, `join_date`
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ");
                $stmt->execute([
                    $id,
                    $studentId,
                    $name,
                    $khmerName ?: null,
                    $gender,
                    $dob,
                    $grade,
                    $englishLevel,
                    $guardianName,
                    $guardianPhone,
                    $studentPhone,
                    $address,
                    $notes,
                    $attendanceRate,
                    $tuitionStatus,
                    $agreedNetPayable,
                    $status,
                    $avatar,
                    $joinDate
                ]);

                $enrollStmt = $this->db->prepare("
                    INSERT INTO `enrollments` (`class_id`, `student_id`, `status`, `enrolled_at`)
                    VALUES (?, ?, 'Active', NOW())
                ");
                $enrollStmt->execute([$classId, $id]);

                // Create Term invoice in `invoices` storing student's agreed fee breakdown
                $invSuffix = strtoupper(substr(uniqid(), -6));
                $invoiceId = 'INV-CAM-' . date('Y') . '-' . $invSuffix;
                $invoiceNo = 'INV-' . date('Y') . '-' . $invSuffix;
                $termLabel = trim((string)($input['term'] ?? 'Term 4 (Nov - Jan 2026)'));
                $acadYear = trim((string)($classRow['academic_year'] ?? ($input['academicYear'] ?? '2026-2027')));
                $dueDate = date('Y-m-d', strtotime('+30 days'));

                $hasInvFeeCols = (bool)$this->db->query("SHOW COLUMNS FROM `invoices` LIKE 'fee_items_json'")->fetch();
                if ($hasInvFeeCols) {
                    $invStmt = $this->db->prepare("
                        INSERT INTO `invoices` (
                            `id`, `invoice_no`, `student_id`, `fee_type`,
                            `tuition_fee`, `book_fee`, `registration_fee`, `other_fee`, `discount`,
                            `fee_items_json`, `fee_currency`, `fee_period`, `pricing_source`, `source_class_id`,
                            `term`, `academic_year`, `amount_due`, `amount_paid`, `balance`, `due_date`, `status`, `notes`
                        ) VALUES (?, ?, ?, 'Tuition Fee', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ");
                    $invStmt->execute([
                        $invoiceId, $invoiceNo, $id,
                        $tuitionFeeItem, $bookFeeItem, $regFeeItem, $otherFeeItem, $discountItem,
                        $agreedFeeItemsJson, $feeCurrency, $feePeriod, $pricingSource, $classId,
                        $termLabel, $acadYear, $agreedNetPayable, $initialPaid, $initialBalance, $dueDate, $tuitionStatus,
                        "Enrollment tuition invoice ({$classRow['name']})"
                    ]);
                } else {
                    $invStmt = $this->db->prepare("
                        INSERT INTO `invoices` (`id`, `invoice_no`, `student_id`, `fee_type`, `term`, `academic_year`, `amount_due`, `amount_paid`, `balance`, `due_date`, `status`, `notes`)
                        VALUES (?, ?, ?, 'Tuition Fee', ?, ?, ?, ?, ?, ?, ?, ?)
                    ");
                    $invStmt->execute([
                        $invoiceId, $invoiceNo, $id,
                        $termLabel, $acadYear, $agreedNetPayable, $initialPaid, $initialBalance, $dueDate, $tuitionStatus,
                        "Enrollment tuition invoice ({$classRow['name']})"
                    ]);
                }

                // Create initial payment & official receipt ONLY when explicitly confirmed during registration
                if ($recordInitialPayment && $initialPaid > 0) {
                    $year = (int)date('Y');
                    $receiptNo = null;
                    try {
                        $this->db->prepare("INSERT IGNORE INTO receipt_counters (`year`, `last_seq`) VALUES (?, 0)")->execute([$year]);
                        $lockRc = $this->db->prepare("SELECT last_seq FROM receipt_counters WHERE `year` = ? FOR UPDATE");
                        $lockRc->execute([$year]);
                        $nextRcSeq = (int)$lockRc->fetchColumn() + 1;
                        $receiptNo = sprintf('ECC-REC-%04d-%04d', $year, $nextRcSeq);
                        $this->db->prepare("UPDATE receipt_counters SET last_seq = ? WHERE `year` = ?")->execute([$nextRcSeq, $year]);
                    } catch (Throwable $e) {
                        $receiptNo = 'ECC-REC-' . date('Y') . '-' . str_pad((string)rand(1000, 9999), 4, '0', STR_PAD_LEFT);
                    }

                    $hasExtPayCols = (bool)$this->db->query("SHOW COLUMNS FROM `student_payments` LIKE 'balance_after'")->fetch();
                    $hasFeeItemsPayCol = (bool)$this->db->query("SHOW COLUMNS FROM `student_payments` LIKE 'fee_items_json'")->fetch();
                    $initPayId = 'PAY-' . date('YmdHis') . '-' . bin2hex(random_bytes(3));
                    $staffRecorder = trim((string)($input['recordedBy'] ?? 'Admin'));

                    if ($hasExtPayCols && $hasFeeItemsPayCol) {
                        $payStmt = $this->db->prepare("
                            INSERT INTO `student_payments` (
                                id, student_id, invoice_id, receipt_no, reference_no, payer_name,
                                amount, currency, amount_usd, tuition_fee, book_fee, registration_fee, other_fee, discount, net_payable,
                                balance_after, payment_status_after, payment_method, payment_date,
                                class_id, class_source, class_level, fee_items_json, note, recorded_by, status, created_at
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'enrollment', ?, ?, ?, ?, 'Completed', NOW())
                        ");
                        $payStmt->execute([
                            $initPayId, $id, $invoiceId, $receiptNo, $initialRefNo ?: null, $initialPayerName,
                            $initialPaid, $feeCurrency, $initialPaid, $tuitionFeeItem, $bookFeeItem, $regFeeItem, $otherFeeItem, $discountItem, $agreedNetPayable,
                            $initialBalance, $tuitionStatus, $initialMethod, $initialPayDate,
                            $classId, $classRow['name'], $agreedFeeItemsJson, 'Initial payment upon registration', $staffRecorder
                        ]);
                    } else {
                        $payStmt = $this->db->prepare("
                            INSERT INTO `student_payments` (id, student_id, invoice_id, receipt_no, amount, payment_method, payment_date, note, recorded_by, created_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, 'Initial payment upon registration', ?, NOW())
                        ");
                        $payStmt->execute([$initPayId, $id, $invoiceId, $receiptNo, $initialPaid, $initialMethod, $initialPayDate, $staffRecorder]);
                    }
                }

                // Automatically generate standard 5-row assessment breakdown template for the enrolled class
                require_once dirname(__DIR__) . '/services/AssessmentTemplateService.php';
                try {
                    AssessmentTemplateService::generateTemplateForStudent($this->db, $id, $classId);
                } catch (Throwable $tmplErr) {
                    error_log("[Student Registration Notice] Assessment template generation deferred: " . $tmplErr->getMessage());
                }

                $this->db->commit();
                $success = true;
            } catch (Throwable $e) {
                if ($this->db->inTransaction()) {
                    $this->db->rollBack();
                }
                $lastError = $e;
                $msg = $e->getMessage();
                $sqlState = ($e instanceof PDOException) ? (string)$e->getCode() : '0';
                $driverCode = ($e instanceof PDOException && isset($e->errorInfo[1])) ? (int)$e->errorInfo[1] : 0;

                // Log sanitized diagnostic details to server error_log (stripping raw parameter payloads)
                $sanitizedMsg = preg_replace('/VALUES\s*\(.*?\)/is', 'VALUES (...)', $msg);
                error_log(sprintf("[Student Registration] Attempt %d/%d failed (SQLSTATE %s, Driver %d): %s", $attempt, $maxAttempts, $sqlState, $driverCode, $sanitizedMsg));

                // 1. Check for genuine duplicate enrollment collision (non-retryable, HTTP 409)
                $isEnrollmentDup = (
                    str_contains($msg, 'uq_class_student') ||
                    (str_contains($msg, 'Duplicate entry') && str_contains($msg, 'enrollments')) ||
                    ($driverCode === 1062 && str_contains($msg, 'uq_class_student'))
                );
                if ($isEnrollmentDup) {
                    http_response_code(409);
                    echo json_encode(['success' => false, 'error' => "This student is already enrolled in this English Class ({$classRow['name']})."]);
                    return;
                }

                // 2. Check for missing counter table (non-retryable, HTTP 500)
                if ($driverCode === 1146 || (str_contains($msg, 'student_id_counters') && str_contains($msg, "doesn't exist"))) {
                    http_response_code(500);
                    echo json_encode(['success' => false, 'error' => 'Database configuration required: student_id_counters table is missing. Please apply the database migration in phpMyAdmin.']);
                    return;
                }

                // 3. Check for transient InnoDB deadlock / lock wait timeout (retryable with backoff)
                $isDeadlock = ($sqlState === '40001' || $driverCode === 1213 || $driverCode === 1205 || str_contains($msg, 'Deadlock found') || str_contains($msg, 'Lock wait timeout exceeded'));
                if ($isDeadlock && $attempt < $maxAttempts) {
                    usleep(rand(50000, 150000)); // 50-150ms randomized backoff
                    continue;
                }

                // 4. Check for Student ID collision on students table (retryable with sequence advance)
                $isStudentIdDup = (
                    $driverCode === 1062 && (
                        str_contains($msg, 'uq_student_numeric_id') ||
                        str_contains($msg, "for key 'students.student_id'") ||
                        str_contains($msg, "for key 'students.uq_student_numeric_id'") ||
                        (str_contains($msg, "for key 'student_id'") && !str_contains($msg, 'enrollments') && !str_contains($msg, 'invoices') && !str_contains($msg, 'parent_students'))
                    )
                );

                if ($isStudentIdDup) {
                    $lastCollidedSeq = isset($allocatedSeq) ? $allocatedSeq : null;
                    if ($attempt < $maxAttempts) {
                        usleep(rand(30000, 80000)); // randomized backoff before next sequence attempt
                        continue;
                    }
                }

                // 5. Check for transient invoice_no or receipt_no collision (retryable)
                $isReceiptOrInvDup = ($driverCode === 1062 && (str_contains($msg, 'invoice_no') || str_contains($msg, 'receipt_no')));
                if ($isReceiptOrInvDup && $attempt < $maxAttempts) {
                    usleep(rand(20000, 50000));
                    continue;
                }

                // Unrelated database or integrity error: do not retry blindly
                break;
            }
        }

        if (!$success) {
            http_response_code(500);
            $isDev = defined('APP_ENV') && APP_ENV === 'development';
            $errText = $lastError ? $lastError->getMessage() : '';
            $sqlState = ($lastError instanceof PDOException) ? (string)$lastError->getCode() : '';
            $driverCode = ($lastError instanceof PDOException && isset($lastError->errorInfo[1])) ? (int)$lastError->errorInfo[1] : 0;

            if ($driverCode === 1062 && (
                str_contains($errText, 'uq_student_numeric_id') ||
                str_contains($errText, "for key 'students.student_id'") ||
                str_contains($errText, "for key 'students.uq_student_numeric_id'") ||
                (str_contains($errText, "for key 'student_id'") && !str_contains($errText, 'enrollments') && !str_contains($errText, 'invoices') && !str_contains($errText, 'parent_students'))
            )) {
                $userError = 'Unable to allocate a unique Student ID after multiple attempts. Please verify that the students.student_id column in phpMyAdmin has been widened to VARCHAR(20) and run the database migration.';
            } elseif ($sqlState === '40001' || $driverCode === 1213 || $driverCode === 1205) {
                $userError = 'Registration timed out due to high database activity. Please refresh and try again.';
            } elseif ($driverCode === 1146 || str_contains($errText, "doesn't exist")) {
                $userError = 'Database configuration required: student_id_counters table is missing. Please run the SQL migration in phpMyAdmin.';
            } elseif ($driverCode === 1452 || str_contains($errText, 'foreign key constraint fails')) {
                $userError = 'Registration failed: the selected Class or Subject record is invalid or has been modified.';
            } else {
                $userError = $isDev 
                    ? "Registration failed: {$errText}" 
                    : 'Registration failed due to a database integrity error. Please verify the enrollment details and try again.';
            }

            echo json_encode(['success' => false, 'error' => $userError]);
            return;
        }

        $fetchStmt = $this->db->prepare($this->buildBaseStudentQuery() . " WHERE s.id = ? LIMIT 1");
        $fetchStmt->execute([$id]);
        $fetchedRow = $fetchStmt->fetch();
        $createdData = $fetchedRow ? $this->formatStudentRow($fetchedRow) : array_merge($input, [
            'id' => $id,
            'studentId' => $studentId ?? $id,
            'student_id' => $studentId,
            'name' => $name,
            'khmerName' => $khmerName,
            'joinDate' => $joinDate,
            'status' => $status,
            'classId' => $classId,
            'className' => $classRow['name'],
            'tuitionStatus' => $tuitionStatus,
            'paymentStatus' => $tuitionStatus,
            'attendanceRate' => $attendanceRate,
            'avatar' => $avatar
        ]);

        http_response_code(201);
        echo json_encode([
            'success' => true,
            'data' => $createdData,
            'student_id' => $studentId,
            'studentId' => $studentId,
            'message' => "Student registered and enrolled successfully with official ID {$studentId}"
        ]);
    }

    private function updateStudent(?string $id): void {
        $input = json_decode(file_get_contents('php://input'), true);
        if (!$input || !is_array($input)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid JSON payload']);
            return;
        }
        $studentId = $id ?? ($input['id'] ?? null);

        if (!$studentId) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Student ID is required']);
            return;
        }

        $chkStmt = $this->db->prepare("SELECT id, tuition_fee, avatar FROM `students` WHERE `id` = ?");
        $chkStmt->execute([$studentId]);
        $existingStudent = $chkStmt->fetch();
        if (!$existingStudent) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Student not found']);
            return;
        }

        $firstName = trim($input['firstName'] ?? '');
        $lastName = trim($input['lastName'] ?? '');
        $fullName = (!empty($firstName) || !empty($lastName)) ? trim("$firstName $lastName") : ($input['name'] ?? null);

        $khmerFirstName = trim($input['khmerFirstName'] ?? '');
        $khmerLastName = trim($input['khmerLastName'] ?? '');
        $khmerFullName = (!empty($khmerFirstName) || !empty($khmerLastName)) ? trim("$khmerFirstName $khmerLastName") : ($input['khmerName'] ?? $input['khmer_name'] ?? null);

        $normalizedStatus = array_key_exists('status', $input) && $input['status'] !== null && $input['status'] !== ''
            ? self::normalizeStudentStatus((string)$input['status'])
            : null;
        $rawPaymentStatus = $input['paymentStatus'] ?? $input['payment_status'] ?? $input['tuitionStatus'] ?? $input['tuition_status'] ?? null;
        $targetPaymentStatus = ($rawPaymentStatus && in_array($rawPaymentStatus, ['Paid', 'Partial', 'Unpaid', 'Overdue'], true))
            ? $rawPaymentStatus
            : null;

        // Avatar photo handling: preserve existing if key not provided; update or clear to null if provided
        $targetAvatar = $existingStudent['avatar'] ?? null;
        if (array_key_exists('avatar', $input)) {
            $rawAv = $input['avatar'];
            $targetAvatar = (is_string($rawAv) && trim($rawAv) !== '') ? trim($rawAv) : null;
        }

        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                UPDATE `students`
                SET `name` = COALESCE(?, `name`),
                    `khmer_name` = COALESCE(?, `khmer_name`),
                    `gender` = COALESCE(?, `gender`),
                    `dob` = COALESCE(?, `dob`),
                    `grade` = COALESCE(?, `grade`),
                    `english_level` = COALESCE(?, `english_level`),
                    `guardian_name` = COALESCE(?, `guardian_name`),
                    `guardian_phone` = COALESCE(?, `guardian_phone`),
                    `student_phone` = COALESCE(?, `student_phone`),
                    `address` = COALESCE(?, `address`),
                    `notes` = COALESCE(?, `notes`),
                    `tuition_status` = COALESCE(?, `tuition_status`),
                    `status` = COALESCE(?, `status`),
                    `avatar` = ?
                WHERE `id` = ?
            ");
            $dob = !empty($input['dob']) ? $input['dob'] : (!empty($input['dateOfBirth']) ? $input['dateOfBirth'] : null);
            $stmt->execute([
                $fullName,
                $khmerFullName,
                $input['gender'] ?? null,
                $dob,
                $input['grade'] ?? null,
                $input['englishLevel'] ?? $input['english_level'] ?? null,
                $input['guardianName'] ?? $input['guardian_name'] ?? null,
                $input['guardianPhone'] ?? $input['guardian_phone'] ?? null,
                $input['studentPhone'] ?? $input['student_phone'] ?? ($input['phone'] ?? null),
                $input['address'] ?? null,
                $input['notes'] ?? $input['academicRemarks'] ?? null,
                $targetPaymentStatus,
                $normalizedStatus,
                $targetAvatar,
                $studentId
            ]);

            // Sync class assignment if classId was submitted
            $newClassId = $input['classId'] ?? $input['class_id'] ?? null;
            if (!empty($newClassId)) {
                $clsCheck = $this->db->prepare("SELECT id, grade_level FROM `classes` WHERE `id` = ?");
                $clsCheck->execute([$newClassId]);
                $clsRow = $clsCheck->fetch();
                if ($clsRow) {
                    $prevClassId = $input['previousClassId'] ?? null;
                    if (!empty($prevClassId) && $prevClassId !== $newClassId) {
                        $dropStmt = $this->db->prepare("UPDATE `enrollments` SET `status` = 'Dropped' WHERE `student_id` = ? AND `class_id` = ?");
                        $dropStmt->execute([$studentId, $prevClassId]);
                    }
                    $upsertEnr = $this->db->prepare("
                        INSERT INTO `enrollments` (`class_id`, `student_id`, `status`, `enrolled_at`)
                        VALUES (?, ?, 'Active', NOW())
                        ON DUPLICATE KEY UPDATE `status` = 'Active', `enrolled_at` = NOW()
                    ");
                    $upsertEnr->execute([$newClassId, $studentId]);

                    require_once dirname(__DIR__) . '/services/AssessmentTemplateService.php';
                    AssessmentTemplateService::generateTemplateForStudent($this->db, $studentId, $newClassId);
                }
            }

            // Sync payment transaction & invoice records if payment status was updated
            if ($targetPaymentStatus) {
                $tuitionFee = (float)($existingStudent['tuition_fee'] ?: 100.00);
                $paidStmt = $this->db->prepare("SELECT COALESCE(SUM(amount), 0) FROM student_payments WHERE student_id = ?");
                $paidStmt->execute([$studentId]);
                $currentPaid = (float)$paidStmt->fetchColumn();

                $invStmt = $this->db->prepare("SELECT id, amount_due FROM invoices WHERE student_id = ? ORDER BY created_at DESC LIMIT 1");
                $invStmt->execute([$studentId]);
                $latestInv = $invStmt->fetch();
                $invId = $latestInv['id'] ?? null;

                if ($targetPaymentStatus === 'Paid' && $currentPaid < $tuitionFee) {
                    $diff = $tuitionFee - $currentPaid;
                    $randDigits = str_pad((string)rand(1000, 9999), 4, '0', STR_PAD_LEFT);
                    $insPay = $this->db->prepare("
                        INSERT INTO student_payments (id, student_id, invoice_id, receipt_no, amount, payment_method, payment_date, note, recorded_by, created_at)
                        VALUES (?, ?, ?, ?, ?, 'ABA Pay / KHQR', CURDATE(), 'Settlement payment to mark as Paid', 'Admin', NOW())
                    ");
                    $insPay->execute(['PAY-' . uniqid(), $studentId, $invId, 'REC-' . date('Y') . '-' . $randDigits, $diff]);
                    if ($invId) {
                        $updInv = $this->db->prepare("UPDATE invoices SET amount_paid = amount_due, balance = 0.00, status = 'Paid' WHERE id = ?");
                        $updInv->execute([$invId]);
                    }
                } elseif ($targetPaymentStatus === 'Partial' && $currentPaid <= 0) {
                    $half = $tuitionFee / 2;
                    $randDigits = str_pad((string)rand(1000, 9999), 4, '0', STR_PAD_LEFT);
                    $insPay = $this->db->prepare("
                        INSERT INTO student_payments (id, student_id, invoice_id, receipt_no, amount, payment_method, payment_date, note, recorded_by, created_at)
                        VALUES (?, ?, ?, ?, ?, 'Wing Bank', CURDATE(), 'Partial tuition payment', 'Admin', NOW())
                    ");
                    $insPay->execute(['PAY-' . uniqid(), $studentId, $invId, 'REC-' . date('Y') . '-' . $randDigits, $half]);
                    if ($invId) {
                        $invDue = (float)$latestInv['amount_due'];
                        $updInv = $this->db->prepare("UPDATE invoices SET amount_paid = ?, balance = ?, status = 'Partial' WHERE id = ?");
                        $updInv->execute([$half, max(0.00, $invDue - $half), $invId]);
                    }
                }
            }

            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            error_log("[Student Registration Error] " . $e->getMessage());
            http_response_code(500);

            $isDev = defined('APP_ENV') && APP_ENV === 'development';
            $userError = $isDev 
                ? $e->getMessage() 
                : 'Registration failed due to a server error. Please try again or contact administration.';

            if (str_contains($e->getMessage(), 'student_id_counters') && str_contains($e->getMessage(), "doesn't exist")) {
                $userError = 'Database configuration in progress: the Student ID counter table is being initialized. Please apply the migration in phpMyAdmin or try again.';
            } elseif (str_contains($e->getMessage(), 'uq_student_numeric_id') || str_contains($e->getMessage(), 'Duplicate entry')) {
                $userError = 'A student with this Student ID or enrollment is already registered. Please refresh and try again.';
            }

            echo json_encode(['success' => false, 'error' => $userError]);
            return;
        }

        $fetchStmt = $this->db->prepare($this->buildBaseStudentQuery() . " WHERE s.id = ? LIMIT 1");
        $fetchStmt->execute([$studentId]);
        $updatedRow = $fetchStmt->fetch();

        echo json_encode([
            'success' => true,
            'message' => 'Student updated successfully',
            'data' => $updatedRow ? $this->formatStudentRow($updatedRow) : $input
        ]);
    }

    private function archiveStudent(?string $id): void {
        if (!$id) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Student ID is required']);
            return;
        }

        $stmt = $this->db->prepare("UPDATE `students` SET `status` = 'Archived' WHERE `id` = ?");
        $stmt->execute([$id]);

        echo json_encode(['success' => true, 'message' => 'Student archived safely']);
    }

    private function bulkUpdateStatus(): void {
        $input = json_decode(file_get_contents('php://input'), true);
        $studentIds = $input['studentIds'] ?? [];
        $status = self::normalizeStudentStatus($input['status'] ?? 'Active') ?? 'Active';

        if (empty($studentIds) || !is_array($studentIds)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'studentIds array is required']);
            return;
        }

        $inClause = implode(',', array_fill(0, count($studentIds), '?'));
        $stmt = $this->db->prepare("UPDATE `students` SET `status` = ? WHERE `id` IN ($inClause)");
        $stmt->execute(array_merge([$status], array_values($studentIds)));

        echo json_encode([
            'success' => true,
            'status' => $status,
            'message' => count($studentIds) . ' student(s) updated to status ' . $status
        ]);
    }

    private function bulkAssignClass(): void {
        $input = json_decode(file_get_contents('php://input'), true);
        $studentIds = $input['studentIds'] ?? [];
        $classId = $input['classId'] ?? null;

        if (empty($studentIds) || !is_array($studentIds) || empty($classId)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'studentIds and classId are required']);
            return;
        }

        $stmt = $this->db->prepare("
            INSERT INTO `enrollments` (`class_id`, `student_id`, `status`, `enrolled_at`)
            VALUES (?, ?, 'Active', NOW())
            ON DUPLICATE KEY UPDATE `status` = 'Active', `enrolled_at` = NOW()
        ");
        require_once dirname(__DIR__) . '/services/AssessmentTemplateService.php';
        foreach ($studentIds as $sid) {
            $stmt->execute([$classId, $sid]);
            AssessmentTemplateService::generateTemplateForStudent($this->db, (string)$sid, (string)$classId);
        }

        echo json_encode([
            'success' => true,
            'message' => count($studentIds) . ' student(s) assigned to class ' . $classId
        ]);
    }

    private function removeStudentCascade(string $id): void {
        $scoreIdsStmt = $this->db->prepare("SELECT id FROM `student_scores` WHERE `student_id` = ?");
        $scoreIdsStmt->execute([$id]);
        $scoreIds = $scoreIdsStmt->fetchAll(PDO::FETCH_COLUMN);
        if (!empty($scoreIds)) {
            $inScores = implode(',', array_fill(0, count($scoreIds), '?'));
            $this->db->prepare("DELETE FROM `score_items` WHERE `score_id` IN ($inScores)")->execute($scoreIds);
            $this->db->prepare("DELETE FROM `student_scores` WHERE `student_id` = ?")->execute([$id]);
        }

        $this->db->prepare("DELETE FROM `student_payments` WHERE `student_id` = ?")->execute([$id]);
        $this->db->prepare("DELETE FROM `invoices` WHERE `student_id` = ?")->execute([$id]);
        $this->db->prepare("DELETE FROM `attendance` WHERE `student_id` = ?")->execute([$id]);
        $this->db->prepare("DELETE FROM `enrollments` WHERE `student_id` = ?")->execute([$id]);
        $this->db->prepare("DELETE FROM `students` WHERE `id` = ?")->execute([$id]);
    }

    private function deleteStudent(?string $id): void {
        if (!$id) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Student ID is required']);
            return;
        }

        $this->db->beginTransaction();
        try {
            $this->removeStudentCascade($id);
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            error_log("[Student Deletion Error] " . $e->getMessage());
            http_response_code(500);

            $isDev = defined('APP_ENV') && APP_ENV === 'development';
            $userError = $isDev ? $e->getMessage() : 'Failed to delete student record. Please try again.';
            echo json_encode(['success' => false, 'error' => $userError]);
            return;
        }

        echo json_encode(['success' => true, 'message' => 'Student record permanently removed']);
    }

    private function bulkDeleteStudents(): void {
        $input = json_decode(file_get_contents('php://input'), true);
        $studentIds = $input['studentIds'] ?? [];
        if (empty($studentIds) || !is_array($studentIds)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'studentIds array is required']);
            return;
        }

        $this->db->beginTransaction();
        try {
            foreach ($studentIds as $sid) {
                $this->removeStudentCascade((string)$sid);
            }
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            error_log("[Student Bulk Deletion Error] " . $e->getMessage());
            http_response_code(500);

            $isDev = defined('APP_ENV') && APP_ENV === 'development';
            $userError = $isDev ? $e->getMessage() : 'Failed to delete selected student records. Please try again.';
            echo json_encode(['success' => false, 'error' => $userError]);
            return;
        }

        echo json_encode([
            'success' => true,
            'message' => count($studentIds) . ' student record(s) permanently removed'
        ]);
    }
}

$controller = new StudentController();
$controller->handleRequest();

