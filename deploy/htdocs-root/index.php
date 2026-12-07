<?php
/**
 * ECC EduManage — Root Entry Gateway
 * Target Destination: /htdocs/index.php
 *
 * Serves the React application directly at the root domain with HTTP 200,
 * while seamlessly supporting subfolder access and clean browser URLs.
 */

declare(strict_types=1);

$frontendIndex = __DIR__ . '/edumanage/index.html';

if (file_exists($frontendIndex) && is_readable($frontendIndex)) {
    header('Content-Type: text/html; charset=UTF-8');
    readfile($frontendIndex);
    exit;
}

// Graceful fallback redirect if index.html is temporarily not present
header('Location: /edumanage/', true, 302);
exit;
