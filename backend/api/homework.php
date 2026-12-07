<?php
/**
 * ECC EduManage — Homework & Assignments API Endpoint
 * Handles homework lists, student submission status, and persistent submissions.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/Response.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RoleMiddleware.php';

$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? null;
$id = $_GET['id'] ?? null;

// Helper to format homework record
function formatHomework(array $row): array {
    $subStatus = $row['submission_status'] ?? null;
    $status = !empty($subStatus) ? $subStatus : ($row['status'] ?? 'Pending');
    
    return [
        'id' => $row['id'],
        'title' => $row['title'],
        'grade' => $row['grade'],
        'subject' => $row['subject'],
        'class_code' => $row['class_code'] ?? null,
        'classCode' => $row['class_code'] ?? null,
        'due_date' => $row['due_date'],
        'dueDate' => $row['due_date'],
        'assigned_by' => $row['assigned_by'],
        'assignedBy' => $row['assigned_by'],
        'teacher' => $row['assigned_by'],
        'submitted_count' => (int)($row['submitted_count'] ?? 0),
        'submittedCount' => (int)($row['submitted_count'] ?? 0),
        'total_count' => (int)($row['total_count'] ?? 0),
        'totalCount' => (int)($row['total_count'] ?? 0),
        'status' => $status,
        'submissionStatus' => $subStatus,
        'score' => isset($row['submission_score']) ? (float)$row['submission_score'] : null,
        'max_score' => (float)($row['max_score'] ?? 100.0),
        'maxScore' => (float)($row['max_score'] ?? 100.0),
        'instructions' => $row['instructions'] ?? '',
        'submissionId' => $row['submission_id'] ?? null,
        'fileName' => $row['file_name'] ?? null,
        'file_name' => $row['file_name'] ?? null,
        'submissionText' => $row['submission_notes'] ?? null,
        'submittedAt' => $row['submitted_at'] ?? null,
        'submitted_at' => $row['submitted_at'] ?? null,
        'created_at' => $row['created_at'] ?? null,
    ];
}

switch ($method) {
    case 'GET':
        $studentId = $_GET['studentId'] ?? $_GET['student_id'] ?? null;
        if ($studentId) {
            $stmt = $pdo->prepare("
                SELECT 
                    h.*,
                    s.id AS submission_id,
                    s.status AS submission_status,
                    s.score AS submission_score,
                    s.file_name,
                    s.notes AS submission_notes,
                    s.submitted_at
                FROM homework h
                LEFT JOIN homework_submissions s ON (h.id = s.homework_id AND (s.student_id = :sid OR s.student_id = :sid2))
                ORDER BY h.created_at DESC
            ");
            $stmt->execute([':sid' => $studentId, ':sid2' => $studentId]);
            $list = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } else {
            $stmt = $pdo->query("SELECT * FROM homework ORDER BY created_at DESC");
            $list = $stmt->fetchAll(PDO::FETCH_ASSOC);
        }
        $formatted = array_map('formatHomework', $list);
        Response::success($formatted);
        break;

    case 'POST':
        $raw = file_get_contents('php://input');
        $input = json_decode($raw, true) ?? $_POST;

        if ($action === 'submit') {
            $authUser = AuthMiddleware::authenticate();
            $hwId = trim($input['homeworkId'] ?? $input['homework_id'] ?? '');
            $defaultSid = $authUser['studentId'] ?? $authUser['student_id'] ?? '';
            $studentId = trim($input['studentId'] ?? $input['student_id'] ?? $defaultSid);
            if (($authUser['role'] ?? '') === 'student' && !empty($defaultSid)) {
                $studentId = $defaultSid;
            }
            if (empty($studentId)) {
                Response::validationError(['studentId' => 'Student ID is required for homework submission.']);
            }
            $fileName = trim($input['fileName'] ?? $input['file_name'] ?? 'homework_submission.pdf');
            $notes = trim($input['notes'] ?? $input['text'] ?? 'Completed assignment');

            if (empty($hwId)) {
                Response::validationError(['homeworkId' => 'Homework ID is required.']);
            }

            // Verify homework assignment exists
            $stmtHw = $pdo->prepare("SELECT * FROM homework WHERE id = :id LIMIT 1");
            $stmtHw->execute([':id' => $hwId]);
            $hwRecord = $stmtHw->fetch(PDO::FETCH_ASSOC);

            if (!$hwRecord) {
                Response::notFound("Homework assignment '{$hwId}' not found.");
            }

            // Check if existing submission exists for this student & homework
            $stmtCheck = $pdo->prepare("SELECT id FROM homework_submissions WHERE homework_id = :hw_id AND (student_id = :sid OR student_id = :sid2) LIMIT 1");
            $stmtCheck->execute([':hw_id' => $hwId, ':sid' => $studentId, ':sid2' => $studentId]);
            $existingSubId = $stmtCheck->fetchColumn();

            if ($existingSubId) {
                $stmtUp = $pdo->prepare("
                    UPDATE homework_submissions 
                    SET file_name = :fname, notes = :notes, status = 'Submitted', submitted_at = NOW()
                    WHERE id = :id
                ");
                $stmtUp->execute([
                    ':fname' => $fileName,
                    ':notes' => $notes,
                    ':id' => $existingSubId
                ]);
                $subId = $existingSubId;
            } else {
                $subId = 'SUB-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
                $stmtIns = $pdo->prepare("
                    INSERT INTO homework_submissions (id, homework_id, student_id, file_name, notes, status, submitted_at, created_at)
                    VALUES (:id, :hw_id, :sid, :fname, :notes, 'Submitted', NOW(), NOW())
                ");
                $stmtIns->execute([
                    ':id' => $subId,
                    ':hw_id' => $hwId,
                    ':sid' => $studentId,
                    ':fname' => $fileName,
                    ':notes' => $notes
                ]);

                // Increment submitted count
                $pdo->prepare("UPDATE homework SET submitted_count = submitted_count + 1 WHERE id = :id")->execute([':id' => $hwId]);
            }

            Response::created([
                'submissionId' => $subId,
                'id' => $subId,
                'homeworkId' => $hwId,
                'studentId' => $studentId,
                'fileName' => $fileName,
                'notes' => $notes,
                'status' => 'Submitted',
                'submittedAt' => date('Y-m-d H:i:s'),
                'message' => 'Homework submitted successfully.'
            ], 'Homework submitted successfully.');
            break;
        }

        // Create homework assignment (Admin / Teacher action)
        RoleMiddleware::requireStaff();
        $title = trim($input['title'] ?? '');
        if (empty($title)) {
            Response::validationError(['title' => 'Homework title is required.']);
        }

        $hwId = $input['id'] ?? ('HW-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6)));
        $grade = $input['grade'] ?? 'Grade 4';
        $subject = $input['subject'] ?? 'English';
        $classCode = $input['classCode'] ?? $input['class_code'] ?? null;
        $dueDate = $input['dueDate'] ?? $input['due_date'] ?? 'Next Class';
        $assignedBy = $input['assignedBy'] ?? $input['assigned_by'] ?? 'Teacher Sophea Heng';
        $totalCount = (int)($input['totalCount'] ?? $input['total_count'] ?? 24);
        $instructions = $input['instructions'] ?? '';

        $stmt = $pdo->prepare("
            INSERT INTO homework (id, title, grade, subject, class_code, due_date, assigned_by, total_count, instructions, created_at, updated_at)
            VALUES (:id, :title, :grade, :subject, :class_code, :due_date, :assigned_by, :total_count, :instructions, NOW(), NOW())
        ");
        $stmt->execute([
            ':id' => $hwId,
            ':title' => $title,
            ':grade' => $grade,
            ':subject' => $subject,
            ':class_code' => $classCode,
            ':due_date' => $dueDate,
            ':assigned_by' => $assignedBy,
            ':total_count' => $totalCount,
            ':instructions' => $instructions,
        ]);

        $createdStmt = $pdo->prepare("SELECT * FROM homework WHERE id = :id LIMIT 1");
        $createdStmt->execute([':id' => $hwId]);
        $created = $createdStmt->fetch(PDO::FETCH_ASSOC);
        Response::created(formatHomework($created), 'Homework assignment created successfully.');
        break;

    case 'PUT':
        RoleMiddleware::requireStaff();
        if (!$id) {
            Response::error('Homework ID required.', 400);
        }
        $input = json_decode(file_get_contents('php://input'), true) ?? [];
        $fields = [];
        $params = [':id' => $id];

        foreach (['title', 'grade', 'subject', 'class_code', 'due_date', 'assigned_by', 'status', 'instructions'] as $f) {
            $camel = lcfirst(str_replace(' ', '', ucwords(str_replace('_', ' ', $f))));
            $val = $input[$f] ?? $input[$camel] ?? null;
            if ($val !== null) {
                $fields[] = "`{$f}` = :{$f}";
                $params[":{$f}"] = $val;
            }
        }
        if (empty($fields)) {
            Response::error('No update fields provided.', 400);
        }
        $fields[] = "`updated_at` = NOW()";
        $sql = "UPDATE homework SET " . implode(', ', $fields) . " WHERE id = :id";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        $updatedStmt = $pdo->prepare("SELECT * FROM homework WHERE id = :id LIMIT 1");
        $updatedStmt->execute([':id' => $id]);
        $updated = $updatedStmt->fetch(PDO::FETCH_ASSOC);
        Response::success(formatHomework($updated), 'Homework updated successfully.');
        break;

    case 'DELETE':
        RoleMiddleware::requireStaff();
        if (!$id) {
            Response::error('Homework ID required.', 400);
        }
        $pdo->prepare("DELETE FROM homework_submissions WHERE homework_id = :id")->execute([':id' => $id]);
        $stmt = $pdo->prepare("DELETE FROM homework WHERE id = :id");
        $stmt->execute([':id' => $id]);
        Response::success(['id' => $id], 'Homework deleted successfully.');
        break;

    default:
        Response::error('Method not allowed', 405);
}
