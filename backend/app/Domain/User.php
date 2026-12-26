<?php

namespace App\Domain;

use App\Exceptions\AuthorizationException;
use InvalidArgumentException;
use PDO;

// The base class for every staff member.
abstract class User
{
    public function __construct(
        protected readonly int $userId,
        protected readonly string $fullName,
    ) {
    }

    // Each role class says which role it is.
    abstract public function roleCode(): string;

    public function userId(): int
    {
        return $this->userId;
    }

    public function fullName(): string
    {
        return $this->fullName;
    }

    // Checks the role_permissions table and throws if the permission is missing.
    public function authorise(PDO $pdo, string $permission): void
    {
        $query = $pdo->prepare(
            'SELECT 1
             FROM users AS u
             JOIN role_permissions AS rp ON rp.role_id = u.role_id
             JOIN permissions AS p ON p.permission_id = rp.permission_id
             WHERE u.user_id = :user_id
               AND u.is_active = 1
               AND u.must_change_password = 0
               AND p.permission_code = :permission'
        );
        $query->execute(['user_id' => $this->userId, 'permission' => $permission]);

        if ($query->fetchColumn() === false) {
            throw new AuthorizationException('Permission denied.');
        }
    }

    // Builds the right class from a database row.
    public static function fromRow(array $row): self
    {
        $id = (int) $row['user_id'];
        $name = (string) $row['full_name'];

        return match ($row['role_code']) {
            'ADMINISTRATOR' => new Administrator($id, $name),
            'RECEPTIONIST' => new Receptionist($id, $name),
            'HEALTH_CARE_ATTENDANT' => new Attendant($id, $name),
            'PHARMACIST' => new Pharmacist($id, $name),
            'ACCOUNTANT' => new Accountant($id, $name),
            'DOCTOR' => Doctor::fromRow($row),
            default => throw new InvalidArgumentException('Unknown staff role.'),
        };
    }
}