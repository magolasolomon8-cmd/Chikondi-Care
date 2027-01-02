<?php

namespace App\Http\Controllers\Doctors;

use App\Http\Controllers\Controller;
use App\Support\Database;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use PDO;

final class DoctorAvailableSlotsController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        string $doctorId,
    ): JsonResponse {
        $input = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
        ]);

        $date = $input['date'];
        $timezone = new DateTimeZone('Africa/Blantyre');
        $now = new DateTimeImmutable('now', $timezone);
        $day = new DateTimeImmutable($date, $timezone);

        if ($date < $now->format('Y-m-d')) {
            throw ValidationException::withMessages([
                'date' => 'Choose today or a future date.',
            ]);
        }

        $pdo = $database->connection();

        $doctor = $pdo->prepare(
            "SELECT d.employment_type
             FROM doctors AS d
             JOIN users AS u ON u.user_id = d.user_id
             JOIN roles AS r ON r.role_id = u.role_id
             WHERE d.doctor_id = :doctor_id
               AND u.is_active = 1
               AND r.role_code = 'DOCTOR'"
        );
        $doctor->execute(['doctor_id' => $doctorId]);
        $employmentType = $doctor->fetchColumn();

        abort_if($employmentType === false, 404, 'Active doctor not found.');

        $availability = $pdo->prepare(
            "SELECT a.start_time, a.end_time
             FROM doctor_availabilities AS a
             WHERE a.doctor_id = :doctor_id
               AND a.weekday = :weekday
               AND (
                   :employment_type = 'FULL_TIME'
                   OR EXISTS (
                       SELECT 1
                       FROM visiting_doctor_schedules AS v
                       WHERE v.doctor_id = a.doctor_id
                         AND :visit_date BETWEEN v.start_date AND v.end_date
                   )
               )
             ORDER BY a.start_time"
        );
        $availability->execute([
            'doctor_id' => $doctorId,
            'weekday' => (int) $day->format('N'),
            'employment_type' => $employmentType,
            'visit_date' => $date,
        ]);
        $windows = $availability->fetchAll(PDO::FETCH_ASSOC);

        $bookings = $pdo->prepare(
            'SELECT start_time
             FROM appointments
             WHERE doctor_id = :doctor_id
               AND appointment_date = :appointment_date
               AND slot_active = 1'
        );
        $bookings->execute([
            'doctor_id' => $doctorId,
            'appointment_date' => $date,
        ]);
        $takenTimes = array_fill_keys($bookings->fetchAll(PDO::FETCH_COLUMN), true);

        $slots = [];

        foreach ($windows as $window) {
            $start = new DateTimeImmutable($date . ' ' . $window['start_time'], $timezone);
            $end = new DateTimeImmutable($date . ' ' . $window['end_time'], $timezone);

            while (($slotEnd = $start->modify('+30 minutes')) <= $end) {
                if ($start > $now && !isset($takenTimes[$start->format('H:i:s')])) {
                    $slots[] = [
                        'start_time' => $start->format('H:i'),
                        'end_time' => $slotEnd->format('H:i'),
                    ];
                }

                $start = $slotEnd;
            }
        }

        return response()->json([
            'doctor_id' => (int) $doctorId,
            'date' => $date,
            'data' => $slots,
        ])->header('Cache-Control', 'no-store');
    }
}