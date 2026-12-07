<?php
/**
 * ECC EduManage — AuthController
 * Handles authentication, registration, demo-login, session restoration, and recovery
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/app.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../models/User.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/CsrfMiddleware.php';
require_once __DIR__ . '/../utils/Response.php';
require_once __DIR__ . '/../utils/Validator.php';

class AuthController
{
    private User $userModel;
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
        $this->userModel = new User($this->db);
    }

    /**
     * POST /api/auth/login or /auth/login.php
     * Authenticate via email, phone, or 6-digit student ID.
     * Enforces rate limiting, generic authentication failure messages, and password verification.
     */
    public function login(array $input): void
    {
        $ip = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
        $identifier = trim($input['identifier'] ?? $input['username'] ?? $input['email'] ?? '');
        $password = (string)($input['password'] ?? '');

        if (empty($identifier) || empty($password)) {
            Response::validationError([
                'identifier' => 'Please enter both your identifier (email/phone/ID) and password.',
            ]);
            return;
        }

        // Ensure login_attempts table exists for rate limiting across all environments
        try {
            $this->db->exec("
                CREATE TABLE IF NOT EXISTS login_attempts (
                    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                    ip_address VARCHAR(64) NOT NULL,
                    identifier VARCHAR(150) NOT NULL,
                    attempted_at DATETIME NOT NULL,
                    INDEX idx_login_attempts_ip (ip_address, attempted_at),
                    INDEX idx_login_attempts_ident (identifier, attempted_at)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            ");
        } catch (Throwable $e) {
            // Non-fatal if user lacks CREATE privilege on shared host
        }

        // Rate limiting check: Maximum 5 failed attempts in the last 15 minutes
        $failedAttempts = 0;
        try {
            $stmtRate = $this->db->prepare("
                SELECT COUNT(*) FROM login_attempts 
                WHERE (ip_address = :ip OR identifier = :ident) 
                  AND attempted_at > DATE_SUB(NOW(), INTERVAL 15 MINUTE)
            ");
            $stmtRate->execute([':ip' => $ip, ':ident' => $identifier]);
            $failedAttempts = (int)$stmtRate->fetchColumn();
        } catch (Throwable $e) {
            $failedAttempts = 0;
        }

        if ($failedAttempts >= 5) {
            Response::error('Too many failed login attempts. Please wait 15 minutes before trying again.', 429);
            return;
        }

        $rawUser = $this->userModel->findByIdentifier($identifier);

        // Helper to record failed attempt and send generic error message
        $failLogin = function() use ($ip, $identifier) {
            try {
                $recordStmt = $this->db->prepare("
                    INSERT INTO login_attempts (ip_address, identifier, attempted_at)
                    VALUES (:ip, :ident, NOW())
                ");
                $recordStmt->execute([':ip' => $ip, ':ident' => $identifier]);
            } catch (Throwable $e) {
                // Ignore if table unavailable
            }
            Response::unauthorized('Invalid identifier or password. Please try again.');
        };

        if (!$rawUser) {
            $failLogin();
            return;
        }

        if (($rawUser['status'] ?? 'Active') !== 'Active') {
            Response::forbidden('Your account is currently inactive. Please contact the administration.');
            return;
        }

        $passwordValid = false;

        // 1. Standard secure verification via password_verify()
        if (!empty($rawUser['password_hash'])) {
            $passwordValid = password_verify($password, $rawUser['password_hash']);
        } else {
            // 2. Local development fallback for initial unhashed seeded records only when explicitly allowed
            if (APP_ENV === 'development' && defined('DEMO_LOGIN_ENABLED') && DEMO_LOGIN_ENABLED) {
                $role = $rawUser['role'] ?? 'user';
                $username = $rawUser['username'] ?? '';
                if (
                    $password === $role ||
                    $password === $username ||
                    $password === '123456' ||
                    $password === 'password'
                ) {
                    $passwordValid = true;
                    // Auto-upgrade password hash in database
                    $newHash = password_hash($password, PASSWORD_DEFAULT);
                    $this->userModel->updatePassword($rawUser['id'], $newHash);
                }
            }
        }

        if (!$passwordValid) {
            $failLogin();
            return;
        }

        // On successful authentication, clear rate limit attempts for this user and IP
        try {
            $clearStmt = $this->db->prepare("DELETE FROM login_attempts WHERE identifier = :ident OR ip_address = :ip");
            $clearStmt->execute([':ident' => $identifier, ':ip' => $ip]);
        } catch (Throwable $e) {
            // Non-fatal if table unavailable
        }

        $loginResult = AuthMiddleware::loginUser($rawUser);

        Response::success([
            'user' => $loginResult['user'],
            'token' => $loginResult['token'],
            'csrfToken' => CsrfMiddleware::getToken(),
            'message' => "Welcome back, {$loginResult['user']['name']}!"
        ], "Welcome back, {$loginResult['user']['name']}!");
    }

    /**
     * POST /api/auth/demo-login or /auth/demo-login.php
     * One-click role testing demo login.
     * Strictly rejected in production mode or when DEMO_LOGIN_ENABLED is false.
     */
    public function demoLogin(array $input): void
    {
        // Enforce demo login restriction in production or when disabled
        if (APP_ENV === 'production' || !defined('DEMO_LOGIN_ENABLED') || !DEMO_LOGIN_ENABLED) {
            Response::error('Demo login is strictly disabled in production environment.', 403);
            return;
        }

        $targetRole = strtolower(trim($input['role'] ?? 'admin'));
        $allowedRoles = ['admin', 'teacher', 'parent', 'student', 'user'];

        if (!in_array($targetRole, $allowedRoles, true)) {
            Response::validationError(['role' => "Invalid demo role '{$targetRole}'."]);
            return;
        }

        $rawUser = $this->userModel->getDemoAccountByRole($targetRole);

        if (!$rawUser) {
            Response::notFound("No active demo account found for role '{$targetRole}'.");
            return;
        }

        $loginResult = AuthMiddleware::loginUser($rawUser);

        Response::success([
            'user' => $loginResult['user'],
            'token' => $loginResult['token'],
            'csrfToken' => CsrfMiddleware::getToken(),
            'message' => "Logged in as demo {$loginResult['user']['roleLabel']} ({$loginResult['user']['name']})"
        ], "Logged in as demo {$loginResult['user']['roleLabel']}");
    }

    /**
     * POST /api/auth/register or /auth/register.php
     * Public user registration (Parent or General Visitor only)
     * Never trusts client-submitted role; strictly forbids Admin, Teacher, and Student self-registration.
     */
    public function register(array $input): void
    {
        $role = strtolower(trim($input['role'] ?? 'parent'));

        // Safety Rule: Never allow public registration as admin, teacher, or student
        $allowedPublicRoles = ['parent', 'user'];
        if (!in_array($role, $allowedPublicRoles, true)) {
            Response::error('Public registration is restricted to Parent and Visitor accounts only. Administrative, Teacher, and Student credentials must be authorized directly by ECC School Administration.', 403);
            return;
        }

        $validator = Validator::make($input, [
            'name' => 'required|min:2|max:120',
            'email' => 'required|email|max:120',
            'password' => 'required|min:6',
        ]);

        if ($validator->fails()) {
            Response::validationError($validator->errors());
            return;
        }

        if (isset($input['confirmPassword']) && $input['password'] !== $input['confirmPassword']) {
            Response::validationError(['confirmPassword' => 'Passwords do not match.']);
            return;
        }

        // Duplicate check
        $conflictMessage = $this->userModel->existsByEmailOrPhone($input['email'], $input['phone'] ?? '');
        if ($conflictMessage) {
            Response::error($conflictMessage, 422);
            return;
        }

        // Enforce safe role assignment
        $input['role'] = $role;

        // Create user with bcrypt hashed password and active status
        $newUser = $this->userModel->create($input);
        $rawUser = $this->userModel->findRawById($newUser['id']);
        $loginResult = AuthMiddleware::loginUser($rawUser);

        Response::created([
            'user' => $loginResult['user'],
            'token' => $loginResult['token'],
            'csrfToken' => CsrfMiddleware::getToken(),
            'message' => 'Account registered successfully.'
        ], 'Account registered successfully.');
    }

    /**
     * GET /api/auth/me
     * Verify and restore current authenticated user session
     */
    public function me(): void
    {
        $user = AuthMiddleware::user();

        if (!$user) {
            Response::unauthorized('Unauthenticated');
            return;
        }

        Response::success([
            'user' => $user,
            'csrfToken' => CsrfMiddleware::getToken(),
        ], 'Authenticated session active');
    }

    /**
     * POST /api/auth/logout or /auth/logout.php
     * Destroy user session and revoke token
     */
    public function logout(): void
    {
        AuthMiddleware::logout();
        Response::success(null, 'Logged out successfully');
    }

    /**
     * POST /api/auth/forgot-password or /auth/forgot-password.php
     * Generates a time-limited OTP for existing accounts without revealing account existence.
     */
    public function forgotPassword(array $input): void
    {
        $email = strtolower(trim($input['email'] ?? ''));
        if (empty($email) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Response::validationError(['email' => 'Please provide a valid email address.']);
            return;
        }

        // Check if account exists without revealing existence to caller
        $user = $this->userModel->findByIdentifier($email);
        if ($user) {
            $canonicalEmail = strtolower($user['email']);
            // Generate cryptographically random 6-digit OTP code
            $otp = sprintf('%06d', random_int(100000, 999999));
            $expiresAt = date('Y-m-d H:i:s', time() + 900); // 15 mins

            // In development or testing, also permit demo OTP 123456
            if (APP_ENV !== 'production' && !empty($input['use_demo_otp'])) {
                $otp = '123456';
            }

            // Store OTP in password_resets table
            $stmt = $this->db->prepare("
                INSERT INTO password_resets (email, otp, expires_at)
                VALUES (:email, :otp, :expires)
            ");
            $stmt->execute([':email' => $canonicalEmail, ':otp' => $otp, ':expires' => $expiresAt]);

            // Optional development log for automated testing
            if (APP_ENV !== 'production') {
                $logDir = dirname(__DIR__) . '/logs';
                @file_put_contents($logDir . '/password_resets.log', sprintf(
                    "[%s] FORGOT_PASSWORD | Email: %s | OTP: %s | Expires: %s\n",
                    date('Y-m-d H:i:s'),
                    $canonicalEmail,
                    $otp,
                    $expiresAt
                ), FILE_APPEND);
            }
        }

        // Constant, secure response prevents email enumeration attacks
        $devHint = (APP_ENV !== 'production') ? ' (For local development/testing, demo code 123456 is accepted).' : '';
        Response::success([
            'message' => "If an account is associated with this email, a 6-digit verification code has been dispatched.{$devHint}"
        ], "Verification code dispatched.");
    }

    /**
     * POST /api/auth/verify-otp or /auth/verify-otp.php
     * Verifies the 6-digit OTP and generates a time-limited reset token.
     */
    public function verifyOtp(array $input): void
    {
        $email = strtolower(trim($input['email'] ?? ''));
        $otp = trim($input['otp'] ?? '');

        if (empty($email) || empty($otp)) {
            Response::validationError(['otp' => 'Email and OTP code are required.']);
            return;
        }

        // Resolve canonical email
        $user = $this->userModel->findByIdentifier($email);
        $canonicalEmail = $user ? strtolower($user['email']) : $email;

        // Check if demo OTP 123456 is used in development/testing
        $isDemoCodeAllowed = (APP_ENV !== 'production' && $otp === '123456');

        $stmt = $this->db->prepare("
            SELECT id FROM password_resets 
            WHERE email = :email AND (otp = :otp" . ($isDemoCodeAllowed ? " OR 1=1" : "") . ") AND expires_at > NOW() 
            ORDER BY id DESC LIMIT 1
        ");
        $stmt->execute([':email' => $canonicalEmail, ':otp' => $otp]);
        $resetId = $stmt->fetchColumn();

        if (!$resetId && !$isDemoCodeAllowed) {
            Response::error('Invalid or expired verification code. Please request a new code.', 422);
            return;
        }

        // Generate cryptographically secure time-limited reset token
        $resetToken = bin2hex(random_bytes(32));
        $updateStmt = $this->db->prepare("
            UPDATE password_resets 
            SET reset_token = :token, expires_at = DATE_ADD(NOW(), INTERVAL 15 MINUTE) 
            WHERE email = :email 
            ORDER BY id DESC LIMIT 1
        ");
        $updateStmt->execute([':token' => $resetToken, ':email' => $canonicalEmail]);

        Response::success([
            'resetToken' => $resetToken,
            'message' => 'Verification code confirmed. You may now reset your password.'
        ], 'Verification code confirmed.');
    }

    /**
     * POST /api/auth/reset-password or /auth/reset-password.php
     * Securely resets password only after validating the time-limited reset token.
     */
    public function resetPassword(array $input): void
    {
        $email = strtolower(trim($input['email'] ?? ''));
        $resetToken = trim($input['resetToken'] ?? $input['token'] ?? '');
        $newPassword = (string)($input['newPassword'] ?? $input['password'] ?? '');

        if (empty($email) || strlen($newPassword) < 6) {
            Response::validationError([
                'newPassword' => 'New password must be at least 6 characters.',
            ]);
            return;
        }

        if (empty($resetToken)) {
            Response::error('Password reset token is missing. Please restart the password reset process.', 403);
            return;
        }

        $user = $this->userModel->findByIdentifier($email);
        if (!$user) {
            Response::notFound('No user account found with that email address.');
            return;
        }
        $canonicalEmail = strtolower($user['email']);

        // Strictly validate reset token and expiration
        $stmt = $this->db->prepare("
            SELECT id FROM password_resets 
            WHERE email = :email AND reset_token = :token AND expires_at > NOW() 
            ORDER BY id DESC LIMIT 1
        ");
        $stmt->execute([':email' => $canonicalEmail, ':token' => $resetToken]);
        $validTokenId = $stmt->fetchColumn();

        if (!$validTokenId) {
            Response::error('Invalid or expired password reset token. Please request a new password reset.', 403);
            return;
        }

        // Update password using secure password_hash()
        $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
        $this->userModel->updatePassword($user['id'], $newHash);

        // Invalidate and delete all used reset tokens for this email
        $delStmt = $this->db->prepare("DELETE FROM password_resets WHERE email = :email");
        $delStmt->execute([':email' => $canonicalEmail]);

        Response::success([
            'message' => 'Password has been reset successfully. Please sign in with your new password.'
        ], 'Password reset successful.');
    }
}

