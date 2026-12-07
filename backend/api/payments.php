<?php
/**
 * EduManage ECC — Fees, Payments & Official Receipts REST API
 * Handles recording student tuition payments, immutable receipt snapshots,
 * sequential receipt numbering, decimal-safe balances, idempotency,
 * audit-safe reversals, and financial summaries using InnoDB transactions.
 */

declare(strict_types=1);

date_default_timezone_set('Asia/Phnom_Penh');

require_once dirname(__DIR__) . '/config/cors.php';

class PaymentController {
    private ?PDO $db;
    private ?bool $hasExtendedColumns = null;
    private ?bool $hasFeeItemsColumn = null;

    public function __construct() {
        require_once dirname(__DIR__) . '/config/database.php';
        try {
            $this->db = Database::getConnection();
        } catch (Throwable $e) {
            $this->db = null;
        }
    }

    /**
     * Check whether the extended immutable receipt columns exist on student_payments.
     * Ensures backward compatibility even if migration is pending.
     */
    private function hasExtendedReceiptSchema(): bool {
        if ($this->hasExtendedColumns !== null) {
            return $this->hasExtendedColumns;
        }
        if (!$this->db) {
            return false;
        }
        try {
            $chk = $this->db->query("SHOW COLUMNS FROM student_payments LIKE 'balance_after'");
            $this->hasExtendedColumns = (bool)$chk->fetch();
        } catch (Throwable $e) {
            $this->hasExtendedColumns = false;
        }
        return $this->hasExtendedColumns;
    }

    private function hasFeeItemsSchema(): bool {
        if ($this->hasFeeItemsColumn !== null) {
            return $this->hasFeeItemsColumn;
        }
        if (!$this->db) {
            return false;
        }
        try {
            $chk = $this->db->query("SHOW COLUMNS FROM student_payments LIKE 'fee_items_json'");
            $this->hasFeeItemsColumn = (bool)$chk->fetch();
        } catch (Throwable $e) {
            $this->hasFeeItemsColumn = false;
        }
        return $this->hasFeeItemsColumn;
    }

    /**
     * Decimal-safe conversion to integer cents to avoid floating-point drift.
     */
    private function toCents(float $amount): int {
        return (int)round($amount * 100);
    }

    private function fromCents(int $cents): float {
        return round($cents / 100, 2);
    }

    /**
     * Allocate a collision-free sequential receipt number inside an active transaction:
     * Format: ECC-REC-YYYY-NNNN (e.g. ECC-REC-2026-0001)
     */
    private function allocateReceiptNumber(string $paymentDate): string {
        $year = (int)substr($paymentDate, 0, 4);
        if ($year < 2020 || $year > 2100) {
            $year = (int)date('Y');
        }

        // Try atomic receipt_counters table first
        try {
            $initStmt = $this->db->prepare("
                INSERT IGNORE INTO receipt_counters (`year`, `last_seq`) VALUES (?, 0)
            ");
            $initStmt->execute([$year]);

            $lockStmt = $this->db->prepare("SELECT last_seq FROM receipt_counters WHERE `year` = ? FOR UPDATE");
            $lockStmt->execute([$year]);
            $lastSeq = (int)$lockStmt->fetchColumn();

            $nextSeq = $lastSeq + 1;
            while (true) {
                $candidate = sprintf('ECC-REC-%04d-%04d', $year, $nextSeq);
                $chk = $this->db->prepare("SELECT COUNT(*) FROM student_payments WHERE receipt_no = ?");
                $chk->execute([$candidate]);
                if ((int)$chk->fetchColumn() === 0) {
                    $upd = $this->db->prepare("UPDATE receipt_counters SET last_seq = ? WHERE `year` = ?");
                    $upd->execute([$nextSeq, $year]);
                    return $candidate;
                }
                $nextSeq++;
            }
        } catch (Throwable $e) {
            // Fallback if receipt_counters table has not been migrated yet
            $maxStmt = $this->db->prepare("
                SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(receipt_no, '-', -1) AS UNSIGNED)), 0)
                FROM student_payments
                WHERE receipt_no LIKE ?
            ");
            $maxStmt->execute(["ECC-REC-{$year}-%"]);
            $nextSeq = (int)$maxStmt->fetchColumn() + 1;
            while (true) {
                $candidate = sprintf('ECC-REC-%04d-%04d', $year, $nextSeq);
                $chk = $this->db->prepare("SELECT COUNT(*) FROM student_payments WHERE receipt_no = ?");
                $chk->execute([$candidate]);
                if ((int)$chk->fetchColumn() === 0) {
                    return $candidate;
                }
                $nextSeq++;
            }
        }
    }

    public function handleRequest(): void {
        require_once dirname(__DIR__) . '/middleware/AuthMiddleware.php';
        require_once dirname(__DIR__) . '/middleware/RoleMiddleware.php';

        $method = $_SERVER['REQUEST_METHOD'];
        $action = $_GET['action'] ?? null;

        try {
            switch ($method) {
                case 'GET':
                    $this->handleGet();
                    break;
                case 'POST':
                    $authUser = RoleMiddleware::requireAdmin();
                    if ($action === 'reverse') {
                        $id = $_GET['id'] ?? null;
                        $this->reversePayment($id, $authUser);
                    } elseif ($action === 'update-fees') {
                        $this->updateStudentFees($authUser);
                    } else {
                        $this->recordPayment($authUser);
                    }
                    break;
                case 'DELETE':
                    $authUser = RoleMiddleware::requireAdmin();
                    $id = $_GET['id'] ?? null;
                    $this->reversePayment($id, $authUser);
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

    private function handleGet(): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database connection unavailable']);
            return;
        }

        $studentId = $_GET['student_id'] ?? null;
        $action = $_GET['action'] ?? null;

        if ($action === 'receipt') {
            $id = $_GET['id'] ?? null;
            $user = AuthMiddleware::authenticate();
            $this->getReceiptDetails($id, $user);
            return;
        }

        if ($studentId) {
            $user = AuthMiddleware::authenticate();
            if ($user['role'] !== 'admin' && !RoleMiddleware::verifyParentAccess($studentId)) {
                Response::forbidden("Access denied: You do not have permission to view fees for student '{$studentId}'.");
                return;
            }
            $this->getStudentPaymentSummary($studentId);
            return;
        }

        // All general invoice and transaction listings require Admin role
        RoleMiddleware::requireAdmin();

        if ($action === 'summary') {
            $this->getFinancialSummary();
            return;
        }

        if ($action === 'transactions') {
            $this->getAllTransactions();
            return;
        }

        // Default: return all invoices
        $this->getAllInvoices();
    }

    /**
     * Active (non-reversed) payment filter clause
     */
    private function activePaymentFilter(string $alias = ''): string {
        if (!$this->hasExtendedReceiptSchema()) {
            return '1=1';
        }
        $prefix = $alias !== '' ? "{$alias}." : '';
        return "({$prefix}status IS NULL OR {$prefix}status = 'Completed')";
    }

    /**
     * Get all invoices joined with student details and payment statistics
     */
    private function getAllInvoices(): void {
        $statusFilter = $_GET['status'] ?? 'All';
        $search = trim($_GET['search'] ?? '');
        $termFilter = trim($_GET['term'] ?? '');
        $today = date('Y-m-d');
        $activeFilter = $this->activePaymentFilter('p');

        $query = "
            SELECT 
                i.id,
                i.invoice_no AS invoiceNo,
                i.student_id AS studentId,
                s.student_id AS officialStudentId,
                s.name AS studentName,
                s.khmer_name AS khmerName,
                s.grade,
                s.guardian_name AS guardianName,
                s.guardian_phone AS phone,
                i.term,
                i.academic_year AS academicYear,
                i.fee_type AS feeType,
                CAST(i.amount_due AS DECIMAL(10,2)) AS amount,
                CAST(i.amount_paid AS DECIMAL(10,2)) AS amountPaid,
                CAST(i.balance AS DECIMAL(10,2)) AS outstandingBalance,
                i.due_date AS dueDate,
                i.status,
                i.notes,
                i.created_at AS createdAt,
                (
                    SELECT p.payment_method 
                    FROM student_payments p 
                    WHERE (p.invoice_id = i.id OR p.student_id = i.student_id) AND {$activeFilter}
                    ORDER BY p.payment_date DESC, p.created_at DESC 
                    LIMIT 1
                ) AS paymentMethod,
                (
                    SELECT p.payment_date 
                    FROM student_payments p 
                    WHERE (p.invoice_id = i.id OR p.student_id = i.student_id) AND {$activeFilter}
                    ORDER BY p.payment_date DESC, p.created_at DESC 
                    LIMIT 1
                ) AS paymentDate,
                (
                    SELECT p.receipt_no 
                    FROM student_payments p 
                    WHERE (p.invoice_id = i.id OR p.student_id = i.student_id) AND {$activeFilter}
                    ORDER BY p.payment_date DESC, p.created_at DESC 
                    LIMIT 1
                ) AS receiptNo
            FROM invoices i
            JOIN students s ON i.student_id = s.id
            WHERE 1=1
        ";

        $params = [];

        if ($statusFilter !== 'All' && in_array($statusFilter, ['Paid', 'Partial', 'Unpaid'], true)) {
            $query .= " AND i.status = ?";
            $params[] = $statusFilter;
        }

        if ($termFilter !== '') {
            $query .= " AND i.term = ?";
            $params[] = $termFilter;
        }

        if ($search !== '') {
            $query .= " AND (
                s.name LIKE ? OR 
                s.khmer_name LIKE ? OR 
                s.student_id LIKE ? OR 
                i.invoice_no LIKE ? OR 
                i.id LIKE ?
            )";
            $term = "%{$search}%";
            $params[] = $term;
            $params[] = $term;
            $params[] = $term;
            $params[] = $term;
            $params[] = $term;
        }

        $query .= " ORDER BY (i.status != 'Paid' AND i.due_date < '{$today}') DESC, i.due_date ASC, i.created_at DESC";

        $stmt = $this->db->prepare($query);
        $stmt->execute($params);
        $invoices = $stmt->fetchAll();

        $processed = array_map(function($inv) use ($today) {
            $amt = (float)$inv['amount'];
            $paid = (float)$inv['amountPaid'];
            $bal = (float)$inv['outstandingBalance'];
            $dueDate = $inv['dueDate'];

            $isOverdue = ($bal > 0 && $dueDate < $today);
            $daysOverdue = 0;
            if ($isOverdue) {
                $daysOverdue = max(0, (int)round((strtotime($today) - strtotime($dueDate)) / 86400));
            }

            return array_merge($inv, [
                'amount' => $amt,
                'amountPaid' => $paid,
                'outstandingBalance' => $bal,
                'isOverdue' => $isOverdue,
                'daysOverdue' => $daysOverdue,
                'paymentMethod' => $inv['paymentMethod'] ?: null,
                'paymentDate' => $inv['paymentDate'] ?: null,
                'receiptNo' => $inv['receiptNo'] ?: null
            ]);
        }, $invoices);

        echo json_encode([
            'success' => true,
            'data' => $processed,
            'count' => count($processed)
        ]);
    }

    /**
     * Get aggregate financial summary calculated directly from MySQL
     */
    private function getFinancialSummary(): void {
        $today = date('Y-m-d');
        $activeFilter = $this->activePaymentFilter();

        $totPaidStmt = $this->db->query("SELECT COALESCE(SUM(amount), 0) FROM student_payments WHERE {$activeFilter}");
        $totalCollected = (float)$totPaidStmt->fetchColumn();

        $totTuitionStmt = $this->db->query("SELECT COALESCE(SUM(amount_due), 0) FROM invoices");
        $totalTuitionExpected = (float)$totTuitionStmt->fetchColumn();
        if ($totalTuitionExpected <= 0) {
            $stuTotStmt = $this->db->query("SELECT COALESCE(SUM(tuition_fee), 0) FROM students WHERE status != 'Archived'");
            $totalTuitionExpected = (float)$stuTotStmt->fetchColumn();
        }

        $totBalStmt = $this->db->query("SELECT COALESCE(SUM(balance), 0) FROM invoices");
        $totalOutstanding = (float)$totBalStmt->fetchColumn();

        $collectionRate = $totalTuitionExpected > 0 ? round(($totalCollected / $totalTuitionExpected) * 100, 1) : 0.0;

        $statusCounts = ['Paid' => 0, 'Partial' => 0, 'Unpaid' => 0, 'All' => 0];
        $cntStmt = $this->db->query("SELECT status, COUNT(*) AS cnt FROM invoices GROUP BY status");
        while ($row = $cntStmt->fetch()) {
            $statusCounts[$row['status']] = (int)$row['cnt'];
            $statusCounts['All'] += (int)$row['cnt'];
        }

        $ovrStmt = $this->db->prepare("
            SELECT 
                COALESCE(SUM(balance), 0) AS overdueBalance,
                COUNT(DISTINCT student_id) AS overdueStudentsCount
            FROM invoices 
            WHERE status != 'Paid' AND balance > 0 AND due_date < ?
        ");
        $ovrStmt->execute([$today]);
        $ovr = $ovrStmt->fetch();
        $overdueBalance = (float)($ovr['overdueBalance'] ?? 0.00);
        $overdueStudentsCount = (int)($ovr['overdueStudentsCount'] ?? 0);

        $tierStmt = $this->db->query("SELECT DISTINCT tuition_fee FROM students WHERE tuition_fee > 0 ORDER BY tuition_fee ASC");
        $tiers = $tierStmt->fetchAll(PDO::FETCH_COLUMN);
        if (count($tiers) === 1) {
            $tuitionTierStr = '$' . number_format((float)$tiers[0], 2) . ' / Term';
        } elseif (count($tiers) > 1) {
            $tuitionTierStr = '$' . number_format((float)min($tiers), 2) . ' – $' . number_format((float)max($tiers), 2) . ' / Term';
        } else {
            $tuitionTierStr = '$100.00 / Term';
        }

        echo json_encode([
            'success' => true,
            'data' => [
                'totalCollected' => $totalCollected,
                'totalTuitionExpected' => $totalTuitionExpected,
                'totalOutstanding' => $totalOutstanding,
                'collectionRate' => $collectionRate,
                'paidCount' => $statusCounts['Paid'],
                'partialCount' => $statusCounts['Partial'],
                'unpaidCount' => $statusCounts['Unpaid'],
                'allCount' => $statusCounts['All'],
                'overdueBalance' => $overdueBalance,
                'overdueStudentsCount' => $overdueStudentsCount,
                'tuitionTier' => $tuitionTierStr
            ]
        ]);
    }

    /**
     * Format a raw DB payment row into a consistent immutable receipt payload.
     */
    private function formatReceiptRecord(array $row): array {
        $amount = round((float)($row['amountPaid'] ?? $row['amount'] ?? 0), 2);
        $amountUsd = isset($row['amountUsd']) && $row['amountUsd'] !== null ? round((float)$row['amountUsd'], 2) : $amount;
        $bookFee = round((float)($row['bookFee'] ?? 0), 2);
        $registrationFee = round((float)($row['registrationFee'] ?? 0), 2);
        $otherFee = round((float)($row['otherFee'] ?? 0), 2);
        $discount = round((float)($row['discount'] ?? 0), 2);

        $netPayable = isset($row['netPayable']) && $row['netPayable'] !== null
            ? round((float)$row['netPayable'], 2)
            : round((float)($row['totalAmountDue'] ?? $row['studentTuitionFee'] ?? $amountUsd), 2);

        $tuitionFee = isset($row['tuitionFee']) && $row['tuitionFee'] !== null
            ? round((float)$row['tuitionFee'], 2)
            : max(0.00, round($netPayable + $discount - ($bookFee + $registrationFee + $otherFee), 2));

        $totalCharges = round($tuitionFee + $bookFee + $registrationFee + $otherFee, 2);
        $balanceAfter = isset($row['balanceAfter']) && $row['balanceAfter'] !== null
            ? round((float)$row['balanceAfter'], 2)
            : round((float)($row['outstandingBalance'] ?? 0), 2);
        $previouslyPaidBeforeThis = max(0.00, round($netPayable - $balanceAfter - $amountUsd, 2));
        $statusAfter = $row['paymentStatusAfter'] ?? $row['paymentStatus'] ?? ($balanceAfter <= 0 ? 'Paid' : 'Partial');

        $feeItems = [];
        if (!empty($row['feeItemsJson']) && is_string($row['feeItemsJson'])) {
            $decoded = json_decode($row['feeItemsJson'], true);
            if (is_array($decoded)) {
                $feeItems = $decoded;
            }
        } elseif (!empty($row['feeItems']) && is_array($row['feeItems'])) {
            $feeItems = $row['feeItems'];
        }

        return [
            'id' => $row['paymentId'] ?? $row['id'] ?? null,
            'paymentId' => $row['paymentId'] ?? $row['id'] ?? null,
            'receiptNo' => $row['receiptNo'] ?? null,
            'invoiceId' => $row['invoiceId'] ?? null,
            'invoiceNo' => $row['invoiceNo'] ?? null,
            'studentId' => $row['studentId'] ?? null,
            'officialStudentId' => $row['officialStudentId'] ?: ($row['studentId'] ?? null),
            'studentName' => $row['studentName'] ?? '',
            'khmerName' => $row['khmerName'] ?? '',
            'gender' => $row['gender'] ?? '',
            'grade' => $row['grade'] ?? '',
            'classId' => $row['classId'] ?? null,
            'classSource' => $row['classSource'] ?? 'enrollment',
            'classLevel' => array_key_exists('classLevel', $row) && $row['classLevel'] !== null ? (string)$row['classLevel'] : ($row['grade'] ?? ''),
            'studySession' => $row['studySession'] ?? '',
            'feeItems' => $feeItems,
            'payerName' => $row['payerName'] ?: ($row['guardianName'] ?? $row['studentName'] ?? ''),
            'guardianName' => $row['guardianName'] ?? '',
            'guardianPhone' => $row['guardianPhone'] ?? '',
            'amount' => $amount,
            'amountPaid' => $amount,
            'currency' => $row['currency'] ?: 'USD',
            'exchangeRate' => isset($row['exchangeRate']) && $row['exchangeRate'] !== null ? (float)$row['exchangeRate'] : null,
            'amountUsd' => isset($row['amountUsd']) && $row['amountUsd'] !== null ? round((float)$row['amountUsd'], 2) : $amount,
            'tuitionFee' => $tuitionFee,
            'bookFee' => $bookFee,
            'registrationFee' => $registrationFee,
            'otherFee' => $otherFee,
            'totalCharges' => $totalCharges,
            'discount' => $discount,
            'netPayable' => $netPayable,
            'previouslyPaid' => $previouslyPaidBeforeThis,
            'balanceAfter' => $balanceAfter,
            'outstandingBalance' => $balanceAfter,
            'paymentStatus' => $statusAfter,
            'paymentStatusAfter' => $statusAfter,
            'paymentMethod' => $row['paymentMethod'] ?? 'Cash',
            'paymentDate' => $row['paymentDate'] ?? '',
            'studyPeriodLabel' => $row['studyPeriodLabel'] ?? ($row['term'] ?? ''),
            'studyPeriodStart' => $row['studyPeriodStart'] ?? null,
            'studyPeriodEnd' => $row['studyPeriodEnd'] ?? null,
            'nextPaymentDate' => $row['nextPaymentDate'] ?? null,
            'referenceNo' => $row['referenceNo'] ?? null,
            'note' => $row['note'] ?? '',
            'recordedBy' => $row['recordedBy'] ?? '',
            'status' => $row['txStatus'] ?? 'Completed',
            'createdAt' => $row['createdAt'] ?? $row['paymentCreatedAt'] ?? null
        ];
    }

    /**
     * Get immutable details for a specific saved payment receipt (never recalculates from today's balance).
     */
    private function getReceiptDetails(?string $id, array $user): void {
        if (!$id) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Receipt or Payment ID required']);
            return;
        }

        $ext = $this->hasExtendedReceiptSchema();
        $hasItemsCol = $this->hasFeeItemsSchema();
        $itemsSelect = $hasItemsCol
            ? "p.class_id AS classId, p.class_source AS classSource, p.fee_items_json AS feeItemsJson,"
            : "NULL AS classId, 'enrollment' AS classSource, NULL AS feeItemsJson,";
        $extSelect = $ext
            ? "p.reference_no AS referenceNo, p.payer_name AS payerName, p.currency, p.exchange_rate AS exchangeRate,
               p.amount_usd AS amountUsd, p.tuition_fee AS tuitionFee, p.book_fee AS bookFee,
               p.registration_fee AS registrationFee, p.other_fee AS otherFee, p.discount,
               p.net_payable AS netPayable, p.balance_after AS balanceAfter,
               p.payment_status_after AS paymentStatusAfter, p.study_period_label AS studyPeriodLabel,
               p.study_period_start AS studyPeriodStart, p.study_period_end AS studyPeriodEnd,
               p.next_payment_date AS nextPaymentDate, p.class_level AS classLevel,
               p.study_session AS studySession, p.status AS txStatus, {$itemsSelect}"
            : "NULL AS referenceNo, NULL AS payerName, 'USD' AS currency, NULL AS exchangeRate,
               p.amount AS amountUsd, NULL AS tuitionFee, 0.00 AS bookFee,
               0.00 AS registrationFee, 0.00 AS otherFee, 0.00 AS discount,
               NULL AS netPayable, NULL AS balanceAfter,
               NULL AS paymentStatusAfter, NULL AS studyPeriodLabel,
               NULL AS studyPeriodStart, NULL AS studyPeriodEnd,
               NULL AS nextPaymentDate, NULL AS classLevel,
               NULL AS studySession, 'Completed' AS txStatus, NULL AS classId, 'enrollment' AS classSource, NULL AS feeItemsJson,";

        $stmt = $this->db->prepare("
            SELECT 
                p.id AS paymentId,
                p.receipt_no AS receiptNo,
                p.amount AS amountPaid,
                p.payment_method AS paymentMethod,
                p.payment_date AS paymentDate,
                p.note,
                p.recorded_by AS recordedBy,
                p.created_at AS paymentCreatedAt,
                {$extSelect}
                i.id AS invoiceId,
                i.invoice_no AS invoiceNo,
                i.term,
                i.academic_year AS academicYear,
                i.fee_type AS feeType,
                i.amount_due AS totalAmountDue,
                i.amount_paid AS cumulativePaid,
                i.balance AS outstandingBalance,
                i.due_date AS dueDate,
                i.status AS paymentStatus,
                s.id AS studentId,
                s.student_id AS officialStudentId,
                s.name AS studentName,
                s.khmer_name AS khmerName,
                s.gender,
                s.grade,
                s.tuition_fee AS studentTuitionFee,
                s.guardian_name AS guardianName,
                s.guardian_phone AS guardianPhone
            FROM student_payments p
            LEFT JOIN invoices i ON p.invoice_id = i.id
            JOIN students s ON p.student_id = s.id
            WHERE p.id = ? OR p.receipt_no = ?
            LIMIT 1
        ");
        $stmt->execute([$id, $id]);
        $row = $stmt->fetch();

        if (!$row) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Receipt record not found']);
            return;
        }

        // Verify authorization for non-admin users
        if ($user['role'] !== 'admin' && !RoleMiddleware::verifyParentAccess((string)$row['studentId'])) {
            Response::forbidden("Access denied: You do not have permission to view this receipt.");
            return;
        }

        echo json_encode([
            'success' => true,
            'data' => $this->formatReceiptRecord($row)
        ]);
    }

    /**
     * Get payment summary and immutable transaction history for a specific student
     */
    private function getStudentPaymentSummary(string $studentId): void {
        $stmt = $this->db->prepare("
            SELECT id, student_id, name, khmer_name, gender, grade, guardian_name, guardian_phone, tuition_status, tuition_fee
            FROM students
            WHERE id = ? OR student_id = ?
            LIMIT 1
        ");
        $stmt->execute([$studentId, $studentId]);
        $student = $stmt->fetch();

        if (!$student) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Student not found']);
            return;
        }

        $canonicalStudentId = $student['id'];
        $ext = $this->hasExtendedReceiptSchema();
        $hasItemsCol = $this->hasFeeItemsSchema();
        $itemsSelect = $hasItemsCol
            ? "p.class_id AS classId, p.class_source AS classSource, p.fee_items_json AS feeItemsJson,"
            : "NULL AS classId, 'enrollment' AS classSource, NULL AS feeItemsJson,";
        $extSelect = $ext
            ? "p.reference_no AS referenceNo, p.payer_name AS payerName, p.currency, p.exchange_rate AS exchangeRate,
               p.amount_usd AS amountUsd, p.tuition_fee AS tuitionFee, p.book_fee AS bookFee,
               p.registration_fee AS registrationFee, p.other_fee AS otherFee, p.discount,
               p.net_payable AS netPayable, p.balance_after AS balanceAfter,
               p.payment_status_after AS paymentStatusAfter, p.study_period_label AS studyPeriodLabel,
               p.study_period_start AS studyPeriodStart, p.study_period_end AS studyPeriodEnd,
               p.next_payment_date AS nextPaymentDate, p.class_level AS classLevel,
               p.study_session AS studySession, p.status AS txStatus, {$itemsSelect}"
            : "NULL AS referenceNo, NULL AS payerName, 'USD' AS currency, NULL AS exchangeRate,
               p.amount AS amountUsd, NULL AS tuitionFee, 0.00 AS bookFee,
               0.00 AS registrationFee, 0.00 AS otherFee, 0.00 AS discount,
               NULL AS netPayable, NULL AS balanceAfter,
               NULL AS paymentStatusAfter, NULL AS studyPeriodLabel,
               NULL AS studyPeriodStart, NULL AS studyPeriodEnd,
               NULL AS nextPaymentDate, NULL AS classLevel,
               NULL AS studySession, 'Completed' AS txStatus, NULL AS classId, 'enrollment' AS classSource, NULL AS feeItemsJson,";

        $payStmt = $this->db->prepare("
            SELECT
                p.id AS paymentId,
                p.id,
                p.invoice_id AS invoiceId,
                p.receipt_no AS receiptNo,
                p.amount,
                p.amount AS amountPaid,
                p.payment_method AS paymentMethod,
                p.payment_date AS paymentDate,
                p.note,
                p.recorded_by AS recordedBy,
                p.created_at AS createdAt,
                {$extSelect}
                i.invoice_no AS invoiceNo,
                i.term,
                i.amount_due AS totalAmountDue,
                s.id AS studentId,
                s.student_id AS officialStudentId,
                s.name AS studentName,
                s.khmer_name AS khmerName,
                s.gender,
                s.grade,
                s.tuition_fee AS studentTuitionFee,
                s.guardian_name AS guardianName,
                s.guardian_phone AS guardianPhone
            FROM student_payments p
            LEFT JOIN invoices i ON p.invoice_id = i.id
            JOIN students s ON p.student_id = s.id
            WHERE p.student_id = ?
            ORDER BY p.payment_date DESC, p.created_at DESC
        ");
        $payStmt->execute([$canonicalStudentId]);
        $rawHistory = $payStmt->fetchAll();

        // Active invoice
        $invStmt = $this->db->prepare("SELECT * FROM invoices WHERE student_id = ? ORDER BY due_date DESC LIMIT 1");
        $invStmt->execute([$canonicalStudentId]);
        $invoice = $invStmt->fetch();

        $tuitionFeeCents = $this->toCents((float)($invoice ? $invoice['amount_due'] : ($student['tuition_fee'] ?: 100.00)));
        $totalPaidCents = 0;
        $lastPaymentDate = null;
        $history = [];

        foreach ($rawHistory as $row) {
            $formatted = $this->formatReceiptRecord($row);
            $history[] = $formatted;
            if ($formatted['status'] !== 'Reversed') {
                $totalPaidCents += $this->toCents((float)$formatted['amountUsd']);
                if ($lastPaymentDate === null) {
                    $lastPaymentDate = $formatted['paymentDate'];
                }
            }
        }

        $outstandingCents = max(0, $tuitionFeeCents - $totalPaidCents);
        $overpaymentCreditCents = max(0, $totalPaidCents - $tuitionFeeCents);
        $tuitionFee = $this->fromCents($tuitionFeeCents);
        $totalPaid = $this->fromCents($totalPaidCents);
        $outstandingBalance = $this->fromCents($outstandingCents);
        $overpaymentCredit = $this->fromCents($overpaymentCreditCents);

        if ($outstandingCents <= 0 && $tuitionFeeCents > 0) {
            $computedStatus = 'Paid';
        } elseif ($totalPaidCents > 0) {
            $computedStatus = 'Partial';
        } elseif ($tuitionFeeCents <= 0) {
            $computedStatus = 'No Charge';
        } else {
            $computedStatus = 'Unpaid';
        }

        // Keep database status in sync if divergent (only valid ENUM values on students table)
        $dbEnumStatus = in_array($computedStatus, ['Paid', 'Partial', 'Unpaid'], true) ? $computedStatus : 'Unpaid';
        if ($student['tuition_status'] !== $dbEnumStatus) {
            $upStmt = $this->db->prepare("UPDATE students SET tuition_status = ? WHERE id = ?");
            $upStmt->execute([$dbEnumStatus, $canonicalStudentId]);
        }

        // Extract persisted student-specific fee breakdown from active invoice
        $savedInvoiceItems = [];
        if ($invoice && !empty($invoice['fee_items_json'])) {
            $decodedInv = json_decode((string)$invoice['fee_items_json'], true);
            if (is_array($decodedInv)) {
                $savedInvoiceItems = $decodedInv;
            }
        }
        $invTuition = $invoice && isset($invoice['tuition_fee']) && $invoice['tuition_fee'] !== null
            ? round((float)$invoice['tuition_fee'], 2)
            : $tuitionFee;
        $invBook = $invoice ? round((float)($invoice['book_fee'] ?? 0), 2) : 0.00;
        $invReg = $invoice ? round((float)($invoice['registration_fee'] ?? 0), 2) : 0.00;
        $invOther = $invoice ? round((float)($invoice['other_fee'] ?? 0), 2) : 0.00;
        $invDiscount = $invoice ? round((float)($invoice['discount'] ?? 0), 2) : 0.00;
        $invTotalCharges = count($savedInvoiceItems) > 0
            ? round(array_reduce($savedInvoiceItems, fn($carry, $it) => $carry + (float)($it['amount'] ?? 0), 0.0), 2)
            : round($invTuition + $invBook + $invReg + $invOther, 2);

        echo json_encode([
            'success' => true,
            'data' => [
                'studentId' => $canonicalStudentId,
                'officialStudentId' => $student['student_id'] ?: $canonicalStudentId,
                'studentName' => $student['name'],
                'khmerName' => $student['khmer_name'],
                'gender' => $student['gender'],
                'grade' => $student['grade'],
                'guardianName' => $student['guardian_name'],
                'guardianPhone' => $student['guardian_phone'],
                'invoiceId' => $invoice['id'] ?? null,
                'invoiceNo' => $invoice['invoice_no'] ?? null,
                'tuitionFee' => $invTuition,
                'bookFee' => $invBook,
                'registrationFee' => $invReg,
                'otherFee' => $invOther,
                'discount' => $invDiscount,
                'totalCharges' => $invTotalCharges,
                'totalTuition' => $tuitionFee,
                'netPayable' => $tuitionFee,
                'totalPaid' => $totalPaid,
                'outstandingBalance' => $outstandingBalance,
                'overpaymentCredit' => $overpaymentCredit,
                'feeCurrency' => $invoice['fee_currency'] ?? 'USD',
                'feePeriod' => $invoice['fee_period'] ?? 'Per Term',
                'pricingSource' => $invoice['pricing_source'] ?? 'class_default',
                'feeItems' => $savedInvoiceItems,
                'paymentStatus' => $computedStatus,
                'tuitionStatus' => $computedStatus,
                'lastPaymentDate' => $lastPaymentDate,
                'history' => $history
            ]
        ]);
    }

    /**
     * Get all raw payment transactions
     */
    private function getAllTransactions(): void {
        $activeFilter = $this->activePaymentFilter('p');
        $stmt = $this->db->query("
            SELECT 
                p.id,
                p.receipt_no AS receiptNo,
                p.student_id AS studentId,
                s.student_id AS officialStudentId,
                s.name AS studentName,
                s.grade,
                p.amount,
                p.payment_method AS paymentMethod,
                p.payment_date AS paymentDate,
                p.note,
                p.recorded_by AS recordedBy,
                p.created_at AS createdAt
            FROM student_payments p
            JOIN students s ON p.student_id = s.id
            WHERE {$activeFilter}
            ORDER BY p.payment_date DESC, p.created_at DESC
        ");
        $rows = $stmt->fetchAll();
        echo json_encode(['success' => true, 'data' => $rows]);
    }

    /**
     * Record a new student payment using a safe ACID InnoDB transaction
     * with decimal-safe calculations, idempotency, overpayment protection,
     * sequential receipt numbering, and immutable receipt snapshots.
     */
    private function recordPayment(array $authUser): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database offline']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true);
        if (!is_array($input)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid JSON payload']);
            return;
        }

        $studentIdInput = trim((string)($input['studentId'] ?? $input['student_id'] ?? ''));
        $rawAmount = $input['amount'] ?? null;
        if ($studentIdInput === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Student ID is required']);
            return;
        }
        if ($rawAmount === null || $rawAmount === '' || !is_numeric($rawAmount)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'A valid numeric payment amount is required']);
            return;
        }

        $amount = round((float)$rawAmount, 2);
        if ($amount <= 0) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Payment amount must be greater than zero']);
            return;
        }

        // Currency & exchange rate validation (never silently mix USD and KHR)
        $currency = strtoupper(trim((string)($input['currency'] ?? 'USD')));
        if (!in_array($currency, ['USD', 'KHR'], true)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Unsupported currency. Use USD or KHR.']);
            return;
        }

        $exchangeRate = null;
        $amountUsd = $amount;
        if ($currency === 'KHR') {
            $rawRate = $input['exchangeRate'] ?? $input['exchange_rate'] ?? null;
            if ($rawRate === null || $rawRate === '' || !is_numeric($rawRate) || (float)$rawRate <= 0) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'An explicit positive exchange rate (KHR per 1 USD) is required when recording KHR payments.']);
                return;
            }
            $exchangeRate = round((float)$rawRate, 4);
            $amountUsd = round($amount / $exchangeRate, 2);
        }

        $paymentMethod = trim((string)($input['paymentMethod'] ?? $input['payment_method'] ?? 'Cash'));
        $allowedMethods = ['Cash', 'ABA Pay / KHQR', 'Bank Transfer', 'Wing Bank'];
        if (!in_array($paymentMethod, $allowedMethods, true)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid payment method selected.']);
            return;
        }

        $paymentDate = trim((string)($input['paymentDate'] ?? $input['payment_date'] ?? date('Y-m-d')));
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $paymentDate)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Payment date must be in YYYY-MM-DD format.']);
            return;
        }

        $dueDate = trim((string)($input['dueDate'] ?? $input['due_date'] ?? ''));
        $term = trim((string)($input['term'] ?? 'Term 4 (Nov - Jan 2026)'));
        $academicYear = trim((string)($input['academicYear'] ?? '2026-2027'));
        $feeType = trim((string)($input['feeType'] ?? 'Tuition Fee'));
        $referenceNo = trim((string)($input['referenceNo'] ?? $input['reference_no'] ?? ''));
        $payerName = trim((string)($input['payerName'] ?? $input['payer_name'] ?? ''));
        $note = trim((string)($input['note'] ?? ''));
        $studyPeriodLabel = trim((string)($input['studyPeriodLabel'] ?? $input['study_period_label'] ?? ''));
        $studyPeriodStart = trim((string)($input['studyPeriodStart'] ?? $input['study_period_start'] ?? ''));
        $studyPeriodEnd = trim((string)($input['studyPeriodEnd'] ?? $input['study_period_end'] ?? ''));
        $nextPaymentDate = trim((string)($input['nextPaymentDate'] ?? $input['next_payment_date'] ?? ''));
        $classIdInput = trim((string)($input['classId'] ?? $input['class_id'] ?? ''));
        $classSourceInput = trim((string)($input['classSource'] ?? $input['class_source'] ?? 'enrollment'));
        if (!in_array($classSourceInput, ['enrollment', 'custom', 'none'], true)) {
            $classSourceInput = 'enrollment';
        }
        $classLevelProvided = array_key_exists('classLevel', $input) || array_key_exists('class_level', $input);
        $classLevelInput = trim((string)($input['classLevel'] ?? $input['class_level'] ?? ''));
        $studySessionInput = trim((string)($input['studySession'] ?? $input['study_session'] ?? ''));
        $idempotencyKey = trim((string)($input['idempotencyKey'] ?? $input['idempotency_key'] ?? ''));
        $invoiceId = trim((string)($input['invoiceId'] ?? $input['invoice_id'] ?? ''));

        // Optional editable fee items array (validated decimal-safely)
        $rawFeeItems = isset($input['feeItems']) && is_array($input['feeItems']) ? $input['feeItems'] : [];
        $sanitizedFeeItems = [];
        foreach ($rawFeeItems as $idx => $item) {
            if (!is_array($item)) continue;
            $descEn = trim((string)($item['descriptionEn'] ?? $item['name'] ?? ''));
            $descKh = trim((string)($item['descriptionKh'] ?? $item['nameKhmer'] ?? ''));
            $qty = max(0, (int)($item['quantity'] ?? 1));
            $unitPrice = max(0.00, round((float)($item['unitPrice'] ?? $item['amount'] ?? 0), 2));
            $rowAmount = round($qty * $unitPrice, 2);
            if ($descEn === '' && $descKh === '' && $rowAmount <= 0) continue;
            $sanitizedFeeItems[] = [
                'no' => count($sanitizedFeeItems) + 1,
                'key' => trim((string)($item['key'] ?? 'custom')),
                'descriptionEn' => $descEn,
                'descriptionKh' => $descKh,
                'quantity' => $qty,
                'unitPrice' => $unitPrice,
                'amount' => $rowAmount
            ];
        }
        $feeItemsJson = count($sanitizedFeeItems) > 0 ? json_encode($sanitizedFeeItems, JSON_UNESCAPED_UNICODE) : null;

        // Optional fee breakdown items (must be non-negative)
        $bookFee = max(0.00, round((float)($input['bookFee'] ?? $input['book_fee'] ?? 0), 2));
        $registrationFee = max(0.00, round((float)($input['registrationFee'] ?? $input['registration_fee'] ?? 0), 2));
        $otherFee = max(0.00, round((float)($input['otherFee'] ?? $input['other_fee'] ?? 0), 2));
        $discount = max(0.00, round((float)($input['discount'] ?? 0), 2));

        // Always attribute recordedBy to the authenticated staff member (never fabricate)
        $recordedBy = trim((string)($authUser['name'] ?? $authUser['username'] ?? 'Staff'));

        $ext = $this->hasExtendedReceiptSchema();
        $activeFilter = $this->activePaymentFilter();

        // 1. Begin ACID Transaction
        $this->db->beginTransaction();

        try {
            // Lock student row
            $stuStmt = $this->db->prepare("
                SELECT id, student_id, name, khmer_name, gender, grade, guardian_name, guardian_phone, tuition_fee, tuition_status
                FROM students
                WHERE id = ? OR student_id = ?
                LIMIT 1
                FOR UPDATE
            ");
            $stuStmt->execute([$studentIdInput, $studentIdInput]);
            $student = $stuStmt->fetch();

            if (!$student) {
                $this->db->rollBack();
                http_response_code(404);
                echo json_encode(['success' => false, 'error' => "Student '{$studentIdInput}' not found"]);
                return;
            }

            $studentId = $student['id'];

            // 2. Idempotency key check (prevents double-click duplicate charges cleanly)
            if ($ext && $idempotencyKey !== '') {
                $idemStmt = $this->db->prepare("SELECT id, receipt_no FROM student_payments WHERE idempotency_key = ? LIMIT 1");
                $idemStmt->execute([$idempotencyKey]);
                $existingIdem = $idemStmt->fetch();
                if ($existingIdem) {
                    $this->db->rollBack();
                    http_response_code(409);
                    echo json_encode([
                        'success' => false,
                        'duplicate' => true,
                        'receiptNo' => $existingIdem['receipt_no'],
                        'paymentId' => $existingIdem['id'],
                        'error' => "Duplicate submission prevented. Payment already recorded under receipt {$existingIdem['receipt_no']}."
                    ]);
                    return;
                }
            }

            // 3. Time-window duplicate safeguard (same student, amount, date within 15 seconds)
            $dupStmt = $this->db->prepare("
                SELECT id, receipt_no FROM student_payments 
                WHERE student_id = ? AND amount = ? AND payment_date = ? AND {$activeFilter}
                  AND created_at >= (NOW() - INTERVAL 15 SECOND)
                LIMIT 1
            ");
            $dupStmt->execute([$studentId, $amount, $paymentDate]);
            $existingDup = $dupStmt->fetch();
            if ($existingDup) {
                $this->db->rollBack();
                http_response_code(409);
                echo json_encode([
                    'success' => false,
                    'duplicate' => true,
                    'receiptNo' => $existingDup['receipt_no'],
                    'paymentId' => $existingDup['id'],
                    'error' => "Duplicate payment submission detected. Receipt {$existingDup['receipt_no']} was already recorded."
                ]);
                return;
            }

            // 4. Find or Create Target Invoice
            $targetInvoice = null;
            if ($invoiceId !== '') {
                $invStmt = $this->db->prepare("SELECT * FROM invoices WHERE id = ? FOR UPDATE");
                $invStmt->execute([$invoiceId]);
                $targetInvoice = $invStmt->fetch();
            }

            if (!$targetInvoice) {
                $invStmt = $this->db->prepare("SELECT * FROM invoices WHERE student_id = ? AND status != 'Paid' ORDER BY due_date ASC LIMIT 1 FOR UPDATE");
                $invStmt->execute([$studentId]);
                $targetInvoice = $invStmt->fetch();
            }

            if (!$targetInvoice) {
                $invStmt = $this->db->prepare("SELECT * FROM invoices WHERE student_id = ? ORDER BY due_date DESC LIMIT 1 FOR UPDATE");
                $invStmt->execute([$studentId]);
                $targetInvoice = $invStmt->fetch();
            }

            if (!$targetInvoice) {
                $invSeq = (int)$this->db->query("SELECT COUNT(*) FROM invoices")->fetchColumn() + 1;
                while (true) {
                    $newInvId = 'INV-CAM-' . date('Y') . '-' . sprintf('%03d', $invSeq);
                    $newInvNo = 'INV-' . date('Y') . '-' . sprintf('%03d', $invSeq);
                    $chkInv = $this->db->prepare("SELECT COUNT(*) FROM invoices WHERE id = ? OR invoice_no = ?");
                    $chkInv->execute([$newInvId, $newInvNo]);
                    if ((int)$chkInv->fetchColumn() === 0) {
                        break;
                    }
                    $invSeq++;
                }
                $baseTuition = (float)($input['totalAmountDue'] ?? $student['tuition_fee'] ?: 100.00);
                $invAmountDue = max(0.00, round($baseTuition + $bookFee + $registrationFee + $otherFee - $discount, 2));
                $invDueDate = $dueDate !== '' ? $dueDate : date('Y-m-d', strtotime('+30 days'));

                $createInv = $this->db->prepare("
                    INSERT INTO invoices (id, invoice_no, student_id, fee_type, term, academic_year, amount_due, amount_paid, balance, due_date, status, notes)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 0.00, ?, ?, 'Unpaid', ?)
                ");
                $createInv->execute([
                    $newInvId,
                    $newInvNo,
                    $studentId,
                    $feeType,
                    $term,
                    $academicYear,
                    $invAmountDue,
                    $invAmountDue,
                    $invDueDate,
                    $note ?: "{$term} {$feeType}"
                ]);

                $invStmt = $this->db->prepare("SELECT * FROM invoices WHERE id = ? FOR UPDATE");
                $invStmt->execute([$newInvId]);
                $targetInvoice = $invStmt->fetch();
            }

            // 5. Decimal-safe balance & overpayment validation
            $existingPaidStmt = $this->db->prepare("SELECT COALESCE(SUM(amount), 0) FROM student_payments WHERE student_id = ? AND {$activeFilter}");
            $existingPaidStmt->execute([$studentId]);
            $existingPaidCents = $this->toCents((float)$existingPaidStmt->fetchColumn());

            $invoiceDueCents = $this->toCents((float)$targetInvoice['amount_due']);
            $extraFeesCents = $this->toCents($bookFee + $registrationFee + $otherFee) - $this->toCents($discount);
            $effectiveDueCents = max(0, $invoiceDueCents);
            $currentOutstandingCents = max(0, $effectiveDueCents - $existingPaidCents);
            $amountUsdCents = $this->toCents($amountUsd);

            if ($currentOutstandingCents <= 0) {
                $this->db->rollBack();
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'error' => 'This student has no outstanding balance due ($0.00 remaining).'
                ]);
                return;
            }

            if ($amountUsdCents > $currentOutstandingCents) {
                $maxAllowed = number_format($this->fromCents($currentOutstandingCents), 2);
                $this->db->rollBack();
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'error' => "Payment amount exceeds the remaining balance of \${$maxAllowed}."
                ]);
                return;
            }

            // 6. Compute exact post-payment totals (in cents)
            $newTotalPaidCents = $existingPaidCents + $amountUsdCents;
            $newBalanceCents = max(0, $effectiveDueCents - $newTotalPaidCents);
            $newTotalPaid = $this->fromCents($newTotalPaidCents);
            $newBalance = $this->fromCents($newBalanceCents);

            if ($newBalanceCents <= 0 && $effectiveDueCents > 0) {
                $newStatus = 'Paid';
            } elseif ($newTotalPaidCents > 0) {
                $newStatus = 'Partial';
            } else {
                $newStatus = 'Unpaid';
            }

            // 7. Allocate unique sequential receipt number
            $receiptNo = $this->allocateReceiptNumber($paymentDate);
            $paymentId = 'PAY-' . date('YmdHis') . '-' . bin2hex(random_bytes(3));

            $resolvedPayerName = $payerName !== '' ? $payerName : ($student['guardian_name'] ?: $student['name']);
            $resolvedStudySession = $studySessionInput;

            if ($classSourceInput === 'none') {
                $resolvedClassLevel = '';
                $resolvedClassId = null;
            } elseif ($classSourceInput === 'custom') {
                $resolvedClassLevel = $classLevelInput;
                $resolvedClassId = null;
            } else {
                $resolvedClassLevel = $classLevelProvided ? $classLevelInput : ($student['grade'] ?? '');
                $resolvedClassId = $classIdInput !== '' ? $classIdInput : null;

                // Automatically derive authoritative Study Session from the enrolled class in MySQL
                // (never let an alias override the official class schedule)
                if ($resolvedClassId !== null) {
                    $clsTimeStmt = $this->db->prepare("SELECT `time`, `period_id` FROM `classes` WHERE `id` = ? LIMIT 1");
                    $clsTimeStmt->execute([$resolvedClassId]);
                    $clsTimeRow = $clsTimeStmt->fetch();
                    if ($clsTimeRow && !empty($clsTimeRow['time'])) {
                        $tClean = trim((string)$clsTimeRow['time']);
                        $tParts = preg_split('/\s*[–-]\s*/u', $tClean);
                        if (count($tParts) === 2) {
                            $tsS = strtotime(trim($tParts[0]));
                            $tsE = strtotime(trim($tParts[1]));
                            if ($tsS !== false && $tsE !== false && $tsE > $tsS) {
                                $h = (int)date('G', $tsS);
                                $sessLabel = $h < 12 ? 'Morning' : ($h < 17 ? 'Afternoon' : 'Evening');
                                $resolvedStudySession = sprintf('%s (%s – %s)', $sessLabel, date('h:i A', $tsS), date('h:i A', $tsE));
                            }
                        }
                    } else {
                        $resolvedStudySession = '';
                    }
                }
            }
            // Derive authoritative immutable fee breakdown strictly from the locked invoice
            // so Total Charges - Discount === Net Payable ALWAYS matches Remaining Balance math.
            $netPayableSnapshot = $this->fromCents($effectiveDueCents);
            $invBookSnapshot = isset($targetInvoice['book_fee']) ? round((float)$targetInvoice['book_fee'], 2) : 0.00;
            $invRegSnapshot = isset($targetInvoice['registration_fee']) ? round((float)$targetInvoice['registration_fee'], 2) : 0.00;
            $invOtherSnapshot = isset($targetInvoice['other_fee']) ? round((float)$targetInvoice['other_fee'], 2) : 0.00;
            $invDiscountSnapshot = isset($targetInvoice['discount']) ? round((float)$targetInvoice['discount'], 2) : 0.00;
            $tuitionSnapshot = (isset($targetInvoice['tuition_fee']) && $targetInvoice['tuition_fee'] !== null)
                ? round((float)$targetInvoice['tuition_fee'], 2)
                : max(0.00, round($netPayableSnapshot + $invDiscountSnapshot - ($invBookSnapshot + $invRegSnapshot + $invOtherSnapshot), 2));

            $bookFee = $invBookSnapshot;
            $registrationFee = $invRegSnapshot;
            $otherFee = $invOtherSnapshot;
            $discount = $invDiscountSnapshot;
            if (!empty($targetInvoice['fee_items_json'])) {
                $feeItemsJson = (string)$targetInvoice['fee_items_json'];
                $decodedInvItems = json_decode($feeItemsJson, true);
                if (is_array($decodedInvItems)) {
                    $sanitizedFeeItems = $decodedInvItems;
                }
            }
            $hasItemsCol = $this->hasFeeItemsSchema();

            // 8. Save immutable payment + receipt snapshot
            if ($ext && $hasItemsCol) {
                $insStmt = $this->db->prepare("
                    INSERT INTO student_payments (
                        id, student_id, invoice_id, receipt_no, reference_no, payer_name,
                        amount, currency, exchange_rate, amount_usd,
                        tuition_fee, book_fee, registration_fee, other_fee, discount, net_payable,
                        balance_after, payment_status_after,
                        payment_method, payment_date,
                        study_period_label, study_period_start, study_period_end, next_payment_date,
                        class_id, class_source, class_level, study_session, fee_items_json,
                        note, recorded_by, idempotency_key, status, created_at
                    ) VALUES (
                        ?, ?, ?, ?, ?, ?,
                        ?, ?, ?, ?,
                        ?, ?, ?, ?, ?, ?,
                        ?, ?,
                        ?, ?,
                        ?, ?, ?, ?,
                        ?, ?, ?, ?, ?,
                        ?, ?, ?, 'Completed', NOW()
                    )
                ");
                $insStmt->execute([
                    $paymentId,
                    $studentId,
                    $targetInvoice['id'],
                    $receiptNo,
                    $referenceNo !== '' ? $referenceNo : null,
                    $resolvedPayerName,
                    $amount,
                    $currency,
                    $exchangeRate,
                    $amountUsd,
                    $tuitionSnapshot,
                    $bookFee,
                    $registrationFee,
                    $otherFee,
                    $discount,
                    $netPayableSnapshot,
                    $newBalance,
                    $newStatus,
                    $paymentMethod,
                    $paymentDate,
                    $studyPeriodLabel !== '' ? $studyPeriodLabel : null,
                    $studyPeriodStart !== '' ? $studyPeriodStart : null,
                    $studyPeriodEnd !== '' ? $studyPeriodEnd : null,
                    $nextPaymentDate !== '' ? $nextPaymentDate : null,
                    $resolvedClassId,
                    $classSourceInput,
                    $resolvedClassLevel,
                    $resolvedStudySession !== '' ? $resolvedStudySession : null,
                    $feeItemsJson,
                    $note !== '' ? $note : 'Tuition payment',
                    $recordedBy,
                    $idempotencyKey !== '' ? $idempotencyKey : null
                ]);
            } elseif ($ext) {
                $insStmt = $this->db->prepare("
                    INSERT INTO student_payments (
                        id, student_id, invoice_id, receipt_no, reference_no, payer_name,
                        amount, currency, exchange_rate, amount_usd,
                        tuition_fee, book_fee, registration_fee, other_fee, discount, net_payable,
                        balance_after, payment_status_after,
                        payment_method, payment_date,
                        study_period_label, study_period_start, study_period_end, next_payment_date,
                        class_level, study_session,
                        note, recorded_by, idempotency_key, status, created_at
                    ) VALUES (
                        ?, ?, ?, ?, ?, ?,
                        ?, ?, ?, ?,
                        ?, ?, ?, ?, ?, ?,
                        ?, ?,
                        ?, ?,
                        ?, ?, ?, ?,
                        ?, ?,
                        ?, ?, ?, 'Completed', NOW()
                    )
                ");
                $insStmt->execute([
                    $paymentId,
                    $studentId,
                    $targetInvoice['id'],
                    $receiptNo,
                    $referenceNo !== '' ? $referenceNo : null,
                    $resolvedPayerName,
                    $amount,
                    $currency,
                    $exchangeRate,
                    $amountUsd,
                    $tuitionSnapshot,
                    $bookFee,
                    $registrationFee,
                    $otherFee,
                    $discount,
                    $netPayableSnapshot,
                    $newBalance,
                    $newStatus,
                    $paymentMethod,
                    $paymentDate,
                    $studyPeriodLabel !== '' ? $studyPeriodLabel : null,
                    $studyPeriodStart !== '' ? $studyPeriodStart : null,
                    $studyPeriodEnd !== '' ? $studyPeriodEnd : null,
                    $nextPaymentDate !== '' ? $nextPaymentDate : null,
                    $resolvedClassLevel !== '' ? $resolvedClassLevel : null,
                    $resolvedStudySession !== '' ? $resolvedStudySession : null,
                    $note !== '' ? $note : 'Tuition payment',
                    $recordedBy,
                    $idempotencyKey !== '' ? $idempotencyKey : null
                ]);
            } else {
                $insStmt = $this->db->prepare("
                    INSERT INTO student_payments (id, student_id, invoice_id, receipt_no, reference_no, amount, payment_method, payment_date, note, recorded_by, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
                ");
                $insStmt->execute([
                    $paymentId,
                    $studentId,
                    $targetInvoice['id'],
                    $receiptNo,
                    $referenceNo !== '' ? $referenceNo : null,
                    $amountUsd,
                    $paymentMethod,
                    $paymentDate,
                    $note !== '' ? $note : 'Tuition payment',
                    $recordedBy
                ]);
            }

            // 9. Update invoice totals and status
            $updInv = $this->db->prepare("UPDATE invoices SET amount_paid = ?, balance = ?, status = ? WHERE id = ?");
            $updInv->execute([$newTotalPaid, $newBalance, $newStatus, $targetInvoice['id']]);

            // 10. Update student tuition_status
            $updStu = $this->db->prepare("UPDATE students SET tuition_status = ? WHERE id = ?");
            $updStu->execute([$newStatus, $studentId]);

            // 11. Commit ACID Transaction
            $this->db->commit();

            $receiptData = $this->formatReceiptRecord([
                'paymentId' => $paymentId,
                'receiptNo' => $receiptNo,
                'invoiceId' => $targetInvoice['id'],
                'invoiceNo' => $targetInvoice['invoice_no'],
                'studentId' => $studentId,
                'officialStudentId' => $student['student_id'] ?: $studentId,
                'studentName' => $student['name'],
                'khmerName' => $student['khmer_name'],
                'gender' => $student['gender'],
                'grade' => $student['grade'],
                'classId' => $resolvedClassId,
                'classSource' => $classSourceInput,
                'classLevel' => $resolvedClassLevel,
                'studySession' => $resolvedStudySession,
                'feeItems' => $sanitizedFeeItems,
                'payerName' => $resolvedPayerName,
                'guardianName' => $student['guardian_name'],
                'guardianPhone' => $student['guardian_phone'],
                'amountPaid' => $amount,
                'currency' => $currency,
                'exchangeRate' => $exchangeRate,
                'amountUsd' => $amountUsd,
                'tuitionFee' => $tuitionSnapshot,
                'bookFee' => $bookFee,
                'registrationFee' => $registrationFee,
                'otherFee' => $otherFee,
                'discount' => $discount,
                'netPayable' => $netPayableSnapshot,
                'balanceAfter' => $newBalance,
                'paymentStatusAfter' => $newStatus,
                'paymentMethod' => $paymentMethod,
                'paymentDate' => $paymentDate,
                'studyPeriodLabel' => $studyPeriodLabel,
                'studyPeriodStart' => $studyPeriodStart ?: null,
                'studyPeriodEnd' => $studyPeriodEnd ?: null,
                'nextPaymentDate' => $nextPaymentDate ?: null,
                'referenceNo' => $referenceNo ?: null,
                'note' => $note ?: 'Tuition payment',
                'recordedBy' => $recordedBy,
                'txStatus' => 'Completed',
                'createdAt' => date('Y-m-d H:i:s')
            ]);

            http_response_code(201);
            echo json_encode([
                'success' => true,
                'message' => sprintf('Payment of $%.2f recorded successfully. Receipt %s issued.', $amountUsd, $receiptNo),
                'data' => array_merge($receiptData, [
                    'amountPaidTotal' => $newTotalPaid,
                    'studentPaymentStatus' => $newStatus,
                    'receipt' => $receiptData
                ])
            ]);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
    }

    /**
     * ACTION A — Save Fee Changes (updates student's agreed charges & writes audit trail).
     * NEVER creates a payment or receipt.
     */
    private function updateStudentFees(array $authUser): void {
        if (!$this->db) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database offline']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true);
        if (!is_array($input)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid JSON payload']);
            return;
        }

        $studentIdInput = trim((string)($input['studentId'] ?? $input['student_id'] ?? ''));
        $reason = trim((string)($input['reason'] ?? ''));
        $rawFeeItems = isset($input['feeItems']) && is_array($input['feeItems']) ? $input['feeItems'] : [];
        $rawDiscount = $input['discount'] ?? 0;

        if ($studentIdInput === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Student ID is required.']);
            return;
        }
        if ($reason === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'A reason is required when modifying student fee charges.']);
            return;
        }
        if (!is_numeric($rawDiscount) || (float)$rawDiscount < 0) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Discount cannot be negative.']);
            return;
        }

        // Validate & compute decimal-safe totals from feeItems on the server
        $sanitizedItems = [];
        $totalChargesCents = 0;
        $tuitionCents = 0;
        $bookCents = 0;
        $regCents = 0;
        $otherCents = 0;

        foreach ($rawFeeItems as $item) {
            if (!is_array($item)) continue;
            $qty = (int)($item['quantity'] ?? 1);
            $unitRaw = $item['unitPrice'] ?? $item['amount'] ?? 0;
            if ($qty < 0 || !is_numeric($unitRaw) || (float)$unitRaw < 0) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'Fee quantities and prices cannot be negative.']);
                return;
            }
            $unitCents = $this->toCents((float)$unitRaw);
            $rowCents = $qty * $unitCents;
            $key = trim((string)($item['key'] ?? 'custom'));
            $descEn = trim((string)($item['descriptionEn'] ?? $item['name'] ?? ''));
            $descKh = trim((string)($item['descriptionKh'] ?? $item['nameKhmer'] ?? ''));

            $totalChargesCents += $rowCents;
            if ($key === 'tuition') $tuitionCents += $rowCents;
            elseif ($key === 'book') $bookCents += $rowCents;
            elseif ($key === 'registration') $regCents += $rowCents;
            else $otherCents += $rowCents;

            $sanitizedItems[] = [
                'no' => count($sanitizedItems) + 1,
                'key' => $key,
                'descriptionEn' => $descEn,
                'descriptionKh' => $descKh,
                'quantity' => $qty,
                'unitPrice' => $this->fromCents($unitCents),
                'amount' => $this->fromCents($rowCents)
            ];
        }

        $discountCents = $this->toCents((float)$rawDiscount);
        if ($discountCents > $totalChargesCents) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Discount cannot exceed Total Charges.']);
            return;
        }

        $netPayableCents = max(0, $totalChargesCents - $discountCents);
        $netPayable = $this->fromCents($netPayableCents);
        $discountVal = $this->fromCents($discountCents);
        $itemsJson = json_encode($sanitizedItems, JSON_UNESCAPED_UNICODE);
        $changedBy = trim((string)($authUser['name'] ?? $authUser['username'] ?? 'Admin'));
        $activeFilter = $this->activePaymentFilter();

        $this->db->beginTransaction();
        try {
            $stuStmt = $this->db->prepare("SELECT id, student_id, name, tuition_fee, tuition_status FROM students WHERE id = ? OR student_id = ? LIMIT 1 FOR UPDATE");
            $stuStmt->execute([$studentIdInput, $studentIdInput]);
            $student = $stuStmt->fetch();
            if (!$student) {
                $this->db->rollBack();
                http_response_code(404);
                echo json_encode(['success' => false, 'error' => "Student '{$studentIdInput}' not found."]);
                return;
            }
            $studentId = $student['id'];

            // Sum confirmed (non-reversed) payments
            $paidStmt = $this->db->prepare("SELECT COALESCE(SUM(amount), 0) FROM student_payments WHERE student_id = ? AND {$activeFilter}");
            $paidStmt->execute([$studentId]);
            $totalPaidCents = $this->toCents((float)$paidStmt->fetchColumn());
            $totalPaid = $this->fromCents($totalPaidCents);

            $newBalanceCents = max(0, $netPayableCents - $totalPaidCents);
            $overpaymentCreditCents = max(0, $totalPaidCents - $netPayableCents);
            $newBalance = $this->fromCents($newBalanceCents);
            $overpaymentCredit = $this->fromCents($overpaymentCreditCents);

            if ($netPayableCents > 0 && $newBalanceCents <= 0) {
                $newStatus = 'Paid';
            } elseif ($totalPaidCents > 0) {
                $newStatus = 'Partial';
            } else {
                $newStatus = 'Unpaid';
            }

            // Lock latest invoice or create one if absent
            $invStmt = $this->db->prepare("SELECT * FROM invoices WHERE student_id = ? ORDER BY due_date DESC LIMIT 1 FOR UPDATE");
            $invStmt->execute([$studentId]);
            $invoice = $invStmt->fetch();

            $oldAmountDue = $invoice ? (float)$invoice['amount_due'] : (float)($student['tuition_fee'] ?? 0);
            $oldDiscount = $invoice ? (float)($invoice['discount'] ?? 0) : 0.00;
            $oldItemsJson = $invoice['fee_items_json'] ?? null;

            $hasInvFeeCols = (bool)$this->db->query("SHOW COLUMNS FROM `invoices` LIKE 'fee_items_json'")->fetch();

            if ($invoice) {
                $invoiceId = $invoice['id'];
                if ($hasInvFeeCols) {
                    $updInv = $this->db->prepare("
                        UPDATE invoices
                        SET amount_due = ?, amount_paid = ?, balance = ?, status = ?,
                            tuition_fee = ?, book_fee = ?, registration_fee = ?, other_fee = ?,
                            discount = ?, fee_items_json = ?, pricing_source = 'manual_adjustment'
                        WHERE id = ?
                    ");
                    $updInv->execute([
                        $netPayable, $totalPaid, $newBalance, $newStatus,
                        $this->fromCents($tuitionCents), $this->fromCents($bookCents),
                        $this->fromCents($regCents), $this->fromCents($otherCents),
                        $discountVal, $itemsJson, $invoiceId
                    ]);
                } else {
                    $updInv = $this->db->prepare("UPDATE invoices SET amount_due = ?, amount_paid = ?, balance = ?, status = ? WHERE id = ?");
                    $updInv->execute([$netPayable, $totalPaid, $newBalance, $newStatus, $invoiceId]);
                }
            } else {
                $invSuffix = strtoupper(substr(uniqid(), -6));
                $invoiceId = 'INV-CAM-' . date('Y') . '-' . $invSuffix;
                $invoiceNo = 'INV-' . date('Y') . '-' . $invSuffix;
                if ($hasInvFeeCols) {
                    $insInv = $this->db->prepare("
                        INSERT INTO invoices (
                            id, invoice_no, student_id, fee_type, tuition_fee, book_fee, registration_fee, other_fee,
                            discount, fee_items_json, pricing_source, term, academic_year,
                            amount_due, amount_paid, balance, due_date, status, notes
                        ) VALUES (?, ?, ?, 'Tuition Fee', ?, ?, ?, ?, ?, ?, 'manual_adjustment', 'Term 4', '2026-2027', ?, ?, ?, ?, ?, ?)
                    ");
                    $insInv->execute([
                        $invoiceId, $invoiceNo, $studentId,
                        $this->fromCents($tuitionCents), $this->fromCents($bookCents),
                        $this->fromCents($regCents), $this->fromCents($otherCents),
                        $discountVal, $itemsJson,
                        $netPayable, $totalPaid, $newBalance, date('Y-m-d', strtotime('+30 days')), $newStatus, $reason
                    ]);
                } else {
                    $insInv = $this->db->prepare("
                        INSERT INTO invoices (id, invoice_no, student_id, fee_type, term, academic_year, amount_due, amount_paid, balance, due_date, status, notes)
                        VALUES (?, ?, ?, 'Tuition Fee', 'Term 4', '2026-2027', ?, ?, ?, ?, ?, ?)
                    ");
                    $insInv->execute([$invoiceId, $invoiceNo, $studentId, $netPayable, $totalPaid, $newBalance, date('Y-m-d', strtotime('+30 days')), $newStatus, $reason]);
                }
            }

            // Update student's agreed tuition_fee & status
            $updStu = $this->db->prepare("UPDATE students SET tuition_fee = ?, tuition_status = ? WHERE id = ?");
            $updStu->execute([$netPayable, $newStatus, $studentId]);

            // Write student_fee_audit record
            try {
                $audStmt = $this->db->prepare("
                    INSERT INTO student_fee_audit (
                        student_id, invoice_id, old_amount_due, new_amount_due,
                        old_discount, new_discount, old_items_json, new_items_json,
                        reason, changed_by
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ");
                $audStmt->execute([
                    $studentId, $invoiceId, $oldAmountDue, $netPayable,
                    $oldDiscount, $discountVal, $oldItemsJson, $itemsJson,
                    $reason, $changedBy
                ]);
            } catch (Throwable $e) {
                // Non-blocking if audit table not migrated yet
            }

            $this->db->commit();

            echo json_encode([
                'success' => true,
                'message' => sprintf('Student fee charges updated to $%.2f (Remaining balance: $%.2f). No payment or receipt created.', $netPayable, $newBalance),
                'data' => [
                    'studentId' => $studentId,
                    'invoiceId' => $invoiceId,
                    'totalCharges' => $this->fromCents($totalChargesCents),
                    'discount' => $discountVal,
                    'netPayable' => $netPayable,
                    'totalPaid' => $totalPaid,
                    'outstandingBalance' => $newBalance,
                    'overpaymentCredit' => $overpaymentCredit,
                    'paymentStatus' => $newStatus,
                    'feeItems' => $sanitizedItems
                ]
            ]);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
    }

    /**
     * Audit-safe payment reversal (preserves receipt record & recalculates balances)
     */
    private function reversePayment(?string $id, array $authUser): void {
        if (!$id) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Payment ID is required']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true);
        $reason = is_array($input) ? trim((string)($input['reason'] ?? 'Authorized administrative reversal')) : 'Authorized administrative reversal';
        $reversedBy = trim((string)($authUser['name'] ?? $authUser['username'] ?? 'Admin'));

        $selStmt = $this->db->prepare("SELECT student_id, invoice_id FROM student_payments WHERE id = ? OR receipt_no = ? LIMIT 1");
        $selStmt->execute([$id, $id]);
        $payment = $selStmt->fetch();

        if (!$payment) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Payment record not found']);
            return;
        }

        $studentId = $payment['student_id'];
        $invoiceId = $payment['invoice_id'];
        $ext = $this->hasExtendedReceiptSchema();
        $activeFilter = $this->activePaymentFilter();

        $this->db->beginTransaction();
        try {
            if ($ext) {
                $revStmt = $this->db->prepare("
                    UPDATE student_payments
                    SET status = 'Reversed', reversed_at = NOW(), reversed_by = ?, reversal_reason = ?
                    WHERE id = ? OR receipt_no = ?
                ");
                $revStmt->execute([$reversedBy, $reason, $id, $id]);
            } else {
                $delStmt = $this->db->prepare("DELETE FROM student_payments WHERE id = ? OR receipt_no = ?");
                $delStmt->execute([$id, $id]);
            }

            if ($invoiceId) {
                $invSumStmt = $this->db->prepare("SELECT COALESCE(SUM(amount), 0) FROM student_payments WHERE invoice_id = ? AND {$activeFilter}");
                $invSumStmt->execute([$invoiceId]);
                $invPaidCents = $this->toCents((float)$invSumStmt->fetchColumn());

                $invDueStmt = $this->db->prepare("SELECT amount_due FROM invoices WHERE id = ?");
                $invDueStmt->execute([$invoiceId]);
                $invDueCents = $this->toCents((float)$invDueStmt->fetchColumn());

                $invBalCents = max(0, $invDueCents - $invPaidCents);
                $invStat = ($invBalCents <= 0 && $invDueCents > 0) ? 'Paid' : ($invPaidCents > 0 ? 'Partial' : 'Unpaid');

                $updInv = $this->db->prepare("UPDATE invoices SET amount_paid = ?, balance = ?, status = ? WHERE id = ?");
                $updInv->execute([$this->fromCents($invPaidCents), $this->fromCents($invBalCents), $invStat, $invoiceId]);
            }

            $stuSumStmt = $this->db->prepare("SELECT COALESCE(SUM(amount), 0) FROM student_payments WHERE student_id = ? AND {$activeFilter}");
            $stuSumStmt->execute([$studentId]);
            $stuPaidCents = $this->toCents((float)$stuSumStmt->fetchColumn());

            $stuFeeStmt = $this->db->prepare("SELECT tuition_fee FROM students WHERE id = ?");
            $stuFeeStmt->execute([$studentId]);
            $stuFeeCents = $this->toCents((float)$stuFeeStmt->fetchColumn());

            $stuStat = ($stuPaidCents >= $stuFeeCents && $stuFeeCents > 0) ? 'Paid' : ($stuPaidCents > 0 ? 'Partial' : 'Unpaid');
            $updStu = $this->db->prepare("UPDATE students SET tuition_status = ? WHERE id = ?");
            $updStu->execute([$stuStat, $studentId]);

            $this->db->commit();
            echo json_encode(['success' => true, 'message' => 'Payment reversed and balances recalculated cleanly.']);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
    }
}

$controller = new PaymentController();
$controller->handleRequest();
