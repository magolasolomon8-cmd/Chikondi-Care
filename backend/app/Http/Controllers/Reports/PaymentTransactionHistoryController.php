<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Support\Database;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class PaymentTransactionHistoryController extends Controller
{
    public function __invoke(Request $request, Database $database): JsonResponse
    {
        $input = $request->validate([
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
            'payment_method' => ['nullable', 'string', 'in:CASH,MOBILE_MONEY,BANK_TRANSFER'],
            'search' => ['nullable', 'string', 'max:80'],
            'page' => ['sometimes', 'required', 'integer', 'between:1,10000'],
            'per_page' => ['sometimes', 'required', 'integer', 'in:10,20,50'],
        ]);

        $page = (int) ($input['page'] ?? 1);
        $size = (int) ($input['per_page'] ?? 20);
        $search = trim($input['search'] ?? '');
        $method = $input['payment_method'] ?? null;

        // Match the daily summary's local DATETIME boundaries.
        $end = new DateTimeImmutable($input['to'], new DateTimeZone('Africa/Blantyre'));
        $params = [
            ':start_at' => $input['from'] . ' 00:00:00',
            ':end_at' => $end->modify('+1 day')->format('Y-m-d 00:00:00'),
        ];

        // Start with payments so missing display details cannot hide a payment.
        $sql = 'SELECT pay.payment_id, pay.receipt_number, pay.invoice_id,
                       i.invoice_number, p.patient_number, p.full_name AS patient_name,
                       pay.payment_method, pay.amount_paid, pay.paid_at,
                       pay.collected_by, u.full_name AS collected_by_name
                FROM payments AS pay
                LEFT JOIN invoices AS i ON i.invoice_id = pay.invoice_id
                LEFT JOIN consultations AS c ON c.consultation_id = i.consultation_id
                LEFT JOIN appointments AS a ON a.appointment_id = c.appointment_id
                LEFT JOIN patients AS p ON p.patient_id = a.patient_id
                LEFT JOIN users AS u ON u.user_id = pay.collected_by
                WHERE pay.paid_at >= :start_at AND pay.paid_at < :end_at';

        if ($method !== null) {
            $sql .= ' AND pay.payment_method = :method';
            $params[':method'] = $method;
        }

        if ($search !== '') {
            // Treat % and _ as literal characters. Each placeholder is unique.
            $sql .= " AND (pay.receipt_number LIKE :receipt ESCAPE '!'
                        OR i.invoice_number LIKE :invoice ESCAPE '!'
                        OR p.patient_number LIKE :patient ESCAPE '!')";
            $pattern = '%' . strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
            foreach ([':receipt', ':invoice', ':patient'] as $key) {
                $params[$key] = $pattern;
            }
        }

        $sql .= ' ORDER BY pay.paid_at DESC, pay.payment_id DESC LIMIT :limit OFFSET :offset';
        $statement = $database->connection()->prepare($sql);
        foreach ($params as $key => $value) {
            $statement->bindValue($key, $value, PDO::PARAM_STR);
        }
        $statement->bindValue(':limit', $size + 1, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $size, PDO::PARAM_INT);
        $statement->execute();
        $rows = $statement->fetchAll(PDO::FETCH_ASSOC);

        return response()->json([
            'from' => $input['from'],
            'to' => $input['to'],
            'page' => $page,
            'has_more' => count($rows) > $size,
            'data' => array_map(static function (array $row): array {
                $row['payment_id'] = (int) $row['payment_id'];
                $row['invoice_id'] = (int) $row['invoice_id'];
                $row['collected_by'] = (int) $row['collected_by'];
                $row['amount_paid'] = (string) $row['amount_paid'];

                return $row;
            }, array_slice($rows, 0, $size)),
        ])->header('Cache-Control', 'private, no-store');
    }
}