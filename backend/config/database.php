<?php
/**
 * ECC EduManage — Database Configuration & Connection Provider
 * Supports Local Development (XAMPP) & Production (InfinityFree Shared Hosting)
 */

declare(strict_types=1);

require_once __DIR__ . '/app.php';

class Database {
    private static ?PDO $instance = null;
    private static ?array $configCache = null;
    private static ?string $credentialsSource = null;

    /**
     * Locate existing credentials file across common directories.
     */
    public static function resolveCredentialsFile(): ?string {
        if (self::$credentialsSource !== null) {
            return self::$credentialsSource;
        }

        $candidates = [
            __DIR__ . '/credentials.local.php',
            __DIR__ . '/credentials.production.php',
            __DIR__ . '/credentials.php',
            dirname(__DIR__) . '/credentials.local.php',
            dirname(__DIR__) . '/credentials.production.php',
            dirname(__DIR__) . '/credentials.php',
            dirname(__DIR__) . '/config/credentials.local.php',
            dirname(__DIR__) . '/config/credentials.production.php',
            dirname(__DIR__) . '/config/credentials.php',
        ];

        if (!empty($_SERVER['DOCUMENT_ROOT'])) {
            $docRoot = rtrim(str_replace('\\', '/', $_SERVER['DOCUMENT_ROOT']), '/');
            $candidates[] = $docRoot . '/edumanage-api/config/credentials.local.php';
            $candidates[] = $docRoot . '/edumanage-api/config/credentials.production.php';
            $candidates[] = $docRoot . '/edumanage-api/config/credentials.php';
            $candidates[] = $docRoot . '/edumanage-api/credentials.local.php';
            $candidates[] = $docRoot . '/edumanage-api/credentials.production.php';
            $candidates[] = $docRoot . '/edumanage-api/credentials.php';
            $candidates[] = $docRoot . '/config/credentials.local.php';
            $candidates[] = $docRoot . '/credentials.local.php';
        }

        foreach ($candidates as $filePath) {
            if (is_file($filePath) && is_readable($filePath)) {
                self::$credentialsSource = realpath($filePath) ?: $filePath;
                return self::$credentialsSource;
            }
        }

        return null;
    }

    /**
     * Get the source path of the loaded credentials file (or null if none found).
     */
    public static function getCredentialsSource(): ?string {
        return self::$credentialsSource;
    }

    /**
     * Determine if currently executing in production host (e.g. InfinityFree).
     */
    public static function isProductionHost(): bool {
        $serverName = $_SERVER['SERVER_NAME'] ?? $_SERVER['HTTP_HOST'] ?? '';
        if (str_contains($serverName, 'englishforcommunicationcentre.ct.ws') || str_contains($serverName, 'infinityfree')) {
            return true;
        }
        if (in_array($serverName, ['localhost', '127.0.0.1', '::1'], true)) {
            return false;
        }
        if (PHP_SAPI === 'cli') {
            $isLocalMachine = (DIRECTORY_SEPARATOR === '\\') || isset($_SERVER['COMPUTERNAME']) || isset($_SERVER['OS']);
            return !$isLocalMachine;
        }
        return defined('APP_ENV') && APP_ENV === 'production';
    }

    /**
     * Resolve database credentials from protected config file, environment, or hosting defaults.
     */
    public static function getConfig(): array {
        if (self::$configCache !== null) {
            return self::$configCache;
        }

        $credFile = self::resolveCredentialsFile();
        $rawConfig = [];
        if ($credFile !== null) {
            $loaded = include $credFile;
            if (is_array($loaded)) {
                $rawConfig = $loaded;
            }
        }

        // Support nested keys: $rawConfig['db'] or $rawConfig['database']
        $dbConfig = [];
        if (isset($rawConfig['db']) && is_array($rawConfig['db'])) {
            $dbConfig = $rawConfig['db'];
        } elseif (isset($rawConfig['database']) && is_array($rawConfig['database'])) {
            $dbConfig = $rawConfig['database'];
        }

        // Host and port resolution
        $host = $dbConfig['host'] ?? $rawConfig['host'] ?? $rawConfig['db_host'] ?? getenv('DB_HOST') ?: null;
        $port = (int)($dbConfig['port'] ?? $rawConfig['port'] ?? $rawConfig['db_port'] ?? getenv('DB_PORT') ?: 3306);

        // Database name resolution (guaranteed string, never array)
        $dbname = $dbConfig['name'] ?? $dbConfig['database'] ?? $dbConfig['dbname'] ?? null;
        if (!$dbname && isset($rawConfig['database']) && is_string($rawConfig['database'])) {
            $dbname = $rawConfig['database'];
        }
        if (!$dbname && isset($rawConfig['dbname']) && is_string($rawConfig['dbname'])) {
            $dbname = $rawConfig['dbname'];
        }
        if (!$dbname) {
            $dbname = getenv('DB_NAME') ?: null;
        }

        // User and Password resolution
        $user = $dbConfig['user'] ?? $dbConfig['username'] ?? $rawConfig['username'] ?? $rawConfig['user'] ?? getenv('DB_USER') ?: null;
        $pass = (string)($dbConfig['pass'] ?? $dbConfig['password'] ?? $rawConfig['password'] ?? $rawConfig['pass'] ?? getenv('DB_PASS') ?: '');
        $charset = (string)($dbConfig['charset'] ?? $rawConfig['charset'] ?? 'utf8mb4');

        // Apply environment-aware defaults
        $isProd = self::isProductionHost();
        if ($isProd) {
            $host = $host ?: 'sql102.infinityfree.com';
            $dbname = $dbname ?: 'if0_43399472_edumanage_db';
            $user = $user ?: 'if0_43399472';
        } else {
            // Local development defaults
            // If host was explicitly set to remote infinityfree host but running locally:
            if ($host !== null && $host !== 'localhost' && $host !== '127.0.0.1') {
                $resolvedIp = @gethostbyname((string)$host);
                if ($resolvedIp === $host) {
                    // Host does not resolve locally; default to local XAMPP MariaDB
                    $host = 'localhost';
                    $dbname = 'edumanage_db';
                    $user = 'root';
                    $pass = '';
                }
            } else {
                $host = $host ?: 'localhost';
                $dbname = $dbname ?: 'edumanage_db';
                $user = $user ?: 'root';
            }
        }

        self::$configCache = [
            'host' => (string)$host,
            'port' => $port,
            'database' => (string)$dbname,
            'username' => (string)$user,
            'password' => $pass,
            'charset' => $charset,
        ];

        return self::$configCache;
    }

    /**
     * Retrieve or create a singleton PDO connection.
     */
    public static function getConnection(): PDO {
        if (self::$instance !== null) {
            return self::$instance;
        }

        $c = self::getConfig();
        $dsn = "mysql:host={$c['host']};port={$c['port']};dbname={$c['database']};charset={$c['charset']}";

        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_TIMEOUT => 5, // 5 second timeout to prevent InfinityFree 504 Gateway Timeouts
            PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci",
        ];

        try {
            $pdo = new PDO($dsn, $c['username'], $c['password'], $options);

            // Best-effort session tuning; ignore failures on shared hosting where these might be restricted
            try {
                $pdo->exec("SET time_zone = '+07:00'");
            } catch (Throwable) {}

            try {
                $pdo->exec("SET sql_mode = REPLACE(@@sql_mode, 'ONLY_FULL_GROUP_BY', '')");
            } catch (Throwable) {}

            self::$instance = $pdo;
            return self::$instance;
        } catch (PDOException $e) {
            // If in local dev and connection to remote host failed, attempt local fallback
            if (!self::isProductionHost() && $c['host'] !== 'localhost' && $c['host'] !== '127.0.0.1') {
                error_log("[Database] Remote connection to {$c['host']} failed: " . $e->getMessage() . ". Attempting local XAMPP MariaDB fallback.");
                try {
                    $localDsn = "mysql:host=localhost;port=3306;dbname=edumanage_db;charset=utf8mb4";
                    $localPdo = new PDO($localDsn, 'root', '', $options);
                    try { $localPdo->exec("SET time_zone = '+07:00'"); } catch (Throwable) {}
                    try { $localPdo->exec("SET sql_mode = REPLACE(@@sql_mode, 'ONLY_FULL_GROUP_BY', '')"); } catch (Throwable) {}
                    self::$instance = $localPdo;
                    return self::$instance;
                } catch (Throwable $localErr) {
                    error_log("[Database] Local fallback also failed: " . $localErr->getMessage());
                }
            }

            // Build sanitized diagnostic message (NEVER expose password)
            $rawMsg = $e->getMessage();
            $sanitized = preg_replace('/password=[^;\s&]+/i', 'password=***', $rawMsg);
            if (!empty($c['password'])) {
                $sanitized = str_replace($c['password'], '***', $sanitized);
            }

            $sourceLabel = self::$credentialsSource 
                ? basename(dirname(self::$credentialsSource)) . '/' . basename(self::$credentialsSource)
                : 'defaults';

            error_log("[Database Connection Error] Host: {$c['host']}, DB: {$c['database']}, User: {$c['username']}, Source: {$sourceLabel} — {$sanitized}");

            // Provide actionable hint
            $hint = "Please verify credentials in /htdocs/edumanage-api/config/credentials.local.php.";
            if (str_contains($sanitized, '2002') || str_contains($sanitized, 'getaddrinfo')) {
                $hint = "Cannot connect to database host '{$c['host']}'. Verify DB_HOST in InfinityFree Control Panel.";
            } elseif (str_contains($sanitized, '1045') || str_contains($sanitized, 'Access denied')) {
                $hint = "Access denied for user '{$c['username']}'. Verify database username and vPanel password.";
            } elseif (str_contains($sanitized, '1049') || str_contains($sanitized, 'Unknown database')) {
                $hint = "Database '{$c['database']}' not found on host '{$c['host']}'. Check DB_NAME.";
            }

            $userMessage = "Database service temporarily unavailable. ({$c['host']}:{$c['port']}/{$c['database']}, source: {$sourceLabel}). {$hint} [{$sanitized}]";

            throw new RuntimeException($userMessage, 500, $e);
        }
    }

    /**
     * Reset the active connection (useful in test suites or reconnection).
     */
    public static function resetConnection(): void {
        self::$instance = null;
        self::$configCache = null;
    }
}
