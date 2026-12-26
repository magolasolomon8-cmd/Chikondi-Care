<?php

namespace App\Http\Middleware;

use App\Support\Database;
use Closure;
use Illuminate\Http\Request;
use PDO;
use Symfony\Component\HttpFoundation\Response;

final class RequireStaffSession
{
    public function __construct(private readonly Database $database)
    {
    }

    public function handle(Request $request, Closure $next): Response
    {
        $session = $request->session();
        $userId = $session->get('staff_user_id');

        if (!is_int($userId)) {
            return response()->json(['message' => 'Sign in to continue.'], 401);
        }

        $statement = $this->database->connection()->prepare(
            'SELECT user_id, username, password_hash, is_active, must_change_password
             FROM users
             WHERE user_id = :user_id'
        );
        $statement->execute(['user_id' => $userId]);
        $account = $statement->fetch(PDO::FETCH_ASSOC);

        $stamp = $session->get('staff_stamp');
        if ($account === false
            || !is_string($stamp)
            || !hash_equals(hash_hmac('sha256', $account['password_hash'], (string) config('app.key')), $stamp)
            || (int) $account['is_active'] !== 1
            || (int) $account['must_change_password'] !== 0) {
            $session->invalidate();
            $session->regenerateToken();

            return response()->json([
                'message' => 'Your session has ended. Sign in again.',
            ], 401);
        }

        unset($account['password_hash']);
        $request->attributes->set('staff_account', $account);

        return $next($request);
    }
}