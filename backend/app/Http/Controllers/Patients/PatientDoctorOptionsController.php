<?php

namespace App\Http\Controllers\Patients;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class PatientDoctorOptionsController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $statement = $database->connection()->query(
            "SELECT d.doctor_id, d.doctor_number, u.full_name
             FROM doctors AS d
             JOIN users AS u ON u.user_id = d.user_id
             JOIN roles AS r ON r.role_id = u.role_id
             WHERE u.is_active = 1
               AND r.role_code = 'DOCTOR'
             ORDER BY u.full_name, d.doctor_id"
        );

        return response()
            ->json(['data' => $statement->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'no-store');
    }
}