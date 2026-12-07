<?php
/**
 * ECC EduManage — School Announcements API Endpoint
 * Handles CRUD operations for announcements in the edumanage_db database.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/Response.php';

$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id = $_GET['id'] ?? null;
$role = $_GET['role'] ?? 'all';

if ($method !== 'GET') {
    require_once __DIR__ . '/../middleware/RoleMiddleware.php';
    RoleMiddleware::requireAdmin();
}

switch ($method) {
    case 'GET':
        if ($id) {
            $stmt = $pdo->prepare("SELECT * FROM announcements WHERE id = :id LIMIT 1");
            $stmt->execute([':id' => $id]);
            $item = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$item) {
                Response::notFound("Announcement '{$id}' not found.");
            }
            Response::success($item);
        } else {
            $normalizedRole = strtolower($role);
            if ($normalizedRole === 'parents' || $normalizedRole === 'parent') {
                $stmt = $pdo->query("SELECT * FROM announcements WHERE target_audience IN ('All', 'Parents') ORDER BY is_pinned DESC, publish_date DESC");
            } elseif ($normalizedRole === 'students' || $normalizedRole === 'student') {
                $stmt = $pdo->query("SELECT * FROM announcements WHERE target_audience IN ('All', 'Students') ORDER BY is_pinned DESC, publish_date DESC");
            } elseif ($normalizedRole === 'teachers' || $normalizedRole === 'teacher') {
                $stmt = $pdo->query("SELECT * FROM announcements WHERE target_audience IN ('All', 'Teachers') ORDER BY is_pinned DESC, publish_date DESC");
            } else {
                $stmt = $pdo->query("SELECT * FROM announcements ORDER BY is_pinned DESC, publish_date DESC");
            }
            $announcements = $stmt->fetchAll(PDO::FETCH_ASSOC);
            Response::success($announcements);
        }
        break;

    case 'POST':
        $input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
        $title = trim($input['title'] ?? '');
        $content = trim($input['content'] ?? '');

        if (empty($title) || empty($content)) {
            Response::validationError(['title' => 'Title and content are required.']);
        }

        $newId = $input['id'] ?? ('ANN-' . strtoupper(bin2hex(random_bytes(3))));
        $titleKhmer = !empty($input['title_khmer']) ? trim($input['title_khmer']) : (!empty($input['titleKhmer']) ? trim($input['titleKhmer']) : null);
        $contentKhmer = !empty($input['content_khmer']) ? trim($input['content_khmer']) : (!empty($input['contentKhmer']) ? trim($input['contentKhmer']) : null);
        $category = in_array($input['category'] ?? '', ['Academic', 'Holiday', 'Exam', 'Payment', 'General'], true) ? $input['category'] : 'General';
        $audience = in_array($input['target_audience'] ?? $input['targetAudience'] ?? '', ['All', 'Parents', 'Students', 'Teachers'], true) ? ($input['target_audience'] ?? $input['targetAudience']) : 'All';
        $publishDate = !empty($input['publish_date']) ? $input['publish_date'] : date('Y-m-d');
        $isPinned = !empty($input['is_pinned']) || !empty($input['isPinned']) ? 1 : 0;
        $author = trim($input['author'] ?? 'Academic Administration');

        $stmt = $pdo->prepare("
            INSERT INTO announcements (id, title, title_khmer, content, content_khmer, category, target_audience, publish_date, is_pinned, author, created_at)
            VALUES (:id, :title, :title_khmer, :content, :content_khmer, :category, :target_audience, :publish_date, :is_pinned, :author, NOW())
        ");
        $stmt->execute([
            ':id' => $newId,
            ':title' => $title,
            ':title_khmer' => $titleKhmer,
            ':content' => $content,
            ':content_khmer' => $contentKhmer,
            ':category' => $category,
            ':target_audience' => $audience,
            ':publish_date' => $publishDate,
            ':is_pinned' => $isPinned,
            ':author' => $author
        ]);

        $created = $pdo->query("SELECT * FROM announcements WHERE id = '{$newId}'")->fetch(PDO::FETCH_ASSOC);
        Response::created($created, 'Announcement created successfully.');
        break;

    case 'PUT':
        if (!$id) {
            Response::error('Announcement ID required for update.', 400);
        }
        $input = json_decode(file_get_contents('php://input'), true) ?? [];
        $fields = [];
        $params = [':id' => $id];

        $fieldMap = [
            'title' => 'title',
            'title_khmer' => 'title_khmer',
            'titleKhmer' => 'title_khmer',
            'content' => 'content',
            'content_khmer' => 'content_khmer',
            'contentKhmer' => 'content_khmer',
            'category' => 'category',
            'target_audience' => 'target_audience',
            'targetAudience' => 'target_audience',
            'publish_date' => 'publish_date',
            'publishDate' => 'publish_date',
            'is_pinned' => 'is_pinned',
            'isPinned' => 'is_pinned',
            'author' => 'author'
        ];

        foreach ($fieldMap as $key => $column) {
            if (array_key_exists($key, $input) && !isset($params[":{$column}"])) {
                $fields[] = "`{$column}` = :{$column}";
                $params[":{$column}"] = $input[$key];
            }
        }

        if (empty($fields)) {
            Response::error('No fields provided to update.', 400);
        }

        $sql = "UPDATE announcements SET " . implode(', ', $fields) . " WHERE id = :id";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        $updated = $pdo->prepare("SELECT * FROM announcements WHERE id = :id");
        $updated->execute([':id' => $id]);
        Response::success($updated->fetch(PDO::FETCH_ASSOC), 'Announcement updated successfully.');
        break;

    case 'DELETE':
        if (!$id) {
            Response::error('Announcement ID required for deletion.', 400);
        }
        $stmt = $pdo->prepare("DELETE FROM announcements WHERE id = :id");
        $stmt->execute([':id' => $id]);
        Response::success(['id' => $id], 'Announcement deleted successfully.');
        break;

    default:
        Response::error('Method not allowed', 405);
}

