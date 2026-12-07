<?php
/**
 * ECC EduManage — Application Configuration
 * Cambodian English Learning Center Management System
 */

declare(strict_types=1);

// Application Timezone strictly locked to Cambodia
define('APP_TIMEZONE', 'Asia/Phnom_Penh');
date_default_timezone_set(APP_TIMEZONE);

// Application Environment: 'development' or 'production'
$isLocalCli = (PHP_SAPI === 'cli') && (DIRECTORY_SEPARATOR === '\\' || isset($_SERVER['COMPUTERNAME']) || isset($_SERVER['OS']));
$isLocalWeb = isset($_SERVER['SERVER_NAME']) && in_array($_SERVER['SERVER_NAME'], ['localhost', '127.0.0.1', '::1'], true);
$env = getenv('APP_ENV') ?: (($isLocalCli || $isLocalWeb) ? 'development' : 'production');
define('APP_ENV', $env);
define('APP_NAME', 'ECC EduManage');
define('APP_VERSION', '1.0.0');

// Production Demo Login Security: Strictly disabled in production environment
$demoLoginEnv = getenv('DEMO_LOGIN_ENABLED');
if ($demoLoginEnv !== false) {
    define('DEMO_LOGIN_ENABLED', filter_var($demoLoginEnv, FILTER_VALIDATE_BOOLEAN) && APP_ENV !== 'production');
} else {
    define('DEMO_LOGIN_ENABLED', APP_ENV === 'development');
}

// Error Reporting Settings
if (APP_ENV === 'development') {
    ini_set('display_errors', '1');
    ini_set('display_startup_errors', '1');
    error_reporting(E_ALL);
} else {
    ini_set('display_errors', '0');
    ini_set('display_startup_errors', '0');
    error_reporting(E_ALL & ~E_DEPRECATED & ~E_STRICT);
}

// Log errors
ini_set('log_errors', '1');
$logDir = dirname(__DIR__) . '/logs';
if (!is_dir($logDir)) {
    @mkdir($logDir, 0755, true);
}
ini_set('error_log', $logDir . '/app_error.log');

// Ensure standard UTF-8 mbstring settings
if (function_exists('mb_internal_encoding')) {
    mb_internal_encoding('UTF-8');
}
if (function_exists('mb_http_output')) {
    mb_http_output('UTF-8');
}

// Load official institution constants
require_once __DIR__ . '/institution.php';
