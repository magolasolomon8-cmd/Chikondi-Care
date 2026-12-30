<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class PharmacyInvoiceShowController extends Controller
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
                CASE
                    WHEN i.issued_at IS NULL THEN 'DRAFT'
                    ELSE 'ISSUED'
                END AS invoice_status,
                ii.invoice_item_id,
                ii.item_type,
                ii.description,
                ii.quantity,
                ii.unit_price,
                (ii.quantity * ii.unit_price) AS subtotal,
                SUM(ii.quantity * ii.unit_price)
                    OVER (PARTITION BY i.invoice_id) AS grand_total
             FROM invoices AS i
             LEFT JOIN invoice_items AS ii
                ON ii.invoice_id = i.invoice_id
             WHERE i.invoice_id = :invoice_id
             ORDER BY ii.invoice_item_id"
        );

        $statement->execute([
            'invoice_id' => $invoiceId,
        ]);

        $rows = $statement->fetchAll(PDO::FETCH_ASSOC);

        abort_if(
            count($rows) === 0,
            404,
            'Invoice not found.'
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

        return response()->json([
            'data' => [
                'invoice_id' =>
                    (int) $invoice['invoice_id'],

                'invoice_number' =>
                    $invoice['invoice_number'],

                'consultation_id' =>
                    (int) $invoice['consultation_id'],

                'invoice_status' =>
                    $invoice['invoice_status'],

                'issued_at' =>
                    $invoice['issued_at'],

                'currency' => 'MWK',

                'items' => $items,

                'item_count' => count($items),

                'grand_total' =>
                    (string) ($invoice['grand_total'] ?? '0.00'),
            ],
        ])->header('Cache-Control', 'private, no-store');
    }
}