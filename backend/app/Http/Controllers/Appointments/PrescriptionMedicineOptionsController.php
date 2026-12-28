<?php

namespace App\Http\Controllers\Appointments;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class PrescriptionMedicineOptionsController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $statement = $database->connection()->query(
            'SELECT medicine_id, medicine_code, medicine_name, strength
             FROM medicines
             WHERE is_active = 1
             ORDER BY medicine_name, strength, medicine_id'
        );

        return response()
            ->json(['data' => $statement->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'private, no-store');
    }
}