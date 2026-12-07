<?php
/**
 * ECC EduManage — Reports & Analytics API Endpoint
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/Response.php';
require_once __DIR__ . '/../middleware/RoleMiddleware.php';

// Require Staff (Admin or Teacher) role to view school reports
RoleMiddleware::requireStaff();

$pdo = Database::getConnection();
$type = $_GET['type'] ?? 'overview';

switch ($type) {
    case 'attendance':
        $classes = $pdo->query("
            SELECT c.id, c.code, c.name, c.grade_level AS grade,
                   COALESCE(att.total_marked, 0) AS total_marked,
                   COALESCE(att.present_count, 0) AS present_count,
                   COALESCE(att.late_count, 0) AS late_count,
                   COALESCE(att.absent_count, 0) AS absent_count,
                   COALESCE(att.excused_count, 0) AS excused_count,
                   ROUND(COALESCE(((att.present_count + att.late_count) / NULLIF(att.total_marked, 0)) * 100, 100.0), 1) AS attendance_rate
            FROM classes c
            LEFT JOIN (
                SELECT class_id,
                       COUNT(id) AS total_marked,
                       SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present_count,
                       SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late_count,
                       SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent_count,
                       SUM(CASE WHEN status IN ('Excused', 'Permission') THEN 1 ELSE 0 END) AS excused_count
                FROM attendance
                GROUP BY class_id
            ) att ON c.id = att.class_id
            WHERE c.status = 'Active'
            ORDER BY c.grade_level ASC, c.name ASC
        ")->fetchAll(PDO::FETCH_ASSOC);

        $excusedLeaves = (int)$pdo->query("SELECT COUNT(*) FROM attendance WHERE status IN ('Excused', 'Permission')")->fetchColumn();

        Response::success([
            'classes' => $classes,
            'overallRate' => (float)$pdo->query("SELECT ROUND(COALESCE(AVG(attendance_rate), 0.0), 1) FROM students WHERE status = 'Active'")->fetchColumn(),
            'excusedLeaves' => $excusedLeaves,
        ]);
        break;

    case 'academic':
        $periods = $pdo->query("SELECT * FROM assessment_periods ORDER BY is_current DESC, created_at DESC")->fetchAll(PDO::FETCH_ASSOC);
        $gradeDistribution = $pdo->query("
            SELECT grade, COUNT(*) AS student_count, ROUND(AVG(attendance_rate), 1) AS avg_attendance
            FROM students
            WHERE status = 'Active'
            GROUP BY grade
            ORDER BY grade ASC
        ")->fetchAll(PDO::FETCH_ASSOC);

        Response::success([
            'periods' => $periods,
            'grades' => $gradeDistribution,
        ]);
        break;

    case 'financial':
        $totalCollected = (float)$pdo->query("SELECT COALESCE(SUM(amount), 0) FROM student_payments")->fetchColumn();
        $totalPending = (float)$pdo->query("SELECT COALESCE(SUM(balance), 0) FROM invoices WHERE status != 'Paid' AND balance > 0")->fetchColumn();
        $recentTransactions = $pdo->query("
            SELECT p.*, s.name AS student_name, s.student_id AS student_code
            FROM student_payments p
            LEFT JOIN students s ON p.student_id = s.id
            ORDER BY p.payment_date DESC
            LIMIT 10
        ")->fetchAll(PDO::FETCH_ASSOC);

        Response::success([
            'totalCollected' => $totalCollected,
            'totalPending' => $totalPending,
            'recentTransactions' => $recentTransactions,
        ]);
        break;

    default:
        // Overview report with comprehensive live metrics for ReportsView cards
        $totalStudents = (int)$pdo->query("SELECT COUNT(*) FROM students WHERE status = 'Active'")->fetchColumn();
        $totalClasses = (int)$pdo->query("SELECT COUNT(*) FROM classes WHERE status = 'Active'")->fetchColumn();
        $totalTeachers = (int)$pdo->query("SELECT COUNT(*) FROM teachers WHERE status = 'Active'")->fetchColumn();
        $totalRevenue = (float)$pdo->query("SELECT COALESCE(SUM(amount), 0) FROM student_payments")->fetchColumn();
        $pendingRevenue = (float)$pdo->query("SELECT COALESCE(SUM(balance), 0) FROM invoices WHERE status != 'Paid' AND balance > 0")->fetchColumn();
        $expectedRevenue = (float)$pdo->query("SELECT COALESCE(SUM(amount_due), 0) FROM invoices")->fetchColumn();
        $collectionRate = $expectedRevenue > 0 ? round(($totalRevenue / $expectedRevenue) * 100, 1) : 0.0;

        $attendanceRate = (float)$pdo->query("SELECT ROUND(COALESCE(AVG(attendance_rate), 0.0), 1) FROM students WHERE status = 'Active'")->fetchColumn();
        $excusedLeaves = (int)$pdo->query("SELECT COUNT(*) FROM attendance WHERE status IN ('Excused', 'Permission')")->fetchColumn();

        $evaluatedCount = (int)$pdo->query("SELECT COUNT(*) FROM student_scores WHERE total_score IS NOT NULL")->fetchColumn();
        $passedCount = (int)$pdo->query("SELECT COUNT(*) FROM student_scores WHERE total_score IS NOT NULL AND percentage >= 60")->fetchColumn();
        $gradeACount = (int)$pdo->query("SELECT COUNT(*) FROM student_scores WHERE total_score IS NOT NULL AND grade = 'A'")->fetchColumn();
        $highestScore = (float)$pdo->query("SELECT COALESCE(MAX(percentage), 0) FROM student_scores WHERE total_score IS NOT NULL")->fetchColumn();
        $passRate = $evaluatedCount > 0 ? round(($passedCount / $evaluatedCount) * 100, 1) : 0.0;

        $activeEnrollments = (int)$pdo->query("SELECT COUNT(*) FROM enrollments WHERE status = 'Active'")->fetchColumn();
        $avgClassSize = $totalClasses > 0 ? round($activeEnrollments / $totalClasses, 1) : 0.0;

        $overview = [
            'totalStudents' => $totalStudents,
            'totalClasses' => $totalClasses,
            'totalTeachers' => $totalTeachers,
            'totalRevenue' => $totalRevenue,
            'pendingRevenue' => $pendingRevenue,
            'collectionRate' => $collectionRate,
            'attendanceRate' => $attendanceRate,
            'excusedLeaves' => $excusedLeaves,
            'evaluatedCount' => $evaluatedCount,
            'passRate' => $passRate,
            'gradeACount' => $gradeACount,
            'highestScore' => round($highestScore, 1),
            'activeEnrollments' => $activeEnrollments,
            'avgClassSize' => $avgClassSize,
        ];
        Response::success($overview);
        break;
}
