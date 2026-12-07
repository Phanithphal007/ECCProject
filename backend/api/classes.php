<?php
/**
 * EduManage ECC — English Classes API Endpoint
 * Handles GET, POST, PUT, DELETE for English class cohorts.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/cors.php';

class ClassController {
    private ?PDO $db;

    public static function sanitizeSchedule(?string $str): string {
        if ($str === null || $str === '') return '';
        $str = str_replace(
            ['├óÔé¼┬ó', 'â€¢', '|ôôé¼Tó', "\xE2\x80\xA2"],
            '•',
            $str
        );
        $str = str_replace(
            ['├óÔé¼ÔÇ£', 'â€“', '|ôôé¼ÔÇØ', '├óÔé¼ÔÇ¥', 'â€”', '—', "\xE2\x80\x93", "\xC2\x96"],
            '–',
            $str
        );
        return trim((string)preg_replace('/\s+/', ' ', $str));
    }

    public function __construct() {
        require_once dirname(__DIR__) . '/config/database.php';
        try {
            $this->db = Database::getConnection();
        } catch (Throwable $e) {
            $this->db = null;
        }
    }

    public function handleRequest(): void {
        $method = $_SERVER['REQUEST_METHOD'];
        $authUser = null;
        if ($method !== 'GET') {
            require_once dirname(__DIR__) . '/middleware/RoleMiddleware.php';
            $authUser = RoleMiddleware::requireAdmin();
        }
        $id = $_GET['id'] ?? null;
        $action = $_GET['action'] ?? null;

        try {
            switch ($method) {
                case 'GET':
                    if ($action === 'next-code') {
                        $this->getNextCode();
                    } elseif ($action === 'pricing' && $id) {
                        $this->getClassPricing($id);
                    } else {
                        $this->getClasses($id);
                    }
                    break;
                case 'POST':
                    $this->createClass($authUser);
                    break;
                case 'PUT':
                    $this->updateClass($id, $authUser);
                    break;
                case 'DELETE':
                    $this->deleteClass($id);
                    break;
                default:
                    http_response_code(405);
                    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
            }
        } catch (Throwable $e) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
    }

    private function getNextCode(): void {
        if (!$this->db) {
            echo json_encode(['success' => true, 'code' => 'CLS-001', 'next_sequence' => 1]);
            return;
        }

        $stmt = $this->db->query("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM `class_sequences`");
        $row = $stmt->fetch();
        $nextId = (int)($row['next_id'] ?? 1);

        while (true) {
            $candidateCode = sprintf('CLS-%03d', $nextId);
            $chk = $this->db->prepare("SELECT COUNT(*) AS cnt FROM `classes` WHERE `code` = ?");
            $chk->execute([$candidateCode]);
            $exists = (int)$chk->fetch()['cnt'];
            if ($exists === 0) {
                break;
            }
            $nextId++;
        }

        echo json_encode([
            'success' => true,
            'code' => $candidateCode,
            'next_sequence' => $nextId
        ]);
    }

    private static function formatClassRow(array $r): array {
        $r['enrolledStudentIds'] = !empty($r['enrolledStudentIdsList']) ? explode(',', (string)$r['enrolledStudentIdsList']) : [];
        $r['enrolled'] = (int)($r['enrolledCount'] ?? 0);
        $r['enrolledCount'] = (int)($r['enrolledCount'] ?? 0);
        $r['subjectId'] = $r['subject_id'] ?? $r['subjectId'] ?? null;
        $r['teacherId'] = $r['teacher_id'] ?? $r['teacherId'] ?? null;
        $r['periodId'] = $r['period_id'] ?? $r['periodId'] ?? null;
        $r['gradeLevel'] = $r['grade_level'] ?? $r['gradeLevel'] ?? 'Grade 1';
        $r['academicYear'] = $r['academic_year'] ?? $r['academicYear'] ?? '2026-2027';
        $r['teacher'] = $r['teacherName'] ?? $r['teacher'] ?? '';
        $r['days'] = self::sanitizeSchedule($r['days'] ?? '');
        $r['time'] = self::sanitizeSchedule($r['time'] ?? '');
        $r['schedule'] = self::sanitizeSchedule($r['schedule'] ?? '');

        $startTime = $r['periodStartTime'] ?? null;
        $endTime = $r['periodEndTime'] ?? null;
        if ((!$startTime || !$endTime) && !empty($r['time'])) {
            $timeParts = preg_split('/\s*[–-]\s*/u', $r['time']);
            if (count($timeParts) === 2) {
                $tsStart = strtotime(trim($timeParts[0]));
                $tsEnd = strtotime(trim($timeParts[1]));
                if ($tsStart !== false) $startTime = date('H:i', $tsStart);
                if ($tsEnd !== false) $endTime = date('H:i', $tsEnd);
            }
        }
        $r['startTime'] = $startTime ? substr((string)$startTime, 0, 5) : null;
        $r['endTime'] = $endTime ? substr((string)$endTime, 0, 5) : null;

        // Derive Study Session (Morning / Afternoon / Evening) from real persisted class time (never invent if missing)
        $sessionInfo = self::deriveStudySession($r['time'] ?? null, $r['periodId'] ?? null);
        $r['studySessionConfigured'] = $sessionInfo['configured'];
        $r['studySessionKey'] = $sessionInfo['sessionKey'];
        $r['studySession'] = $sessionInfo['studySessionLabel'];
        $r['studySessionKhmer'] = $sessionInfo['studySessionKhmer'];
        $r['timeRange'] = $sessionInfo['timeRange'];

        // Class default tuition & fee configuration (NULL = Not Configured, distinct from 0.00)
        $hasTuition = array_key_exists('tuition_fee', $r) && $r['tuition_fee'] !== null && $r['tuition_fee'] !== '';
        $tuitionFee = $hasTuition ? round((float)$r['tuition_fee'], 2) : null;
        $bookFee = isset($r['book_fee']) && $r['book_fee'] !== '' ? round((float)$r['book_fee'], 2) : 0.00;
        $registrationFee = isset($r['registration_fee']) && $r['registration_fee'] !== '' ? round((float)$r['registration_fee'], 2) : 0.00;
        $otherFee = isset($r['other_fee']) && $r['other_fee'] !== '' ? round((float)$r['other_fee'], 2) : 0.00;
        $r['tuitionFee'] = $tuitionFee;
        $r['bookFee'] = $bookFee;
        $r['registrationFee'] = $registrationFee;
        $r['otherFee'] = $otherFee;
        $r['feeCurrency'] = $r['fee_currency'] ?? 'USD';
        $r['feePeriod'] = $r['fee_period'] ?? 'Per Term';
        $r['paymentDueRule'] = $r['payment_due_rule'] ?? null;
        $r['pricingConfigured'] = $hasTuition;
        $r['defaultTotalFee'] = $hasTuition ? round($tuitionFee + $bookFee + $registrationFee + $otherFee, 2) : null;

        unset($r['enrolledStudentIdsList'], $r['periodStartTime'], $r['periodEndTime']);
        return $r;
    }

    /**
     * Derive official Study Session (Morning / Afternoon / Evening) and formatted time range
     * from a class's real saved `time` string. Returns configured=false if time is missing.
     */
    public static function deriveStudySession(?string $timeStr, ?string $periodId = null): array {
        $clean = self::sanitizeSchedule($timeStr ?? '');
        if ($clean === '') {
            return [
                'configured' => false,
                'sessionKey' => null,
                'sessionEn' => null,
                'sessionKh' => null,
                'timeRange' => null,
                'studySessionLabel' => null,
                'studySessionKhmer' => null
            ];
        }

        $parts = preg_split('/\s*[–-]\s*/u', $clean);
        if (count($parts) !== 2) {
            return [
                'configured' => false,
                'sessionKey' => null,
                'sessionEn' => null,
                'sessionKh' => null,
                'timeRange' => null,
                'studySessionLabel' => null,
                'studySessionKhmer' => null
            ];
        }

        $tsStart = strtotime(trim($parts[0]));
        $tsEnd = strtotime(trim($parts[1]));
        if ($tsStart === false || $tsEnd === false) {
            return [
                'configured' => false,
                'sessionKey' => null,
                'sessionEn' => null,
                'sessionKh' => null,
                'timeRange' => null,
                'studySessionLabel' => null,
                'studySessionKhmer' => null
            ];
        }

        $startHour = (int)date('G', $tsStart);
        $formattedStart = date('h:i A', $tsStart);
        $formattedEnd = date('h:i A', $tsEnd);
        $timeRange = "{$formattedStart} – {$formattedEnd}";

        if ($startHour < 12) {
            $sessionKey = 'Morning';
            $sessionEn = 'Morning';
            $sessionKh = 'វេនព្រឹក';
        } elseif ($startHour < 17) {
            $sessionKey = 'Afternoon';
            $sessionEn = 'Afternoon';
            $sessionKh = 'វេនរសៀល';
        } else {
            $sessionKey = 'Evening';
            $sessionEn = 'Evening';
            $sessionKh = 'វេនល្ងាច';
        }

        return [
            'configured' => true,
            'sessionKey' => $sessionKey,
            'sessionEn' => $sessionEn,
            'sessionKh' => $sessionKh,
            'timeRange' => $timeRange,
            'studySessionLabel' => "{$sessionEn} ({$timeRange})",
            'studySessionKhmer' => "{$sessionKh} ({$timeRange})"
        ];
    }

    /**
     * Validate that end time is strictly later than start time when a time range is provided.
     */
    private static function validateTimeRange(?string $timeStr): ?string {
        $clean = self::sanitizeSchedule($timeStr ?? '');
        if ($clean === '') return null;
        $parts = preg_split('/\s*[–-]\s*/u', $clean);
        if (count($parts) !== 2) {
            return 'Class time must include both start time and end time (e.g. 08:00 AM – 10:00 AM).';
        }
        $tsStart = strtotime(trim($parts[0]));
        $tsEnd = strtotime(trim($parts[1]));
        if ($tsStart === false || $tsEnd === false) {
            return 'Invalid start time or end time format.';
        }
        if ($tsEnd <= $tsStart) {
            return 'Class end time must be later than start time.';
        }
        return null;
    }

    private function hasPricingColumns(): bool {
        if (!$this->db) return false;
        try {
            return (bool)$this->db->query("SHOW COLUMNS FROM `classes` LIKE 'tuition_fee'")->fetch();
        } catch (Throwable $e) {
            return false;
        }
    }

    private function parseOptionalFee(array $input, array $keys, bool $allowNull = true): array {
        $present = false;
        $raw = null;
        foreach ($keys as $k) {
            if (array_key_exists($k, $input)) {
                $present = true;
                $raw = $input[$k];
                break;
            }
        }
        if (!$present) {
            return ['present' => false, 'value' => null, 'error' => null];
        }
        if ($raw === null || $raw === '') {
            return ['present' => true, 'value' => $allowNull ? null : 0.00, 'error' => null];
        }
        if (!is_numeric($raw)) {
            return ['present' => true, 'value' => null, 'error' => 'Fee values must be numeric.'];
        }
        $val = round((float)$raw, 2);
        if ($val < 0) {
            return ['present' => true, 'value' => null, 'error' => 'Class fee values cannot be negative.'];
        }
        return ['present' => true, 'value' => $val, 'error' => null];
    }

    private function getClassPricing(string $id): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database unavailable']);
            return;
        }
        $stmt = $this->db->prepare($this->getBaseClassSelect() . " WHERE c.id = ? LIMIT 1");
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Class not found']);
            return;
        }
        $formatted = self::formatClassRow($row);
        echo json_encode([
            'success' => true,
            'data' => [
                'classId' => $formatted['id'],
                'classCode' => $formatted['code'],
                'className' => $formatted['name'],
                'pricingConfigured' => $formatted['pricingConfigured'],
                'tuitionFee' => $formatted['tuitionFee'],
                'bookFee' => $formatted['bookFee'],
                'registrationFee' => $formatted['registrationFee'],
                'otherFee' => $formatted['otherFee'],
                'defaultTotalFee' => $formatted['defaultTotalFee'],
                'feeCurrency' => $formatted['feeCurrency'],
                'feePeriod' => $formatted['feePeriod'],
                'paymentDueRule' => $formatted['paymentDueRule'],
                'studySessionConfigured' => $formatted['studySessionConfigured'],
                'studySessionKey' => $formatted['studySessionKey'],
                'studySession' => $formatted['studySession'],
                'studySessionKhmer' => $formatted['studySessionKhmer'],
                'timeRange' => $formatted['timeRange'],
                'days' => $formatted['days']
            ]
        ]);
    }

    private function getBaseClassSelect(): string {
        return "
            SELECT 
                c.*,
                c.period_id AS periodId,
                COALESCE(c.student_location, c.room, 'Student''s Home') AS studentLocation,
                s.name AS subjectName,
                s.code AS subjectCode,
                s.grades AS subjectGrades,
                t.name AS teacherName,
                tp.start_time AS periodStartTime,
                tp.end_time AS periodEndTime,
                COALESCE(enr.enrolledCount, 0) AS enrolledCount,
                enr.enrolledStudentIdsList
            FROM `classes` c
            LEFT JOIN `subjects` s ON c.subject_id = s.id
            LEFT JOIN `teachers` t ON c.teacher_id = t.id
            LEFT JOIN `teaching_periods` tp ON c.period_id = tp.id
            LEFT JOIN (
                SELECT 
                    e.class_id,
                    COUNT(DISTINCT st.id) AS enrolledCount,
                    GROUP_CONCAT(DISTINCT st.id) AS enrolledStudentIdsList
                FROM `enrollments` e
                JOIN `students` st ON (st.id = e.student_id OR st.student_id = e.student_id) AND st.status != 'Archived'
                WHERE e.status = 'Active'
                GROUP BY e.class_id
            ) enr ON enr.class_id = c.id
        ";
    }

    private function getClasses(?string $id): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode([
                'success' => false,
                'error' => 'Database service temporarily unavailable.'
            ]);
            return;
        }

        $baseQuery = $this->getBaseClassSelect();

        if ($id) {
            $stmt = $this->db->prepare($baseQuery . " WHERE c.id = ? LIMIT 1");
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            if ($row) {
                echo json_encode(['success' => true, 'data' => self::formatClassRow($row)]);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'error' => 'Class not found']);
            }
            return;
        }

        // Apply filters if given in query params
        $where = [];
        $params = [];
        if (!empty($_GET['grade'])) {
            $where[] = "c.grade_level = ?";
            $params[] = $_GET['grade'];
        }
        if (!empty($_GET['subject_id'])) {
            $where[] = "c.subject_id = ?";
            $params[] = $_GET['subject_id'];
        }
        if (!empty($_GET['status'])) {
            $where[] = "c.status = ?";
            $params[] = $_GET['status'];
        }

        $query = $baseQuery . (count($where) ? " WHERE " . implode(" AND ", $where) : "") . " ORDER BY c.grade_level ASC, c.name ASC";
        $stmt = $this->db->prepare($query);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $formatted = array_map([self::class, 'formatClassRow'], $rows);
        echo json_encode(['success' => true, 'data' => $formatted]);
    }

    private function createClass(?array $authUser = null): void {
        $input = json_decode(file_get_contents('php://input'), true);
        if (!$input || empty($input['name'])) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Class name is required']);
            return;
        }

        // Validate optional class default pricing
        $pTuition = $this->parseOptionalFee($input, ['tuitionFee', 'tuition_fee'], true);
        $pBook = $this->parseOptionalFee($input, ['bookFee', 'book_fee'], false);
        $pReg = $this->parseOptionalFee($input, ['registrationFee', 'registration_fee'], false);
        $pOther = $this->parseOptionalFee($input, ['otherFee', 'other_fee'], false);
        foreach ([$pTuition, $pBook, $pReg, $pOther] as $pf) {
            if ($pf['error'] !== null) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => $pf['error']]);
                return;
            }
        }
        $feeCurrency = strtoupper(trim((string)($input['feeCurrency'] ?? $input['fee_currency'] ?? 'USD')));
        if (!in_array($feeCurrency, ['USD', 'KHR'], true)) {
            $feeCurrency = 'USD';
        }
        $feePeriod = trim((string)($input['feePeriod'] ?? $input['fee_period'] ?? 'Per Term'));
        $allowedPeriods = ['Monthly', 'Per Term', 'Per Course', 'One-Time'];
        if (!in_array($feePeriod, $allowedPeriods, true)) {
            $feePeriod = 'Per Term';
        }
        $paymentDueRule = trim((string)($input['paymentDueRule'] ?? $input['payment_due_rule'] ?? ''));

        $rawTimeCheck = isset($input['time']) ? self::validateTimeRange((string)$input['time']) : null;
        if ($rawTimeCheck !== null) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => $rawTimeCheck]);
            return;
        }

        $code = null;
        $id = null;
        $seqId = null;

        if ($this->db) {
            $this->db->beginTransaction();
            try {
                $maxAttempts = 20;
                for ($i = 0; $i < $maxAttempts; $i++) {
                    $seqStmt = $this->db->prepare("INSERT INTO `class_sequences` (`created_at`) VALUES (CURRENT_TIMESTAMP)");
                    $seqStmt->execute();
                    $seqId = (int)$this->db->lastInsertId();
                    $candidateCode = sprintf('CLS-%03d', $seqId);

                    // Verify uniqueness in classes table
                    $checkStmt = $this->db->prepare("SELECT COUNT(*) AS cnt FROM `classes` WHERE `code` = ?");
                    $checkStmt->execute([$candidateCode]);
                    if ((int)$checkStmt->fetch()['cnt'] === 0) {
                        $code = $candidateCode;
                        $updSeq = $this->db->prepare("UPDATE `class_sequences` SET `code` = ? WHERE `id` = ?");
                        $updSeq->execute([$code, $seqId]);
                        break;
                    }
                }

                if (!$code) {
                    throw new RuntimeException("Failed to generate unique class code after multiple attempts");
                }

                $id = !empty($input['id']) ? $input['id'] : ('CLS-' . sprintf('%03d', $seqId));
                $checkId = $this->db->prepare("SELECT COUNT(*) AS cnt FROM `classes` WHERE `id` = ?");
                $checkId->execute([$id]);
                if ((int)$checkId->fetch()['cnt'] > 0) {
                    $id = 'CLS-' . sprintf('%03d', $seqId) . '-' . strtoupper(substr(uniqid(), -3));
                }

                $days = self::sanitizeSchedule($input['days'] ?? 'Monday – Friday');
                $time = self::sanitizeSchedule($input['time'] ?? '08:00 AM – 09:30 AM');
                $schedule = !empty($input['schedule']) ? self::sanitizeSchedule($input['schedule']) : ($days . ' • ' . $time);
                $location = $input['studentLocation'] ?? $input['location'] ?? $input['room'] ?? "Student's Home";
                $teacherId = (!empty($input['teacherId']) && trim($input['teacherId']) !== '' && $input['teacherId'] !== 'TCH-NONE') ? trim($input['teacherId']) : null;
                $periodId = !empty($input['periodId']) ? trim($input['periodId']) : null;
                $subjectId = !empty($input['subjectId']) ? trim($input['subjectId']) : 'SUB-ALPHABET';

                $hasPricingCols = $this->hasPricingColumns();
                if ($hasPricingCols) {
                    $stmt = $this->db->prepare("
                        INSERT INTO `classes` (
                            `id`, `code`, `name`, `subject_id`, `teacher_id`, `period_id`, `grade_level`,
                            `student_location`, `room`, `days`, `time`, `schedule`, `academic_year`, `capacity`,
                            `tuition_fee`, `book_fee`, `registration_fee`, `other_fee`, `fee_currency`, `fee_period`, `payment_due_rule`,
                            `description`, `status`
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ");
                    $stmt->execute([
                        $id,
                        $code,
                        $input['name'],
                        $subjectId,
                        $teacherId,
                        $periodId,
                        $input['gradeLevel'] ?? 'Grade 1',
                        $location,
                        $location,
                        $days,
                        $time,
                        $schedule,
                        $input['academicYear'] ?? '2026-2027',
                        (int)($input['capacity'] ?? 25),
                        $pTuition['value'],
                        $pBook['present'] ? $pBook['value'] : 0.00,
                        $pReg['present'] ? $pReg['value'] : 0.00,
                        $pOther['present'] ? $pOther['value'] : 0.00,
                        $feeCurrency,
                        $feePeriod,
                        $paymentDueRule !== '' ? $paymentDueRule : null,
                        $input['description'] ?? '',
                        $input['status'] ?? 'Active'
                    ]);
                } else {
                    $stmt = $this->db->prepare("
                        INSERT INTO `classes` (
                            `id`, `code`, `name`, `subject_id`, `teacher_id`, `period_id`, `grade_level`,
                            `student_location`, `room`, `days`, `time`, `schedule`, `academic_year`, `capacity`, `description`, `status`
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ");
                    $stmt->execute([
                        $id,
                        $code,
                        $input['name'],
                        $subjectId,
                        $teacherId,
                        $periodId,
                        $input['gradeLevel'] ?? 'Grade 1',
                        $location,
                        $location,
                        $days,
                        $time,
                        $schedule,
                        $input['academicYear'] ?? '2026-2027',
                        (int)($input['capacity'] ?? 25),
                        $input['description'] ?? '',
                        $input['status'] ?? 'Active'
                    ]);
                }

                $this->db->commit();
            } catch (Throwable $e) {
                if ($this->db->inTransaction()) {
                    $this->db->rollBack();
                }
                http_response_code(500);
                echo json_encode(['success' => false, 'error' => $e->getMessage()]);
                return;
            }
        } else {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database service temporarily unavailable.']);
            return;
        }

        $fetchStmt = $this->db->prepare($this->getBaseClassSelect() . " WHERE c.id = ? LIMIT 1");
        $fetchStmt->execute([$id]);
        $createdRow = $fetchStmt->fetch();

        http_response_code(201);
        echo json_encode([
            'success' => true,
            'data' => $createdRow ? self::formatClassRow($createdRow) : array_merge($input, [
                'id' => $id,
                'code' => $code,
                'teacherId' => $teacherId,
                'periodId' => $periodId,
                'schedule' => $schedule,
                'studentLocation' => $location
            ]),
            'message' => 'Class created successfully with unique code ' . $code
        ]);
    }

    private function updateClass(?string $id, ?array $authUser = null): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database service temporarily unavailable.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?? [];
        $classId = $id ?? ($input['id'] ?? null);

        if (!$classId) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Class ID is required']);
            return;
        }

        $pTuition = $this->parseOptionalFee($input, ['tuitionFee', 'tuition_fee'], true);
        $pBook = $this->parseOptionalFee($input, ['bookFee', 'book_fee'], false);
        $pReg = $this->parseOptionalFee($input, ['registrationFee', 'registration_fee'], false);
        $pOther = $this->parseOptionalFee($input, ['otherFee', 'other_fee'], false);
        foreach ([$pTuition, $pBook, $pReg, $pOther] as $pf) {
            if ($pf['error'] !== null) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => $pf['error']]);
                return;
            }
        }
        $hasCurrency = array_key_exists('feeCurrency', $input) || array_key_exists('fee_currency', $input);
        $feeCurrency = strtoupper(trim((string)($input['feeCurrency'] ?? $input['fee_currency'] ?? 'USD')));
        if (!in_array($feeCurrency, ['USD', 'KHR'], true)) $feeCurrency = 'USD';

        $hasPeriod = array_key_exists('feePeriod', $input) || array_key_exists('fee_period', $input);
        $feePeriod = trim((string)($input['feePeriod'] ?? $input['fee_period'] ?? 'Per Term'));
        if (!in_array($feePeriod, ['Monthly', 'Per Term', 'Per Course', 'One-Time'], true)) $feePeriod = 'Per Term';

        $hasDueRule = array_key_exists('paymentDueRule', $input) || array_key_exists('payment_due_rule', $input);
        $paymentDueRule = trim((string)($input['paymentDueRule'] ?? $input['payment_due_rule'] ?? ''));

        $rawTimeCheck = isset($input['time']) ? self::validateTimeRange((string)$input['time']) : null;
        if ($rawTimeCheck !== null) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => $rawTimeCheck]);
            return;
        }

        $location = $input['studentLocation'] ?? $input['location'] ?? $input['room'] ?? null;
        $hasTeacherId = array_key_exists('teacherId', $input);
        $teacherId = $hasTeacherId ? (!empty($input['teacherId']) && trim((string)$input['teacherId']) !== '' && $input['teacherId'] !== 'TCH-NONE' ? trim((string)$input['teacherId']) : null) : null;

        $hasPeriodId = array_key_exists('periodId', $input);
        $periodId = $hasPeriodId ? (!empty($input['periodId']) ? trim((string)$input['periodId']) : null) : null;

        $hasPricingCols = $this->hasPricingColumns();
        $oldClassRow = null;
        if ($hasPricingCols) {
            $oldStmt = $this->db->prepare("SELECT tuition_fee, book_fee, registration_fee, other_fee, fee_currency, fee_period FROM `classes` WHERE `id` = ? LIMIT 1");
            $oldStmt->execute([$classId]);
            $oldClassRow = $oldStmt->fetch() ?: null;
        }

        // Build pricing SET clauses safely (applies to FUTURE enrollments only; never alters existing students)
        $pricingSql = '';
        $pricingParams = [];
        if ($hasPricingCols) {
            if ($pTuition['present']) { $pricingSql .= ", `tuition_fee` = ?"; $pricingParams[] = $pTuition['value']; }
            if ($pBook['present']) { $pricingSql .= ", `book_fee` = ?"; $pricingParams[] = $pBook['value']; }
            if ($pReg['present']) { $pricingSql .= ", `registration_fee` = ?"; $pricingParams[] = $pReg['value']; }
            if ($pOther['present']) { $pricingSql .= ", `other_fee` = ?"; $pricingParams[] = $pOther['value']; }
            if ($hasCurrency) { $pricingSql .= ", `fee_currency` = ?"; $pricingParams[] = $feeCurrency; }
            if ($hasPeriod) { $pricingSql .= ", `fee_period` = ?"; $pricingParams[] = $feePeriod; }
            if ($hasDueRule) { $pricingSql .= ", `payment_due_rule` = ?"; $pricingParams[] = ($paymentDueRule !== '' ? $paymentDueRule : null); }
        }

        // Note: `code` is deliberately preserved from the existing record; it cannot be modified per business rule
        $stmt = $this->db->prepare("
            UPDATE `classes`
            SET `name` = COALESCE(?, `name`),
                `subject_id` = COALESCE(?, `subject_id`),
                `teacher_id` = " . ($hasTeacherId ? "?" : "`teacher_id`") . ",
                `period_id` = " . ($hasPeriodId ? "?" : "`period_id`") . ",
                `grade_level` = COALESCE(?, `grade_level`),
                `student_location` = COALESCE(?, `student_location`),
                `room` = COALESCE(?, `room`),
                `days` = COALESCE(?, `days`),
                `time` = COALESCE(?, `time`),
                `schedule` = COALESCE(?, `schedule`),
                `academic_year` = COALESCE(?, `academic_year`),
                `capacity` = COALESCE(?, `capacity`),
                `description` = COALESCE(?, `description`),
                `status` = COALESCE(?, `status`){$pricingSql}
            WHERE `id` = ?
        ");

        $cleanDays = isset($input['days']) ? self::sanitizeSchedule($input['days']) : null;
        $cleanTime = isset($input['time']) ? self::sanitizeSchedule($input['time']) : null;
        if ($cleanTime !== null) {
            $timeErr = self::validateTimeRange($cleanTime);
            if ($timeErr !== null) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => $timeErr]);
                return;
            }
        }
        $cleanSchedule = isset($input['schedule']) ? self::sanitizeSchedule($input['schedule']) : null;

        $params = [
            $input['name'] ?? null,
            $input['subjectId'] ?? $input['subject_id'] ?? null
        ];
        if ($hasTeacherId) $params[] = $teacherId;
        if ($hasPeriodId) $params[] = $periodId;
        $params[] = $input['gradeLevel'] ?? $input['grade_level'] ?? null;
        $params[] = $location;
        $params[] = $location;
        $params[] = $cleanDays;
        $params[] = $cleanTime;
        $params[] = $cleanSchedule;
        $params[] = $input['academicYear'] ?? $input['academic_year'] ?? null;
        $params[] = isset($input['capacity']) ? (int)$input['capacity'] : null;
        $params[] = $input['description'] ?? null;
        $params[] = $input['status'] ?? null;
        foreach ($pricingParams as $pp) {
            $params[] = $pp;
        }
        $params[] = $classId;

        $stmt->execute($params);

        // Write audit entry if class default pricing changed
        if ($hasPricingCols && $oldClassRow && ($pTuition['present'] || $pBook['present'] || $pReg['present'] || $pOther['present'])) {
            $newT = $pTuition['present'] ? $pTuition['value'] : ($oldClassRow['tuition_fee'] !== null ? (float)$oldClassRow['tuition_fee'] : null);
            $newB = $pBook['present'] ? $pBook['value'] : (float)($oldClassRow['book_fee'] ?? 0);
            $newR = $pReg['present'] ? $pReg['value'] : (float)($oldClassRow['registration_fee'] ?? 0);
            $newO = $pOther['present'] ? $pOther['value'] : (float)($oldClassRow['other_fee'] ?? 0);
            $oldT = $oldClassRow['tuition_fee'] !== null ? (float)$oldClassRow['tuition_fee'] : null;
            $changed = ($oldT !== $newT)
                || ((float)($oldClassRow['book_fee'] ?? 0) !== $newB)
                || ((float)($oldClassRow['registration_fee'] ?? 0) !== $newR)
                || ((float)($oldClassRow['other_fee'] ?? 0) !== $newO);
            if ($changed) {
                try {
                    $audStmt = $this->db->prepare("
                        INSERT INTO `class_pricing_audit` (
                            `class_id`, `old_tuition_fee`, `new_tuition_fee`, `old_book_fee`, `new_book_fee`,
                            `old_registration_fee`, `new_registration_fee`, `old_other_fee`, `new_other_fee`,
                            `currency`, `fee_period`, `changed_by`
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ");
                    $audStmt->execute([
                        $classId,
                        $oldT, $newT,
                        (float)($oldClassRow['book_fee'] ?? 0), $newB,
                        (float)($oldClassRow['registration_fee'] ?? 0), $newR,
                        (float)($oldClassRow['other_fee'] ?? 0), $newO,
                        $hasCurrency ? $feeCurrency : ($oldClassRow['fee_currency'] ?? 'USD'),
                        $hasPeriod ? $feePeriod : ($oldClassRow['fee_period'] ?? 'Per Term'),
                        trim((string)($authUser['name'] ?? $authUser['username'] ?? 'Admin'))
                    ]);
                } catch (Throwable $e) {
                    // Do not fail class update if audit table not migrated yet
                }
            }
        }

        $fetchStmt = $this->db->prepare($this->getBaseClassSelect() . " WHERE c.id = ? LIMIT 1");
        $fetchStmt->execute([$classId]);
        $updatedRow = $fetchStmt->fetch();

        echo json_encode([
            'success' => true,
            'data' => $updatedRow ? self::formatClassRow($updatedRow) : null,
            'message' => 'Class updated successfully'
        ]);
    }

    private function deleteClass(?string $id): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database service temporarily unavailable.']);
            return;
        }

        if (!$id) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Class ID is required']);
            return;
        }

        $this->db->beginTransaction();
        try {
            $this->db->prepare("DELETE FROM `enrollments` WHERE `class_id` = ?")->execute([$id]);
            $stmt = $this->db->prepare("DELETE FROM `classes` WHERE `id` = ?");
            $stmt->execute([$id]);
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }

        echo json_encode(['success' => true, 'message' => 'Class deleted successfully']);
    }
}

$controller = new ClassController();
$controller->handleRequest();

