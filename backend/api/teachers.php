<?php
/**
 * ECC EduManage — Teachers API Endpoint
 * Handles CRUD operations for Teacher faculty management.
 * Supports public faculty listings and admin management.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/Response.php';
require_once __DIR__ . '/../utils/Validator.php';

$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id = $_GET['id'] ?? null;

if ($method !== 'GET') {
    require_once __DIR__ . '/../middleware/RoleMiddleware.php';
    RoleMiddleware::requireAdmin();
}

// Format teacher record with compatibility for both public portal and admin dashboard
function formatTeacher(array $row): array {
    $avatar = !empty($row['avatar']) 
        ? $row['avatar'] 
        : 'https://ui-avatars.com/api/?name=' . urlencode($row['name']) . '&background=4f46e5&color=fff&size=150';
    
    $classCount = (int)($row['class_count'] ?? 0);
    $studentCount = (int)($row['student_count'] ?? 0);
    $grades = !empty($row['grade_levels']) ? $row['grade_levels'] : ($row['specialization'] ?? 'All Levels');

    return [
        'id' => $row['id'],
        'name' => $row['name'],
        'khmer_name' => $row['khmer_name'] ?? null,
        'khmerName' => $row['khmer_name'] ?? null,
        'role' => $row['role'] ?? 'English Instructor',
        'email' => $row['email'],
        'phone' => $row['phone'] ?? null,
        'specialization' => $row['specialization'] ?? 'English Language Teaching',
        'office' => $row['office'] ?? 'Main Faculty Office',
        'status' => $row['status'] ?? 'Active',
        'avatar' => $avatar,
        'grades' => $grades,
        'assigned_classes' => $classCount,
        'assignedClasses' => $classCount,
        'active_students' => $studentCount,
        'activeStudents' => $studentCount,
        'created_at' => $row['created_at'] ?? null,
        'updated_at' => $row['updated_at'] ?? null,
    ];
}

$baseTeacherSelect = "
    SELECT 
        t.*,
        COALESCE(stats.class_count, 0) AS class_count,
        COALESCE(stats.student_count, 0) AS student_count,
        stats.grade_levels
    FROM teachers t
    LEFT JOIN (
        SELECT 
            c.teacher_id,
            COUNT(DISTINCT c.id) AS class_count,
            COUNT(DISTINCT e.student_id) AS student_count,
            GROUP_CONCAT(DISTINCT c.grade_level ORDER BY c.grade_level SEPARATOR ', ') AS grade_levels
        FROM classes c
        LEFT JOIN enrollments e ON e.class_id = c.id AND e.status = 'Active'
        WHERE c.teacher_id IS NOT NULL
        GROUP BY c.teacher_id
    ) stats ON stats.teacher_id = t.id
";

switch ($method) {
    case 'GET':
        if ($id) {
            $stmt = $pdo->prepare($baseTeacherSelect . " WHERE t.id = :id LIMIT 1");
            $stmt->execute([':id' => $id]);
            $teacher = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$teacher) {
                Response::notFound("Teacher with ID '{$id}' not found.");
            }
            Response::success(formatTeacher($teacher));
        } else {
            $stmt = $pdo->query($baseTeacherSelect . " ORDER BY t.id ASC");
            $teachers = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $formatted = array_map('formatTeacher', $teachers);
            Response::success($formatted);
        }
        break;

    case 'POST':
        $input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
        $name = trim($input['name'] ?? '');
        $email = trim($input['email'] ?? '');

        if (empty($name) || empty($email)) {
            Response::validationError(['name' => 'Teacher name and email are required.']);
        }

        $dupEmail = $pdo->prepare("SELECT COUNT(*) FROM teachers WHERE LOWER(email) = LOWER(?)");
        $dupEmail->execute([$email]);
        if ((int)$dupEmail->fetchColumn() > 0) {
            Response::error("A teacher with email '{$email}' already exists.", 409);
        }

        // Generate collision-safe Teacher ID
        $maxNum = (int)$pdo->query("SELECT COALESCE(MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)), 0) FROM teachers WHERE id LIKE 'TCH-%'")->fetchColumn();
        $seq = $maxNum + 1;
        while (true) {
            $newId = 'TCH-' . str_pad((string)$seq, 2, '0', STR_PAD_LEFT);
            $chkId = $pdo->prepare("SELECT COUNT(*) FROM teachers WHERE id = ?");
            $chkId->execute([$newId]);
            if ((int)$chkId->fetchColumn() === 0) {
                break;
            }
            $seq++;
        }

        $stmt = $pdo->prepare("
            INSERT INTO teachers (id, name, khmer_name, role, email, phone, specialization, office, status, avatar, created_at, updated_at)
            VALUES (:id, :name, :khmer_name, :role, :email, :phone, :spec, :office, :status, :avatar, NOW(), NOW())
        ");

        $stmt->execute([
            ':id' => $newId,
            ':name' => $name,
            ':khmer_name' => $input['khmer_name'] ?? $input['khmerName'] ?? null,
            ':role' => $input['role'] ?? 'English Instructor',
            ':email' => $email,
            ':phone' => $input['phone'] ?? null,
            ':spec' => $input['specialization'] ?? 'English Language Teaching',
            ':office' => $input['office'] ?? 'Main Faculty Office',
            ':status' => in_array($input['status'] ?? '', ['Active', 'On Leave', 'Inactive'], true) ? $input['status'] : 'Active',
            ':avatar' => $input['avatar'] ?? 'https://ui-avatars.com/api/?name=' . urlencode($name) . '&background=4f46e5&color=fff',
        ]);

        $createdStmt = $pdo->prepare($baseTeacherSelect . " WHERE t.id = :id LIMIT 1");
        $createdStmt->execute([':id' => $newId]);
        $created = $createdStmt->fetch(PDO::FETCH_ASSOC);
        Response::created(formatTeacher($created), "Teacher '{$name}' created successfully.");
        break;

    case 'PUT':
        if (!$id) {
            Response::error('Teacher ID required for update.', 400);
        }
        $input = json_decode(file_get_contents('php://input'), true) ?? [];
        
        $fields = [];
        $params = [':id' => $id];

        $allowed = ['name', 'khmer_name', 'role', 'email', 'phone', 'specialization', 'office', 'status', 'avatar'];
        foreach ($allowed as $f) {
            $camel = lcfirst(str_replace(' ', '', ucwords(str_replace('_', ' ', $f))));
            $val = $input[$f] ?? $input[$camel] ?? null;
            if ($val !== null) {
                $fields[] = "`{$f}` = :{$f}";
                $params[":{$f}"] = $val;
            }
        }

        if (empty($fields)) {
            Response::error('No fields provided to update.', 400);
        }

        $fields[] = "`updated_at` = NOW()";
        $sql = "UPDATE teachers SET " . implode(', ', $fields) . " WHERE id = :id";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        $updated = $pdo->prepare($baseTeacherSelect . " WHERE t.id = :id LIMIT 1");
        $updated->execute([':id' => $id]);
        $row = $updated->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            Response::notFound("Teacher with ID '{$id}' not found.");
        }
        Response::success(formatTeacher($row), "Teacher updated successfully.");
        break;

    case 'DELETE':
        if (!$id) {
            Response::error('Teacher ID required for deletion.', 400);
        }
        $pdo->beginTransaction();
        try {
            $unlink = $pdo->prepare("UPDATE classes SET teacher_id = NULL WHERE teacher_id = :id");
            $unlink->execute([':id' => $id]);
            $stmt = $pdo->prepare("DELETE FROM teachers WHERE id = :id");
            $stmt->execute([':id' => $id]);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            Response::serverError('Failed to delete teacher: ' . $e->getMessage());
        }
        Response::success(['id' => $id], "Teacher deleted successfully.");
        break;

    default:
        Response::error('Method not allowed', 405);
}
