<?php
/**
 * ECC EduManage — Central Backend Router & API Gateway
 * Compatible with Local Development (XAMPP) and InfinityFree Shared Hosting
 */

declare(strict_types=1);

// 1. Load Configurations
if (!defined('ECC_API_GATEWAY')) {
    define('ECC_API_GATEWAY', true);
}
require_once __DIR__ . '/config/app.php';
require_once __DIR__ . '/config/cors.php';
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/cloudinary.php';

// 2. Load Shared Utilities
require_once __DIR__ . '/utils/Response.php';
require_once __DIR__ . '/utils/Validator.php';
require_once __DIR__ . '/utils/Helpers.php';

// 3. Parse Request URI & Path
$requestUri = $_SERVER['REQUEST_URI'] ?? '/';
$path = parse_url($requestUri, PHP_URL_PATH) ?? '/';

// Normalize path: strip gateway directory prefix (e.g. /edumanage-api or /ECCProjec/backend)
$scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
if (basename($scriptName) === 'index.php') {
    $scriptDir = str_replace('\\', '/', dirname($scriptName));
    if ($scriptDir !== '/' && $scriptDir !== '.' && str_starts_with($path, $scriptDir)) {
        $path = substr($path, strlen($scriptDir));
    }
} else {
    foreach (['/ECCProjec/backend', '/edumanage-api', '/backend'] as $knownPrefix) {
        if (str_starts_with($path, $knownPrefix . '/') || $path === $knownPrefix) {
            $path = substr($path, strlen($knownPrefix));
            break;
        }
    }
}
$path = '/' . trim((string)$path, '/');

// Strip '/index.php' if present in path_info
if (str_starts_with($path, '/index.php/')) {
    $path = '/' . substr($path, 11);
} elseif ($path === '/index.php') {
    $path = '/';
}

// Strip leading '/api' if present for uniform routing
$apiPath = $path;
if (str_starts_with($apiPath, '/api/')) {
    $apiPath = '/' . substr($apiPath, 5);
} elseif ($apiPath === '/api') {
    $apiPath = '/';
}

// 4. Route Handling
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// System Health & Verification Endpoint
if ($apiPath === '/' || $apiPath === '/health') {
    try {
        $db = Database::getConnection();
        $dbVersion = $db->query("SELECT VERSION()")->fetchColumn();
        $c = Database::getConfig();
        $credSource = Database::getCredentialsSource();
        $cloudConfig = CloudinaryConfig::getConfig();

        Response::success([
            'status' => 'operational',
            'app' => APP_NAME,
            'version' => APP_VERSION,
            'environment' => APP_ENV,
            'timezone' => APP_TIMEZONE,
            'database' => [
                'status' => 'connected',
                'host' => $c['host'],
                'database' => $c['database'],
                'user' => $c['username'],
                'version' => $dbVersion,
                'credentials_source' => $credSource ? basename(dirname($credSource)) . '/' . basename($credSource) : 'defaults',
            ],
            'cloudinary' => [
                'status' => CloudinaryConfig::isConfigured() ? 'configured' : 'unconfigured',
                'cloud_name' => $cloudConfig['cloud_name'],
                'folder' => $cloudConfig['folder'],
            ],
            'timestamp' => date('Y-m-d H:i:s')
        ], 'ECC EduManage API Gateway is fully operational');
        exit;
    } catch (Throwable $e) {
        $c = Database::getConfig();
        $credSource = Database::getCredentialsSource();
        Response::error('API Gateway operational, but database connection failed: ' . $e->getMessage(), 500, [
            'database_status' => 'disconnected',
            'attempted_host' => $c['host'] ?? 'unknown',
            'attempted_database' => $c['database'] ?? 'unknown',
            'attempted_user' => $c['username'] ?? 'unknown',
            'credentials_source' => $credSource ? basename(dirname($credSource)) . '/' . basename($credSource) : 'none',
        ]);
        exit;
    }
}

// 5. First check exact direct script inside api/ (e.g. api/auth/login.php, api/courses/inquiry.php, api/scores/student.php)
$cleanApiSubpath = trim($apiPath, '/');
if ($cleanApiSubpath !== '' && !str_contains($cleanApiSubpath, '..')) {
    $directFile = __DIR__ . '/api/' . $cleanApiSubpath;
    if (file_exists($directFile) && is_file($directFile) && str_ends_with($directFile, '.php')) {
        require $directFile;
        exit;
    }
    if (file_exists($directFile . '.php') && is_file($directFile . '.php')) {
        require $directFile . '.php';
        exit;
    }
}

// 6. Dispatch RESTful resource routes to existing API controllers
$segments = explode('/', $cleanApiSubpath);
$rawResource = strtolower($segments[0] ?? '');
$resource = str_replace('.php', '', $rawResource);

// Map resource to backend api script
$resourceMap = [
    'auth' => 'auth.php',
    'students' => 'students.php',
    'classes' => 'classes.php',
    'subjects' => 'subjects.php',
    'attendance' => 'attendance.php',
    'scores' => 'scores.php',
    'payments' => 'payments.php',
    'invoices' => 'payments.php', // Served via payment controller
    'schedules' => 'schedules.php',
    'enrollments' => 'enrollments.php',
    'portal' => 'portal.php',
    'evaluation-pdf' => 'evaluation-pdf.php',
    'dashboard' => 'dashboard.php',
    'teachers' => 'teachers.php',
    'activities' => 'activities.php',
    'homework' => 'homework.php',
    'users' => 'users.php',
    'reports' => 'reports.php',
    'settings' => 'settings.php',
    'courses' => 'courses.php',
    'evaluations' => 'scores.php',
    'cloudinary' => 'cloudinary/sign.php',
];

if (isset($resourceMap[$resource])) {
    $targetScript = __DIR__ . '/api/' . $resourceMap[$resource];
    if (file_exists($targetScript)) {
        // Special case for action sub-routes e.g. /api/auth/login or /api/scores/history
        if (in_array($resource, ['auth', 'scores', 'evaluations', 'portal', 'homework'], true) && isset($segments[1]) && !empty($segments[1])) {
            $_GET['action'] = str_replace('.php', '', $segments[1]);
        } elseif (isset($segments[1]) && !empty($segments[1]) && !isset($_GET['id'])) {
            // Pass segment ID as query param if present and not already specified (e.g. /api/students/STU-1020)
            $_GET['id'] = $segments[1];
        }
        require $targetScript;
        exit;
    }
}

// Default 404
Response::notFound("Endpoint not found: [{$method}] {$path}");
