<?php

namespace App\Http\Controllers\Staff;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PDO;

final class StaffUserStatusController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $userId,
    ): JsonResponse {
        $input = $request->validate([
            'is_active' => ['required', 'boolean'],
        ]);

        $targetId = (int) $userId;
        $actor = $request->attributes->get('staff_account');
        $actorId = (int) $actor['user_id'];
        $newStatus = (int) $input['is_active'];

        abort_if(
            $actorId === $targetId && $newStatus === 0,
            422,
            'You cannot deactivate your own account.'
        );

        DB::transaction(function () use (
            $database, $auditLogger, $actorId, $targetId, $newStatus
        ): void {
            $pdo = $database->connection();

            // Serialize status changes so simultaneous requests cannot disable
            // the final active Administrator.
            $adminRoleId = $pdo->query(
                "SELECT role_id FROM roles
                 WHERE role_code = 'ADMINISTRATOR'
                 FOR UPDATE"
            )->fetchColumn();

            abort_if($adminRoleId === false, 500, 'Administrator role is missing.');

            $lookup = $pdo->prepare(
                'SELECT role_id, is_active
                 FROM users
                 WHERE user_id = :user_id
                 FOR UPDATE'
            );
            $lookup->execute(['user_id' => $targetId]);
            $target = $lookup->fetch(PDO::FETCH_ASSOC);

            abort_if($target === false, 404, 'Staff account not found.');

            if ((int) $target['is_active'] === $newStatus) {
                return;
            }

            if ($newStatus === 0 && (int) $target['role_id'] === (int) $adminRoleId) {
                $count = $pdo->prepare(
                    'SELECT COUNT(*) FROM users
                     WHERE role_id = :role_id AND is_active = 1'
                );
                $count->execute(['role_id' => $adminRoleId]);

                abort_if(
                    (int) $count->fetchColumn() <= 1,
                    422,
                    'At least one Administrator must remain active.'
                );
            }

            $update = $pdo->prepare(
                'UPDATE users SET is_active = :is_active
                 WHERE user_id = :user_id'
            );
            $update->execute([
                'is_active' => $newStatus,
                'user_id' => $targetId,
            ]);

            $auditLogger->record(
                $actorId,
                $newStatus === 1 ? 'STAFF_ACTIVATED' : 'STAFF_DEACTIVATED',
                'user',
                $targetId,
            );
        });

        return response()->json([
            'message' => $newStatus === 1
                ? 'Staff account activated.'
                : 'Staff account deactivated.',
            'data' => [
                'user_id' => $targetId,
                'is_active' => $newStatus,
            ],
        ]);
    }
}