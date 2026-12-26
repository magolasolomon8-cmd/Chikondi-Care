<?php

namespace App\Http\Controllers\Doctors;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class DoctorAccountOptionsController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $statement = $database->connection()->query(
            "SELECT u.user_id, u.full_name, u.username
             FROM users AS u
             JOIN roles AS r ON r.role_id = u.role_id
             WHERE u.is_active = 1
               AND r.role_code = 'DOCTOR'
               AND NOT EXISTS (
                   SELECT 1 FROM doctors AS d
                   WHERE d.user_id = u.user_id
               )
             ORDER BY u.full_name, u.user_id"
        );

        return response()->json([
            'data' => $statement->fetchAll(PDO::FETCH_ASSOC),
        ])->header('Cache-Control', 'private, no-store');
    }
}
