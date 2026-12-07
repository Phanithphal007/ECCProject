<?php
/**
 * EduManage ECC — English Subjects API Endpoint
 * Handles GET, POST, PUT, DELETE for English learning subjects.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/cors.php';

class SubjectController {
    private ?PDO $db;

    public function __construct() {
        require_once dirname(__DIR__) . '/config/database.php';
        try {
            $this->db = Database::getConnection();
        } catch (Throwable $e) {
            $this->db = null; // graceful fallback
        }
    }

    public function handleRequest(): void {
        $method = $_SERVER['REQUEST_METHOD'];
        if ($method !== 'GET') {
            require_once dirname(__DIR__) . '/middleware/RoleMiddleware.php';
            RoleMiddleware::requireAdmin();
        }
        $id = $_GET['id'] ?? null;
        $action = $_GET['action'] ?? null;

        try {
            switch ($method) {
                case 'GET':
                    if ($action === 'next-code') {
                        $this->getNextCode();
                    } else {
                        $this->getSubjects($id);
                    }
                    break;
                case 'POST':
                    $this->createSubject();
                    break;
                case 'PUT':
                    $this->updateSubject($id);
                    break;
                case 'DELETE':
                    $this->deleteSubject($id);
                    break;
                default:
                    http_response_code(405);
                    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
            }
        } catch (Throwable $e) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
    }

    private function getNextCode(): void {
        if (!$this->db) {
            echo json_encode(['success' => true, 'code' => 'ENG-001']);
            return;
        }

        $stmt = $this->db->query("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM `subject_sequences`");
        $row = $stmt->fetch();
        $nextId = (int)($row['next_id'] ?? 1);

        while (true) {
            $candidateCode = sprintf('ENG-%03d', $nextId);
            $chk = $this->db->prepare("SELECT COUNT(*) AS cnt FROM `subjects` WHERE `code` = ?");
            $chk->execute([$candidateCode]);
            $exists = (int)$chk->fetch()['cnt'];
            if ($exists === 0) {
                break;
            }
            $nextId++;
        }

        echo json_encode([
            'success' => true,
            'code' => $candidateCode,
            'next_sequence' => $nextId
        ]);
    }

    private static function normalizeSubjectStatus(?string $status): ?string {
        if ($status === null || $status === '') return null;
        if ($status === 'Archived') return 'Inactive';
        return in_array($status, ['Active', 'Inactive'], true) ? $status : 'Active';
    }

    private static function formatSubjectRow(array $s): array {
        $decodedSkills = is_string($s['skills'] ?? null) ? json_decode($s['skills'], true) : ($s['skills'] ?? []);
        $s['skills'] = is_array($decodedSkills) ? $decodedSkills : [];
        $s['khmerName'] = $s['khmer_name'] ?? null;
        $s['nameKhmer'] = $s['khmer_name'] ?? null;
        return $s;
    }

    private function getSubjects(?string $id): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode([
                'success' => false,
                'error' => 'Database service temporarily unavailable.'
            ]);
            return;
        }

        if ($id) {
            $stmt = $this->db->prepare("SELECT * FROM `subjects` WHERE `id` = ?");
            $stmt->execute([$id]);
            $subject = $stmt->fetch();
            if ($subject) {
                echo json_encode(['success' => true, 'data' => self::formatSubjectRow($subject)]);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'error' => 'Subject not found']);
            }
            return;
        }

        $stmt = $this->db->query("SELECT * FROM `subjects` ORDER BY `name` ASC");
        $subjects = array_map([self::class, 'formatSubjectRow'], $stmt->fetchAll());

        echo json_encode(['success' => true, 'data' => $subjects]);
    }

    private function createSubject(): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database service temporarily unavailable.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true);
        if (!$input || empty($input['name'])) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Subject name is required']);
            return;
        }

        $code = null;
        $id = null;
        $skillsJson = json_encode($input['skills'] ?? []);
        $khmerName = $input['khmer_name'] ?? $input['khmerName'] ?? $input['nameKhmer'] ?? null;
        $status = self::normalizeSubjectStatus($input['status'] ?? 'Active') ?? 'Active';

        $this->db->beginTransaction();
        try {
            $maxAttempts = 20;
            $seqId = null;

            for ($i = 0; $i < $maxAttempts; $i++) {
                $seqStmt = $this->db->prepare("INSERT INTO `subject_sequences` (`created_at`) VALUES (CURRENT_TIMESTAMP)");
                $seqStmt->execute();
                $seqId = (int)$this->db->lastInsertId();
                $candidateCode = sprintf('ENG-%03d', $seqId);

                $checkStmt = $this->db->prepare("SELECT COUNT(*) AS cnt FROM `subjects` WHERE `code` = ?");
                $checkStmt->execute([$candidateCode]);
                if ((int)$checkStmt->fetch()['cnt'] === 0) {
                    $code = $candidateCode;
                    $updSeq = $this->db->prepare("UPDATE `subject_sequences` SET `code` = ? WHERE `id` = ?");
                    $updSeq->execute([$code, $seqId]);
                    break;
                }
            }

            if (!$code) {
                throw new RuntimeException("Failed to generate unique subject code after multiple attempts");
            }

            $id = !empty($input['id']) ? $input['id'] : 'SUB-' . sprintf('%03d', $seqId);
            $chkId = $this->db->prepare("SELECT COUNT(*) AS cnt FROM `subjects` WHERE `id` = ?");
            $chkId->execute([$id]);
            if ((int)$chkId->fetch()['cnt'] > 0) {
                $id = 'SUB-' . sprintf('%03d', $seqId) . '-' . strtoupper(substr(uniqid(), -3));
            }

            $stmt = $this->db->prepare("
                INSERT INTO `subjects` (`id`, `code`, `name`, `khmer_name`, `category`, `description`, `skills`, `grades`, `status`)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([
                $id,
                $code,
                $input['name'],
                $khmerName,
                $input['category'] ?? 'Core Skills',
                $input['description'] ?? '',
                $skillsJson,
                $input['grades'] ?? 'Grade 1 - 12',
                $status
            ]);

            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }

        http_response_code(201);
        echo json_encode([
            'success' => true,
            'data' => array_merge($input, [
                'id' => $id,
                'code' => $code,
                'khmer_name' => $khmerName,
                'khmerName' => $khmerName,
                'nameKhmer' => $khmerName,
                'status' => $status
            ]),
            'message' => 'Subject created successfully'
        ]);
    }

    private function updateSubject(?string $id): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database service temporarily unavailable.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?? [];
        $subjectId = $id ?? ($input['id'] ?? null);

        if (!$subjectId) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Subject ID is required for update']);
            return;
        }

        $skillsJson = isset($input['skills']) ? json_encode($input['skills']) : null;
        $khmerName = $input['khmer_name'] ?? $input['khmerName'] ?? $input['nameKhmer'] ?? null;
        $status = isset($input['status']) ? self::normalizeSubjectStatus((string)$input['status']) : null;

        // Note: `code` is strictly preserved and not modified on update
        $stmt = $this->db->prepare("
            UPDATE `subjects`
            SET `name` = COALESCE(?, `name`),
                `khmer_name` = COALESCE(?, `khmer_name`),
                `category` = COALESCE(?, `category`),
                `description` = COALESCE(?, `description`),
                `skills` = COALESCE(?, `skills`),
                `grades` = COALESCE(?, `grades`),
                `status` = COALESCE(?, `status`)
            WHERE `id` = ?
        ");
        $stmt->execute([
            $input['name'] ?? null,
            $khmerName,
            $input['category'] ?? null,
            $input['description'] ?? null,
            $skillsJson,
            $input['grades'] ?? null,
            $status,
            $subjectId
        ]);

        $fetch = $this->db->prepare("SELECT * FROM `subjects` WHERE `id` = ?");
        $fetch->execute([$subjectId]);
        $row = $fetch->fetch();

        echo json_encode([
            'success' => true,
            'data' => $row ? self::formatSubjectRow($row) : ['id' => $subjectId, 'status' => $status],
            'message' => 'Subject updated successfully'
        ]);
    }

    private function deleteSubject(?string $id): void {
        if (!$id) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Subject ID is required']);
            return;
        }

        if ($this->db) {
            // Check if any active classes reference this subject
            $stmtCheck = $this->db->prepare("SELECT COUNT(*) AS count FROM `classes` WHERE `subject_id` = ? AND `status` != 'Archived'");
            $stmtCheck->execute([$id]);
            $res = $stmtCheck->fetch();
            if ($res && (int)$res['count'] > 0) {
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'error' => 'Cannot delete subject: it is currently assigned to ' . $res['count'] . ' active class(es). Please reassign or archive affected classes first.'
                ]);
                return;
            }

            $stmt = $this->db->prepare("DELETE FROM `subjects` WHERE `id` = ?");
            $stmt->execute([$id]);
        }

        echo json_encode(['success' => true, 'message' => 'Subject deleted successfully']);
    }
}

$controller = new SubjectController();
$controller->handleRequest();

