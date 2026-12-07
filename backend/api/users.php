<?php
/**
 * ECC EduManage — System Users API Endpoint
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/Response.php';
require_once __DIR__ . '/../middleware/RoleMiddleware.php';

// Strictly require Admin role to manage system users
RoleMiddleware::requireAdmin();

$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id = $_GET['id'] ?? null;

switch ($method) {
    case 'GET':
        if ($id) {
            $stmt = $pdo->prepare("SELECT id, username, name, khmer_name, email, phone, role, status, avatar, created_at, updated_at FROM users WHERE id = :id LIMIT 1");
            $stmt->execute([':id' => $id]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$user) {
                Response::notFound("User with ID '{$id}' not found.");
            }
            Response::success($user);
        } else {
            $stmt = $pdo->query("SELECT id, username, name, khmer_name, email, phone, role, status, avatar, created_at, updated_at FROM users ORDER BY created_at DESC");
            $users = $stmt->fetchAll(PDO::FETCH_ASSOC);
            Response::success($users);
        }
        break;

    case 'POST':
        $input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
        $name = trim($input['name'] ?? '');
        $email = strtolower(trim($input['email'] ?? ''));
        $role = $input['role'] ?? 'user';

        if (empty($name) || empty($email)) {
            Response::validationError(['name' => 'Name and email are required.']);
        }

        // Check duplicate email
        $dup = $pdo->prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(:email) LIMIT 1");
        $dup->execute([':email' => $email]);
        if ($dup->fetch()) {
            Response::error('A user with this email already exists.', 422);
        }

        $id = $input['id'] ?? ('USR-' . strtoupper(bin2hex(random_bytes(3))));
        $username = $input['username'] ?? (strtolower(preg_replace('/[^a-zA-Z0-9]/', '', $name)) . rand(10, 99));
        $password = $input['password'] ?? '123456';
        $hash = password_hash($password, PASSWORD_DEFAULT);
        $avatar = $input['avatar'] ?? ('https://ui-avatars.com/api/?name=' . urlencode($name) . '&background=4f46e5&color=fff');

        $stmt = $pdo->prepare("
            INSERT INTO users (id, username, name, khmer_name, email, phone, role, status, avatar, password_hash, created_at, updated_at)
            VALUES (:id, :username, :name, :khmer_name, :email, :phone, :role, 'Active', :avatar, :hash, NOW(), NOW())
        ");
        $stmt->execute([
            ':id' => $id,
            ':username' => $username,
            ':name' => $name,
            ':khmer_name' => $input['khmer_name'] ?? $input['khmerName'] ?? null,
            ':email' => $email,
            ':phone' => $input['phone'] ?? null,
            ':role' => in_array($role, ['admin', 'teacher', 'parent', 'student', 'user'], true) ? $role : 'user',
            ':avatar' => $avatar,
            ':hash' => $hash,
        ]);

        $createdStmt = $pdo->prepare("SELECT id, username, name, khmer_name, email, phone, role, status, avatar, created_at, updated_at FROM users WHERE id = :id LIMIT 1");
        $createdStmt->execute([':id' => $id]);
        $created = $createdStmt->fetch(PDO::FETCH_ASSOC);
        Response::created($created, 'User created successfully.');
        break;

    case 'PUT':
        if (!$id) {
            Response::error('User ID required.', 400);
        }
        $input = json_decode(file_get_contents('php://input'), true) ?? [];
        $fields = [];
        $params = [':id' => $id];

        foreach (['name', 'khmer_name', 'email', 'phone', 'role', 'status', 'avatar'] as $f) {
            $camel = lcfirst(str_replace(' ', '', ucwords(str_replace('_', ' ', $f))));
            $val = $input[$f] ?? $input[$camel] ?? null;
            if ($val !== null) {
                if ($f === 'role' && !in_array($val, ['admin', 'teacher', 'parent', 'student', 'user'], true)) {
                    continue;
                }
                $fields[] = "`{$f}` = :{$f}";
                $params[":{$f}"] = $val;
            }
        }

        if (!empty($input['password'])) {
            $fields[] = "`password_hash` = :hash";
            $params[':hash'] = password_hash((string)$input['password'], PASSWORD_DEFAULT);
        }

        if (empty($fields)) {
            Response::error('No update fields provided.', 400);
        }
        $fields[] = "`updated_at` = NOW()";
        $sql = "UPDATE users SET " . implode(', ', $fields) . " WHERE id = :id";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        $updatedStmt = $pdo->prepare("SELECT id, username, name, khmer_name, email, phone, role, status, avatar, created_at, updated_at FROM users WHERE id = :id LIMIT 1");
        $updatedStmt->execute([':id' => $id]);
        $updated = $updatedStmt->fetch(PDO::FETCH_ASSOC);
        Response::success($updated, 'User updated successfully.');
        break;

    case 'DELETE':
        if (!$id) {
            Response::error('User ID required.', 400);
        }
        // Protect super admin from accidental deletion
        if ($id === 'USR-ADMIN-01') {
            Response::forbidden('Super admin account cannot be deleted.');
        }
        $pdo->prepare("DELETE FROM user_tokens WHERE user_id = :id")->execute([':id' => $id]);
        $stmt = $pdo->prepare("DELETE FROM users WHERE id = :id");
        $stmt->execute([':id' => $id]);
        Response::success(['id' => $id], 'User deleted successfully.');
        break;

    default:
        Response::error('Method not allowed', 405);
}

