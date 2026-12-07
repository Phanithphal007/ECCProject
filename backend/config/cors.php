<?php
/**
 * ECC EduManage — CORS & HTTP Request Headers
 * Configures Cross-Origin Resource Sharing for Vite Dev Server and InfinityFree Production.
 */

declare(strict_types=1);

function handleCorsHeaders(): void {
    if (!headers_sent()) {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        
        // In production or local dev on port 5173 / 4173 / localhost
        if (!empty($origin)) {
            header("Access-Control-Allow-Origin: {$origin}");
        } else {
            $serverName = $_SERVER['SERVER_NAME'] ?? $_SERVER['HTTP_HOST'] ?? '';
            $isProdHost = str_contains($serverName, 'englishforcommunicationcentre.ct.ws') || str_contains($serverName, 'infinityfree');
            $fallbackOrigin = $isProdHost
                ? 'https://englishforcommunicationcentre.ct.ws'
                : 'http://localhost:5173';
            header("Access-Control-Allow-Origin: {$fallbackOrigin}");
        }
        
        header("Access-Control-Allow-Credentials: true");
        header("Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS");
        header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token, X-HTTP-Method-Override, X-Requested-With, X-User-Role, X-User-Id, Accept, Origin");
        header("Access-Control-Max-Age: 86400");
        header("Content-Type: application/json; charset=UTF-8");
    }

    // Handle preflight OPTIONS request
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(200);
        exit;
    }

    // Support HTTP Method Override for shared-hosting reverse proxies (e.g. InfinityFree) that restrict PUT/DELETE
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        $overrideMethod = $_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'] ?? $_GET['_method'] ?? null;
        if ($overrideMethod && in_array(strtoupper((string)$overrideMethod), ['PUT', 'PATCH', 'DELETE'], true)) {
            $_SERVER['REQUEST_METHOD'] = strtoupper((string)$overrideMethod);
        }
    }
}

// Execute on include
handleCorsHeaders();

