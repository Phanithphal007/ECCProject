<?php
/**
 * ECC EduManage — Central Auth API Endpoint
 * Handles /api/auth/* requests
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../controllers/AuthController.php';

$controller = new AuthController();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// Parse action from path or query
// Could be passed as /api/auth/login or /api/auth.php?action=login
$action = $_GET['action'] ?? '';
if (empty($action)) {
    $requestUri = $_SERVER['REQUEST_URI'] ?? '';
    $path = parse_url($requestUri, PHP_URL_PATH) ?? '';
    $segments = explode('/', trim($path, '/'));
    // Find 'auth' segment
    $authIndex = array_search('auth', $segments);
    if ($authIndex !== false && isset($segments[$authIndex + 1])) {
        $action = str_replace('.php', '', $segments[$authIndex + 1]);
    }
}

// Read JSON input body
$input = json_decode(file_get_contents('php://input'), true) ?? $_POST;

switch ($action) {
    case 'login':
        if ($method !== 'POST') {
            Response::error('Method not allowed', 405);
            break;
        }
        $controller->login($input);
        break;

    case 'demo-login':
        if ($method !== 'POST') {
            Response::error('Method not allowed', 405);
            break;
        }
        $controller->demoLogin($input);
        break;

    case 'register':
        if ($method !== 'POST') {
            Response::error('Method not allowed', 405);
            break;
        }
        $controller->register($input);
        break;

    case 'me':
        $controller->me();
        break;

    case 'logout':
        $controller->logout();
        break;

    case 'forgot-password':
        $controller->forgotPassword($input);
        break;

    case 'verify-otp':
        $controller->verifyOtp($input);
        break;

    case 'reset-password':
        $controller->resetPassword($input);
        break;

    default:
        // If GET /api/auth without action, check session
        if ($method === 'GET') {
            $controller->me();
        } else {
            Response::notFound("Unknown auth action: '{$action}'");
        }
        break;
}

