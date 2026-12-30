<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use PDO;

final class StockAdjustmentController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $staffId = (int) ($request->attributes->get('staff_account')['user_id'] ?? 0);
        abort_if($staffId < 1, 401, 'Sign in to continue.');

        $integer = static function (string $attribute, mixed $value, \Closure $fail): void {
            if (!is_int($value) && !is_string($value)) {
                $fail('Enter a whole number.');
            }
        };

        $input = $request->validate([
            'medicine_id' => ['bail', 'required', $integer, 'integer', 'between:1,4294967295'],
            'expected_stock' => ['bail', 'required', $integer, 'integer', 'min:0'],
            'quantity_change' => ['bail', 'required', $integer, 'integer', 'between:-2147483647,2147483647'],
            'reason' => ['required', 'string', 'in:DAMAGED,EXPIRED,MISSING,CORRECTION'],
            'notes' => ['required', 'string', 'max:240', 'regex:/\S/u'],
        ]);

        $medicineId = (int) $input['medicine_id'];
        $expected = (int) $input['expected_stock'];
        $change = (int) $input['quantity_change'];
        $reason = $input['reason'];
        $notes = $reason . ' - ' . trim($input['notes']);

        if ($change === 0 || ($change > 0 && $reason !== 'CORRECTION')) {
            throw ValidationException::withMessages([
                'quantity_change' => 'Enter a non-zero change. Damaged, expired and missing stock require a decrease.',
            ]);
        }

        $result = DB::transaction(function () use (
            $database, $auditLogger, $staffId, $medicineId, $expected, $change, $reason, $notes
        ): array {
            $pdo = $database->connection();

            // Receipts and dispensing use the same medicine row as their lock.
            $lock = $pdo->prepare(
                'SELECT medicine_id, is_active FROM medicines WHERE medicine_id = ? FOR UPDATE'
            );
            $lock->execute([$medicineId]);
            $medicine = $lock->fetch(PDO::FETCH_ASSOC);
            abort_if(!$medicine, 404, 'Medicine not found.');
            abort_unless((int) $medicine['is_active'] === 1, 409, 'This medicine is inactive.');

            $balance = $pdo->prepare(
                'SELECT COALESCE(SUM(quantity_change), 0) FROM stock_movements WHERE medicine_id = ?'
            );
            $balance->execute([$medicineId]);
            $before = (int) $balance->fetchColumn();
            abort_if($before !== $expected, 409, 'Stock changed. Refresh and review the adjustment again.');
            abort_if($change < -$before, 409, 'The adjustment would leave a negative stock balance.');
            abort_if($change > PHP_INT_MAX - $before, 409, 'The resulting balance is too large.');

            $insert = $pdo->prepare(
                "INSERT INTO stock_movements
                    (medicine_id, recorded_by, movement_type, quantity_change, notes)
                 VALUES (?, ?, 'ADJUSTMENT', ?, ?)"
            );
            $insert->execute([$medicineId, $staffId, $change, $notes]);
            $movementId = (int) $pdo->lastInsertId();
            $auditLogger->record($staffId, 'STOCK_ADJUSTED', 'stock_movement', $movementId);

            return [
                'stock_movement_id' => (string) $movementId,
                'medicine_id' => $medicineId,
                'movement_type' => 'ADJUSTMENT',
                'reason' => $reason,
                'quantity_before' => $before,
                'quantity_change' => $change,
                'quantity_in_stock' => $before + $change,
            ];
        }, 3);

        return response()->json([
            'message' => 'Stock adjustment recorded.',
            'data' => $result,
        ], 201)->header('Cache-Control', 'private, no-store');
    }
}
