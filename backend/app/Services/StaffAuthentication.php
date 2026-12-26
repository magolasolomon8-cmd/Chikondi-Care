<?php

namespace App\Services;

use App\Repositories\StaffAccountRepository;
use Illuminate\Support\Facades\DB;

final class StaffAuthentication
{
    private const MAX_FAILED_ATTEMPTS = 5;

    public function __construct(private readonly StaffAccountRepository $accounts)
    {
    }

    public function verifyCredentials(string $username, string $password): ?array
    {
        return DB::transaction(function () use ($username, $password): ?array {
            $account = $this->accounts->findByUsername($username, forUpdate: true);

            if ($account === null
                || (int) $account['is_active'] !== 1
                || (bool) $account['is_locked']) {
                return null;
            }

            $userId = (int) $account['user_id'];

            if (!password_verify($password, $account['password_hash'])) {
                $previousAttempts = $account['locked_until'] === null
                    ? (int) $account['failed_login_attempts']
                    : 0;

                $attempts = $previousAttempts + 1;

                $this->accounts->saveLoginAttempts(
                    $userId,
                    $attempts,
                    $attempts >= self::MAX_FAILED_ATTEMPTS
                );

                return null;
            }

            $this->accounts->saveLoginAttempts($userId, 0, false);

            return [
                'user_id' => $userId,
                'session_stamp' => hash_hmac('sha256', $account['password_hash'], (string) config('app.key')),
                'role_id' => (int) $account['role_id'],
                'username' => $account['username'],
                'must_change_password' => (bool) $account['must_change_password'],
            ];
        });
    }
}