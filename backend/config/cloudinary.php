<?php
/**
 * ECC EduManage — Cloudinary Configuration & Signing Provider
 *
 * Secure server-side configuration for Cloudinary uploads.
 * Never exposes the API Secret to frontend clients or public bundles.
 */

declare(strict_types=1);

require_once __DIR__ . '/app.php';

class CloudinaryConfig
{
    private static ?array $config = null;
    private static ?string $credentialsSource = null;

    /**
     * Locate existing credentials file across common directories.
     */
    public static function resolveCredentialsFile(): ?string
    {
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
     * Resolve Cloudinary credentials.
     * Priority: `credentials.local.php` > Environment variables > Project Defaults.
     */
    public static function getConfig(): array
    {
        if (self::$config !== null) {
            return self::$config;
        }

        $credentialsFile = self::resolveCredentialsFile();
        $fileConfig = [];
        if ($credentialsFile !== null) {
            $loaded = include $credentialsFile;
            if (is_array($loaded)) {
                $fileConfig = $loaded;
            }
        }

        $cloudSub = [];
        if (isset($fileConfig['cloudinary']) && is_array($fileConfig['cloudinary'])) {
            $cloudSub = $fileConfig['cloudinary'];
        }

        $cloudName = $cloudSub['cloud_name']
            ?? $fileConfig['cloudinary_cloud_name'] 
            ?? getenv('CLOUDINARY_CLOUD_NAME') 
            ?: 'myh5lrg3';

        $apiKey = (string)($cloudSub['api_key'] 
            ?? $fileConfig['cloudinary_api_key'] 
            ?? getenv('CLOUDINARY_API_KEY') 
            ?: '855219766996544');

        $apiSecret = (string)($cloudSub['api_secret'] 
            ?? $fileConfig['cloudinary_api_secret'] 
            ?? getenv('CLOUDINARY_API_SECRET') 
            ?: 'ERl4gpUpo61yij4jfgbYnXlNkLM');

        $folder = (string)($cloudSub['folder'] 
            ?? $fileConfig['cloudinary_folder'] 
            ?? getenv('CLOUDINARY_FOLDER') 
            ?: 'ecc_students');

        self::$config = [
            'cloud_name' => trim($cloudName),
            'api_key' => trim($apiKey),
            'api_secret' => trim($apiSecret),
            'folder' => trim($folder),
            'max_file_size' => 5 * 1024 * 1024, // 5MB
            'allowed_mime_types' => ['image/jpeg', 'image/png', 'image/webp'],
            'default_transformation' => 'c_limit,w_800,h_800,q_auto,f_auto',
            'thumbnail_transformation' => 'c_thumb,w_150,h_150,g_face,q_auto,f_auto',
        ];

        return self::$config;
    }

    /**
     * Checks if the required API Key and API Secret are configured.
     */
    public static function isConfigured(): bool
    {
        $cfg = self::getConfig();
        return !empty($cfg['cloud_name']) && !empty($cfg['api_key']) && !empty($cfg['api_secret']);
    }

    /**
     * Creates a signed upload authorization for direct client-to-Cloudinary upload.
     * Enforces folder, tags, transformations, and strict timestamp validity.
     */
    public static function createUploadSignature(array $extraParams = []): array
    {
        $cfg = self::getConfig();
        if (empty($cfg['cloud_name'])) {
            throw new RuntimeException("Cloudinary Cloud Name is not configured.");
        }
        if (empty($cfg['api_key'])) {
            throw new RuntimeException("Cloudinary API Key is not configured on the server.");
        }
        if (empty($cfg['api_secret'])) {
            throw new RuntimeException("Cloudinary API Secret is not configured on the server. Please add CLOUDINARY_API_SECRET to credentials.local.php.");
        }

        $timestamp = time();
        $folder = $cfg['folder'];
        $transformation = $cfg['default_transformation'];
        $tags = 'ecc_student_photo,ecc_edumanage';

        // Parameters to be signed (must match the parameters sent to Cloudinary)
        $paramsToSign = array_merge([
            'folder' => $folder,
            'tags' => $tags,
            'timestamp' => $timestamp,
            'transformation' => $transformation,
        ], $extraParams);

        // Sort parameters alphabetically by key
        ksort($paramsToSign);

        // Build key=value string separated by &
        $serialized = [];
        foreach ($paramsToSign as $k => $v) {
            if ($v !== null && $v !== '') {
                $serialized[] = "{$k}={$v}";
            }
        }
        $stringToSign = implode('&', $serialized);

        // Cloudinary uses SHA-1 signature over the parameter string concatenated with API Secret
        $signature = sha1($stringToSign . $cfg['api_secret']);

        return [
            'cloudName' => $cfg['cloud_name'],
            'apiKey' => $cfg['api_key'],
            'timestamp' => $timestamp,
            'signature' => $signature,
            'folder' => $folder,
            'tags' => $tags,
            'transformation' => $transformation,
            'uploadUrl' => "https://api.cloudinary.com/v1_1/{$cfg['cloud_name']}/image/upload",
        ];
    }

    /**
     * Verifies that a given asset URL belongs to our configured Cloudinary account.
     */
    public static function isValidCloudinaryUrl(?string $url): bool
    {
        if (empty($url)) {
            return false;
        }
        $cfg = self::getConfig();
        $cloudName = preg_quote($cfg['cloud_name'], '/');
        // Match standard Cloudinary delivery format: https://res.cloudinary.com/<cloudName>/...
        $pattern = "/^https?:\/\/res\.cloudinary\.com\/{$cloudName}\/image\/(upload|authenticated)\/.+/i";
        return (bool)preg_match($pattern, $url);
    }

    /**
     * Formats an avatar URL with automatic Cloudinary thumbnail transformation if applicable.
     */
    public static function getThumbnailUrl(?string $avatarUrl, int $width = 150, int $height = 150): ?string
    {
        if (empty($avatarUrl)) {
            return null;
        }

        $cfg = self::getConfig();
        $cloudName = $cfg['cloud_name'];

        // Inject face-crop and optimization transformation into Cloudinary upload URLs
        $marker = "/res.cloudinary.com/{$cloudName}/image/upload/";
        if (str_contains($avatarUrl, $marker) && !str_contains($avatarUrl, 'c_thumb')) {
            $transform = "c_thumb,w_{$width},h_{$height},g_face,q_auto,f_auto/";
            return str_replace($marker, $marker . $transform, $avatarUrl);
        }

        return $avatarUrl;
    }
}
