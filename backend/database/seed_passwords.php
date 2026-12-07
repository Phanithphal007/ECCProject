<?php
/**
 * ECC EduManage — Password Management & Test Account Initialization CLI
 * Usage:
 *   php seed_passwords.php --status
 *   php seed_passwords.php --init-dev
 *   php seed_passwords.php --set <username> <new-password>
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

$pdo = Database::getConnection();

$options = getopt('', ['status', 'init-dev', 'set::']);
$argvList = $argv ?? [];

echo "========================================================\n";
echo "ECC EduManage — Account Password Management Utility\n";
echo "========================================================\n\n";

if (in_array('--init-dev', $argvList, true)) {
    echo "Initializing development test passwords...\n";

    // Standard dev credentials matching frontend mock environment
    $devAccounts = [
        'sophea.admin' => 'admin',
        'kalyan.parent' => 'parent',
        'dara.student' => 'student',
        'michael.teacher' => 'teacher',
        'visal.general' => 'user',
    ];

    $updated = 0;
    foreach ($devAccounts as $username => $plainPassword) {
        $hash = password_hash($plainPassword, PASSWORD_DEFAULT);
        $stmt = $pdo->prepare("UPDATE users SET password_hash = :hash, updated_at = NOW() WHERE username = :u");
        $stmt->execute([':hash' => $hash, ':u' => $username]);
        if ($stmt->rowCount() > 0) {
            echo "[OK] Initialized password for '{$username}'\n";
            $updated++;
        } else {
            echo "[SKIP] Account '{$username}' not found or already up to date\n";
        }
    }

    echo "\nCompleted! {$updated} accounts initialized with secure development password hashes.\n";
    exit(0);
}

if (in_array('--set', $argvList, true)) {
    $keyIndex = array_search('--set', $argvList, true);
    $username = $argvList[$keyIndex + 1] ?? null;
    $newPassword = $argvList[$keyIndex + 2] ?? null;

    if (!$username || !$newPassword) {
        echo "Error: Missing arguments.\nUsage: php seed_passwords.php --set <username> <new-password>\n";
        exit(1);
    }

    $hash = password_hash($newPassword, PASSWORD_DEFAULT);
    $stmt = $pdo->prepare("UPDATE users SET password_hash = :hash, updated_at = NOW() WHERE username = :u OR email = :u");
    $stmt->execute([':hash' => $hash, ':u' => $username]);

    if ($stmt->rowCount() > 0) {
        echo "[OK] Successfully updated password for '{$username}'.\n";
    } else {
        echo "[ERROR] Account '{$username}' not found in database.\n";
    }
    exit(0);
}

// Default: Show account status
echo "Account Security Status:\n";
echo sprintf("%-18s %-25s %-12s %-15s\n", "User ID", "Email", "Role", "Password Hash");
echo str_repeat("-", 75) . "\n";

$stmt = $pdo->query("SELECT id, username, email, role, password_hash FROM users ORDER BY role ASC");
$users = $stmt->fetchAll(PDO::FETCH_ASSOC);

foreach ($users as $u) {
    $hasHash = !empty($u['password_hash']) ? 'CONFIGURED (' . substr($u['password_hash'], 0, 7) . '...)' : 'MISSING (NULL)';
    echo sprintf("%-18s %-25s %-12s %-15s\n", $u['username'], $u['email'], $u['role'], $hasHash);
}

echo "\nTo initialize test accounts for local development, run:\n";
echo "  php backend/database/seed_passwords.php --init-dev\n";
echo "To set a specific user password, run:\n";
echo "  php backend/database/seed_passwords.php --set <username> <new-password>\n";

