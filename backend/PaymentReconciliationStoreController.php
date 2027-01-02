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

final class PaymentReconciliationStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $staffId = (int) ($request->attributes->get('staff_account')['user_id'] ?? 0);
        abort_if($staffId < 1, 401, 'Sign in to continue.');

        $today = (new DateTimeImmutable('now', new DateTimeZone('Africa/Blantyre')))->format('Y-m-d');
        $money = ['bail', 'required', 'string', 'regex:/\A(?:0|[1-9][0-9]{0,11})\.[0-9]{2}\z/'];
        $input = $request->validate([
            'business_date' => ['bail', 'required', 'date_format:Y-m-d', 'before_or_equal:' . $today],
            'payment_method' => ['required', 'string', 'in:CASH,MOBILE_MONEY,BANK_TRANSFER'],
            'expected_amount' => $money,
            'actual_amount' => $money,
            'notes' => ['nullable', 'string', 'max:255'],
        ], [
            'expected_amount.required' => 'Reload the daily summary before reconciling.',
            'business_date.before_or_equal' => 'Choose today or an earlier date in Malawi.',
            'actual_amount.regex' => 'Use up to 12 whole digits and exactly two decimal places.',
        ]);

        $date = $input['business_date'];
        $method = $input['payment_method'];
        $actual = $input['actual_amount'];
        $notes = trim($input['notes'] ?? '');

        return DB::transaction(function () use (
            $database, $auditLogger, $staffId, $input, $date, $method, $actual, $notes
        ): JsonResponse {
            $pdo = $database->connection();
            $exists = $pdo->prepare(
                'SELECT reconciliation_id FROM payment_reconciliations
                 WHERE business_date = ? AND payment_method = ?'
            );
            $exists->execute([$date, $method]);
            $duplicate = 'A reconciliation already exists for that date and payment method.';
            abort_if($exists->fetchColumn() !== false, 409, $duplicate);

            // Read the current payment rows under lock. Only the server total is stored.
            $totals = $pdo->prepare(
                'SELECT COUNT(*) AS payment_count, SUM(amount_paid) AS expected_amount,
                        CAST(? AS DECIMAL(14,2)) - SUM(amount_paid) AS difference_amount
                 FROM payments
                 WHERE payment_method = ?
                   AND paid_at >= ?
                   AND paid_at < DATE_ADD(?, INTERVAL 1 DAY)
                 FOR UPDATE'
            );
            $totals->execute([$actual, $method, $date, $date]);
            $summary = $totals->fetch(PDO::FETCH_ASSOC);
            if ((int) $summary['payment_count'] === 0) {
                return response()->json([
                    'message' => 'No payments were recorded for that date and payment method.',
                ], 422);
            }

            $expected = (string) $summary['expected_amount'];
            abort_if($expected !== $input['expected_amount'], 409,
                'The payment total changed. Reload the summary and review the amount again.');

            $difference = (string) $summary['difference_amount'];
            $matches = $actual === $expected;
            if (!$matches && !preg_match('/\S/u', $notes)) {
                throw ValidationException::withMessages([
                    'notes' => 'Explain the shortage or surplus before saving.',
                ]);
            }

            $insert = $pdo->prepare(
                'INSERT INTO payment_reconciliations
                    (business_date, payment_method, expected_amount, actual_amount, reconciled_by, notes)
                 VALUES (?, ?, ?, ?, ?, ?)'
            );
            try {
                $insert->execute([$date, $method, $expected, $actual, $staffId, $notes === '' ? null : $notes]);
            } catch (PDOException $exception) {
                if ((int) ($exception->errorInfo[1] ?? 0) !== 1062) {
                    throw $exception;
                }
                abort(409, $duplicate);
            }

            $id = (int) $pdo->lastInsertId();
            $auditLogger->record($staffId, 'PAYMENT_RECONCILED', 'payment_reconciliation', $id);

            return response()->json([
                'message' => 'Payment reconciliation recorded.',
                'data' => [
                    'reconciliation_id' => $id,
                    'business_date' => $date,
                    'payment_method' => $method,
                    'payment_count' => (int) $summary['payment_count'],
                    'expected_amount' => $expected,
                    'actual_amount' => $actual,
                    'difference' => $difference,
                    'matches' => $matches,
                    'reconciliation_status' => $matches ? 'MATCHED'
                        : (str_starts_with($difference, '-') ? 'SHORTAGE' : 'SURPLUS'),
                ],
            ], 201)->header('Cache-Control', 'private, no-store');
        }, 3);
    }
}
