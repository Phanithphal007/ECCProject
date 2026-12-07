<?php
/**
 * ECC EduManage — Server-Side Request Validator & Sanitizer
 * Validates incoming payloads and preserves multilingual Khmer and English inputs.
 */

declare(strict_types=1);

class Validator {
    private array $data;
    private array $errors = [];

    public function __construct(array $data) {
        $this->data = $data;
    }

    /**
     * Factory method to create and execute validation in one call.
     */
    public static function make(array $data, array $rules): self {
        $instance = new self($data);
        $instance->validate($rules);
        return $instance;
    }

    public function fails(): bool {
        return !empty($this->errors);
    }

    public function errors(): array {
        return $this->errors;
    }

    /**
     * Get validated data or decoded JSON body safely.
     */
    public static function getJsonInput(): array {
        $raw = file_get_contents('php://input');
        if (empty($raw)) {
            return [];
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : [];
    }

    /**
     * Sanitize string while preserving all Khmer Unicode glyphs and standard punctuation.
     */
    public static function sanitizeString(?string $str): string {
        if ($str === null || $str === '') {
            return '';
        }
        // Normalize Unicode spaces and linebreaks
        $clean = trim($str);
        // Strip dangerous control/null bytes
        $clean = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $clean);
        return (string)$clean;
    }

    /**
     * Validate data against specified rules.
     * Example: ['name' => 'required|min:2', 'student_id' => 'required|digits:6']
     */
    public function validate(array $rules): bool {
        $this->errors = [];

        foreach ($rules as $field => $ruleString) {
            $ruleList = explode('|', $ruleString);
            $val = $this->data[$field] ?? null;

            foreach ($ruleList as $rule) {
                $params = [];
                if (str_contains($rule, ':')) {
                    [$ruleName, $paramStr] = explode(':', $rule, 2);
                    $params = explode(',', $paramStr);
                } else {
                    $ruleName = $rule;
                }

                $this->applyRule($field, $val, $ruleName, $params);
            }
        }

        return empty($this->errors);
    }

    public function getErrors(): array {
        return $this->errors;
    }

    public function getFirstError(): ?string {
        foreach ($this->errors as $fieldErrors) {
            if (!empty($fieldErrors)) {
                return $fieldErrors[0];
            }
        }
        return null;
    }

    private function applyRule(string $field, mixed $val, string $rule, array $params): void {
        switch ($rule) {
            case 'required':
                if ($val === null || (is_string($val) && trim($val) === '') || (is_array($val) && empty($val))) {
                    $this->addError($field, "The {$field} field is required.");
                }
                break;

            case 'numeric':
                if ($val !== null && $val !== '' && !is_numeric($val)) {
                    $this->addError($field, "The {$field} must be numeric.");
                }
                break;

            case 'digits':
                $len = (int)($params[0] ?? 6);
                if ($val !== null && $val !== '') {
                    $digitsOnly = preg_replace('/\D/', '', (string)$val);
                    if (strlen($digitsOnly) !== $len) {
                        $this->addError($field, "The {$field} must be exactly {$len} digits.");
                    }
                }
                break;

            case 'email':
                if ($val !== null && $val !== '' && !filter_var($val, FILTER_VALIDATE_EMAIL)) {
                    $this->addError($field, "The {$field} must be a valid email address.");
                }
                break;

            case 'min':
                $min = (int)($params[0] ?? 1);
                if ($val !== null && $val !== '') {
                    $len = is_string($val) ? mb_strlen($val, 'UTF-8') : (is_array($val) ? count($val) : (float)$val);
                    if ($len < $min) {
                        $this->addError($field, "The {$field} must be at least {$min} characters.");
                    }
                }
                break;

            case 'max':
                $max = (int)($params[0] ?? 255);
                if ($val !== null && $val !== '') {
                    $len = is_string($val) ? mb_strlen($val, 'UTF-8') : (is_array($val) ? count($val) : (float)$val);
                    if ($len > $max) {
                        $this->addError($field, "The {$field} must not exceed {$max} characters.");
                    }
                }
                break;

            case 'in':
                if ($val !== null && $val !== '' && !in_array((string)$val, $params, true)) {
                    $this->addError($field, "The {$field} must be one of: " . implode(', ', $params));
                }
                break;

            case 'date':
                if ($val !== null && $val !== '') {
                    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$val) || !strtotime((string)$val)) {
                        $this->addError($field, "The {$field} must be a valid date format (YYYY-MM-DD).");
                    }
                }
                break;
        }
    }

    private function addError(string $field, string $message): void {
        if (!isset($this->errors[$field])) {
            $this->errors[$field] = [];
        }
        $this->errors[$field][] = $message;
    }
}

