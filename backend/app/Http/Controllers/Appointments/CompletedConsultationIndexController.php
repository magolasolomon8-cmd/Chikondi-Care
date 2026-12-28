<?php

namespace App\Http\Controllers\Appointments;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class CompletedConsultationIndexController extends Controller
{
    public function __invoke(Request $request, Database $database): JsonResponse
    {
        $input = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
        ]);

        $staff = $request->attributes->get('staff_account');

        $statement = $database->connection()->prepare(
            "SELECT c.consultation_id,
                    a.appointment_id,
                    a.start_time,
                    p.patient_number,
                    p.full_name
             FROM consultations AS c
             JOIN appointments AS a ON a.appointment_id = c.appointment_id
             JOIN doctors AS d ON d.doctor_id = a.doctor_id
             JOIN patients AS p ON p.patient_id = a.patient_id
             WHERE d.user_id = :staff_id
               AND a.appointment_date = :appointment_date
               AND a.status = 'COMPLETED'
             ORDER BY a.start_time, a.appointment_id"
        );

        $statement->bindValue(':staff_id', (int) $staff['user_id'], PDO::PARAM_INT);
        $statement->bindValue(':appointment_date', $input['date'], PDO::PARAM_STR);
        $statement->execute();

        return response()
            ->json([
                'date' => $input['date'],
                'data' => $statement->fetchAll(PDO::FETCH_ASSOC),
            ])
            ->header('Cache-Control', 'private, no-store');
    }
}