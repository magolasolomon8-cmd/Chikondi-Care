<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use PDOException;

final class ConsultationTypeStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $staffId = (int) ($request->attributes->get('staff_account')['user_id'] ?? 0);
        abort_if($staffId < 1, 401, 'Sign in to continue.');

        $today = (new DateTimeImmutable('now', new DateTimeZone('Africa/Blantyre')))
            ->format('Y-m-d');

        $input = $request->validate([
            'type_code' => ['bail', 'required', 'string', 'max:40', 'regex:/\A[A-Za-z0-9][A-Za-z0-9_-]*\z/'],
            'type_name' => ['bail', 'required', 'string', 'max:100', 'not_regex:/[\x00-\x1F\x7F]/'],
            'fee_amount' => ['bail', 'required', 'string', 'regex:/\A(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?\z/'],
            'effective_from' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:' . $today],
        ], [
            'type_code.regex' => 'Start with a letter or digit. Use only letters, digits, underscores and hyphens.',
            'type_name.not_regex' => 'Enter the consultation name on one line.',
            'fee_amount.regex' => 'Enter a non-negative MWK amount with up to 10 whole digits and two decimal places.',
            'effective_from.after_or_equal' => 'Choose today or a later date in Malawi.',
        ]);

        $code = strtoupper($input['type_code']);
        $name = trim($input['type_name']);
        $start = $input['effective_from'];
        // Normalise decimal strings without passing through floating-point arithmetic.
        [$whole, $fraction] = array_pad(explode('.', $input['fee_amount'], 2), 2, '');
        $amount = $whole . '.' . str_pad($fraction, 2, '0');

        $data = DB::transaction(function () use (
            $database, $auditLogger, $staffId, $code, $name, $amount, $start, $today
        ): array {
            $pdo = $database->connection();
            $type = $pdo->prepare(
                'INSERT INTO consultation_types (type_code, type_name, is_active)
                 VALUES (:type_code, :type_name, 1)'
            );

            try {
                $type->execute(['type_code' => $code, 'type_name' => $name]);
            } catch (PDOException $exception) {
                // The database enforces uniqueness even for simultaneous requests.
                if ((int) ($exception->errorInfo[1] ?? 0) !== 1062) {
                    throw $exception;
                }
                $detail = (string) ($exception->errorInfo[2] ?? '');
                if (str_contains($detail, 'type_name')) {
                    throw ValidationException::withMessages([
                        'type_name' => 'This consultation name is already registered.',
                    ]);
                }
                if (str_contains($detail, 'type_code')) {
                    throw ValidationException::withMessages([
                        'type_code' => 'This consultation code is already registered.',
                    ]);
                }
                throw ValidationException::withMessages([
                    'type_code' => 'A consultation with this code or name already exists.',
                    'type_name' => 'Check the existing consultation types.',
                ]);
            }

            $typeId = (int) $pdo->lastInsertId();
            $fee = $pdo->prepare(
                'INSERT INTO consultation_fee_settings
                    (consultation_type_id, fee_amount, effective_from, set_by)
                 VALUES (:type_id, :amount, :start_date, :staff_id)'
            );
            $fee->execute([
                'type_id' => $typeId,
                'amount' => $amount,
                'start_date' => $start,
                'staff_id' => $staffId,
            ]);
            $feeId = (int) $pdo->lastInsertId();

            $auditLogger->record($staffId, 'CONSULTATION_TYPE_CREATED', 'consultation_type', $typeId);
            $auditLogger->record($staffId, 'CONSULTATION_FEE_SET', 'consultation_fee_setting', $feeId);

            return [
                'consultation_type_id' => $typeId,
                'type_code' => $code,
                'type_name' => $name,
                'is_active' => true,
                'fee_setting_id' => $feeId,
                'fee_amount' => $amount,
                'effective_from' => $start,
                'available_for_consultation' => $start === $today,
            ];
        });

        return response()->json([
            'message' => 'Consultation type and initial fee saved.',
            'currency' => 'MWK',
            'data' => $data,
        ], 201)->header('Cache-Control', 'private, no-store');
    }
}
