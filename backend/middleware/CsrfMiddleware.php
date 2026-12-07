<?php
/**
 * ECC EduManage — CSRF Protection Middleware
 * Protects session-cookie mutations while permitting Bearer Token authenticated API requests
 */

declare(strict_types=1);

require_once __DIR__ . '/AuthMiddleware.php';
require_once __DIR__ . '/../utils/Response.php';

class CsrfMiddleware
{
    /**
     * Generate or return current session CSRF token
     */
    public static function getToken(): string
    {
        AuthMiddleware::startSession();
        if (empty($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['csrf_token'];
    }

    /**
     * Validate CSRF token for state-changing requests (POST, PUT, DELETE)
     * If Bearer token authentication header is present, CSRF check is satisfied
     * (Bearer tokens cannot be attached by unauthorized third-party browsers in cross-site requests).
     */
    public static function validate(): bool
    {
        $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
            return true;
        }

        // 1. If Bearer Token header is present, it is already protected against CSRF
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
        if (!empty($authHeader) && preg_match('/Bearer\s+\S+/i', $authHeader)) {
            return true;
        }

        AuthMiddleware::startSession();

        // 2. Extract CSRF token from header or request body
        $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $_POST['csrf_token'] ?? null;
        if (!$token) {
            $input = json_decode(file_get_contents('php://input'), true);
            if (is_array($input) && isset($input['csrf_token'])) {
                $token = $input['csrf_token'];
            }
        }

        $sessionToken = $_SESSION['csrf_token'] ?? '';

        if (!empty($sessionToken) && !empty($token) && hash_equals($sessionToken, (string)$token)) {
            return true;
        }

        Response::error('Invalid or missing CSRF token. Please refresh and try again.', 403);
        if (Response::$shouldExit) {
            exit;
        }
        return false;
    }
}
