<?php

namespace App\Http\Controllers\Doctors;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class StaffDoctorAvailabilityIndexController extends Controller
{
    public function __invoke(Database $database, string $doctorId): JsonResponse
    {
        $pdo = $database->connection();

        $doctor = $pdo->prepare(
            'SELECT doctor_id FROM doctors WHERE doctor_id = :doctor_id'
        );
        $doctor->execute(['doctor_id' => $doctorId]);

        abort_if($doctor->fetchColumn() === false, 404, 'Doctor profile not found.');

        $schedule = $pdo->prepare(
            'SELECT availability_id, doctor_id, weekday, start_time, end_time
             FROM doctor_availabilities
             WHERE doctor_id = :doctor_id
             ORDER BY weekday, start_time, availability_id'
        );
        $schedule->execute(['doctor_id' => $doctorId]);

        return response()
            ->json(['data' => $schedule->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'no-store');
    }
}