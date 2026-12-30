<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

// Consultations that still need an invoice, or have a draft not yet issued.
final class PharmacyBillingQueueController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $query = $database->connection()->prepare(
            'SELECT c.consultation_id, i.invoice_id, p.patient_number,
                    p.full_name AS patient_name, u.full_name AS doctor_name,
                    a.appointment_date,
                    (SELECT COUNT(*) FROM prescriptions AS rx
                     WHERE rx.consultation_id = c.consultation_id) AS medicine_count
             FROM consultations AS c
             JOIN appointments AS a ON a.appointment_id = c.appointment_id
             JOIN patients AS p ON p.patient_id = a.patient_id
             JOIN doctors AS d ON d.doctor_id = a.doctor_id
             JOIN users AS u ON u.user_id = d.user_id
             LEFT JOIN invoices AS i ON i.consultation_id = c.consultation_id
             WHERE i.invoice_id IS NULL OR i.issued_at IS NULL
             ORDER BY c.consulted_at
             LIMIT 50'
        );
        $query->execute();

        return response()
            ->json(['data' => $query->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'no-store');
    }
}