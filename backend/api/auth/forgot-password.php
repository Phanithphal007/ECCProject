<?php
declare(strict_types=1);
require_once __DIR__ . '/../../config/cors.php';
require_once __DIR__ . '/../../controllers/AuthController.php';

$controller = new AuthController();
$input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
$controller->forgotPassword($input);

