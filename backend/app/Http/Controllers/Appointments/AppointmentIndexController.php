<?php

namespace App\Http\Controllers\Appointments;

use App\Http\Controllers\Controller;
use App\Support\Database;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class AppointmentIndexController extends Controller
{
    public function __invoke(Request $request, Database $database): JsonResponse
    {
        $input = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'status' => ['sometimes', 'required', 'in:BOOKED,CHECKED_IN,COMPLETED,CANCELLED'],
            'page' => ['sometimes', 'required', 'integer', 'between:1,10000'],
            'per_page' => ['sometimes', 'required', 'integer', 'in:10,20,50'],
            'doctor_id' => ['sometimes', 'required', 'integer', 'min:1'],
            'search' => ['sometimes', 'required', 'string', 'max:80'],
        ]);

        $date = $input['date'];
        $page = (int) ($input['page'] ?? 1);
        $pageSize = (int) ($input['per_page'] ?? 20);
        $pdo = $database->connection();

        $dayStart = new DateTimeImmutable($date, new DateTimeZone('Africa/Blantyre'));
        $nextDayStart = $dayStart->modify('+1 day');

        // The cards describe the whole clinic day, including when the list is filtered.
        $summaryQuery = $pdo->prepare(
            "SELECT
                (
                    SELECT COUNT(*)
                    FROM appointments
                    WHERE appointment_date = :scheduled_date
                      AND status = 'BOOKED'
                ) AS awaiting_check_in,
                (
                    SELECT COUNT(*)
                    FROM appointments
                    WHERE checked_in_at >= :day_start
                      AND checked_in_at < :next_day_start
                ) AS checked_in_that_day"
        );

        $summaryQuery->execute([
            'scheduled_date' => $date,
            'day_start' => $dayStart->format('Y-m-d H:i:s'),
            'next_day_start' => $nextDayStart->format('Y-m-d H:i:s'),
        ]);

        $summary = $summaryQuery->fetch(PDO::FETCH_ASSOC);

        $sql = 'SELECT a.appointment_id,
                       a.appointment_date,
                       a.start_time,
                       a.status,
                       p.patient_number,
                       p.full_name AS patient_name,
                       d.doctor_number,
                       u.full_name AS doctor_name
                FROM appointments AS a
                JOIN patients AS p ON p.patient_id = a.patient_id
                JOIN doctors AS d ON d.doctor_id = a.doctor_id
                JOIN users AS u ON u.user_id = d.user_id
                WHERE a.appointment_date = :appointment_date';

        if (isset($input['status'])) {
            $sql .= ' AND a.status = :status';
        }

        if (isset($input['doctor_id'])) {
            $sql .= ' AND a.doctor_id = :doctor_id';
        }

        if (isset($input['search'])) {
            $sql .= ' AND (LOCATE(:search_name, p.full_name) > 0 OR LOCATE(:search_number, p.patient_number) > 0)';
        }

        $sql .= ' ORDER BY a.start_time, a.appointment_id
                  LIMIT :limit OFFSET :offset';

        $statement = $pdo->prepare($sql);
        $statement->bindValue(':appointment_date', $date, PDO::PARAM_STR);

        if (isset($input['status'])) {
            $statement->bindValue(':status', $input['status'], PDO::PARAM_STR);
        }

        if (isset($input['doctor_id'])) {
            $statement->bindValue(':doctor_id', (int) $input['doctor_id'], PDO::PARAM_INT);
        }

        if (isset($input['search'])) {
            $statement->bindValue(':search_name', $input['search'], PDO::PARAM_STR);
            $statement->bindValue(':search_number', $input['search'], PDO::PARAM_STR);
        }

        $statement->bindValue(':limit', $pageSize + 1, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $pageSize, PDO::PARAM_INT);
        $statement->execute();

        $appointments = $statement->fetchAll(PDO::FETCH_ASSOC);

        // Doctor names for the filter list.
        $doctors = $pdo->query(
            'SELECT d.doctor_id, u.full_name
             FROM doctors AS d
             JOIN users AS u ON u.user_id = d.user_id
             ORDER BY u.full_name'
        )->fetchAll(PDO::FETCH_ASSOC);

        return response()->json([
            'doctors' => $doctors,
            'date' => $date,
            'summary' => [
                'awaiting_check_in' => (int) $summary['awaiting_check_in'],
                'checked_in_that_day' => (int) $summary['checked_in_that_day'],
            ],
            'data' => array_slice($appointments, 0, $pageSize),
            'page' => $page,
            'has_more' => count($appointments) > $pageSize,
        ])->header('Cache-Control', 'private, no-store');
    }
}