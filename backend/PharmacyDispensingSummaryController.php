<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Support\Database;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class PharmacyDispensingSummaryController extends Controller
{
    public function __invoke(Request $request, Database $database): JsonResponse
    {
        $input = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
        ]);

        $dayStart = new DateTimeImmutable(
            $input['date'],
            new DateTimeZone('Africa/Blantyre'),
        );

        $statement = $database->connection()->prepare(
            "SELECT COUNT(*) AS dispensing_transactions,
                    COUNT(DISTINCT sm.medicine_id) AS different_medicines_dispensed
             FROM dispensations AS d
             JOIN stock_movements AS sm
               ON sm.stock_movement_id = d.stock_movement_id
             WHERE sm.movement_type = 'DISPENSE'
               AND sm.created_at >= :day_start
               AND sm.created_at < :next_day_start"
        );

        $statement->execute([
            'day_start' => $dayStart->format('Y-m-d H:i:s'),
            'next_day_start' => $dayStart->modify('+1 day')->format('Y-m-d H:i:s'),
        ]);

        $summary = $statement->fetch(PDO::FETCH_ASSOC);

        return response()->json([
            'date' => $input['date'],
            'summary' => [
                'dispensing_transactions' => (int) $summary['dispensing_transactions'],
                'different_medicines_dispensed' => (int) $summary['different_medicines_dispensed'],
            ],
        ])->header('Cache-Control', 'private, no-store');
    }
}