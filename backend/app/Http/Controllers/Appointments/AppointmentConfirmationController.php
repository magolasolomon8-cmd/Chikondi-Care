<?php

namespace App\Http\Controllers\Appointments;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class AppointmentConfirmationController extends Controller
{
    public function __invoke(Database $database, int $appointmentId): JsonResponse
    {
        $statement = $database->connection()->prepare(
            'SELECT a.appointment_id,
                    p.patient_number,
                    p.full_name AS patient_name,
                    d.doctor_number,
                    a.appointment_date,
                    a.start_time,
                    a.status
             FROM appointments AS a
             JOIN patients AS p ON p.patient_id = a.patient_id
             JOIN doctors AS d ON d.doctor_id = a.doctor_id
             WHERE a.appointment_id = :appointment_id'
        );

        $statement->bindValue(':appointment_id', $appointmentId, PDO::PARAM_INT);
        $statement->execute();

        $appointment = $statement->fetch(PDO::FETCH_ASSOC);

        if ($appointment === false) {
            return response()->json([
                'message' => 'Appointment not found.',
            ], 404);
        }

        return response()->json(['data' => $appointment])
            ->header('Cache-Control', 'private, no-store');
    }
}