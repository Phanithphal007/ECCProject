<?php
/**
 * ECC EduManage — Authentication Middleware
 * Manages PHP Session & Bearer Token Authentication
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/app.php';
require_once __DIR__ . '/../models/User.php';
require_once __DIR__ . '/../utils/Response.php';

class AuthMiddleware
{
    private static ?array $currentUser = null;
    private static bool $sessionStarted = false;

    /**
     * Start secure session tailored for InfinityFree / modern browsers
     */
    public static function startSession(): void
    {
        if (self::$sessionStarted || session_status() === PHP_SESSION_ACTIVE) {
            self::$sessionStarted = true;
            return;
        }

        $lifetime = 604800; // 7 days
        $isSecure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (isset($_SERVER['SERVER_PORT']) && $_SERVER['SERVER_PORT'] == 443);

        session_name('ECC_SESSION');

        session_set_cookie_params([
            'lifetime' => $lifetime,
            'path' => '/',
            'domain' => '',
            'secure' => $isSecure,
            'httponly' => true,
            'samesite' => 'Lax'
        ]);

        @session_start();
        self::$sessionStarted = true;
    }

    /**
     * Resolve authenticated user from Bearer Token or PHP Session
     */
    public static function user(): ?array
    {
        if (self::$currentUser !== null) {
            return self::$currentUser;
        }

        self::startSession();
        $userModel = new User();

        // 1. Check Bearer Token in HTTP Authorization Header or X-Auth-Token (Multiple Server/Proxy Fallbacks)
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? $_SERVER['HTTP_X_AUTHORIZATION'] ?? '';
        $customToken = $_SERVER['HTTP_X_AUTH_TOKEN'] ?? '';
        if ((empty($authHeader) || empty($customToken)) && function_exists('apache_request_headers')) {
            $headers = apache_request_headers();
            if (empty($authHeader)) {
                $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? $headers['X-Authorization'] ?? '';
            }
            if (empty($customToken)) {
                $customToken = $headers['X-Auth-Token'] ?? $headers['x-auth-token'] ?? '';
            }
        }
        if ((empty($authHeader) || empty($customToken)) && function_exists('getallheaders')) {
            $headers = getallheaders();
            if (empty($authHeader)) {
                $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? $headers['X-Authorization'] ?? '';
            }
            if (empty($customToken)) {
                $customToken = $headers['X-Auth-Token'] ?? $headers['x-auth-token'] ?? '';
            }
        }

        $extractedToken = '';
        if (!empty($authHeader) && preg_match('/Bearer\s+(\S+)/i', $authHeader, $matches)) {
            $extractedToken = $matches[1];
        } elseif (!empty($customToken)) {
            $extractedToken = trim((string)$customToken);
        }

        if (!empty($extractedToken)) {
            $user = $userModel->findByAuthToken($extractedToken);
            if ($user) {
                self::$currentUser = $user;
                return self::$currentUser;
            }
        }

        // 2. Check Cookie Token fallback
        if (!empty($_COOKIE['ecc_auth_token'])) {
            $user = $userModel->findByAuthToken((string)$_COOKIE['ecc_auth_token']);
            if ($user) {
                self::$currentUser = $user;
                return self::$currentUser;
            }
        }

        // 3. Check Session
        if (!empty($_SESSION['user_id'])) {
            $user = $userModel->findById((string)$_SESSION['user_id']);
            if ($user) {
                self::$currentUser = $user;
                return self::$currentUser;
            }
        }

        return null;
    }

    public static function reset(): void
    {
        self::$currentUser = null;
    }

    /**
     * Require authentication; terminates with 401 if unauthenticated
     */
    public static function authenticate(): array
    {
        $user = self::user();
        if (!$user) {
            Response::unauthorized('Authentication required. Please sign in to continue.');
            if (Response::$shouldExit) {
                exit;
            }
            return [];
        }
        return $user;
    }

    /**
     * Get authenticated user ID
     */
    public static function id(): ?string
    {
        $u = self::user();
        return $u['id'] ?? null;
    }

    /**
     * Get authenticated user role
     */
    public static function role(): ?string
    {
        $u = self::user();
        return $u['role'] ?? null;
    }

    /**
     * Establish login session & return session token
     */
    public static function loginUser(array $userRecord): array
    {
        self::startSession();
        session_regenerate_id(true);

        $_SESSION['user_id'] = $userRecord['id'];
        $_SESSION['user_role'] = $userRecord['role'];
        $_SESSION['logged_at'] = time();

        $userModel = new User();
        $token = $userModel->storeAuthToken($userRecord['id']);
        $formatted = $userModel->formatUser($userRecord);

        if (!headers_sent()) {
            $isSecure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (isset($_SERVER['SERVER_PORT']) && $_SERVER['SERVER_PORT'] == 443);
            setcookie('ecc_auth_token', $token, [
                'expires' => time() + 604800,
                'path' => '/',
                'domain' => '',
                'secure' => $isSecure,
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }

        self::$currentUser = $formatted;

        return [
            'user' => $formatted,
            'token' => $token,
        ];
    }

    /**
     * Destroy user session and revoke token
     */
    public static function logout(): void
    {
        self::startSession();

        $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
        $customToken = $_SERVER['HTTP_X_AUTH_TOKEN'] ?? ($_COOKIE['ecc_auth_token'] ?? '');
        if ((empty($authHeader) || empty($customToken)) && function_exists('apache_request_headers')) {
            $headers = apache_request_headers();
            if (empty($authHeader)) {
                $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
            }
            if (empty($customToken)) {
                $customToken = $headers['X-Auth-Token'] ?? $headers['x-auth-token'] ?? '';
            }
        }
        $tokenToRevoke = '';
        if (!empty($authHeader) && preg_match('/Bearer\s+(\S+)/i', $authHeader, $matches)) {
            $tokenToRevoke = $matches[1];
        } elseif (!empty($customToken)) {
            $tokenToRevoke = trim((string)$customToken);
        }
        if (!empty($tokenToRevoke)) {
            $userModel = new User();
            $userModel->revokeAuthToken($tokenToRevoke);
        }

        if (!headers_sent()) {
            $isSecure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (isset($_SERVER['SERVER_PORT']) && $_SERVER['SERVER_PORT'] == 443);
            setcookie('ecc_auth_token', '', [
                'expires' => time() - 42000,
                'path' => '/',
                'domain' => '',
                'secure' => $isSecure,
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }

        $_SESSION = [];
        if (ini_get("session.use_cookies")) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params["path"],
                $params["domain"],
                $params["secure"],
                $params["httponly"]
            );
        }
        @session_destroy();
        self::$currentUser = null;
    }
}
