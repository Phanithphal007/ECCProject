<?php
/**
 * ECC EduManage — Role-Based Authorization Middleware
 * Enforces server-side permissions for administrative and sensitive operations
 */

declare(strict_types=1);

require_once __DIR__ . '/AuthMiddleware.php';
require_once __DIR__ . '/../utils/Response.php';

class RoleMiddleware
{
    /**
     * Authorize access only to specified roles
     * Example: RoleMiddleware::authorize(['admin', 'teacher']);
     */
    public static function authorize(array $allowedRoles): array
    {
        $user = AuthMiddleware::authenticate();
        $userRole = $user['role'] ?? 'user';

        if (!in_array($userRole, $allowedRoles, true)) {
            Response::forbidden("Access denied: role '{$userRole}' is not permitted to perform this action.");
            if (Response::$shouldExit) {
                exit;
            }
            return [];
        }

        return $user;
    }

    /**
     * Strict Admin-only guard
     */
    public static function requireAdmin(): array
    {
        return self::authorize(['admin']);
    }

    /**
     * Admin or Teacher guard (e.g. grading, attendance)
     */
    public static function requireStaff(): array
    {
        return self::authorize(['admin', 'teacher']);
    }

    /**
     * Guard allowing parents or administrators (e.g. view student report, tuition fee invoices)
     */
    public static function requireParentOrAdmin(): array
    {
        return self::authorize(['admin', 'parent']);
    }

    /**
     * Verify that the parent owns or is authorized to view the given student
     */
    public static function verifyParentAccess(string $studentId): bool
    {
        $user = AuthMiddleware::authenticate();
        if ($user['role'] === 'admin') {
            return true;
        }

        if ($user['role'] === 'parent') {
            $linked = $user['linkedChildrenIds'] ?? [];
            return in_array($studentId, $linked, true);
        }

        if ($user['role'] === 'student') {
            return ($user['studentId'] ?? '') === $studentId || ($user['id'] ?? '') === $studentId;
        }

        return false;
    }
}
