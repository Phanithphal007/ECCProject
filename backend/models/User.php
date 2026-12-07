<?php
/**
 * ECC EduManage — User Model
 * Object-oriented Model for Authentication, Roles & Account Management
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/Helpers.php';

class User
{
    private PDO $db;

    public function __construct(?PDO $pdo = null)
    {
        $this->db = $pdo ?? Database::getConnection();
    }

    /**
     * Find a user by primary ID
     */
    public function findById(string $id): ?array
    {
        $stmt = $this->db->prepare("SELECT * FROM users WHERE id = :id LIMIT 1");
        $stmt->execute([':id' => $id]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        return $user ? $this->formatUser($user) : null;
    }

    /**
     * Find a raw user record including password_hash for authentication
     */
    public function findRawById(string $id): ?array
    {
        $stmt = $this->db->prepare("SELECT * FROM users WHERE id = :id LIMIT 1");
        $stmt->execute([':id' => $id]);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    /**
     * Find a user by any supported identifier:
     * - Email (e.g. sophea.heng@edumanage.kh or frontend mock alias admin@ecc.edu.kh)
     * - Username (e.g. sophea.admin)
     * - Phone (e.g. +855 12 888 123 or stripped 012888123)
     * - Student ID (6-digit numeric or legacy STU-1020)
     */
    public function findByIdentifier(string $identifier): ?array
    {
        $cleanId = trim($identifier);
        $cleanPhone = preg_replace('/[\s\-\+]/', '', $cleanId);

        // Frontend mock alias mapping for convenience
        $aliases = [
            'admin@ecc.edu.kh' => 'sophea.heng@edumanage.kh',
            'parent@gmail.com' => 'kalyan.meas@gmail.com',
            'student@ecc.edu.kh' => 'dara.sok@student.edumanage.kh',
            'user@gmail.com' => 'visal.chan@gmail.com',
        ];
        $searchEmail = $aliases[strtolower($cleanId)] ?? $cleanId;

        $sql = "
            SELECT u.*, 
                   s.student_id AS student_six_digit,
                   s.grade AS student_grade,
                   s.tuition_status AS student_tuition_status
            FROM users u
            LEFT JOIN students s ON (u.student_id = s.id OR u.student_id = s.student_id)
            WHERE LOWER(u.email) = LOWER(:email)
               OR LOWER(u.username) = LOWER(:username)
               OR REPLACE(REPLACE(REPLACE(u.phone, ' ', ''), '-', ''), '+', '') = :phone
               OR u.student_id = :student_id
               OR s.student_id = :six_digit_id
            LIMIT 1
        ";

        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            ':email' => $searchEmail,
            ':username' => $cleanId,
            ':phone' => $cleanPhone ?: '---',
            ':student_id' => $cleanId,
            ':six_digit_id' => $cleanId,
        ]);

        return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    /**
     * Find demo account for the given role
     */
    public function getDemoAccountByRole(string $role): ?array
    {
        $demoRoleMap = [
            'admin' => 'USR-ADMIN-01',
            'teacher' => 'USR-TEACHER-01',
            'parent' => 'USR-PARENT-01',
            'student' => 'USR-STUDENT-01',
            'user' => 'USR-GENERAL-01',
        ];

        if (isset($demoRoleMap[$role])) {
            $stmt = $this->db->prepare("SELECT * FROM users WHERE id = :id AND status = 'Active' LIMIT 1");
            $stmt->execute([':id' => $demoRoleMap[$role]]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($row) {
                return $row;
            }
        }

        $stmt = $this->db->prepare("SELECT * FROM users WHERE role = :role AND status = 'Active' ORDER BY id ASC LIMIT 1");
        $stmt->execute([':role' => $role]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row && $role === 'user') {
            // Check if demo general user exists, otherwise create on demand
            return $this->ensureDemoGeneralUser();
        }

        return $row ?: null;
    }

    /**
     * Ensure a demo visitor/general user exists
     */
    private function ensureDemoGeneralUser(): ?array
    {
        $id = 'USR-GENERAL-01';
        $email = 'visal.chan@gmail.com';
        $stmt = $this->db->prepare("SELECT * FROM users WHERE id = :id OR email = :email LIMIT 1");
        $stmt->execute([':id' => $id, ':email' => $email]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($existing) return $existing;

        $sql = "
            INSERT INTO users (id, username, name, khmer_name, email, phone, role, status, avatar, password_hash, created_at, updated_at)
            VALUES (:id, 'visal.general', 'Visal Chan', 'ចាន់ វិសាល', :email, '+855 11 223 344', 'user', 'Active', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80', :pwd, NOW(), NOW())
        ";
        $insert = $this->db->prepare($sql);
        $insert->execute([
            ':id' => $id,
            ':email' => $email,
            ':pwd' => password_hash('123456', PASSWORD_DEFAULT),
        ]);

        return $this->findRawById($id);
    }

    /**
     * Create a new user (public registration: parent or user only)
     */
    public function create(array $data): array
    {
        $id = 'USR-' . strtoupper(bin2hex(random_bytes(4)));
        $username = strtolower(preg_replace('/[^a-zA-Z0-9]/', '', $data['name'])) . rand(100, 999);
        $role = in_array($data['role'] ?? '', ['parent', 'user'], true) ? $data['role'] : 'user';
        $passwordHash = password_hash($data['password'], PASSWORD_DEFAULT);
        $avatar = 'https://ui-avatars.com/api/?name=' . urlencode($data['name']) . '&background=4f46e5&color=fff';

        $sql = "
            INSERT INTO users (id, username, name, khmer_name, email, phone, role, status, avatar, password_hash, created_at, updated_at)
            VALUES (:id, :username, :name, :khmer_name, :email, :phone, :role, 'Active', :avatar, :password_hash, NOW(), NOW())
        ";

        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            ':id' => $id,
            ':username' => $username,
            ':name' => trim($data['name']),
            ':khmer_name' => !empty($data['khmerName']) ? trim($data['khmerName']) : null,
            ':email' => strtolower(trim($data['email'])),
            ':phone' => trim($data['phone'] ?? ''),
            ':role' => $role,
            ':avatar' => $avatar,
            ':password_hash' => $passwordHash,
        ]);

        return $this->findById($id);
    }

    /**
     * Check if email or phone is already registered
     */
    public function existsByEmailOrPhone(string $email, string $phone): ?string
    {
        $stmt = $this->db->prepare("SELECT email, phone FROM users WHERE LOWER(email) = LOWER(:email) OR (phone IS NOT NULL AND phone != '' AND phone = :phone) LIMIT 1");
        $stmt->execute([':email' => trim($email), ':phone' => trim($phone)]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) return null;

        if (strtolower($row['email']) === strtolower(trim($email))) {
            return 'An account with this email address already exists.';
        }
        return 'An account with this phone number already exists.';
    }

    /**
     * Update user password
     */
    public function updatePassword(string $userId, string $newPasswordHash): bool
    {
        $stmt = $this->db->prepare("UPDATE users SET password_hash = :hash, updated_at = NOW() WHERE id = :id");
        return $stmt->execute([':hash' => $newPasswordHash, ':id' => $userId]);
    }

    /**
     * Store active bearer auth token
     */
    public function storeAuthToken(string $userId, int $lifetimeSeconds = 604800): string
    {
        $token = bin2hex(random_bytes(32));
        $expiresAt = date('Y-m-d H:i:s', time() + $lifetimeSeconds);

        $stmt = $this->db->prepare("INSERT INTO user_tokens (user_id, token, expires_at) VALUES (:uid, :token, :expires)");
        $stmt->execute([
            ':uid' => $userId,
            ':token' => $token,
            ':expires' => $expiresAt,
        ]);

        return $token;
    }

    /**
     * Validate and retrieve user by bearer token
     */
    public function findByAuthToken(string $token): ?array
    {
        $stmt = $this->db->prepare("
            SELECT u.* 
            FROM user_tokens t
            INNER JOIN users u ON t.user_id = u.id
            WHERE t.token = :token AND t.expires_at > NOW() AND u.status = 'Active'
            LIMIT 1
        ");
        $stmt->execute([':token' => $token]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return $row ? $this->formatUser($row) : null;
    }

    /**
     * Revoke a token or all tokens for a user
     */
    public function revokeAuthToken(string $token): bool
    {
        $stmt = $this->db->prepare("DELETE FROM user_tokens WHERE token = :token");
        return $stmt->execute([':token' => $token]);
    }

    /**
     * Format a user record into the exact structure expected by the React frontend
     */
    public function formatUser(array $row): array
    {
        $role = $row['role'] ?? 'user';

        // Derive friendly labels and badges
        $roleLabels = [
            'admin' => 'Academic Director',
            'teacher' => 'Faculty Teacher',
            'parent' => 'Parent / Guardian',
            'student' => 'Student (Child)',
            'user' => 'General User',
        ];

        $titles = [
            'admin' => 'ECC Academic Director & Administrator',
            'teacher' => 'Faculty English Instructor',
            'parent' => 'Registered Guardian',
            'student' => 'ECC English Learner',
            'user' => 'Registered Member',
        ];

        $badges = [
            'admin' => 'Center Admin',
            'teacher' => 'Faculty Instructor',
            'parent' => 'Verified Guardian',
            'student' => 'Active Learner',
            'user' => 'Prospective Visitor',
        ];

        $cleanName = $row['name'] ?? '';
        // If name has Khmer in parentheses e.g. "Kalyan Meas (ម៉ាស កល្យាណ)", extract both
        $khmerName = $row['khmer_name'] ?? '';
        if (empty($khmerName) && preg_match('/\((.*?)\)/u', $cleanName, $matches)) {
            $khmerName = trim($matches[1]);
            $cleanName = trim(preg_replace('/\s*\(.*?\)/u', '', $cleanName));
        }

        $formatted = [
            'id' => $row['id'],
            'username' => $row['username'] ?? '',
            'name' => $cleanName,
            'khmerName' => $khmerName ?: $cleanName,
            'email' => $row['email'],
            'phone' => $row['phone'] ?? '',
            'role' => $role,
            'roleLabel' => $roleLabels[$role] ?? ucfirst($role),
            'title' => $titles[$role] ?? ucfirst($role),
            'avatar' => $row['avatar'] ?: 'https://ui-avatars.com/api/?name=' . urlencode($cleanName) . '&background=4f46e5&color=fff',
            'badge' => $badges[$role] ?? 'Active Member',
        ];

        // If Parent role, query linked children
        if ($role === 'parent') {
            $stmt = $this->db->prepare("
                SELECT ps.student_id, s.name, s.student_id AS six_digit_id
                FROM parent_students ps
                INNER JOIN students s ON (ps.student_id = s.id OR ps.student_id = s.student_id)
                WHERE ps.parent_user_id = :puid
            ");
            $stmt->execute([':puid' => $row['id']]);
            $children = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $formatted['linkedChildrenIds'] = array_column($children, 'student_id');
            $formatted['linkedChildrenNames'] = array_column($children, 'name');
            $formatted['title'] = !empty($children)
                ? 'Guardian of ' . implode(' & ', array_column($children, 'name'))
                : 'Registered Guardian';
        }

        // If Student role, query grade, class, and 6-digit ID
        if ($role === 'student') {
            $studentId = $row['student_id'] ?? '';
            $stmt = $this->db->prepare("
                SELECT s.id, s.student_id, s.grade, s.guardian_name,
                       c.id AS current_class_id, c.name AS current_class_name
                FROM students s
                LEFT JOIN enrollments e ON (e.student_id = s.id AND e.status = 'Active')
                LEFT JOIN classes c ON e.class_id = c.id
                WHERE s.id = :sid OR s.student_id = :sid2
                LIMIT 1
            ");
            $stmt->execute([':sid' => $studentId, ':sid2' => $studentId]);
            $stu = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($stu) {
                $formatted['studentId'] = $stu['student_id'] ?: $stu['id'];
                $formatted['grade'] = $stu['grade'];
                $formatted['currentClassId'] = $stu['current_class_id'];
                $formatted['currentClassName'] = $stu['current_class_name'];
                $formatted['guardianName'] = $stu['guardian_name'];
                $formatted['title'] = ($stu['grade'] ? $stu['grade'] . ' ' : '') . 'Primary English Learner';
            }
        }

        return $formatted;
    }
}

