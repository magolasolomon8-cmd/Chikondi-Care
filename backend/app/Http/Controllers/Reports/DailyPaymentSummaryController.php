<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class DailyPaymentSummaryController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database
    ): JsonResponse {
        $input = $request->validate([
            'business_date' => ['required', 'date_format:Y-m-d'],
        ]);

        $statement = $database->connection()->prepare(
            "SELECT
                p.payment_method,
                p.payment_count,
                p.expected_amount,
                r.reconciliation_id,
                r.expected_amount AS reconciled_expected_amount,
                r.actual_amount,
                r.reconciled_at,

                (r.actual_amount - r.expected_amount) AS difference,

                CASE
                    WHEN r.reconciliation_id IS NULL
                        THEN 'PENDING'

                    WHEN p.expected_amount <> r.expected_amount
                        THEN 'REVIEW_REQUIRED'

                    WHEN r.actual_amount = r.expected_amount
                        THEN 'MATCHED'

                    WHEN r.actual_amount < r.expected_amount
                        THEN 'SHORTAGE'

                    ELSE 'SURPLUS'
                END AS reconciliation_status

            FROM (
                SELECT
                    payment_method,
                    COUNT(*) AS payment_count,
                    SUM(amount_paid) AS expected_amount
                FROM payments
                WHERE paid_at >= :day_start
                  AND paid_at < DATE_ADD(
                      :business_date,
                      INTERVAL 1 DAY
                  )
                GROUP BY payment_method
            ) AS p

            LEFT JOIN payment_reconciliations AS r
                ON r.payment_method = p.payment_method
                AND r.business_date = :reconciliation_date

            ORDER BY p.payment_method"
        );

        $statement->execute([
            'day_start' => $input['business_date'],
            'business_date' => $input['business_date'],
            'reconciliation_date' => $input['business_date'],
        ]);

        $rows = $statement->fetchAll(PDO::FETCH_ASSOC);

        return response()->json([
            'business_date' => $input['business_date'],

            'data' => array_map(
                static fn (array $row): array => [
                    'payment_method' => $row['payment_method'],

                    'payment_count' => (int) $row['payment_count'],

                    'expected_amount' => (string) $row['expected_amount'],

                    'reconciliation_id' =>
                        $row['reconciliation_id'] !== null
                            ? (int) $row['reconciliation_id']
                            : null,

                    'reconciled_expected_amount' =>
                        $row['reconciled_expected_amount'],

                    'actual_amount' => $row['actual_amount'],

                    'difference' => $row['difference'],

                    'reconciled_at' => $row['reconciled_at'],

                    'reconciliation_status' =>
                        $row['reconciliation_status'],

                    'is_reconciled' =>
                        $row['reconciliation_id'] !== null,
                ],
                $rows
            ),
        ])->header('Cache-Control', 'private, no-store');
    }
}