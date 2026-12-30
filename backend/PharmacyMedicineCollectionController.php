<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class PharmacyMedicineCollectionController extends Controller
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

                EXISTS (
                    SELECT 1
                    FROM payments AS pay
                    WHERE pay.invoice_id = i.invoice_id
                ) AS is_paid,

                ii.invoice_item_id,
                ii.description,
                ii.quantity AS quantity_bought,

                p.medicine_id,
                p.quantity_prescribed,
                p.dosage,
                p.frequency,
                p.duration,
                p.instructions,

                s.dispensing_unit,
                s.quantity_in_stock,

                (
                    SELECT COALESCE(
                        SUM(-sm.quantity_change), 0
                    )
                    FROM dispensations AS d
                    JOIN stock_movements AS sm
                        ON sm.stock_movement_id =
                           d.stock_movement_id
                    WHERE d.invoice_item_id =
                          ii.invoice_item_id
                ) AS quantity_given

             FROM invoices AS i

             LEFT JOIN invoice_items AS ii
                ON ii.invoice_id = i.invoice_id
                AND ii.item_type = 'MEDICINE'

             LEFT JOIN prescriptions AS p
                ON p.prescription_id = ii.prescription_id

             LEFT JOIN v_medicine_stock AS s
                ON s.medicine_id = p.medicine_id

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
            'Invoice not found. Check the invoice ID.'
        );

        $invoice = $rows[0];

        $isPaid = (bool) $invoice['is_paid'];

        $medicines = [];

        foreach ($rows as $row) {
            if ($row['invoice_item_id'] === null) {
                continue;
            }

            $bought = (int) $row['quantity_bought'];
            $prescribed = (int) $row['quantity_prescribed'];
            $given = (int) $row['quantity_given'];
            $stock = (int) $row['quantity_in_stock'];

            $remaining = max(
                0,
                min($bought, $prescribed) - $given
            );

            if (!$isPaid) {
                $status = 'NOT_PAID';
            } elseif (
                $row['medicine_id'] === null ||
                $row['quantity_in_stock'] === null ||
                $bought !== $prescribed ||
                $given > $prescribed
            ) {
                $status = 'CHECK_DETAILS';
            } elseif ($remaining === 0) {
                $status = 'GIVEN';
            } elseif ($stock <= 0) {
                $status = 'OUT_OF_STOCK';
            } elseif ($stock < $remaining) {
                $status = 'LOW_STOCK';
            } elseif ($given > 0) {
                $status = 'PARTLY_GIVEN';
            } else {
                $status = 'READY';
            }

            $medicines[] = [
                'invoice_item_id' =>
                    (int) $row['invoice_item_id'],

                'medicine_id' =>
                    $row['medicine_id'] !== null
                        ? (int) $row['medicine_id']
                        : null,

                'medicine_name' =>
                    $row['description'],

                'dispensing_unit' =>
                    $row['dispensing_unit'],

                'dosage' =>
                    $row['dosage'],

                'frequency' =>
                    $row['frequency'],

                'duration' =>
                    $row['duration'],

                'instructions' =>
                    $row['instructions'],

                'quantity_prescribed' =>
                    $prescribed,

                'quantity_bought' =>
                    $bought,

                'quantity_given' =>
                    $given,

                'quantity_remaining' =>
                    $remaining,

                'quantity_in_stock' =>
                    $row['quantity_in_stock'] !== null
                        ? $stock
                        : null,

                'status' =>
                    $status,

                'can_give' => in_array(
                    $status,
                    ['READY', 'PARTLY_GIVEN', 'LOW_STOCK'],
                    true
                ),

                'maximum_to_give' => in_array(
                    $status,
                    ['READY', 'PARTLY_GIVEN', 'LOW_STOCK'],
                    true
                )
                    ? min($remaining, $stock)
                    : 0,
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

                'payment_status' =>
                    $isPaid ? 'PAID' : 'NOT_PAID',

                'is_paid' =>
                    $isPaid,

                'medicine_count' =>
                    count($medicines),

                'medicines' =>
                    $medicines,
            ],
        ])->header('Cache-Control', 'private, no-store');
    }
}