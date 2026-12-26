<?php

namespace App\Http\Controllers\Staff;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use PDOException;

final class StaffUserStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $input = $request->validate([
            'full_name' => ['required', 'string', 'max:150'],
            // The username column holds the staff member's email address.
            'username' => ['required', 'string', 'email', 'max:80'],
            'role_id' => ['required', 'integer', 'exists:roles,role_id'],
            'password' => ['required', 'string', 'min:12', 'max:72'],
        ]);

        if (strlen($input['password']) > 72 || str_contains($input['password'], "\0")) {
            throw ValidationException::withMessages([
                'password' => 'Use at most 72 bytes with no null characters.',
            ]);
        }

        $actorId = (int) $request->attributes->get('staff_account')['user_id'];
        $passwordHash = password_hash($input['password'], PASSWORD_BCRYPT);

        $userId = DB::transaction(function () use (
            $database, $auditLogger, $input, $actorId, $passwordHash
        ): int {
            $pdo = $database->connection();

            $statement = $pdo->prepare(
                'INSERT INTO users (
                    role_id, full_name, username, password_hash,
                    is_active, must_change_password
                ) VALUES (
                    :role_id, :full_name, :username, :password_hash, 1, 1
                )'
            );

            try {
                $statement->execute([
                    'role_id' => (int) $input['role_id'],
                    'full_name' => $input['full_name'],
                    'username' => $input['username'],
                    'password_hash' => $passwordHash,
                ]);
            } catch (PDOException $exception) {
                if ((int) ($exception->errorInfo[1] ?? 0) === 1062) {
                    throw ValidationException::withMessages([
                        'username' => 'This email address is already in use.',
                    ]);
                }

                throw $exception;
            }

            $userId = (int) $pdo->lastInsertId();
            $auditLogger->record($actorId, 'STAFF_CREATED', 'user', $userId);

            return $userId;
        });

        return response()->json([
            'message' => 'Staff account created.',
            'user_id' => $userId,
            'username' => $input['username'],
            'must_change_password' => true,
        ], 201);
    }
}