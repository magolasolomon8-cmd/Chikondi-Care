<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class DailyAppointmentListController extends Controller
{
    public function __invoke(Request $request, Database $database): JsonResponse
    {
        $input = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'status' => ['sometimes', 'required', 'in:BOOKED,CHECKED_IN,COMPLETED,CANCELLED'],
            'doctor_id' => ['sometimes', 'required', 'integer', 'between:1,4294967295'],
            'search' => ['nullable', 'string', 'max:100'],
            'page' => ['sometimes', 'required', 'integer', 'between:1,10000'],
        ]);

        $pdo = $database->connection();
        $page = (int) ($input['page'] ?? 1);
        $size = 20;

        // Keep all doctors scheduled for this date available as filter options.
        // Historical appointments remain visible if an account later becomes inactive.
        $options = $pdo->prepare(
            'SELECT DISTINCT d.doctor_id, d.doctor_number, u.full_name AS doctor_name
             FROM appointments AS a
             JOIN doctors AS d ON d.doctor_id = a.doctor_id
             JOIN users AS u ON u.user_id = d.user_id
             WHERE a.appointment_date = :day
             ORDER BY doctor_name, d.doctor_id'
        );
        $options->execute(['day' => $input['date']]);
        $doctors = $options->fetchAll(PDO::FETCH_ASSOC);

        $sql = 'SELECT a.appointment_id, a.appointment_date, a.start_time, a.status,
                       p.full_name AS patient_name, d.doctor_id, d.doctor_number,
                       u.full_name AS doctor_name
                FROM appointments AS a
                JOIN patients AS p ON p.patient_id = a.patient_id
                JOIN doctors AS d ON d.doctor_id = a.doctor_id
                JOIN users AS u ON u.user_id = d.user_id
                WHERE a.appointment_date = :day';

        if (isset($input['status'])) {
            $sql .= ' AND a.status = :status';
        }
        if (isset($input['doctor_id'])) {
            $sql .= ' AND a.doctor_id = :doctor';
        }
        $search = trim($input['search'] ?? '');
        if ($search !== '') {
            // LOCATE treats percent signs and underscores as literal characters.
            $sql .= ' AND (LOCATE(:name_query, p.full_name) > 0
                       OR LOCATE(:number_query, p.patient_number) > 0)';
        }

        $sql .= ' ORDER BY a.start_time, a.appointment_id LIMIT :limit OFFSET :offset';
        $statement = $pdo->prepare($sql);
        $statement->bindValue(':day', $input['date'], PDO::PARAM_STR);
        if (isset($input['status'])) {
            $statement->bindValue(':status', $input['status'], PDO::PARAM_STR);
        }
        if (isset($input['doctor_id'])) {
            $statement->bindValue(':doctor', (int) $input['doctor_id'], PDO::PARAM_INT);
        }
        if ($search !== '') {
            $statement->bindValue(':name_query', $search, PDO::PARAM_STR);
            $statement->bindValue(':number_query', $search, PDO::PARAM_STR);
        }
        $statement->bindValue(':limit', $size + 1, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $size, PDO::PARAM_INT);
        $statement->execute();
        $rows = $statement->fetchAll(PDO::FETCH_ASSOC);

        return response()->json([
            'date' => $input['date'],
            'doctors' => $doctors,
            'data' => array_slice($rows, 0, $size),
            'page' => $page,
            'has_more' => count($rows) > $size,
        ])->header('Cache-Control', 'private, no-store');
    }
}
