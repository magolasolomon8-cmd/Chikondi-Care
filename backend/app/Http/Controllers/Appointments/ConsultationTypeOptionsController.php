<?php

namespace App\Http\Controllers\Appointments;

use App\Http\Controllers\Controller;
use App\Support\Database;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use PDO;

final class ConsultationTypeOptionsController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $today = (new DateTimeImmutable('now', new DateTimeZone('Africa/Blantyre')))
            ->format('Y-m-d');

        $statement = $database->connection()->prepare(
            'SELECT t.consultation_type_id, t.type_name
             FROM consultation_types AS t
             WHERE t.is_active = 1
               AND EXISTS (
                   SELECT 1
                   FROM consultation_fee_settings AS f
                   WHERE f.consultation_type_id = t.consultation_type_id
                     AND f.effective_from <= :clinic_date
               )
             ORDER BY t.type_name, t.consultation_type_id'
        );

        $statement->execute(['clinic_date' => $today]);

        return response()
            ->json(['data' => $statement->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'private, no-store');
    }
}