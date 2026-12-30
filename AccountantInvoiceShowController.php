<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class AccountantInvoiceShowController extends Controller
{
    public function __invoke(
        Database $database,
        string $invoiceId
    ): JsonResponse {
        $pdo = $database->connection();

        $statement = $pdo->prepare(
            "SELECT
                i.invoice_id,
                i.invoice_number,
                i.consultation_id,
                i.issued_at,
                ii.invoice_item_id,
                ii.item_type,
                ii.description,
                ii.quantity,
                ii.unit_price,
                (ii.quantity * ii.unit_price) AS subtotal,

                SUM(ii.quantity * ii.unit_price)
                    OVER (
                        PARTITION BY i.invoice_id
                    ) AS grand_total,

                p.payment_id,
                p.receipt_number,
                p.payment_method,
                p.amount_paid,
                p.paid_at,

                CASE
                    WHEN p.payment_id IS NOT NULL
                        THEN 'PAID'
                    ELSE 'UNPAID'
                END AS payment_status

             FROM invoices AS i

             LEFT JOIN invoice_items AS ii
                ON ii.invoice_id = i.invoice_id

             LEFT JOIN payments AS p
                ON p.invoice_id = i.invoice_id

             WHERE i.invoice_id = :invoice_id
               AND i.issued_at IS NOT NULL

             ORDER BY ii.invoice_item_id"
        );

        $statement->execute([
            'invoice_id' => $invoiceId,
        ]);

        $rows = $statement->fetchAll(PDO::FETCH_ASSOC);

        abort_if(
            count($rows) === 0,
            404,
            'Issued invoice not found. Check the invoice ID or ask the pharmacist to issue it.'
        );

        $invoice = $rows[0];

        $items = [];

        foreach ($rows as $row) {
            if ($row['invoice_item_id'] === null) {
                continue;
            }

            $items[] = [
                'invoice_item_id' =>
                    (int) $row['invoice_item_id'],

                'item_type' =>
                    $row['item_type'],

                'description' =>
                    $row['description'],

                'quantity' =>
                    (int) $row['quantity'],

                'unit_price' =>
                    (string) $row['unit_price'],

                'subtotal' =>
                    (string) $row['subtotal'],
            ];
        }

        $isPaid = $invoice['payment_id'] !== null;

        return response()->json([
            'data' => [
                'invoice_id' =>
                    (int) $invoice['invoice_id'],

                'invoice_number' =>
                    $invoice['invoice_number'],

                'consultation_id' =>
                    (int) $invoice['consultation_id'],

                'issued_at' =>
                    $invoice['issued_at'],

                'currency' => 'MWK',

                'items' => $items,

                'item_count' => count($items),

                'grand_total' =>
                    (string) ($invoice['grand_total'] ?? '0.00'),

                'payment_status' =>
                    $invoice['payment_status'],

                'is_paid' => $isPaid,

                'payment' => $isPaid ? [
                    'payment_id' =>
                        (int) $invoice['payment_id'],

                    'receipt_number' =>
                        $invoice['receipt_number'],

                    'payment_method' =>
                        $invoice['payment_method'],

                    'amount_paid' =>
                        (string) $invoice['amount_paid'],

                    'paid_at' =>
                        $invoice['paid_at'],
                ] : null,
            ],
        ])->header('Cache-Control', 'private, no-store');
    }
}