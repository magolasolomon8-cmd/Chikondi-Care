<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class PaymentReconciliationHistoryController extends Controller
{
    public function __invoke(Request $request, Database $database): JsonResponse
    {
        $input = $request->validate([
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
            'page' => ['sometimes', 'required', 'integer', 'between:1,10000'],
        ]);

        $page = (int) ($input['page'] ?? 1);
        $pageSize = 20;

        $statement = $database->connection()->prepare(
            "SELECT r.reconciliation_id, r.business_date, r.payment_method,
                    r.expected_amount, r.actual_amount,
                    (r.actual_amount - r.expected_amount) AS difference,
                    r.reconciled_at, r.reconciled_by,
                    u.full_name AS reconciled_by_name, r.notes,
                    CASE
                        WHEN r.actual_amount = r.expected_amount THEN 'MATCHED'
                        WHEN r.actual_amount < r.expected_amount THEN 'SHORTAGE'
                        ELSE 'SURPLUS'
                    END AS reconciliation_status
             FROM payment_reconciliations AS r
             LEFT JOIN users AS u ON u.user_id = r.reconciled_by
             WHERE r.business_date BETWEEN :from_date AND :to_date
             ORDER BY r.business_date DESC, r.reconciliation_id DESC
             LIMIT :limit OFFSET :offset"
        );

        $statement->bindValue(':from_date', $input['from'], PDO::PARAM_STR);
        $statement->bindValue(':to_date', $input['to'], PDO::PARAM_STR);
        $statement->bindValue(':limit', $pageSize + 1, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $pageSize, PDO::PARAM_INT);
        $statement->execute();

        $records = $statement->fetchAll(PDO::FETCH_ASSOC);
        $visible = array_slice($records, 0, $pageSize);

        return response()->json([
            'from' => $input['from'],
            'to' => $input['to'],
            'data' => array_map(static function (array $row): array {
                $row['reconciliation_id'] = (int) $row['reconciliation_id'];
                $row['reconciled_by'] = (int) $row['reconciled_by'];
                $row['expected_amount'] = (string) $row['expected_amount'];
                $row['actual_amount'] = (string) $row['actual_amount'];
                $row['difference'] = (string) $row['difference'];

                return $row;
            }, $visible),
            'page' => $page,
            'has_more' => count($records) > $pageSize,
        ])->header('Cache-Control', 'private, no-store');
    }
}
