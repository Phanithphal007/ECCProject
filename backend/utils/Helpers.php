<?php
/**
 * ECC EduManage — Central Shared Helper Utilities
 * Covers unique code generators, schedule string sanitizers, and Khmer utilities.
 */

declare(strict_types=1);

class Helpers {
    /**
     * Generate an official unique 6-digit numeric Student ID string (e.g. "201030").
     */
    public static function generateStudentId(PDO $db): string {
        $stmt = $db->query("
            SELECT student_id 
            FROM students 
            WHERE student_id IS NOT NULL AND student_id REGEXP '^[0-9]{6}$'
            ORDER BY student_id DESC
        ");
        $existing = $stmt->fetchAll(PDO::FETCH_COLUMN);
        $existingSet = array_flip($existing);

        // Standard ECC student number starts around 201020
        $candidateNumber = 201020;
        if (!empty($existing)) {
            $numericVals = array_filter(array_map('intval', $existing));
            if (!empty($numericVals)) {
                $maxVal = max($numericVals);
                $candidateNumber = max(201020, $maxVal + 1);
            }
        }

        while ($candidateNumber <= 999999) {
            $candidateStr = sprintf('%06d', $candidateNumber);
            if (!isset($existingSet[$candidateStr])) {
                return $candidateStr;
            }
            $candidateNumber++;
        }

        // Random fallback
        do {
            $randomStr = sprintf('%06d', mt_rand(100000, 999999));
        } while (isset($existingSet[$randomStr]));

        return $randomStr;
    }

    /**
     * Atomically generate next sequential Subject Code (e.g. "ENG-010" or "ENG-SUB-010").
     */
    public static function generateSubjectCode(PDO $db, string $prefix = 'ENG-'): string {
        $stmt = $db->query("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM `subject_sequences`");
        $row = $stmt->fetch();
        $nextId = (int)($row['next_id'] ?? 1);

        while (true) {
            $candidateCode = sprintf('%s%03d', $prefix, $nextId);
            $chk = $db->prepare("SELECT COUNT(*) AS cnt FROM `subjects` WHERE `code` = ?");
            $chk->execute([$candidateCode]);
            if ((int)$chk->fetchColumn() === 0) {
                // Record in sequence table
                $ins = $db->prepare("INSERT INTO `subject_sequences` (`code`) VALUES (?)");
                $ins->execute([$candidateCode]);
                return $candidateCode;
            }
            $nextId++;
        }
    }

    /**
     * Atomically generate next sequential Class Code (e.g. "CLS-010").
     */
    public static function generateClassCode(PDO $db, string $prefix = 'CLS-'): string {
        $stmt = $db->query("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM `class_sequences`");
        $row = $stmt->fetch();
        $nextId = (int)($row['next_id'] ?? 1);

        while (true) {
            $candidateCode = sprintf('%s%03d', $prefix, $nextId);
            $chk = $db->prepare("SELECT COUNT(*) AS cnt FROM `classes` WHERE `code` = ?");
            $chk->execute([$candidateCode]);
            if ((int)$chk->fetchColumn() === 0) {
                // Record in sequence table
                $ins = $db->prepare("INSERT INTO `class_sequences` (`code`) VALUES (?)");
                $ins->execute([$candidateCode]);
                return $candidateCode;
            }
            $nextId++;
        }
    }

    /**
     * Generate unique payment receipt number (e.g. "REC-2026-1049").
     */
    public static function generateReceiptNo(PDO $db): string {
        $year = date('Y');
        do {
            $randDigits = str_pad((string)mt_rand(1000, 9999), 4, '0', STR_PAD_LEFT);
            $receiptNo = "REC-{$year}-{$randDigits}";
            $stmt = $db->prepare("SELECT COUNT(*) FROM `student_payments` WHERE `receipt_no` = ?");
            $stmt->execute([$receiptNo]);
        } while ((int)$stmt->fetchColumn() > 0);

        return $receiptNo;
    }

    /**
     * Generate unique invoice number (e.g. "INV-2026-015").
     */
    public static function generateInvoiceNo(PDO $db): string {
        $year = date('Y');
        $stmt = $db->query("SELECT COUNT(*) AS cnt FROM `invoices`");
        $cnt = (int)$stmt->fetchColumn() + 1;
        do {
            $invNo = sprintf("INV-%s-%03d", $year, $cnt);
            $chk = $db->prepare("SELECT COUNT(*) FROM `invoices` WHERE `invoice_no` = ?");
            $chk->execute([$invNo]);
            $exists = (int)$chk->fetchColumn() > 0;
            if ($exists) {
                $cnt++;
            }
        } while ($exists);

        return $invNo;
    }

    /**
     * Clean and normalize schedule strings, preventing character corruption.
     */
    public static function sanitizeSchedule(?string $str): string {
        if ($str === null || $str === '') {
            return '';
        }
        $str = str_replace(
            ['├óÔé¼ÔÇ£', 'â€¢', 'â€“', 'â€”', '—', "\xE2\x80\xA2", "\xE2\x80\x93", "\xC2\x96"],
            ['–', '•', '–', '–', '–', '•', '–', '–'],
            $str
        );
        return trim((string)preg_replace('/\s+/', ' ', $str));
    }

    /**
     * Convert Latin digits to Khmer digits (0-9 -> ០-៩).
     */
    public static function toKhmerDigits(string|int|float $val): string {
        $khmerDigits = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];
        $latinDigits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
        return str_replace($latinDigits, $khmerDigits, (string)$val);
    }
}

