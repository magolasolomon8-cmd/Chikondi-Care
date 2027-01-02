<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class PharmacyStockReceiptController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $input = $request->validate([
            'medicine_id' => ['required', 'integer', 'between:1,4294967295'],
            'quantity' => ['required', 'integer', 'between:1,2147483647'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $medicineId = (int) $input['medicine_id'];
        $quantity = (int) $input['quantity'];
        $staffId = (int) $request->attributes->get('staff_account')['user_id'];

        $movementId = DB::transaction(function () use (
            $database, $auditLogger, $input, $medicineId, $quantity, $staffId
        ): int {
            $pdo = $database->connection();

            $medicine = $pdo->prepare(
                'SELECT medicine_id
                 FROM medicines
                 WHERE medicine_id = :medicine_id AND is_active = 1
                 FOR UPDATE'
            );
            $medicine->execute(['medicine_id' => $medicineId]);

            if ($medicine->fetchColumn() === false) {
                throw ValidationException::withMessages([
                    'medicine_id' => 'Select an active medicine from the catalogue.',
                ]);
            }

            $insert = $pdo->prepare(
                "INSERT INTO stock_movements (
                    medicine_id, recorded_by, movement_type, quantity_change, notes
                 ) VALUES (
                    :medicine_id, :recorded_by, 'RECEIPT', :quantity_change, :notes
                 )"
            );
            $insert->execute([
                'medicine_id' => $medicineId,
                'recorded_by' => $staffId,
                'quantity_change' => $quantity,
                'notes' => $input['notes'] ?? null,
            ]);

            $id = (int) $pdo->lastInsertId();
            $auditLogger->record($staffId, 'STOCK_RECEIVED', 'stock_movement', $id);

            return $id;
        });

        return response()->json([
            'message' => 'Stock receipt recorded.',
            'data' => [
                'stock_movement_id' => $movementId,
                'medicine_id' => $medicineId,
                'movement_type' => 'RECEIPT',
                'quantity_change' => $quantity,
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }
}