<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PDO;

final class PharmacyDispensationStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $invoiceItemId,
    ): JsonResponse {
        $input = $request->validate([
            'quantity' => ['required', 'integer', 'between:1,2147483647'],
        ]);

        $quantity = (int) $input['quantity'];
        $staffId = (int) $request->attributes->get('staff_account')['user_id'];

        $result = DB::transaction(function () use (
            $database, $auditLogger, $invoiceItemId, $quantity, $staffId
        ): array {
            $pdo = $database->connection();

            $lookup = $pdo->prepare(
                "SELECT ii.invoice_id, ii.quantity AS billed_quantity,
                        i.issued_at, p.medicine_id, p.quantity_prescribed
                 FROM invoice_items AS ii
                 JOIN invoices AS i ON i.invoice_id = ii.invoice_id
                 JOIN prescriptions AS p ON p.prescription_id = ii.prescription_id
                 WHERE ii.invoice_item_id = :invoice_item_id
                   AND ii.item_type = 'MEDICINE'
                   AND p.consultation_id = i.consultation_id
                 FOR UPDATE"
            );
            $lookup->execute(['invoice_item_id' => $invoiceItemId]);
            $item = $lookup->fetch(PDO::FETCH_ASSOC);

            abort_if($item === false, 404, 'Billed medicine line not found.');
            abort_if($item['issued_at'] === null, 409, 'Issue the invoice before dispensing.');

            $medicineId = (int) $item['medicine_id'];

            $lockMedicine = $pdo->prepare(
                'SELECT medicine_id FROM medicines
                 WHERE medicine_id = :medicine_id
                 FOR UPDATE'
            );
            $lockMedicine->execute(['medicine_id' => $medicineId]);
            abort_if($lockMedicine->fetchColumn() === false, 409, 'Medicine is unavailable.');

            $payment = $pdo->prepare(
                'SELECT payment_id FROM payments WHERE invoice_id = :invoice_id'
            );
            $payment->execute(['invoice_id' => $item['invoice_id']]);

            if ($payment->fetchColumn() === false) {
                $total = $pdo->prepare(
                    'SELECT COALESCE(SUM(quantity * unit_price), 0.00) = 0
                     FROM invoice_items WHERE invoice_id = :invoice_id'
                );
                $total->execute(['invoice_id' => $item['invoice_id']]);

                abort_if((int) $total->fetchColumn() !== 1, 409, 'Settle the invoice before dispensing.');
            }

            $dispensed = $pdo->prepare(
                'SELECT COALESCE(SUM(-sm.quantity_change), 0)
                 FROM dispensations AS d
                 JOIN stock_movements AS sm ON sm.stock_movement_id = d.stock_movement_id
                 WHERE d.invoice_item_id = :invoice_item_id'
            );
            $dispensed->execute(['invoice_item_id' => $invoiceItemId]);

            $remaining = min(
                (int) $item['billed_quantity'],
                (int) $item['quantity_prescribed'],
            ) - (int) $dispensed->fetchColumn();

            abort_if($remaining <= 0, 409, 'This medicine line has already been fully dispensed.');
            abort_if($quantity > $remaining, 409, 'Quantity exceeds the amount remaining on this medicine line.');

            $stock = $pdo->prepare(
                'SELECT quantity_in_stock FROM v_medicine_stock
                 WHERE medicine_id = :medicine_id'
            );
            $stock->execute(['medicine_id' => $medicineId]);

            abort_if((int) $stock->fetchColumn() < $quantity, 409, 'Insufficient medicine stock.');

            $movement = $pdo->prepare(
                "INSERT INTO stock_movements (
                    medicine_id, recorded_by, movement_type, quantity_change
                 ) VALUES (
                    :medicine_id, :recorded_by, 'DISPENSE', :quantity_change
                 )"
            );
            $movement->execute([
                'medicine_id' => $medicineId,
                'recorded_by' => $staffId,
                'quantity_change' => -$quantity,
            ]);
            $movementId = (int) $pdo->lastInsertId();

            $dispensation = $pdo->prepare(
                'INSERT INTO dispensations (invoice_item_id, stock_movement_id)
                 VALUES (:invoice_item_id, :stock_movement_id)'
            );
            $dispensation->execute([
                'invoice_item_id' => $invoiceItemId,
                'stock_movement_id' => $movementId,
            ]);
            $dispensationId = (int) $pdo->lastInsertId();

            $auditLogger->record(
                $staffId,
                'MEDICINE_DISPENSED',
                'dispensation',
                $dispensationId,
            );

            return [
                'dispensation_id' => $dispensationId,
                'invoice_item_id' => (int) $invoiceItemId,
                'stock_movement_id' => $movementId,
                'medicine_id' => $medicineId,
                'quantity_dispensed' => $quantity,
                'quantity_remaining' => $remaining - $quantity,
            ];
        });

        return response()
            ->json(['message' => 'Medicine dispensed.', 'data' => $result], 201)
            ->header('Cache-Control', 'no-store');
    }
}