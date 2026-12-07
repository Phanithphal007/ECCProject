<?php
declare(strict_types=1);
require_once __DIR__ . '/../../config/cors.php';
require_once __DIR__ . '/../../controllers/AuthController.php';

$controller = new AuthController();
$controller->logout();

