<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

// Patients the signed-in Admin or Doctor can print a prescription record for.
final class PrescriptionPatientsController extends Controller
{
    public function __invoke(Request $request, Database $database): JsonResponse
    {
        $query = $database->connection()->prepare(
            "SELECT DISTINCT p.patient_id, p.patient_number, p.full_name
             FROM prescriptions AS rx
             JOIN consultations AS c ON c.consultation_id = rx.consultation_id
             JOIN appointments AS a ON a.appointment_id = c.appointment_id
             JOIN patients AS p ON p.patient_id = a.patient_id
             JOIN doctors AS d ON d.doctor_id = a.doctor_id
             JOIN users AS viewer ON viewer.user_id = :user_id
             JOIN roles AS r ON r.role_id = viewer.role_id
             WHERE r.role_code = 'ADMINISTRATOR'
                 OR (r.role_code = 'DOCTOR' AND d.user_id = viewer.user_id)
             ORDER BY p.full_name, p.patient_number"
        );
        $query->execute(['user_id' => (int) $request->attributes->get('staff_account')['user_id']]);

        return response()
            ->json(['data' => $query->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'private, no-store');
    }
}