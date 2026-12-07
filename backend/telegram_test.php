
<?php
// ECC Telegram Bot - LOCAL TEST ONLY
// Delete this file after testing.
// Never upload it to production.

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'message' => 'POST required'
    ]);
    exit;
}

$token = trim($_POST['bot_token'] ?? '');
$chatId = trim($_POST['chat_id'] ?? '');

if ($token === '' || $chatId === '') {
    http_response_code(400);
    echo json_encode([
        'success' => false,
        'message' => 'Missing token or chat ID'
    ]);
    exit;
}

if (!function_exists('curl_init')) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'PHP cURL extension is disabled'
    ]);
    exit;
}

$url = 'https://api.telegram.org/bot' . $token . '/sendMessage';

$payload = [
    'chat_id' => $chatId,
    'text' => 'ECC EduManage PHP Test Successful!'
];

$ch = curl_init($url);

curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => http_build_query($payload),
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_TIMEOUT => 20
]);

$response = curl_exec($ch);
$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$error = curl_error($ch);

curl_close($ch);

if ($response === false) {
    http_response_code(502);
    echo json_encode([
        'success' => false,
        'http_status' => $status,
        'error' => $error
    ]);
    exit;
}

$telegram = json_decode($response, true);

echo json_encode([
    'success' => $status === 200 && ($telegram['ok'] ?? false),
    'telegram_http_status' => $status,
    'telegram_message_id' => $telegram['result']['message_id'] ?? null,
    'telegram_error' => $telegram['description'] ?? null
]);
