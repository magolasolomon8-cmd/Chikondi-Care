<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

// Issued invoices that have not been paid yet.
final class PaymentQueueController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $query = $database->connection()->prepare(
            'SELECT i.invoice_id, i.invoice_number, p.patient_number,
                    p.full_name AS patient_name,
                    (SELECT SUM(x.quantity * x.unit_price) FROM invoice_items AS x
                     WHERE x.invoice_id = i.invoice_id) AS total
             FROM invoices AS i
             JOIN consultations AS c ON c.consultation_id = i.consultation_id
             JOIN appointments AS a ON a.appointment_id = c.appointment_id
             JOIN patients AS p ON p.patient_id = a.patient_id
             LEFT JOIN payments AS pay ON pay.invoice_id = i.invoice_id
             WHERE i.issued_at IS NOT NULL AND pay.invoice_id IS NULL
             ORDER BY i.issued_at
             LIMIT 50'
        );
        $query->execute();

        return response()
            ->json(['data' => $query->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'no-store');
    }
}