<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class StockMovementIndexController extends Controller
{
    public function __invoke(Request $request, Database $database): JsonResponse
    {
        $filters = $request->validate([
            'medicine_id' => ['sometimes', 'integer', 'between:1,4294967295'],
            'movement_type' => ['sometimes', 'string', 'in:RECEIPT,DISPENSE,ADJUSTMENT'],
            'before_id' => ['sometimes', 'string', 'regex:/\A[1-9][0-9]{0,19}\z/'],
        ]);

        $sql = 'SELECT sm.stock_movement_id, sm.created_at, sm.movement_type,
                       sm.quantity_change, sm.notes, sm.recorded_by,
                       u.full_name AS recorded_by_name,
                       m.medicine_id, m.medicine_code, m.medicine_name,
                       m.strength, m.dosage_form, m.dispensing_unit
                FROM stock_movements AS sm
                JOIN medicines AS m ON m.medicine_id = sm.medicine_id
                LEFT JOIN users AS u ON u.user_id = sm.recorded_by
                WHERE 1 = 1';

        $params = [];
        if (isset($filters['medicine_id'])) {
            $sql .= ' AND sm.medicine_id = :medicine_id';
            $params['medicine_id'] = (int) $filters['medicine_id'];
        }
        if (isset($filters['movement_type'])) {
            $sql .= ' AND sm.movement_type = :movement_type';
            $params['movement_type'] = $filters['movement_type'];
        }
        if (isset($filters['before_id'])) {
            $sql .= ' AND sm.stock_movement_id < :before_id';
            $params['before_id'] = $filters['before_id'];
        }

        // Fetch one extra row to detect another page without counting the full history.
        $sql .= ' ORDER BY sm.stock_movement_id DESC LIMIT 26';
        $statement = $database->connection()->prepare($sql);
        $statement->execute($params);
        $rows = $statement->fetchAll(PDO::FETCH_ASSOC);
        $hasMore = count($rows) > 25;
        if ($hasMore) {
            array_pop($rows);
        }

        foreach ($rows as $index => $row) {
            // Preserve BIGINT identifiers when JSON is read in JavaScript.
            $rows[$index]['stock_movement_id'] = (string) $row['stock_movement_id'];
            $rows[$index]['medicine_id'] = (int) $row['medicine_id'];
            $rows[$index]['recorded_by'] = (int) $row['recorded_by'];
            $rows[$index]['quantity_change'] = (int) $row['quantity_change'];
        }

        return response()->json([
            'data' => $rows,
            'has_more' => $hasMore,
            'next_before_id' => $hasMore ? $rows[array_key_last($rows)]['stock_movement_id'] : null,
        ])->header('Cache-Control', 'private, no-store');
    }
}
