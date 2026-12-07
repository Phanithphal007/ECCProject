<?php
/**
 * EduManage ECC — Class-Based Attendance Management API
 * Handles recording daily attendance per class, editing records without duplicates,
 * date-based retrieval, authorization checks, computing statistics, and exporting attendance history.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/cors.php';
require_once dirname(__DIR__) . '/config/app.php';
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/middleware/AuthMiddleware.php';
require_once dirname(__DIR__) . '/middleware/RoleMiddleware.php';

class AttendanceController {
    private ?PDO $db;

    public function __construct() {
        try {
            $this->db = Database::getConnection();
        } catch (Throwable $e) {
            $this->db = null;
        }
    }

    public function handleRequest(): void {
        $method = $_SERVER['REQUEST_METHOD'];

        try {
            switch ($method) {
                case 'GET':
                    $action = $_GET['action'] ?? 'sheet';
                    if ($action === 'history') {
                        if (!empty($_GET['student_id']) || !empty($_GET['studentId'])) {
                            $this->getStudentAttendanceHistory();
                        } else {
                            $this->getClassAttendanceHistory();
                        }
                    } elseif ($action === 'student') {
                        $this->getStudentAttendanceHistory();
                    } else {
                        $this->getClassAttendanceSheet();
                    }
                    break;
                case 'POST':
                case 'PUT':
                    $this->saveClassAttendance();
                    break;
                default:
                    http_response_code(405);
                    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
            }
        } catch (Throwable $e) {
            http_response_code(500);
            echo json_encode([
                'success' => false,
                'error' => 'Server error: ' . $e->getMessage()
            ]);
        }
    }

    /**
     * Resolve authenticated user and verify role.
     */
    private function resolveUser(): ?array {
        $user = AuthMiddleware::user();
        if ($user) {
            return $user;
        }

        // Support header-based role in local development or test suites only when DEMO_LOGIN_ENABLED is true
        if (APP_ENV !== 'production' && defined('DEMO_LOGIN_ENABLED') && DEMO_LOGIN_ENABLED) {
            $roleHeader = $_SERVER['HTTP_X_USER_ROLE'] ?? '';
            if (!empty($roleHeader)) {
                return [
                    'id' => $_SERVER['HTTP_X_USER_ID'] ?? 'USR-DEV-01',
                    'name' => 'Admin Sophea',
                    'role' => strtolower($roleHeader)
                ];
            }
        }

        return null;
    }

    /**
     * Verify teacher is assigned to class (Admins have full access).
     */
    private function verifyClassAccess(array $classInfo, ?array $user): bool {
        if (!$user) return false;
        if (($user['role'] ?? '') === 'admin') return true;

        if (($user['role'] ?? '') === 'teacher') {
            $userId = trim((string)($user['id'] ?? ''));
            $userName = strtolower(trim((string)($user['name'] ?? '')));
            $userEmail = strtolower(trim((string)($user['email'] ?? '')));
            $clsTeacherId = trim((string)($classInfo['teacher_id'] ?? ''));
            $clsTeacherName = strtolower(trim((string)($classInfo['teacherName'] ?? $classInfo['teacher'] ?? '')));
            $clsTeacherEmail = strtolower(trim((string)($classInfo['teacherEmail'] ?? '')));

            if ($clsTeacherId !== '' && $clsTeacherId === $userId) {
                return true;
            }
            if ($clsTeacherEmail !== '' && $userEmail !== '' && $clsTeacherEmail === $userEmail) {
                return true;
            }
            if ($clsTeacherName !== '' && $userName !== '') {
                $cleanClsName = preg_replace('/^teacher\s+/i', '', $clsTeacherName);
                $cleanUsrName = preg_replace('/^teacher\s+/i', '', $userName);
                if ($clsTeacherName === $userName || $cleanClsName === $cleanUsrName) {
                    return true;
                }
            }
            if ($this->db && $userEmail !== '' && $clsTeacherId !== '') {
                $tStmt = $this->db->prepare("SELECT id FROM teachers WHERE LOWER(email) = ? LIMIT 1");
                $tStmt->execute([$userEmail]);
                $resolvedTchId = $tStmt->fetchColumn();
                if ($resolvedTchId && $resolvedTchId === $clsTeacherId) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Get attendance sheet for a specific class and date.
     * Accurately reflects whether attendance was recorded or is unrecorded.
     */
    private function getClassAttendanceSheet(): void {
        $user = $this->resolveUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['success' => false, 'error' => 'Authentication required']);
            return;
        }

        $classId = trim($_GET['class_id'] ?? '');
        $date = trim($_GET['date'] ?? date('Y-m-d'));

        if ($classId === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Missing required parameter: class_id']);
            return;
        }

        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid date format (must be YYYY-MM-DD)']);
            return;
        }

        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database connection unavailable']);
            return;
        }

        // Verify class exists
        $clsStmt = $this->db->prepare("SELECT c.*, t.name AS teacherName, t.email AS teacherEmail FROM classes c LEFT JOIN teachers t ON c.teacher_id = t.id WHERE c.id = :cid LIMIT 1");
        $clsStmt->execute(['cid' => $classId]);
        $classInfo = $clsStmt->fetch();

        if (!$classInfo) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => "English class with ID '{$classId}' not found"]);
            return;
        }

        // Verify teacher permission
        if (!$this->verifyClassAccess($classInfo, $user)) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => 'Access denied: You are not authorized to view attendance for this class']);
            return;
        }

        // Fetch students actively enrolled in this class (ONLY_FULL_GROUP_BY compliant)
        $query = "
            SELECT 
                s.id,
                s.student_id AS studentCode,
                s.name,
                s.khmer_name AS khmerName,
                s.gender,
                s.grade,
                s.avatar,
                s.guardian_phone AS guardianPhone,
                a.id AS recordId,
                a.status,
                a.remarks,
                a.recorded_by AS recordedBy,
                a.created_at AS recordedAt,
                a.updated_at AS updatedAt
            FROM (
                SELECT DISTINCT st.id, st.student_id, st.name, st.khmer_name, st.gender, st.grade, st.avatar, st.guardian_phone, e.class_id
                FROM enrollments e
                INNER JOIN students st ON (st.id = e.student_id OR st.student_id = e.student_id) AND st.status != 'Archived'
                WHERE e.class_id = ? AND e.status = 'Active'
            ) s
            LEFT JOIN attendance a ON a.id = (
                SELECT a2.id FROM attendance a2
                WHERE (a2.student_id = s.id OR (s.student_id IS NOT NULL AND a2.student_id = s.student_id))
                  AND a2.class_id = s.class_id
                  AND a2.attendance_date = ?
                ORDER BY a2.updated_at DESC, a2.id DESC
                LIMIT 1
            )
            ORDER BY s.name ASC
        ";

        $stmt = $this->db->prepare($query);
        $stmt->execute([$classId, $date]);
        $roster = $stmt->fetchAll();

        // Evaluate whether this date has recorded attendance
        $isRecorded = false;
        $recordedBy = null;
        $recordedAt = null;
        $lastUpdated = null;

        $presentCount = 0;
        $absentCount = 0;
        $lateCount = 0;
        $excusedCount = 0;

        foreach ($roster as &$student) {
            if ($student['recordId'] !== null) {
                $isRecorded = true;
                if ($recordedBy === null && !empty($student['recordedBy'])) {
                    $recordedBy = $student['recordedBy'];
                }
                if ($recordedAt === null && !empty($student['recordedAt'])) {
                    $recordedAt = $student['recordedAt'];
                }
                if ($student['updatedAt'] !== null && ($lastUpdated === null || $student['updatedAt'] > $lastUpdated)) {
                    $lastUpdated = $student['updatedAt'];
                }

                $st = $student['status'];
                if ($st === 'Present') $presentCount++;
                elseif ($st === 'Absent') $absentCount++;
                elseif ($st === 'Late') $lateCount++;
                elseif ($st === 'Excused') $excusedCount++;
            }
        }
        unset($student);

        $totalStudents = count($roster);
        $effectiveRate = 0.0;
        if ($isRecorded && $totalStudents > 0) {
            $effective = $presentCount + ($lateCount * 0.8) + ($excusedCount * 0.9);
            $effectiveRate = round(($effective / $totalStudents) * 100, 1);
        }

        $windowCheck = $this->validateAttendanceTimeWindow($classInfo, $date, $user, false, $_GET);
        $windowStatus = [
            'status' => $windowCheck['code'] ?? 'UNKNOWN',
            'isWindowOpen' => $windowCheck['allowed'] ?? false,
            'code' => $windowCheck['code'] ?? '',
            'message' => $windowCheck['error'] ?? 'Attendance window open',
            'schedule' => $windowCheck['schedule'] ?? null,
            'cambodiaTime' => $windowCheck['cambodiaTime'] ?? null
        ];

        echo json_encode([
            'success' => true,
            'classId' => $classId,
            'className' => $classInfo['name'],
            'gradeLevel' => $classInfo['grade_level'],
            'teacher' => $classInfo['teacherName'] ?? $classInfo['teacher'] ?? '',
            'date' => $date,
            'isRecorded' => $isRecorded,
            'hasExistingRecord' => $isRecorded,
            'recordedBy' => $recordedBy,
            'recordedAt' => $recordedAt,
            'lastUpdated' => $lastUpdated,
            'students' => $roster,
            'windowStatus' => $windowStatus,
            'statistics' => [
                'total' => $totalStudents,
                'present' => $presentCount,
                'absent' => $absentCount,
                'late' => $lateCount,
                'excused' => $excusedCount,
                'attendanceRate' => $effectiveRate,
                'isRecorded' => $isRecorded
            ]
        ]);
    }

    /**
     * Get attendance history for a class (summaries grouped by date).
     */
    private function getClassAttendanceHistory(): void {
        $user = $this->resolveUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['success' => false, 'error' => 'Authentication required', 'data' => []]);
            return;
        }

        $classId = trim($_GET['class_id'] ?? '');
        $startDate = trim($_GET['start_date'] ?? date('Y-m-01', strtotime('-3 months')));
        $endDate = trim($_GET['end_date'] ?? date('Y-m-d', strtotime('+1 month')));

        if ($classId === '') {
            http_response_code(400);
            echo json_encode([
                'success' => false,
                'error' => 'Validation error: class_id is required to fetch attendance history.',
                'data' => []
            ]);
            return;
        }

        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database connection unavailable', 'data' => []]);
            return;
        }

        // Daily summaries
        $summaryStmt = $this->db->prepare("
            SELECT 
                attendance_date AS date,
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
                SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
                SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late,
                SUM(CASE WHEN status = 'Excused' THEN 1 ELSE 0 END) AS excused,
                MAX(recorded_by) AS recordedBy,
                MAX(updated_at) AS lastUpdated
            FROM attendance
            WHERE class_id = :cid AND attendance_date BETWEEN :sdate AND :edate
            GROUP BY attendance_date
            ORDER BY attendance_date DESC
        ");
        $summaryStmt->execute(['cid' => $classId, 'sdate' => $startDate, 'edate' => $endDate]);
        $dailySummaries = $summaryStmt->fetchAll();

        foreach ($dailySummaries as &$day) {
            $tot = (int)$day['total'];
            $pres = (int)$day['present'];
            $late = (int)$day['late'];
            $exc = (int)$day['excused'];
            $day['rate'] = $tot > 0 ? round((($pres + ($late * 0.8) + ($exc * 0.9)) / $tot) * 100, 1) : 100.0;
        }

        echo json_encode([
            'success' => true,
            'message' => 'Attendance history retrieved successfully.',
            'classId' => $classId,
            'startDate' => $startDate,
            'endDate' => $endDate,
            'history' => $dailySummaries,
            'data' => $dailySummaries
        ]);
    }

    /**
     * Get attendance history for a single student.
     * Accurately aggregates attendance records across classes and computes summary statistics.
     */
    private function getStudentAttendanceHistory(): void {
        $user = $this->resolveUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['success' => false, 'error' => 'Authentication required']);
            return;
        }

        $studentId = trim($_GET['student_id'] ?? $_GET['studentId'] ?? $_GET['id'] ?? '');
        if ($studentId === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Missing student_id parameter']);
            return;
        }

        if (!in_array($user['role'] ?? '', ['admin', 'teacher'], true)) {
            if (($user['role'] ?? '') === 'parent' && !RoleMiddleware::verifyParentAccess($studentId)) {
                http_response_code(403);
                echo json_encode(['success' => false, 'error' => '403 Forbidden: Access denied for this student']);
                return;
            }
            if (($user['role'] ?? '') === 'student') {
                $ownSid = $user['studentId'] ?? $user['student_id'] ?? '';
                if ($ownSid !== $studentId) {
                    http_response_code(403);
                    echo json_encode(['success' => false, 'error' => '403 Forbidden: Access denied for this student']);
                    return;
                }
            }
        }

        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database connection unavailable']);
            return;
        }

        // Resolve canonical student ID and code
        $stdStmt = $this->db->prepare("SELECT id, student_id, name, khmer_name FROM students WHERE id = :sid1 OR student_id = :sid2 LIMIT 1");
        $stdStmt->execute(['sid1' => $studentId, 'sid2' => $studentId]);
        $studentRow = $stdStmt->fetch();

        $canonicalId = $studentRow['id'] ?? $studentId;
        $studentCode = $studentRow['student_id'] ?? $studentId;

        // Optional class filter if requested
        $classFilter = trim($_GET['class_id'] ?? $_GET['classId'] ?? '');

        $sql = "
            SELECT 
                a.id,
                a.student_id AS studentId,
                a.class_id AS classId,
                COALESCE(c.name, a.class_id) AS className,
                c.code AS classCode,
                c.grade_level AS gradeLevel,
                a.attendance_date AS date,
                a.status,
                a.remarks,
                a.recorded_by AS recordedBy,
                a.created_at AS recordedAt,
                a.updated_at AS updatedAt
            FROM attendance a
            LEFT JOIN classes c ON a.class_id = c.id
            WHERE (a.student_id = :cid OR a.student_id = :code)
        ";
        $params = [
            'cid' => $canonicalId,
            'code' => $studentCode
        ];

        if ($classFilter !== '' && $classFilter !== 'All') {
            $sql .= " AND a.class_id = :class_filter";
            $params['class_filter'] = $classFilter;
        }

        $sql .= " ORDER BY a.attendance_date DESC, a.id DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $records = $stmt->fetchAll();

        $totalSessions = count($records);
        $presentCount = 0;
        $lateCount = 0;
        $absentCount = 0;
        $excusedCount = 0;

        foreach ($records as $r) {
            $st = $r['status'] ?? '';
            if ($st === 'Present') $presentCount++;
            elseif ($st === 'Late') $lateCount++;
            elseif ($st === 'Absent') $absentCount++;
            elseif ($st === 'Excused') $excusedCount++;
        }

        // Standard formula: Total Sessions > 0 ? ((Present + Late * 0.8 + Excused * 0.9) / Total Sessions) * 100 : 100%
        $attendanceRate = $totalSessions > 0
            ? round((($presentCount + ($lateCount * 0.8) + ($excusedCount * 0.9)) / $totalSessions) * 100, 1)
            : 100.0;

        echo json_encode([
            'success' => true,
            'studentId' => $canonicalId,
            'studentCode' => $studentCode,
            'studentName' => $studentRow['name'] ?? '',
            'summary' => [
                'total' => $totalSessions,
                'totalSessions' => $totalSessions,
                'present' => $presentCount,
                'late' => $lateCount,
                'absent' => $absentCount,
                'excused' => $excusedCount,
                'attendanceRate' => $attendanceRate
            ],
            'records' => $records,
            'data' => $records
        ]);
    }

    /**
     * Resolves the current DateTime strictly in Asia/Phnom_Penh timezone.
     * Supports controlled test clocks for boundary test suites.
     */
    private function getCambodiaDateTime(?array $input = null): DateTime {
        $tz = new DateTimeZone('Asia/Phnom_Penh');
        $testHeader = $_SERVER['HTTP_X_TEST_TIME'] ?? $_SERVER['REDIRECT_HTTP_X_TEST_TIME'] ?? null;
        $testTime = $testHeader ?: ($input['test_time'] ?? null);

        if (!empty($testTime)) {
            try {
                return new DateTime((string)$testTime, $tz);
            } catch (Throwable $e) {
                // fallback to real now
            }
        }

        return new DateTime('now', $tz);
    }

    /**
     * Converts a time string (e.g. "08:00 AM", "09:30 AM", "14:30") to minutes from midnight.
     */
    public static function parseTimeToMinutes(?string $timeStr): ?int {
        if ($timeStr === null) return null;
        $clean = trim($timeStr);
        if ($clean === '') return null;

        // 24-hour format "HH:MM"
        if (preg_match('/^(\d{1,2}):(\d{2})$/', $clean, $m)) {
            return ((int)$m[1]) * 60 + ((int)$m[2]);
        }

        // 12-hour format "HH:MM AM/PM"
        if (preg_match('/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i', $clean, $m)) {
            $hour = (int)$m[1];
            $min = (int)$m[2];
            $meridiem = strtoupper($m[3] ?? '');
            if ($meridiem === 'PM' && $hour < 12) {
                $hour += 12;
            } elseif ($meridiem === 'AM' && $hour === 12) {
                $hour = 0;
            }
            return $hour * 60 + $min;
        }

        return null;
    }

    /**
     * Formats minutes from midnight to a 12-hour time string "hh:mm AM/PM".
     */
    public static function formatMinutesToTime(int $minutes): string {
        $minutes = max(0, min(1439, $minutes));
        $hour24 = intdiv($minutes, 60);
        $min = $minutes % 60;
        $meridiem = $hour24 >= 12 ? 'PM' : 'AM';
        $hour12 = $hour24 % 12;
        if ($hour12 === 0) $hour12 = 12;
        return sprintf('%02d:%02d %s', $hour12, $min, $meridiem);
    }

    /**
     * Expands day range or list into an array of individual weekday names.
     */
    public static function expandScheduleDays(?string $daysStr): array {
        if ($daysStr === null) return [];
        $str = strtolower(trim($daysStr));
        if ($str === '') return [];

        if (strpos($str, 'mon') !== false && strpos($str, 'fri') !== false && (strpos($str, '–') !== false || strpos($str, '-') !== false)) {
            return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
        }
        if (strpos($str, 'mon') !== false && strpos($str, 'sat') !== false && (strpos($str, '–') !== false || strpos($str, '-') !== false)) {
            return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        }
        if (strpos($str, 'sat') !== false && strpos($str, 'sun') !== false) {
            return ['Saturday', 'Sunday'];
        }

        $weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        $matched = [];
        foreach ($weekdays as $d) {
            $short = strtolower(substr($d, 0, 3));
            if (strpos($str, strtolower($d)) !== false || strpos($str, $short) !== false) {
                $matched[] = $d;
            }
        }
        return !empty($matched) ? array_values(array_unique($matched)) : [];
    }

    /**
     * Extracts schedule details (working days, start/end times in minutes) from class row.
     */
    private function extractScheduleMetadata(array $classInfo): array {
        $rawDays = $classInfo['days'] ?? $classInfo['schedule'] ?? '';
        $scheduledDays = self::expandScheduleDays($rawDays);

        $startStr = $classInfo['startTime'] ?? $classInfo['start_time'] ?? null;
        $endStr = $classInfo['endTime'] ?? $classInfo['end_time'] ?? null;

        if (!$startStr || !$endStr) {
            $timeSource = $classInfo['time'] ?? $classInfo['schedule'] ?? '';
            if (preg_match('/(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)?)\s*[-–—to]+\s*(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)?)/iu', $timeSource, $match)) {
                $startStr = trim($match[1]);
                $endStr = trim($match[2]);
            }
        }

        $startStr = $startStr ?: '08:00 AM';
        $endStr = $endStr ?: '09:30 AM';

        $startMinutes = self::parseTimeToMinutes($startStr) ?? 480;
        $endMinutes = self::parseTimeToMinutes($endStr) ?? 570;

        return [
            'rawDays' => $rawDays,
            'scheduledDays' => $scheduledDays,
            'startStr' => self::formatMinutesToTime($startMinutes),
            'endStr' => self::formatMinutesToTime($endMinutes),
            'startMinutes' => $startMinutes,
            'endMinutes' => $endMinutes
        ];
    }

    /**
     * Strict Schedule Time Window Enforcement
     * Timezone: Asia/Phnom_Penh
     */
    private function validateAttendanceTimeWindow(
        array $classInfo,
        string $attendanceDate,
        array $user,
        bool $isAdminOverride = false,
        ?array $input = null
    ): array {
        $now = $this->getCambodiaDateTime($input);
        $todayStr = $now->format('Y-m-d');
        $currentMinutes = ((int)$now->format('H')) * 60 + ((int)$now->format('i'));
        $currentWeekday = $now->format('l');
        $currentTimeDisplay = $now->format('h:i A');

        $schedule = $this->extractScheduleMetadata($classInfo);
        $startStr = $schedule['startStr'];
        $endStr = $schedule['endStr'];
        $startMinutes = $schedule['startMinutes'];
        $endMinutes = $schedule['endMinutes'];
        $scheduledDays = $schedule['scheduledDays'];

        $cambodiaInfo = [
            'currentTime' => $currentTimeDisplay,
            'currentMinutes' => $currentMinutes,
            'currentDate' => $todayStr,
            'currentWeekday' => $currentWeekday,
            'timeZone' => 'Asia/Phnom_Penh'
        ];

        // Audit logger helper for admin overrides
        $logOverride = function(string $rawStatus, string $reason) use ($user, $classInfo, $attendanceDate, $now, $startStr, $endStr): void {
            $logDir = dirname(__DIR__) . '/logs';
            if (!is_dir($logDir)) {
                @mkdir($logDir, 0755, true);
            }
            $logLine = sprintf(
                "[%s] ADMIN_OVERRIDE | User: %s (%s) | Role: %s | Class: %s (%s) | Date: %s | Window: %s (%s – %s) | Reason: %s\n",
                $now->format('Y-m-d H:i:s T'),
                $user['name'] ?? 'Unknown',
                $user['id'] ?? 'USR-DEV-01',
                $user['role'] ?? 'admin',
                $classInfo['name'],
                $classInfo['id'],
                $attendanceDate,
                $rawStatus,
                $startStr,
                $endStr,
                $reason
            );
            @file_put_contents($logDir . '/attendance_audit.log', $logLine, FILE_APPEND);
        };

        // CASE 1: TODAY'S ATTENDANCE
        if ($attendanceDate === $todayStr) {
            // Check 1: Is today a scheduled teaching day?
            $isScheduledDay = in_array($currentWeekday, $scheduledDays, true);
            if (!$isScheduledDay) {
                if ($isAdminOverride && ($user['role'] ?? '') === 'admin') {
                    $logOverride('NO_CLASS_SCHEDULED', $input['override_reason'] ?? 'Admin override for non-scheduled day');
                    return [
                        'allowed' => true,
                        'code' => 'ADMIN_OVERRIDE_NON_SCHEDULED',
                        'raw_status' => 'NO_CLASS_SCHEDULED',
                        'schedule' => $schedule,
                        'cambodiaTime' => $cambodiaInfo
                    ];
                }
                return [
                    'allowed' => false,
                    'code' => 'NO_CLASS_SCHEDULED',
                    'raw_status' => 'NO_CLASS_SCHEDULED',
                    'error' => "403 Forbidden: No class scheduled for '{$classInfo['name']}' on {$currentWeekday} ({$attendanceDate}). Scheduled days: {$classInfo['days']}.",
                    'schedule' => $schedule,
                    'cambodiaTime' => $cambodiaInfo
                ];
            }

            // Check 2: Time Window
            if ($currentMinutes < $startMinutes) {
                if ($isAdminOverride && ($user['role'] ?? '') === 'admin') {
                    $logOverride('WINDOW_NOT_YET_OPEN', $input['override_reason'] ?? 'Admin override before window start');
                    return [
                        'allowed' => true,
                        'code' => 'ADMIN_OVERRIDE_EARLY',
                        'raw_status' => 'WINDOW_NOT_YET_OPEN',
                        'schedule' => $schedule,
                        'cambodiaTime' => $cambodiaInfo
                    ];
                }
                return [
                    'allowed' => false,
                    'code' => 'WINDOW_NOT_YET_OPEN',
                    'raw_status' => 'WINDOW_NOT_YET_OPEN',
                    'error' => "403 Forbidden: Attendance window is not yet open. Scheduled window is {$startStr} – {$endStr} (Asia/Phnom_Penh). Current time is {$currentTimeDisplay}.",
                    'schedule' => $schedule,
                    'cambodiaTime' => $cambodiaInfo
                ];
            }

            if ($currentMinutes > $endMinutes) {
                if ($isAdminOverride && ($user['role'] ?? '') === 'admin') {
                    $logOverride('WINDOW_CLOSED', $input['override_reason'] ?? 'Admin override after window closed');
                    return [
                        'allowed' => true,
                        'code' => 'ADMIN_OVERRIDE_CLOSED',
                        'raw_status' => 'WINDOW_CLOSED',
                        'schedule' => $schedule,
                        'cambodiaTime' => $cambodiaInfo
                    ];
                }
                return [
                    'allowed' => false,
                    'code' => 'WINDOW_CLOSED',
                    'raw_status' => 'WINDOW_CLOSED',
                    'error' => "403 Forbidden: Attendance window is closed. Scheduled window was {$startStr} – {$endStr} (Asia/Phnom_Penh). Current time is {$currentTimeDisplay}.",
                    'schedule' => $schedule,
                    'cambodiaTime' => $cambodiaInfo
                ];
            }

            // Exactly within [startMinutes, endMinutes]
            return [
                'allowed' => true,
                'code' => 'WINDOW_OPEN',
                'raw_status' => 'WINDOW_OPEN',
                'schedule' => $schedule,
                'cambodiaTime' => $cambodiaInfo
            ];
        }

        // CASE 2: FUTURE DATES
        if ($attendanceDate > $todayStr) {
            $targetObj = DateTime::createFromFormat('Y-m-d', $attendanceDate, new DateTimeZone('Asia/Phnom_Penh'));
            $targetWeekday = $targetObj ? $targetObj->format('l') : '';
            $isTargetScheduled = in_array($targetWeekday, $scheduledDays, true);

            if (($user['role'] ?? '') === 'admin' || $isTargetScheduled) {
                return [
                    'allowed' => true,
                    'code' => 'FUTURE_SCHEDULED',
                    'raw_status' => 'FUTURE_SCHEDULED',
                    'schedule' => $schedule,
                    'cambodiaTime' => $cambodiaInfo
                ];
            }

            if ($isAdminOverride && ($user['role'] ?? '') === 'admin') {
                $logOverride('FUTURE_NON_SCHEDULED', $input['override_reason'] ?? 'Admin override for future non-scheduled date');
                return [
                    'allowed' => true,
                    'code' => 'ADMIN_OVERRIDE_FUTURE',
                    'raw_status' => 'FUTURE_NON_SCHEDULED',
                    'schedule' => $schedule,
                    'cambodiaTime' => $cambodiaInfo
                ];
            }

            return [
                'allowed' => false,
                'code' => 'FUTURE_NON_SCHEDULED',
                'raw_status' => 'FUTURE_NON_SCHEDULED',
                'error' => "403 Forbidden: {$attendanceDate} ({$targetWeekday}) is not a scheduled teaching day for '{$classInfo['name']}'.",
                'schedule' => $schedule,
                'cambodiaTime' => $cambodiaInfo
            ];
        }

        // CASE 3: PAST DATES
        return [
            'allowed' => true,
            'code' => 'PAST_DATE',
            'raw_status' => 'PAST_DATE',
            'schedule' => $schedule,
            'cambodiaTime' => $cambodiaInfo
        ];
    }

    /**
     * Save/Update attendance records in bulk.
     * Uses ON DUPLICATE KEY UPDATE to strictly prevent duplicate rows for the same student+class+date.
     * Supports saving today, tomorrow, past dates, and future dates.
     */
    private function saveClassAttendance(): void {
        $user = $this->resolveUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['success' => false, 'error' => 'Authentication required to record attendance']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true);

        if (!is_array($input)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid JSON payload']);
            return;
        }

        $classId = trim($input['class_id'] ?? $input['classId'] ?? '');
        $date = trim($input['attendance_date'] ?? $input['date'] ?? date('Y-m-d'));
        $records = $input['records'] ?? $input['students'] ?? [];
        
        // Use authenticated user's name or fallback
        $defaultRecordedBy = $user['name'] ?? 'Teacher Sophea';
        $recordedBy = trim($input['recorded_by'] ?? $input['recordedBy'] ?? $defaultRecordedBy);

        if ($classId === '' || !is_array($records) || empty($records)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'class_id and at least one student record are required']);
            return;
        }

        // Validate date format YYYY-MM-DD
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid date format (must be YYYY-MM-DD)']);
            return;
        }

        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database connection unavailable']);
            return;
        }

        // Verify class exists and check authorization
        $clsStmt = $this->db->prepare("SELECT c.*, t.name AS teacherName, t.email AS teacherEmail FROM classes c LEFT JOIN teachers t ON c.teacher_id = t.id WHERE c.id = :cid LIMIT 1");
        $clsStmt->execute(['cid' => $classId]);
        $classInfo = $clsStmt->fetch();

        if (!$classInfo) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => "Class with ID '{$classId}' not found"]);
            return;
        }

        if (!$this->verifyClassAccess($classInfo, $user)) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => 'Access denied: You are not authorized to record attendance for this class']);
            return;
        }

        // Strict Cambodia Schedule Time Window Validation (Asia/Phnom_Penh)
        $isAdminOverride = !empty($input['admin_override']) && $input['admin_override'] === true;
        $windowCheck = $this->validateAttendanceTimeWindow($classInfo, $date, $user, $isAdminOverride, $input);
        if (!$windowCheck['allowed']) {
            http_response_code(403);
            echo json_encode([
                'success' => false,
                'error' => $windowCheck['error'],
                'code' => $windowCheck['code'],
                'schedule' => $windowCheck['schedule'] ?? null,
                'cambodiaTime' => $windowCheck['cambodiaTime'] ?? null
            ]);
            return;
        }

        $allowedStatuses = ['Present', 'Absent', 'Late', 'Excused'];

        // Filter valid student IDs existing in students table
        $validStudentStmt = $this->db->prepare("SELECT id FROM students WHERE id = :sid LIMIT 1");

        $this->db->beginTransaction();

        try {
            $sql = "
                INSERT INTO attendance (student_id, class_id, attendance_date, status, remarks, recorded_by)
                VALUES (:student_id, :class_id, :attendance_date, :status, :remarks, :recorded_by)
                ON DUPLICATE KEY UPDATE
                    status = VALUES(status),
                    remarks = VALUES(remarks),
                    recorded_by = VALUES(recorded_by),
                    updated_at = CURRENT_TIMESTAMP
            ";

            $stmt = $this->db->prepare($sql);
            $savedCount = 0;

            foreach ($records as $r) {
                $studentId = trim($r['student_id'] ?? $r['id'] ?? $r['studentId'] ?? '');
                $status = trim($r['status'] ?? 'Present');
                $remarks = trim($r['remarks'] ?? '');

                if ($studentId === '') continue;

                // Validate student exists in database
                $validStudentStmt->execute(['sid' => $studentId]);
                if (!$validStudentStmt->fetch()) {
                    continue;
                }

                if (!in_array($status, $allowedStatuses, true)) {
                    $status = 'Present';
                }

                $stmt->execute([
                    'student_id' => $studentId,
                    'class_id' => $classId,
                    'attendance_date' => $date,
                    'status' => $status,
                    'remarks' => $remarks !== '' ? $remarks : null,
                    'recorded_by' => $recordedBy
                ]);
                $savedCount++;
            }

            // Update student overall attendance rate in students table
            $updateRateStmt = $this->db->prepare("
                UPDATE students s
                SET attendance_rate = COALESCE((
                    SELECT ROUND(((COUNT(CASE WHEN a.status = 'Present' THEN 1 END) + 
                                  (COUNT(CASE WHEN a.status = 'Late' THEN 1 END) * 0.8) +
                                  (COUNT(CASE WHEN a.status = 'Excused' THEN 1 END) * 0.9)) / NULLIF(COUNT(*), 0)) * 100, 1)
                    FROM attendance a
                    WHERE a.student_id = s.id
                ), 100.00)
                WHERE s.id IN (
                    SELECT student_id FROM enrollments WHERE class_id = :cid
                    UNION
                    SELECT student_id FROM attendance WHERE class_id = :cid2 AND attendance_date = :att_date
                )
            ");
            $updateRateStmt->execute(['cid' => $classId, 'cid2' => $classId, 'att_date' => $date]);

            $this->db->commit();

            echo json_encode([
                'success' => true,
                'message' => "Attendance for {$savedCount} student(s) successfully recorded.",
                'classId' => $classId,
                'date' => $date,
                'savedCount' => $savedCount,
                'isRecorded' => true,
                'recordedBy' => $recordedBy,
                'admin_override' => $isAdminOverride,
                'override_reason' => $isAdminOverride ? ($input['override_reason'] ?? null) : null,
                'timestamp' => date('Y-m-d H:i:s')
            ]);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }
}

$controller = new AttendanceController();
$controller->handleRequest();
