<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Support\Database;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use PDO;

final class ConsultationFeeIndexController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $today = (new DateTimeImmutable('now', new DateTimeZone('Africa/Blantyre')))
            ->format('Y-m-d');

        // Keep inactive types and types without prices visible to the accountant.
        $statement = $database->connection()->prepare(
            'SELECT t.consultation_type_id, t.type_code, t.type_name, t.is_active,
                    c.fee_setting_id AS current_fee_setting_id,
                    c.fee_amount AS current_fee,
                    c.effective_from AS current_effective_from,
                    n.fee_setting_id AS next_fee_setting_id,
                    n.fee_amount AS next_fee,
                    n.effective_from AS next_effective_from
             FROM consultation_types AS t
             LEFT JOIN consultation_fee_settings AS c
               ON c.consultation_type_id = t.consultation_type_id
              AND c.effective_from = (
                  SELECT MAX(f.effective_from)
                  FROM consultation_fee_settings AS f
                  WHERE f.consultation_type_id = t.consultation_type_id
                    AND f.effective_from <= :current_day
              )
             LEFT JOIN consultation_fee_settings AS n
               ON n.consultation_type_id = t.consultation_type_id
              AND n.effective_from = (
                  SELECT MIN(f.effective_from)
                  FROM consultation_fee_settings AS f
                  WHERE f.consultation_type_id = t.consultation_type_id
                    AND f.effective_from > :after_day
              )
             ORDER BY t.type_name, t.consultation_type_id'
        );
        $statement->execute(['current_day' => $today, 'after_day' => $today]);

        $types = [];
        while ($row = $statement->fetch(PDO::FETCH_ASSOC)) {
            $row['consultation_type_id'] = (int) $row['consultation_type_id'];
            $row['is_active'] = (bool) $row['is_active'];

            foreach (['current', 'next'] as $period) {
                $id = $period . '_fee_setting_id';
                $fee = $period . '_fee';
                if ($row[$id] !== null) {
                    $row[$id] = (int) $row[$id];
                    $row[$fee] = (string) $row[$fee];
                }
            }

            $row['available_for_consultation'] =
                $row['is_active'] && $row['current_fee_setting_id'] !== null;
            $types[] = $row;
        }

        return response()->json([
            'business_date' => $today,
            'currency' => 'MWK',
            'total' => count($types),
            'data' => $types,
        ])->header('Cache-Control', 'private, no-store');
    }
}
