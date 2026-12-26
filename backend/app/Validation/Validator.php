<?php

namespace App\Validation;

use App\Exceptions\ValidationException;
use App\Support\MalawiMobileNumber;
use DateTimeImmutable;
use InvalidArgumentException;
use PDO;

// Reusable server-side validation. Only fields that have rules are returned,
// so unexpected input is ignored (whitelisting).
final class Validator
{
    public function __construct(
        private readonly array $data,
        private readonly ?PDO $pdo = null,
    ) {
    }

    /**
     * @param array<string, list<string>> $rules for example ['full_name' => ['required', 'max:150']]
     * @throws ValidationException
     */
    public function validate(array $rules): array
    {
        $clean = [];
        $errors = [];

        foreach ($rules as $field => $fieldRules) {
            $value = $this->sanitise(data_get($this->data, $field));
            $label = ucfirst(str_replace(['.', '_'], ' ', $field));

            if ($value === '') {
                if (in_array('required', $fieldRules, true)) {
                    $errors[$field] = ["{$label} is required."];
                }

                continue;
            }

            foreach ($fieldRules as $rule) {
                [$name, $option] = array_pad(explode(':', $rule, 2), 2, '');
                $message = $this->check($name, $option, $value, $label);

                // One message per field: stop at the first broken rule.
                if ($message !== null) {
                    $errors[$field] = [$message];
                    continue 2;
                }
            }

            data_set($clean, $field, $value);
        }

        if ($errors !== []) {
            throw new ValidationException($errors);
        }

        return $clean;
    }

    // Removes surrounding spaces and hidden control characters.
    private function sanitise(mixed $value): string
    {
        if (!is_scalar($value) || !mb_check_encoding((string) $value, 'UTF-8')) {
            return '';
        }

        return trim((string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', (string) $value));
    }

    private function check(string $rule, string $option, string $value, string $label): ?string
    {
        return match ($rule) {
            'required' => null,
            'email' => filter_var($value, FILTER_VALIDATE_EMAIL) ? null : "{$label} must be a valid email address.",
            'phone' => preg_match(substr(MalawiMobileNumber::RULE, strlen('regex:')), $value) ? null : MalawiMobileNumber::MESSAGE,
            'date' => $this->isDate($value) ? null : "{$label} must be a real date.",
            'not_future' => $value <= $this->today() ? null : "{$label} cannot be in the future.",
            'not_past' => $value >= $this->today() ? null : "{$label} cannot be in the past.",
            'integer' => ctype_digit($value) ? null : "{$label} must be a whole number.",
            'numeric' => is_numeric($value) ? null : "{$label} must be a number.",
            'range' => $this->inRange($value, $option) ? null : "{$label} is outside the allowed range.",
            'min' => mb_strlen($value) >= (int) $option ? null : "{$label} needs at least {$option} characters.",
            'max' => mb_strlen($value) <= (int) $option ? null : "{$label} allows at most {$option} characters.",
            'in' => in_array($value, explode(',', $option), true) ? null : "Choose a listed option for {$label}.",
            'regex' => preg_match($option, $value) ? null : "{$label} has the wrong format.",
            'unique' => $this->isUnique($value, $option) ? null : "{$label} is already in use.",
            default => throw new InvalidArgumentException("Unknown validation rule: {$rule}"),
        };
    }

    private function today(): string
    {
        return now('Africa/Blantyre')->toDateString();
    }

    private function isDate(string $value): bool
    {
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);

        return $date !== false && $date->format('Y-m-d') === $value;
    }

    private function inRange(string $value, string $option): bool
    {
        [$minimum, $maximum] = explode(',', $option);

        return is_numeric($value) && $value >= (float) $minimum && $value <= (float) $maximum;
    }

    // Option format: table,column. Names come from our code, never from users.
    private function isUnique(string $value, string $option): bool
    {
        [$table, $column] = explode(',', $option);

        if ($this->pdo === null || !preg_match('/^[a-z_]+$/', $table . $column)) {
            throw new InvalidArgumentException('The unique rule is not set up correctly.');
        }

        $query = $this->pdo->prepare("SELECT 1 FROM {$table} WHERE {$column} = :value LIMIT 1");
        $query->execute(['value' => $value]);

        return $query->fetchColumn() === false;
    }
}