<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class MedicineIndexController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $statement = $database->connection()->query(
            "SELECT
                m.medicine_id,
                m.medicine_code,
                m.medicine_name,
                m.strength,
                m.dosage_form,
                m.dispensing_unit,
                m.unit_price,
                m.is_active,
                COALESCE(s.quantity_in_stock, 0) AS quantity_in_stock,

                CASE
                    WHEN m.is_active = 0 THEN 'INACTIVE'
                    WHEN COALESCE(s.quantity_in_stock, 0) <= 0
                        THEN 'OUT_OF_STOCK'
                    WHEN COALESCE(s.quantity_in_stock, 0) <= 10
                        THEN 'LOW_STOCK'
                    ELSE 'IN_STOCK'
                END AS stock_status

            FROM medicines AS m

            LEFT JOIN v_medicine_stock AS s
                ON m.medicine_id = s.medicine_id

            ORDER BY m.medicine_name, m.medicine_id"
        );

        $medicines = $statement->fetchAll(PDO::FETCH_ASSOC);

        return response()->json([
            'data' => $medicines,
            'total' => count($medicines),
        ])->header('Cache-Control', 'private, no-store');
    }
}