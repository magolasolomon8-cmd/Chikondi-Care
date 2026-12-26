<?php

namespace App\Http\Controllers\Staff;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use PDO;

final class StaffRecoveryController extends Controller
{
    public function __construct(private Database $database, private AuditLogger $audit)
    {
    }

    public function reset(Request $request, string $userId): JsonResponse
    {
        return $this->recover($request, (int) $userId, true);
    }

    public function unlock(Request $request, string $userId): JsonResponse
    {
        return $this->recover($request, (int) $userId, false);
    }

    private function recover(Request $request, int $target, bool $reset): JsonResponse
    {
        $actor = (int) $request->attributes->get('staff_account')['user_id'];
        abort_if($actor === $target, 403, 'You cannot use this action on your own account.');
        $input = $request->validate([
            'current_password' => ['required', 'string', 'max:72'],
            'username' => ['required', 'string', 'max:80'],
        ]);

        $data = DB::transaction(function () use ($actor, $target, $reset, $input, $request) {
            $pdo = $this->database->connection();
            $query = $pdo->prepare(
                'SELECT u.user_id, u.username, u.is_active, u.must_change_password,
                        u.password_hash, r.role_code,
                        CASE WHEN u.locked_until > CURRENT_TIMESTAMP THEN 1 ELSE 0 END AS is_locked
                 FROM users u JOIN roles r ON r.role_id = u.role_id
                 WHERE u.user_id IN (?, ?) ORDER BY u.user_id FOR UPDATE'
            );
            $query->execute([$actor, $target]);
            $people = [];
            foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $person) {
                $people[(int) $person['user_id']] = $person;
            }

            $admin = $people[$actor] ?? null;
            abort_unless($admin && $admin['role_code'] === 'ADMINISTRATOR'
                && (int) $admin['is_active'] === 1 && !(int) $admin['must_change_password']
                && !(int) $admin['is_locked']
                && hash_equals(hash_hmac('sha256', $admin['password_hash'], (string) config('app.key')),
                    (string) $request->session()->get('staff_stamp')), 403, 'Administrator access required.');

            $password = $input['current_password'];
            if (strlen($password) > 72 || str_contains($password, "\0") ||
                !password_verify($password, $admin['password_hash'])) {
                throw ValidationException::withMessages(['current_password' => 'Your administrator password is incorrect.']);
            }

            $staff = $people[$target] ?? null;
            if (!$staff || !(int) $staff['is_active'] || $staff['username'] !== $input['username']) {
                throw ValidationException::withMessages(['username' => 'The account changed. Cancel and refresh the staff list.']);
            }
            if ($staff['role_code'] === 'ADMINISTRATOR') {
                throw ValidationException::withMessages(['username' => 'Administrator accounts require separate recovery.']);
            }
            if (!$reset && !(int) $staff['is_locked']) {
                throw ValidationException::withMessages(['username' => 'This account is already unlocked. Cancel and refresh.']);
            }

            $response = ['user_id' => $target, 'is_locked' => 0];
            if ($reset) {
                $temporary = bin2hex(random_bytes(12));
                $pdo->prepare('UPDATE users SET password_hash = ?, must_change_password = 1,
                    failed_login_attempts = 0, locked_until = NULL WHERE user_id = ?')
                    ->execute([password_hash($temporary, PASSWORD_BCRYPT), $target]);
                $response['temporary_password'] = $temporary;
                $response['must_change_password'] = 1;
            } else {
                $pdo->prepare('UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE user_id = ?')
                    ->execute([$target]);
            }
            $this->audit->record($actor, $reset ? 'STAFF_PASSWORD_RESET' : 'STAFF_UNLOCKED', 'user', $target);
            return $response;
        }, 3);

        return response()->json(['data' => $data])->header('Cache-Control', 'private, no-store');
    }
}
