<?php
/**
 * ECC EduManage — Unified API Response Handler
 * Provides standard JSON responses matching frontend requirements.
 */

declare(strict_types=1);

class Response {
    public static bool $shouldExit = true;

    /**
     * Send standard JSON success response.
     */
    public static function success(mixed $data = null, string $message = 'Success', int $statusCode = 200, array $extra = []): void {
        http_response_code($statusCode);
        if (!headers_sent()) {
            header('Content-Type: application/json; charset=UTF-8');
        }

        $payload = [
            'success' => true,
            'message' => $message,
            'data' => $data,
        ];

        // If data is an associative array, merge keys to top level for frontend direct access (e.g. res.user)
        if (is_array($data) && (empty($data) || !array_is_list($data))) {
            $payload = array_merge($payload, $data);
        }

        if (!empty($extra)) {
            $payload = array_merge($payload, $extra);
        }

        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (self::$shouldExit) {
            exit;
        }
    }

    /**
     * Send 201 Created response.
     */
    public static function created(mixed $data = null, string $message = 'Resource created successfully'): void {
        self::success($data, $message, 201);
    }

    /**
     * Send standard JSON error response.
     */
    public static function error(string $message = 'An error occurred', int $statusCode = 400, array $errors = [], array $extra = []): void {
        http_response_code($statusCode);
        if (!headers_sent()) {
            header('Content-Type: application/json; charset=UTF-8');
        }

        $payload = [
            'success' => false,
            'message' => $message,
            'error' => $message, // Backward compatibility for legacy frontend catches
            'errors' => $errors,
        ];

        if (!empty($extra)) {
            $payload = array_merge($payload, $extra);
        }

        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (self::$shouldExit) {
            exit;
        }
    }

    /**
     * Send 404 Not Found response.
     */
    public static function notFound(string $message = 'Resource not found'): void {
        self::error($message, 404);
    }

    /**
     * Send 401 Unauthorized response.
     */
    public static function unauthorized(string $message = 'Unauthorized access'): void {
        self::error($message, 401);
    }

    /**
     * Send 403 Forbidden response.
     */
    public static function forbidden(string $message = 'Forbidden access'): void {
        self::error($message, 403);
    }

    /**
     * Send 422 Unprocessable Entity (Validation Error) response.
     */
    public static function validationError(array $errors, string $message = 'Validation failed'): void {
        self::error($message, 422, $errors);
    }

    /**
     * Send 500 Internal Server Error response.
     */
    public static function serverError(string $message = 'Internal server error'): void {
        self::error($message, 500);
    }
}

