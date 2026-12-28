<?php

namespace App\Services;

use App\Support\Database;
use Illuminate\Support\Facades\Validator;
use PDO;

final class FinancialReportService
{
    public function __construct(private readonly Database $database)
    {
    }

    /** Build the same date-range report for the dashboard and exports. */
    public function generate(array $filters): array
    {
        $input = Validator::make($filters, [
            'from' => ['bail', 'required', 'date_format:Y-m-d'],
            'to' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:from'],
        ])->validate();

        // One statement keeps the summary and breakdowns on the same snapshot.
        // The existing daily report uses clinic-local paid_at timestamps.
        $sql = <<<'SQL'
            WITH paid AS (
                SELECT payment_id, invoice_id, DATE(paid_at) AS business_date,
                       payment_method, amount_paid
                FROM payments
                WHERE paid_at >= :start_at
                  AND paid_at < DATE_ADD(:end_date, INTERVAL 1 DAY)
            ),
            per_payment AS (
                SELECT p.payment_id, p.amount_paid,
                       SUM(CASE WHEN i.item_type = 'CONSULTATION'
                                THEN i.quantity * i.unit_price ELSE 0.00 END) AS fees,
                       SUM(CASE WHEN i.item_type = 'MEDICINE'
                                THEN i.quantity * i.unit_price ELSE 0.00 END) AS medicines,
                       COUNT(i.invoice_id) AS line_count
                FROM paid AS p
                LEFT JOIN invoice_items AS i ON i.invoice_id = p.invoice_id
                GROUP BY p.payment_id, p.amount_paid
            ),
            checked AS (
                SELECT amount_paid, fees, medicines,
                       CASE WHEN line_count > 0 AND fees + medicines = amount_paid
                            THEN 1 ELSE 0 END AS balanced
                FROM per_payment
            )
            SELECT 'summary' AS section, CONVERT('' USING utf8mb4) COLLATE utf8mb4_unicode_ci AS label, COUNT(*) AS payment_count,
                   COALESCE(SUM(amount_paid), 0.00) AS total_paid,
                   COALESCE(SUM(CASE WHEN balanced = 1 THEN fees ELSE 0.00 END), 0.00) AS consultation,
                   COALESCE(SUM(CASE WHEN balanced = 1 THEN medicines ELSE 0.00 END), 0.00) AS medicine,
                   COALESCE(SUM(CASE WHEN balanced = 0 THEN amount_paid ELSE 0.00 END), 0.00) AS unallocated,
                   COUNT(CASE WHEN balanced = 0 THEN 1 END) AS review_count
            FROM checked
            UNION ALL
            SELECT 'method', CONVERT(payment_method USING utf8mb4) COLLATE utf8mb4_unicode_ci, COUNT(*), SUM(amount_paid),
                   NULL, NULL, NULL, NULL
            FROM paid
            GROUP BY payment_method
            UNION ALL
            SELECT 'day', CONVERT(business_date USING utf8mb4) COLLATE utf8mb4_unicode_ci, COUNT(*), SUM(amount_paid),
                   NULL, NULL, NULL, NULL
            FROM paid
            GROUP BY business_date
            ORDER BY section, label
            SQL;

        $statement = $this->database->connection()->prepare($sql);
        $statement->execute([
            'start_at' => $input['from'] . ' 00:00:00',
            'end_date' => $input['to'],
        ]);

        $summary = null;
        $daily = [];
        $methods = [];
        foreach (['CASH', 'MOBILE_MONEY', 'BANK_TRANSFER'] as $method) {
            $methods[$method] = [
                'payment_method' => $method,
                'payment_count' => 0,
                'total_paid' => '0.00',
            ];
        }

        while ($row = $statement->fetch(PDO::FETCH_ASSOC)) {
            // Keep SQL DECIMAL amounts as strings, including large totals.
            $totals = [
                'payment_count' => (int) $row['payment_count'],
                'total_paid' => (string) $row['total_paid'],
            ];

            if ($row['section'] === 'summary') {
                $summary = $totals + [
                    'consultation_revenue' => (string) $row['consultation'],
                    'medicine_revenue' => (string) $row['medicine'],
                    'unallocated_amount' => (string) $row['unallocated'],
                    'payments_needing_review' => (int) $row['review_count'],
                ];
            } elseif ($row['section'] === 'method') {
                $method = $row['label'];
                $methods[$method] = ['payment_method' => $method] + $totals;
            } else {
                // Only dates with payments are included.
                $daily[] = ['business_date' => $row['label']] + $totals;
            }
        }

        return [
            'from' => $input['from'],
            'to' => $input['to'],
            'currency' => 'MWK',
            'summary' => $summary,
            'by_method' => array_values($methods),
            'daily' => $daily,
        ];
    }
}