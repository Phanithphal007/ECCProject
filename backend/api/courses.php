<?php
/**
 * ECC EduManage — English Curriculum Courses & Public Enrollment API
 * Compatible with Local Development (XAMPP) & Production (InfinityFree Shared Hosting)
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../utils/Response.php';
require_once __DIR__ . '/../utils/Validator.php';

$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? null;
$id = $_GET['id'] ?? null;

// Helper to format course record with camelCase & snake_case support
function formatCourse(array $row): array {
    $objectives = is_string($row['objectives'] ?? null) 
        ? json_decode($row['objectives'], true) 
        : ($row['objectives'] ?? []);
    if (!is_array($objectives)) {
        $objectives = [];
    }

    $curriculum = is_string($row['curriculum'] ?? null) 
        ? json_decode($row['curriculum'], true) 
        : ($row['curriculum'] ?? []);
    if (!is_array($curriculum)) {
        $curriculum = [];
    }

    return [
        'id' => $row['id'],
        'slug' => $row['slug'],
        'code' => $row['code'],
        'name' => $row['name'],
        'name_khmer' => $row['name_khmer'],
        'nameKhmer' => $row['name_khmer'],
        'category' => $row['category'],
        'level' => $row['level'],
        'duration' => $row['duration'],
        'monthly_price' => (float)$row['monthly_price'],
        'monthlyPrice' => (int)$row['monthly_price'],
        'price_note' => $row['price_note'],
        'priceNote' => $row['price_note'],
        'featured' => (bool)$row['featured'],
        'rating' => (float)$row['rating'],
        'enrolled_count' => (int)$row['enrolled_count'],
        'enrolledCount' => (int)$row['enrolled_count'],
        'badge' => $row['badge'],
        'image' => $row['image'],
        'description' => $row['description'],
        'objectives' => $objectives,
        'curriculum' => $curriculum,
        'suitable_age' => $row['suitable_age'],
        'suitableAge' => $row['suitable_age'],
        'schedule_options' => $row['schedule_options'],
        'scheduleOptions' => $row['schedule_options'],
        'created_at' => $row['created_at'] ?? null,
        'updated_at' => $row['updated_at'] ?? null,
    ];
}

switch ($method) {
    case 'GET':
        // Case 1: Course Detail by ID or Slug
        if ($action === 'detail' || ($id && $action !== 'featured' && $action !== 'list')) {
            $lookup = $id ?? $_GET['slug'] ?? '';
            if (empty($lookup)) {
                Response::validationError(['id' => 'Course ID or Slug is required.']);
            }

            $stmt = $pdo->prepare("SELECT * FROM courses WHERE id = :id OR slug = :slug LIMIT 1");
            $stmt->execute([':id' => $lookup, ':slug' => $lookup]);
            $course = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$course) {
                Response::notFound("Course '{$lookup}' not found.");
            }

            Response::success(formatCourse($course), "Course details retrieved successfully.");
        }

        // Case 2: Featured Courses for Landing Page
        if ($action === 'featured') {
            $stmt = $pdo->query("SELECT * FROM courses WHERE featured = 1 ORDER BY id ASC");
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $formatted = array_map('formatCourse', $rows);
            Response::success($formatted, "Featured courses retrieved successfully.");
        }

        // Case 3: All Courses List (Default)
        $stmt = $pdo->query("SELECT * FROM courses ORDER BY id ASC");
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $formatted = array_map('formatCourse', $rows);
        Response::success($formatted, "Courses retrieved successfully.");
        break;

    case 'POST':
        // Enrollment Inquiry Submission
        $raw = file_get_contents('php://input');
        $input = json_decode($raw, true) ?? $_POST;

        $parentName = trim($input['parentName'] ?? $input['parent_name'] ?? '');
        $phone = trim($input['phone'] ?? '');
        $email = trim($input['email'] ?? '');
        $childName = trim($input['childName'] ?? $input['child_name'] ?? '');
        $childAge = trim((string)($input['childAge'] ?? $input['child_age'] ?? ''));
        $courseName = trim($input['courseName'] ?? $input['course_name'] ?? '');
        $preferredShift = trim($input['preferredShift'] ?? $input['preferred_shift'] ?? 'Morning (8:00 AM - 10:00 AM)');
        $englishLevel = trim($input['englishLevel'] ?? $input['english_level'] ?? 'Complete Beginner');
        $notes = trim($input['notes'] ?? '');

        // Validation
        $errors = [];
        if (empty($parentName)) {
            $errors['parentName'] = 'Parent or Guardian name is required.';
        }
        if (empty($phone)) {
            $errors['phone'] = 'Contact phone number is required.';
        }
        if (empty($childName)) {
            $errors['childName'] = 'Child / Student name is required.';
        }
        if (empty($courseName)) {
            $errors['courseName'] = 'Desired course program is required.';
        }

        if (!empty($errors)) {
            Response::validationError($errors);
        }

        // Generate clean unique Inquiry ID (e.g. INQ-202611-ABCD)
        $inquiryId = 'INQ-' . date('Ym') . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 5));

        $stmt = $pdo->prepare("
            INSERT INTO inquiries (
                id, parent_name, phone, email, child_name, child_age,
                course_name, preferred_shift, english_level, notes, status, created_at, updated_at
            ) VALUES (
                :id, :parent_name, :phone, :email, :child_name, :child_age,
                :course_name, :preferred_shift, :english_level, :notes, 'New', NOW(), NOW()
            )
        ");

        $stmt->execute([
            ':id' => $inquiryId,
            ':parent_name' => $parentName,
            ':phone' => $phone,
            ':email' => !empty($email) ? $email : null,
            ':child_name' => $childName,
            ':child_age' => !empty($childAge) ? $childAge : null,
            ':course_name' => $courseName,
            ':preferred_shift' => $preferredShift,
            ':english_level' => $englishLevel,
            ':notes' => !empty($notes) ? $notes : null,
        ]);

        $confirmationMsg = "Thank you, {$parentName}! Your inquiry for {$childName} has been received. Our ECC Academic team will contact you at {$phone} shortly.";

        Response::created([
            'inquiryId' => $inquiryId,
            'id' => $inquiryId,
            'parentName' => $parentName,
            'childName' => $childName,
            'courseName' => $courseName,
            'phone' => $phone,
            'status' => 'New',
            'message' => $confirmationMsg,
        ], "Application received successfully.");
        break;

    default:
        Response::error('Method not allowed', 405);
}
