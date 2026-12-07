<?php
/**
 * ECC EduManage — System Settings API Endpoint
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/Response.php';
require_once __DIR__ . '/../middleware/RoleMiddleware.php';

// Strictly require Admin role to manage system settings
RoleMiddleware::requireAdmin();

$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

switch ($method) {
    case 'GET':
        $rows = $pdo->query("SELECT setting_key, setting_value FROM settings")->fetchAll(PDO::FETCH_KEY_PAIR);
        Response::success($rows);
        break;

    case 'POST':
    case 'PUT':
        $input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
        if (empty($input)) {
            Response::error('No settings provided.', 400);
        }

        $stmt = $pdo->prepare("
            INSERT INTO settings (setting_key, setting_value, updated_at)
            VALUES (:k, :v, NOW())
            ON DUPLICATE KEY UPDATE setting_value = :v2, updated_at = NOW()
        ");

        foreach ($input as $k => $v) {
            $stmt->execute([
                ':k' => (string)$k,
                ':v' => is_array($v) ? json_encode($v) : (string)$v,
                ':v2' => is_array($v) ? json_encode($v) : (string)$v,
            ]);
        }

        $updated = $pdo->query("SELECT setting_key, setting_value FROM settings")->fetchAll(PDO::FETCH_KEY_PAIR);
        Response::success($updated, 'Settings updated successfully.');
        break;

    default:
        Response::error('Method not allowed', 405);
}

