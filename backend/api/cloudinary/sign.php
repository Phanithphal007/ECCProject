<?php
/**
 * ECC EduManage — Cloudinary Signed Upload Authorization Endpoint
 *
 * Generates secure server-side signatures for client-to-Cloudinary uploads.
 * Requires authenticated staff (Admin or Teacher) session or bearer token.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/cors.php';
require_once dirname(__DIR__, 2) . '/config/app.php';
require_once dirname(__DIR__, 2) . '/config/cloudinary.php';
require_once dirname(__DIR__, 2) . '/middleware/RoleMiddleware.php';
require_once dirname(__DIR__, 2) . '/utils/Response.php';

// Only Admin or Teacher may authorize student photo uploads
RoleMiddleware::requireStaff();

// Support both POST and GET for signature generation to prevent 405 Method Not Allowed
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'POST' && $method !== 'GET') {
    Response::error('Method not allowed. Use POST or GET.', 405);
    exit;
}

try {
    $signatureData = CloudinaryConfig::createUploadSignature();
    Response::success($signatureData, 'Cloudinary upload signature generated successfully');
} catch (Throwable $e) {
    Response::error($e->getMessage(), 400);
}
