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
use PDO;
use PDOException;

final class ConsultationFeeScheduleController extends Controller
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

        $zone = new DateTimeZone('Africa/Blantyre');
        $snapshotRule = ['present', 'nullable', 'integer', 'between:1,4294967295'];
        $input = $request->validate([
            'fee_amount' => ['bail', 'required', 'string', 'regex:/\A(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?\z/'],
            'effective_from' => ['bail', 'required', 'date_format:Y-m-d'],
            // Copy these IDs from the row the accountant reviewed, including nulls.
            'expected_current_fee_setting_id' => $snapshotRule,
            'expected_next_fee_setting_id' => $snapshotRule,
        ], [
            'fee_amount.regex' => 'Enter a non-negative MWK amount with up to two decimal places.',
        ]);

        [$whole, $fraction] = array_pad(explode('.', $input['fee_amount'], 2), 2, '');
        $amount = $whole . '.' . str_pad($fraction, 2, '0');
        $typeId = (int) $consultationTypeId;
        $start = $input['effective_from'];

        $data = DB::transaction(function () use (
            $database, $auditLogger, $staffId, $typeId, $zone, $input, $start, $amount
        ): array {
            $pdo = $database->connection();
            // Serialise schedule changes for this type, including its first fee.
            $type = $pdo->prepare(
                'SELECT is_active FROM consultation_types
                 WHERE consultation_type_id = :type_id FOR UPDATE'
            );
            $type->execute(['type_id' => $typeId]);
            $row = $type->fetch(PDO::FETCH_ASSOC);
            abort_if($row === false, 404, 'Consultation type not found.');
            abort_if((int) $row['is_active'] !== 1, 409, 'This consultation type is inactive.');

            $today = (new DateTimeImmutable('now', $zone))->format('Y-m-d');
            if ($start < $today) {
                throw ValidationException::withMessages([
                    'effective_from' => 'Choose today or a later date in Malawi.',
                ]);
            }

            $lookup = $pdo->prepare(
                'SELECT MAX(CASE WHEN effective_from <= :day_end THEN effective_from END) AS current_date_key,
                        MIN(CASE WHEN effective_from > :day_start THEN effective_from END) AS next_date_key
                 FROM consultation_fee_settings
                 WHERE consultation_type_id = :type_id'
            );
            $lookup->execute(['day_end' => $today, 'day_start' => $today, 'type_id' => $typeId]);
            $dates = $lookup->fetch(PDO::FETCH_ASSOC);

            $find = $pdo->prepare(
                'SELECT fee_setting_id FROM consultation_fee_settings
                 WHERE consultation_type_id = :type_id AND effective_from = :start_date'
            );
            foreach (['current', 'next'] as $period) {
                $date = $dates[$period . '_date_key'];
                $actual = null;
                if ($date !== null) {
                    $find->execute(['type_id' => $typeId, 'start_date' => $date]);
                    $actual = (int) $find->fetchColumn();
                    $find->closeCursor();
                }
                $expected = $input['expected_' . $period . '_fee_setting_id'];
                if (($expected === null ? null : (int) $expected) !== $actual) {
                    abort(409, 'The current or upcoming fee changed. Refresh and review the fees again.');
                }
            }

            // Never rewrite the price referenced by a previous consultation.
            $insert = $pdo->prepare(
                'INSERT INTO consultation_fee_settings
                    (consultation_type_id, fee_amount, effective_from, set_by)
                 VALUES (:type_id, :amount, :start_date, :staff_id)'
            );
            try {
                $insert->execute([
                    'type_id' => $typeId,
                    'amount' => $amount,
                    'start_date' => $start,
                    'staff_id' => $staffId,
                ]);
            } catch (PDOException $exception) {
                if ((int) ($exception->errorInfo[1] ?? 0) !== 1062) {
                    throw $exception;
                }
                abort(409, 'A fee already starts on that date. Choose a different date.');
            }

            $feeId = (int) $pdo->lastInsertId();
            $auditLogger->record(
                $staffId,
                $start === $today ? 'CONSULTATION_FEE_SET' : 'CONSULTATION_FEE_SCHEDULED',
                'consultation_fee_setting',
                $feeId
            );

            return [
                'consultation_type_id' => $typeId,
                'fee_setting_id' => $feeId,
                'fee_amount' => $amount,
                'effective_from' => $start,
                'is_current' => $start === $today,
            ];
        });

        return response()->json([
            'message' => $data['is_current'] ? 'Consultation fee set.' : 'Consultation fee scheduled.',
            'currency' => 'MWK',
            'data' => $data,
        ], 201)->header('Cache-Control', 'private, no-store');
    }
}
