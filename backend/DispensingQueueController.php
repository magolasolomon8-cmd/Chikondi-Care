<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

// Paid invoices that still have medicine to give out.
final class DispensingQueueController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $query = $database->connection()->prepare(
            "SELECT i.invoice_id, i.invoice_number, p.patient_number,
                    p.full_name AS patient_name, COUNT(*) AS medicine_count
             FROM invoices AS i
             JOIN consultations AS c ON c.consultation_id = i.consultation_id
             JOIN appointments AS a ON a.appointment_id = c.appointment_id
             JOIN patients AS p ON p.patient_id = a.patient_id
             JOIN invoice_items AS ii
                 ON ii.invoice_id = i.invoice_id AND ii.item_type = 'MEDICINE'
             WHERE EXISTS (
                     SELECT 1 FROM payments AS pay WHERE pay.invoice_id = i.invoice_id
                 )
                 AND ii.quantity > (
                     SELECT COALESCE(SUM(-sm.quantity_change), 0)
                     FROM dispensations AS d
                     JOIN stock_movements AS sm ON sm.stock_movement_id = d.stock_movement_id
                     WHERE d.invoice_item_id = ii.invoice_item_id
                 )
             GROUP BY i.invoice_id, i.invoice_number, p.patient_number, p.full_name, i.issued_at
             ORDER BY i.issued_at
             LIMIT 50"
        );
        $query->execute();

        return response()
            ->json(['data' => $query->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'no-store');
    }
}