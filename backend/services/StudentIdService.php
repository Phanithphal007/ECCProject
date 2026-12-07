<?php
/**
 * ECC EduManage — Student ID Service
 *
 * Enforces the official YYYYNNNN Student ID format (exactly 8 digits for all new registrations):
 * - YYYY: 4-digit registration year in Asia/Phnom_Penh (e.g. 2026).
 * - NNNN: 4-digit zero-padded annual sequence (e.g. 20260747, 20260748, 20260749).
 * - Preferred starting sequence for 2026 is 0747 (yielding 20260747).
 * - Subsequent years (e.g. 2027) start at 0001 (yielding 20270001).
 * - Safe explicit policy: sequence > 9,999 expands to 5+ digits without wrapping or truncation.
 * - Thread-safe atomic generation via `student_id_counters` with row-level locking.
 * - Preserves historical 7-digit and legacy 6-digit IDs without rewriting existing student records.
 * - Self-healing schema protection if `student_id_counters` table is missing.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/app.php';
require_once dirname(__DIR__) . '/config/database.php';

class StudentIdService
{
    /**
     * Documented annual numbering policy:
     * - Year 2026: Preferred starting Student ID is 20260747 (sequence 747 with 4-digit zero-padding).
     * - Subsequent years (e.g. 2027, 2028): Starts from sequence 1 (e.g. 20270001).
     * - Counter baseline is (starting_sequence - 1) so that the first assigned ID equals the starting sequence.
     * - Sequence never rolls back or re-assigns an existing ID.
     */
    public const STARTING_SEQUENCES = [
        2026 => 747,
    ];
    public const DEFAULT_ANNUAL_STARTING_SEQUENCE = 1;

    /**
     * Returns the baseline starting sequence number for a given year.
     */
    public static function getStartingSequenceForYear(int $year): int
    {
        return self::STARTING_SEQUENCES[$year] ?? self::DEFAULT_ANNUAL_STARTING_SEQUENCE;
    }

    /**
     * Minimum baseline sequence counter before the first ID of the year is allocated.
     * For 2026: 747 - 1 = 746 (first allocation: 746 + 1 = 747).
     * For 2027: 1 - 1 = 0 (first allocation: 0 + 1 = 1).
     */
    public static function getMinimumBaseSequenceForYear(int $year): int
    {
        return max(0, self::getStartingSequenceForYear($year) - 1);
    }

    /**
     * Get current registration year strictly in Cambodia timezone (Asia/Phnom_Penh).
     */
    public static function getCurrentYear(): int
    {
        $tz = new DateTimeZone(defined('APP_TIMEZONE') ? APP_TIMEZONE : 'Asia/Phnom_Penh');
        $now = new DateTime('now', $tz);
        return (int)$now->format('Y');
    }

    /**
     * Ensures `student_id_counters` table exists and `students.student_id` is VARCHAR(20).
     * Self-heals if manual migration has not yet been applied.
     */
    public static function ensureSchemaReady(PDO $db): void
    {
        if ($db->inTransaction()) {
            return;
        }

        self::ensureTableExists($db);

        try {
            // Check student_id column length in students table
            $colLen = $db->query("
                SELECT CHARACTER_MAXIMUM_LENGTH 
                FROM information_schema.COLUMNS 
                WHERE TABLE_SCHEMA = DATABASE() 
                  AND TABLE_NAME = 'students' 
                  AND COLUMN_NAME = 'student_id'
            ")->fetchColumn();

            if ($colLen !== false && (int)$colLen < 20) {
                // Widen column to VARCHAR(20) to store 8-digit IDs cleanly without truncation
                $db->exec("
                    ALTER TABLE `students` 
                    MODIFY COLUMN `student_id` VARCHAR(20) NULL COMMENT 'Official Student ID (8-digit standard YYYYNNNN e.g. 20260747, or preserved legacy/historical)'
                ");

                // Repair any student record whose ID was truncated to 6 digits (e.g. '202607') while internal id is 'STU-20260747'
                $db->exec("
                    UPDATE `students` 
                    SET `student_id` = SUBSTRING(`id`, 5) 
                    WHERE `student_id` REGEXP '^2026[0-9]{2}$' 
                      AND `id` REGEXP '^STU-2026[0-9]{4}$'
                ");
            }
        } catch (Throwable $e) {
            error_log("[StudentIdService] Schema preparation notice: " . $e->getMessage());
        }
    }

    /**
     * Ensures `student_id_counters` table exists.
     * Self-heals if manual migration has not yet been applied.
     */
    public static function ensureTableExists(PDO $db): bool
    {
        // In MySQL/MariaDB, DDL statements trigger an implicit commit!
        // Never execute DDL if an outer transaction is already active.
        if ($db->inTransaction()) {
            return false;
        }

        try {
            $db->exec("
                CREATE TABLE IF NOT EXISTS `student_id_counters` (
                    `year` INT UNSIGNED NOT NULL PRIMARY KEY COMMENT 'Registration year e.g. 2026',
                    `last_seq` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Last allocated annual sequence number',
                    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            ");
            return true;
        } catch (Throwable $e) {
            error_log("[StudentIdService] Notice: could not auto-create student_id_counters table: " . $e->getMessage());
            return false;
        }
    }

    /**
     * Formats an annual sequence number into the official Student ID format.
     * Format: YYYYNNNN (e.g. 20260747, 20260748). Exactly 8 digits.
     * If sequence exceeds 9,999 in a single year, safely expands the sequence digits (e.g. 202610000)
     * rather than wrapping or truncating.
     */
    public static function formatStudentId(int $year, int $seq): string
    {
        if ($seq <= 0) {
            $seq = 1;
        }
        $seqStr = ($seq <= 9999) ? sprintf('%04d', $seq) : (string)$seq;
        return (string)$year . $seqStr;
    }

    /**
     * Parse an existing Student ID to determine if it belongs to the YYYYNNNN format.
     * Preserves historical 7-digit and legacy 6-digit formats.
     */
    public static function parseStudentId(string $id): ?array
    {
        $id = trim($id);
        // Official 8+-digit format (YYYYNNNN)
        if (preg_match('/^(\d{4})(\d{4,})$/', $id, $matches)) {
            return [
                'year' => (int)$matches[1],
                'sequence' => (int)$matches[2],
                'isLegacy' => false,
                'format' => 'eight_digit',
            ];
        }

        // Historical 7-digit format (e.g. 2026747) preserved as-is
        if (preg_match('/^(\d{4})(\d{3})$/', $id, $matches)) {
            return [
                'year' => (int)$matches[1],
                'sequence' => (int)$matches[2],
                'isLegacy' => false,
                'format' => 'historical_seven_digit',
            ];
        }

        // Historical 6-digit legacy format (e.g. 201021) preserved as-is
        if (preg_match('/^\d{6}$/', $id)) {
            return [
                'year' => null,
                'sequence' => (int)$id,
                'isLegacy' => true,
                'format' => 'legacy_six_digit',
            ];
        }

        return null;
    }

    /**
     * Read-only preview: Peeks at the next proposed Student ID without incrementing the counter.
     * Used by the registration form to display the proposed ID in a read-only field.
     */
    public static function peekNextStudentId(?PDO $db = null, ?int $year = null): string
    {
        if ($db === null) {
            $db = Database::getConnection();
        }
        if ($year === null) {
            $year = self::getCurrentYear();
        }

        self::ensureSchemaReady($db);

        $minBaseSeq = self::getMinimumBaseSequenceForYear($year);
        $highestExisting = self::getHighestExistingSequence($db, $year);
        $effectiveMin = max($minBaseSeq, $highestExisting);

        $lastSeq = $effectiveMin;
        try {
            // 1. Fetch current sequence from student_id_counters
            $stmt = $db->prepare("SELECT `last_seq` FROM `student_id_counters` WHERE `year` = ?");
            $stmt->execute([$year]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($row !== false && isset($row['last_seq'])) {
                $lastSeq = max((int)$row['last_seq'], $effectiveMin);
            } else {
                $lastSeq = $effectiveMin;
            }
        } catch (Throwable $e) {
            // Table might not exist yet; try auto-creating
            self::ensureTableExists($db);
            try {
                $stmt = $db->prepare("SELECT `last_seq` FROM `student_id_counters` WHERE `year` = ?");
                $stmt->execute([$year]);
                $row = $stmt->fetch(PDO::FETCH_ASSOC);
                $lastSeq = ($row !== false && isset($row['last_seq'])) ? max((int)$row['last_seq'], $effectiveMin) : $effectiveMin;
            } catch (Throwable) {
                // Graceful fallback to inspecting existing students table directly
                $lastSeq = $effectiveMin;
            }
        }

        $nextSeq = $lastSeq + 1;
        $candidate = self::formatStudentId($year, $nextSeq);

        // Ensure proposed ID doesn't collide with an existing student (exact ID or suffixed internal ID)
        while (true) {
            $chk = $db->prepare("SELECT 1 FROM `students` WHERE `student_id` = ? OR `id` = ? OR `id` LIKE CONCAT('STU-', ?, '-%') LIMIT 1");
            $chk->execute([$candidate, 'STU-' . $candidate, $candidate]);
            if (!$chk->fetchColumn()) {
                break;
            }
            $nextSeq++;
            $candidate = self::formatStudentId($year, $nextSeq);
        }

        return $candidate;
    }

    /**
     * Atomic, concurrency-safe allocation of the next Student ID.
     * Uses row-level lock (`SELECT ... FOR UPDATE`) on `student_id_counters`.
     * Must be called within an active InnoDB transaction.
     *
     * @param PDO $db Active PDO connection inside an active transaction.
     * @param int|null $year Target registration year (defaults to Cambodia current year).
     * @param int|null $minSequenceOverride If a previous attempt collided, ensure sequence is strictly >= this.
     * @return array Contains 'student_id' (string YYYYNNNN) and 'sequence' (int).
     */
    public static function allocateNextStudentId(PDO $db, ?int $year = null, ?int $minSequenceOverride = null): array
    {
        if ($year === null) {
            $year = self::getCurrentYear();
        }

        $minBaseSeq = self::getMinimumBaseSequenceForYear($year);
        $highestExisting = self::getHighestExistingSequence($db, $year);
        $overrideFloor = ($minSequenceOverride !== null && $minSequenceOverride > 0) ? ($minSequenceOverride - 1) : 0;
        $effectiveMin = max($minBaseSeq, $highestExisting, $overrideFloor);

        $hasOuterTransaction = $db->inTransaction();
        if (!$hasOuterTransaction) {
            self::ensureSchemaReady($db);
            $db->beginTransaction();
        }

        try {
            // 1. Lock the year's counter row with exclusive lock
            try {
                $stmt = $db->prepare("SELECT `last_seq` FROM `student_id_counters` WHERE `year` = ? FOR UPDATE");
                $stmt->execute([$year]);
                $row = $stmt->fetch(PDO::FETCH_ASSOC);
            } catch (Throwable $tblErr) {
                if (!$hasOuterTransaction) {
                    self::ensureSchemaReady($db);
                }
                $stmt = $db->prepare("SELECT `last_seq` FROM `student_id_counters` WHERE `year` = ? FOR UPDATE");
                $stmt->execute([$year]);
                $row = $stmt->fetch(PDO::FETCH_ASSOC);
            }

            if ($row === false) {
                // Year counter not yet created; initialize with effectiveMin
                $initStmt = $db->prepare("
                    INSERT INTO `student_id_counters` (`year`, `last_seq`)
                    VALUES (?, ?)
                    ON DUPLICATE KEY UPDATE `last_seq` = GREATEST(`last_seq`, VALUES(`last_seq`))
                ");
                $initStmt->execute([$year, $effectiveMin]);

                // Re-lock row
                $stmt->execute([$year]);
                $row = $stmt->fetch(PDO::FETCH_ASSOC);
                $lastSeq = $row ? max((int)$row['last_seq'], $effectiveMin) : $effectiveMin;
            } else {
                // Ensure counter never falls below effective minimum or override floor
                $lastSeq = max((int)$row['last_seq'], $effectiveMin);
            }

            $nextSeq = $lastSeq + 1;
            $confirmedId = self::formatStudentId($year, $nextSeq);

            // Double check collision avoidance against students table with locking read
            // Guards against exact official ID, exact internal ID, and suffixed internal IDs
            while (true) {
                $chk = $db->prepare("SELECT 1 FROM `students` WHERE `student_id` = ? OR `id` = ? OR `id` LIKE CONCAT('STU-', ?, '-%') LIMIT 1 FOR UPDATE");
                $chk->execute([$confirmedId, 'STU-' . $confirmedId, $confirmedId]);
                if (!$chk->fetchColumn()) {
                    break;
                }
                $nextSeq++;
                $confirmedId = self::formatStudentId($year, $nextSeq);
            }

            // 2. Commit the updated sequence to the counter table
            $upd = $db->prepare("UPDATE `student_id_counters` SET `last_seq` = ? WHERE `year` = ?");
            $upd->execute([$nextSeq, $year]);

            if (!$hasOuterTransaction) {
                $db->commit();
            }

            return [
                'student_id' => $confirmedId,
                'sequence' => $nextSeq
            ];
        } catch (Throwable $e) {
            if (!$hasOuterTransaction && $db->inTransaction()) {
                $db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * Backward-compatible wrapper for allocateNextStudentId returning just the ID string.
     */
    public static function generateAndConfirmStudentId(PDO $db, ?int $year = null): string
    {
        $res = self::allocateNextStudentId($db, $year);
        return $res['student_id'];
    }

    /**
     * Inspects existing student records for the highest sequence number in a given year.
     * Evaluates both official `student_id` and internal `id` (e.g. STU-20260748 or STU-20260748-12).
     */
    public static function getHighestExistingSequence(PDO $db, int $year): int
    {
        $prefix = (string)$year;
        $max = 0;

        // 1. Direct high-performance index-assisted SQL query
        try {
            $stmt = $db->prepare("
                SELECT 
                    GREATEST(
                        COALESCE(MAX(
                            CASE 
                                WHEN `student_id` REGEXP CONCAT('^', ?, '[0-9]{3,}$') 
                                    THEN CAST(SUBSTRING(TRIM(`student_id`), 5) AS UNSIGNED)
                                ELSE 0
                            END
                        ), 0),
                        COALESCE(MAX(
                            CASE 
                                WHEN `id` REGEXP CONCAT('^STU-', ?, '[0-9]{3,}') 
                                    THEN CAST(SUBSTRING(SUBSTRING_INDEX(SUBSTRING_INDEX(`id`, '-', 2), 'STU-', -1), 5) AS UNSIGNED)
                                ELSE 0
                            END
                        ), 0)
                    ) AS max_seq
                FROM `students`
                WHERE `student_id` LIKE CONCAT(?, '%') OR `id` LIKE CONCAT('STU-', ?, '%')
            ");
            $stmt->execute([$prefix, $prefix, $prefix, $prefix]);
            $val = $stmt->fetchColumn();
            if ($val !== false && is_numeric($val)) {
                $max = (int)$val;
            }
        } catch (Throwable) {
            // Graceful fallback to row scan below if database regex syntax differs
        }

        // 2. Secondary defensive scan ensuring full compatibility across all MariaDB/MySQL versions
        try {
            $stmt = $db->prepare("
                SELECT `id`, `student_id` FROM `students`
                WHERE `student_id` LIKE CONCAT(?, '%') OR `id` LIKE CONCAT('STU-', ?, '%')
            ");
            $stmt->execute([$prefix, $prefix]);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

            foreach ($rows as $r) {
                $sid = trim((string)($r['student_id'] ?? ''));
                if ($sid !== '' && preg_match('/^' . $year . '(\d{3,})$/', $sid, $m)) {
                    $seqVal = (int)$m[1];
                    if ($seqVal > $max) {
                        $max = $seqVal;
                    }
                }
                $internalId = trim((string)($r['id'] ?? ''));
                if ($internalId !== '' && preg_match('/^STU-' . $year . '(\d{3,})(?:-\d+)?$/', $internalId, $m)) {
                    $seqVal = (int)$m[1];
                    if ($seqVal > $max) {
                        $max = $seqVal;
                    }
                }
            }
        } catch (Throwable $e) {
            error_log("[StudentIdService] Notice checking highest sequence: " . $e->getMessage());
        }

        return $max;
    }
}
