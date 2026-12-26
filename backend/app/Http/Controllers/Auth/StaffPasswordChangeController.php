<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use PDO;

final class StaffPasswordChangeController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        // Two cases: a first login with a temporary password (FR-AUTH-005),
        // or a signed-in staff member changing their password (FR-AUTH-004).
        $pendingId = $request->session()->get('staff_password_change_user_id');
        $firstLogin = is_int($pendingId);
        $userId = $firstLogin ? $pendingId : $request->session()->get('staff_user_id');
        $stamp = $request->session()->get('staff_stamp');

        if (!is_int($userId)) {
            return response()->json(['message' => 'Sign in to continue.'], 401);
        }

        $input = $request->validate([
            'current_password' => ['required', 'string', 'max:72'],
            'password' => ['required', 'string', 'min:12', 'max:72', 'confirmed'],
        ]);

        if (strlen($input['password']) > 72 || str_contains($input['password'], "\0")) {
            throw ValidationException::withMessages([
                'password' => 'Use a password of at most 72 bytes with no null characters.',
            ]);
        }

        DB::transaction(function () use ($database, $auditLogger, $userId, $input, $firstLogin, $stamp): void {
            $pdo = $database->connection();

            $lookup = $pdo->prepare(
                'SELECT password_hash, is_active, must_change_password
                 FROM users
                 WHERE user_id = :user_id
                 FOR UPDATE'
            );
            $lookup->execute(['user_id' => $userId]);
            $account = $lookup->fetch(PDO::FETCH_ASSOC);

            if ($account === false
                || (int) $account['is_active'] !== 1
                || (int) $account['must_change_password'] !== ($firstLogin ? 1 : 0)) {
                abort(403, 'This password-change session is no longer valid.');
            }

            // A signed-in session must still match the current password.
            if (!$firstLogin && (!is_string($stamp) || !hash_equals(
                hash_hmac('sha256', $account['password_hash'], (string) config('app.key')),
                $stamp
            ))) {
                abort(401, 'Your session has ended. Sign in again.');
            }

            if (strlen($input['current_password']) > 72
                || str_contains($input['current_password'], "\0")
                || !password_verify($input['current_password'], $account['password_hash'])) {
                throw ValidationException::withMessages([
                    'current_password' => 'The current password is incorrect.',
                ]);
            }

            if (password_verify($input['password'], $account['password_hash'])) {
                throw ValidationException::withMessages([
                    'password' => 'Choose a password different from your current one.',
                ]);
            }

            $update = $pdo->prepare(
                'UPDATE users
                 SET password_hash = :password_hash, must_change_password = 0
                 WHERE user_id = :user_id'
            );
            $update->execute([
                'password_hash' => password_hash($input['password'], PASSWORD_BCRYPT),
                'user_id' => $userId,
            ]);

            $auditLogger->record($userId, 'PASSWORD_CHANGED');
        });

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'message' => 'Password changed. Sign in with your new password.',
        ]);
    }
}