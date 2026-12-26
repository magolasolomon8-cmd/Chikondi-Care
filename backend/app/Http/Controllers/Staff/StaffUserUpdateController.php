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

final class StaffUserUpdateController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $userId,
    ): JsonResponse {
        $input = $request->validate([
            'full_name' => ['required_without:role_id', 'string', 'max:150'],
            'role_id' => ['required_without:full_name', 'integer', 'exists:roles,role_id'],
        ]);

        $actor = $request->attributes->get('staff_account');

        $account = DB::transaction(function () use ($database, $auditLogger, $input, $actor, $userId): array {
            $pdo = $database->connection();

            $lookup = $pdo->prepare(
                'SELECT full_name, role_id FROM users WHERE user_id = :user_id FOR UPDATE'
            );
            $lookup->execute(['user_id' => $userId]);
            $current = $lookup->fetch(PDO::FETCH_ASSOC);

            abort_if($current === false, 404, 'Staff account not found.');

            $name = $input['full_name'] ?? $current['full_name'];
            $roleId = (int) ($input['role_id'] ?? $current['role_id']);
            $roleChanged = $roleId !== (int) $current['role_id'];

            if ($roleChanged) {
                if ((int) $actor['user_id'] === (int) $userId) {
                    throw ValidationException::withMessages([
                        'role_id' => 'You cannot change your own role.',
                    ]);
                }

                $doctor = $pdo->prepare('SELECT 1 FROM doctors WHERE user_id = :user_id');
                $doctor->execute(['user_id' => $userId]);

                if ($doctor->fetchColumn() !== false) {
                    throw ValidationException::withMessages([
                        'role_id' => 'This account has a doctor profile, so its role cannot change. Deactivate it and create a new account.',
                    ]);
                }
            }

            if ($name !== $current['full_name'] || $roleChanged) {
                $update = $pdo->prepare(
                    'UPDATE users SET full_name = :full_name, role_id = :role_id WHERE user_id = :user_id'
                );
                $update->execute([
                    'full_name' => $name,
                    'role_id' => $roleId,
                    'user_id' => $userId,
                ]);

                $auditLogger->record(
                    (int) $actor['user_id'],
                    $roleChanged ? 'STAFF_ROLE_UPDATED' : 'STAFF_NAME_UPDATED',
                    'user',
                    (int) $userId,
                );
            }

            return ['user_id' => (int) $userId, 'full_name' => $name, 'role_id' => $roleId];
        });

        return response()->json([
            'message' => 'Staff profile saved.',
            'data' => $account,
        ]);
    }
}