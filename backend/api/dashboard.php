<?php
/**
 * ECC EduManage — Dashboard API Endpoint
 * Computes live metrics and statistics directly from MySQL database.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/Response.php';
require_once __DIR__ . '/../middleware/RoleMiddleware.php';

// Require Staff (Admin or Teacher) role to access dashboard statistics
RoleMiddleware::requireStaff();

$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method !== 'GET') {
    Response::error('Method not allowed', 405);
}

try {
    // 1. Total Students
    $totalStudents = (int)$pdo->query("SELECT COUNT(*) FROM students WHERE status != 'Archived'")->fetchColumn();
    $activeStudents = (int)$pdo->query("SELECT COUNT(*) FROM students WHERE status = 'Active'")->fetchColumn();

    // 2. Active Classes
    $activeClasses = (int)$pdo->query("SELECT COUNT(*) FROM classes WHERE status = 'Active'")->fetchColumn();

    // 3. Total Teachers
    $totalTeachers = (int)$pdo->query("SELECT COUNT(*) FROM teachers WHERE status = 'Active'")->fetchColumn();

    // 4. Total Courses / Subjects
    $totalCourses = (int)$pdo->query("SELECT COUNT(*) FROM subjects WHERE status = 'Active'")->fetchColumn();

    // 5. Average Attendance
    $avgAttendance = (float)$pdo->query("SELECT ROUND(COALESCE(AVG(attendance_rate), 0.0), 1) FROM students WHERE status = 'Active'")->fetchColumn();

    // 6. Financial Metrics: Collected Tuition USD, Pending Tuition USD, Overdue Tuition USD
    $collectedUSD = (float)$pdo->query("SELECT COALESCE(SUM(amount), 0) FROM student_payments")->fetchColumn();
    
    $pendingInvoices = (float)$pdo->query("
        SELECT COALESCE(SUM(balance), 0) 
        FROM invoices 
        WHERE status != 'Paid' AND balance > 0
    ")->fetchColumn();

    if ($pendingInvoices <= 0) {
        $totalFees = (float)$pdo->query("SELECT COALESCE(SUM(tuition_fee), 0) FROM students WHERE status = 'Active'")->fetchColumn();
        $pendingInvoices = max(0.0, $totalFees - $collectedUSD);
    }

    $overdueInvoices = (float)$pdo->query("
        SELECT COALESCE(SUM(balance), 0)
        FROM invoices
        WHERE status != 'Paid' AND balance > 0 AND due_date < CURDATE()
    ")->fetchColumn();

    // 7. Recent Students (latest 5)
    $stmtRecent = $pdo->query("
        SELECT id, student_id AS studentId, name, khmer_name AS khmerName, gender, grade,
               english_level AS englishLevel, tuition_status, tuition_status AS tuitionStatus,
               tuition_status AS paymentStatus, attendance_rate, attendance_rate AS attendanceRate,
               guardian_name AS guardianName, guardian_phone AS guardianPhone,
               status, avatar, join_date AS joinDate, created_at
        FROM students 
        WHERE status != 'Archived'
        ORDER BY created_at DESC 
        LIMIT 5
    ");
    $recentStudents = $stmtRecent->fetchAll(PDO::FETCH_ASSOC);

    // 8. Students requiring attention (low attendance or overdue/unpaid tuition)
    $stmtAttention = $pdo->query("
        SELECT id, student_id AS studentId, name, khmer_name AS khmerName, grade,
               english_level AS englishLevel, tuition_status, tuition_status AS tuitionStatus,
               tuition_status AS paymentStatus, attendance_rate, attendance_rate AS attendanceRate,
               guardian_name AS guardianName, guardian_phone AS guardianPhone,
               notes, status, avatar
        FROM students
        WHERE status != 'Archived' AND (attendance_rate < 90 OR tuition_status IN ('Overdue', 'Unpaid'))
        ORDER BY (tuition_status = 'Overdue') DESC, attendance_rate ASC
        LIMIT 6
    ");
    $attentionStudents = array_map(function(array $st): array {
        $att = (float)($st['attendance_rate'] ?? 100.0);
        $pay = $st['tuition_status'] ?? 'Unpaid';
        if ($pay === 'Overdue') {
            $st['attentionReason'] = 'Overdue Tuition Balance';
        } elseif ($att < 90) {
            $st['attentionReason'] = "Attendance Below 90% ({$att}%)";
        } else {
            $st['attentionReason'] = 'Unpaid Term Tuition';
        }
        return $st;
    }, $stmtAttention->fetchAll(PDO::FETCH_ASSOC));

    // 9. Today's Classes Schedule
    $stmtSchedule = $pdo->query("
        SELECT c.id, c.code, c.name, c.room, c.schedule, c.days, c.time,
               s.name AS subject_name,
               t.name AS teacher_name,
               (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id AND e.status = 'Active') AS enrolled_count,
               c.capacity
        FROM classes c
        LEFT JOIN subjects s ON c.subject_id = s.id
        LEFT JOIN teachers t ON c.teacher_id = t.id
        WHERE c.status = 'Active'
        ORDER BY c.code ASC
        LIMIT 6
    ");
    $todayClasses = $stmtSchedule->fetchAll(PDO::FETCH_ASSOC);

    // 10. Classroom Activities
    $stmtActivities = $pdo->query("SELECT * FROM activities ORDER BY created_at DESC LIMIT 6");
    $activities = $stmtActivities->fetchAll(PDO::FETCH_ASSOC);

    // 11. Announcements
    $stmtAnnouncements = $pdo->query("SELECT * FROM announcements ORDER BY is_pinned DESC, publish_date DESC LIMIT 5");
    $announcements = $stmtAnnouncements->fetchAll(PDO::FETCH_ASSOC);

    $stats = [
        'totalStudents' => $totalStudents,
        'activeStudents' => $activeStudents,
        'activeClasses' => $activeClasses,
        'totalTeachers' => $totalTeachers,
        'totalCourses' => $totalCourses,
        'averageAttendance' => $avgAttendance,
        'collectedTuitionUSD' => $collectedUSD,
        'pendingTuitionUSD' => $pendingInvoices,
        'overdueTuitionUSD' => $overdueInvoices,
        'recentStudents' => $recentStudents,
        'attentionStudents' => $attentionStudents,
        'todayClassesSchedule' => $todayClasses,
        'classroomActivities' => $activities,
        'announcements' => $announcements,
    ];

    Response::success($stats, 'Dashboard statistics loaded successfully');

} catch (Throwable $e) {
    Response::serverError('Failed to load dashboard metrics: ' . $e->getMessage());
}
