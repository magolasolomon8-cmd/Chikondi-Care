<?php

namespace App\Http\Controllers\Doctors;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class StaffDoctorIndexController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $statement = $database->connection()->query(
            'SELECT d.doctor_id, d.user_id, d.doctor_number, u.full_name,
                    d.telephone, d.consulting_room, d.employment_type,
                    u.is_active
             FROM doctors AS d
             JOIN users AS u ON u.user_id = d.user_id
             ORDER BY u.full_name, d.doctor_id'
        );

        return response()
            ->json(['data' => $statement->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'no-store');
    }
}