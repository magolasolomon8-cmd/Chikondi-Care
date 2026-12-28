<?php

namespace App\Http\Controllers\Appointments;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class ConsultationPrescriptionIndexController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        int $consultationId
    ): JsonResponse {
        $staff = $request->attributes->get('staff_account');

        $statement = $database->connection()->prepare(
            'SELECT rx.prescription_id,
                    m.medicine_name,
                    m.strength,
                    rx.dosage,
                    rx.frequency,
                    rx.duration,
                    rx.quantity_prescribed,
                    rx.instructions
             FROM consultations AS c
             JOIN appointments AS a ON a.appointment_id = c.appointment_id
             JOIN doctors AS d ON d.doctor_id = a.doctor_id
             LEFT JOIN prescriptions AS rx ON rx.consultation_id = c.consultation_id
             LEFT JOIN medicines AS m ON m.medicine_id = rx.medicine_id
             WHERE c.consultation_id = :consultation_id
               AND d.user_id = :staff_id
             ORDER BY rx.prescription_id'
        );

        $statement->bindValue(':consultation_id', $consultationId, PDO::PARAM_INT);
        $statement->bindValue(':staff_id', (int) $staff['user_id'], PDO::PARAM_INT);
        $statement->execute();

        $rows = $statement->fetchAll(PDO::FETCH_ASSOC);

        if ($rows === []) {
            return response()
                ->json(['message' => 'Consultation not found.'], 404)
                ->header('Cache-Control', 'private, no-store');
        }

        return response()
            ->json([
                'consultation_id' => $consultationId,
                'data' => $rows[0]['prescription_id'] === null ? [] : $rows,
            ])
            ->header('Cache-Control', 'private, no-store');
    }
}