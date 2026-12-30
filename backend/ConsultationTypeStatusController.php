<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class ConsultationTypeStatusController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $consultationTypeId,
    ): JsonResponse {
        $staffId = (int) ($request->attributes->get('staff_account')['user_id'] ?? 0);
        abort_if($staffId < 1, 401, 'Sign in to continue.');

        abort_unless(
            preg_match('/\A[1-9][0-9]{0,9}\z/', $consultationTypeId)
                && (int) $consultationTypeId <= 4294967295,
            404,
            'Consultation type not found.'
        );

        $input = $request->validate([
            'expected_is_active' => ['required', 'boolean'],
            'is_active' => ['required', 'boolean'],
        ]);

        $typeId = (int) $consultationTypeId;
        $expected = (bool) $input['expected_is_active'];
        $active = (bool) $input['is_active'];

        if ($expected === $active) {
            throw ValidationException::withMessages([
                'is_active' => 'Choose a different status for this consultation type.',
            ]);
        }

        DB::transaction(function () use (
            $database, $auditLogger, $typeId, $staffId, $expected, $active
        ): void {
            $pdo = $database->connection();

            // Only change the status if it still matches the accountant's view.
            // Existing fees and historical consultation references stay untouched.
            $update = $pdo->prepare(
                'UPDATE consultation_types
                 SET is_active = :new_status
                 WHERE consultation_type_id = :type_id
                   AND is_active = :expected_status'
            );
            $update->execute([
                'new_status' => (int) $active,
                'type_id' => $typeId,
                'expected_status' => (int) $expected,
            ]);

            if ($update->rowCount() !== 1) {
                $exists = $pdo->prepare(
                    'SELECT consultation_type_id FROM consultation_types
                     WHERE consultation_type_id = :type_id'
                );
                $exists->execute(['type_id' => $typeId]);
                abort_if($exists->fetchColumn() === false, 404, 'Consultation type not found.');
                abort(409, 'The status changed. Refresh the consultation types and review it again.');
            }

            $auditLogger->record(
                $staffId,
                $active ? 'CONSULTATION_TYPE_ACTIVATED' : 'CONSULTATION_TYPE_DEACTIVATED',
                'consultation_type',
                $typeId
            );
        });

        return response()->json([
            'message' => $active ? 'Consultation type activated.' : 'Consultation type deactivated.',
            'data' => [
                'consultation_type_id' => $typeId,
                'is_active' => $active,
            ],
        ])->header('Cache-Control', 'private, no-store');
    }
}
