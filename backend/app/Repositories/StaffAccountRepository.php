<?php

namespace App\Repositories;

use App\Support\Database;
use PDO;

final class StaffAccountRepository
{
    public function __construct(private readonly Database $database)
    {
    }

    public function findByUsername(string $username, bool $forUpdate = false): ?array
    {
        $sql = 'SELECT user_id, role_id, username, password_hash,
                       is_active, must_change_password,
                       failed_login_attempts, locked_until,
                       (locked_until > CURRENT_TIMESTAMP) AS is_locked
                FROM users
                WHERE username = :username';

        if ($forUpdate) {
            $sql .= ' FOR UPDATE';
        }

        $statement = $this->database->connection()->prepare($sql);
        $statement->execute(['username' => $username]);

        $account = $statement->fetch(PDO::FETCH_ASSOC);

        return $account === false ? null : $account;
    }

    public function saveLoginAttempts(int $userId, int $attempts, bool $lock): void
    {
        $statement = $this->database->connection()->prepare(
            'UPDATE users
             SET failed_login_attempts = :attempts,
                 locked_until = CASE
                     WHEN :should_lock = 1
                     THEN DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 15 MINUTE)
                     ELSE NULL
                 END
             WHERE user_id = :user_id'
        );

        $statement->execute([
            'attempts' => $attempts,
            'should_lock' => $lock ? 1 : 0,
            'user_id' => $userId,
        ]);
    }
}