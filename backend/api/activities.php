<?php
/**
 * ECC EduManage — Classroom Activities API Endpoint
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/Response.php';

$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id = $_GET['id'] ?? null;

if ($method !== 'GET') {
    require_once __DIR__ . '/../middleware/RoleMiddleware.php';
    RoleMiddleware::requireStaff();
}

function formatActivity(array $a): array {
    $a['classTarget'] = $a['class_target'] ?? $a['classTarget'] ?? '';
    $a['completedRate'] = isset($a['completed_rate']) ? (int)$a['completed_rate'] : (int)($a['completedRate'] ?? 0);
    return $a;
}

switch ($method) {
    case 'GET':
        $stmt = $pdo->query("SELECT * FROM activities ORDER BY created_at DESC");
        $activities = array_map('formatActivity', $stmt->fetchAll(PDO::FETCH_ASSOC));
        Response::success($activities);
        break;

    case 'POST':
        $input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
        $title = trim($input['title'] ?? '');
        if (empty($title)) {
            Response::validationError(['title' => 'Activity title is required.']);
        }

        $id = $input['id'] ?? ('ACT-' . strtoupper(bin2hex(random_bytes(3))));
        $subject = $input['subject'] ?? 'Conversational English';
        $classTarget = $input['classTarget'] ?? $input['class_target'] ?? 'Grade 4 Discovery';
        $date = $input['date'] ?? 'Today';
        $status = $input['status'] ?? 'Active Now';
        $teacher = $input['teacher'] ?? 'Teacher Sophea Heng';
        $rate = (int)($input['completedRate'] ?? $input['completed_rate'] ?? 0);

        $stmt = $pdo->prepare("
            INSERT INTO activities (id, title, subject, class_target, date, status, teacher, completed_rate, created_at, updated_at)
            VALUES (:id, :title, :subject, :class_target, :date, :status, :teacher, :rate, NOW(), NOW())
        ");
        $stmt->execute([
            ':id' => $id,
            ':title' => $title,
            ':subject' => $subject,
            ':class_target' => $classTarget,
            ':date' => $date,
            ':status' => $status,
            ':teacher' => $teacher,
            ':rate' => $rate,
        ]);

        $createdStmt = $pdo->prepare("SELECT * FROM activities WHERE id = :id LIMIT 1");
        $createdStmt->execute([':id' => $id]);
        $created = $createdStmt->fetch(PDO::FETCH_ASSOC);
        Response::created(formatActivity($created ?: ['id' => $id, 'title' => $title]), 'Activity created successfully.');
        break;

    case 'PUT':
        if (!$id) {
            Response::error('Activity ID required.', 400);
        }
        $input = json_decode(file_get_contents('php://input'), true) ?? [];
        $fields = [];
        $params = [':id' => $id];

        foreach (['title', 'subject', 'class_target', 'date', 'status', 'teacher', 'completed_rate'] as $f) {
            $camel = lcfirst(str_replace(' ', '', ucwords(str_replace('_', ' ', $f))));
            $val = $input[$f] ?? $input[$camel] ?? null;
            if ($val !== null) {
                $fields[] = "`{$f}` = :{$f}";
                $params[":{$f}"] = $val;
            }
        }
        if (empty($fields)) {
            Response::error('No update data provided.', 400);
        }
        $fields[] = "`updated_at` = NOW()";
        $sql = "UPDATE activities SET " . implode(', ', $fields) . " WHERE id = :id";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        $updatedStmt = $pdo->prepare("SELECT * FROM activities WHERE id = :id LIMIT 1");
        $updatedStmt->execute([':id' => $id]);
        $updated = $updatedStmt->fetch(PDO::FETCH_ASSOC);
        Response::success($updated ? formatActivity($updated) : ['id' => $id], 'Activity updated successfully.');
        break;

    case 'DELETE':
        if (!$id) {
            Response::error('Activity ID required.', 400);
        }
        $stmt = $pdo->prepare("DELETE FROM activities WHERE id = :id");
        $stmt->execute([':id' => $id]);
        Response::success(['id' => $id], 'Activity deleted successfully.');
        break;

    default:
        Response::error('Method not allowed', 405);
}

