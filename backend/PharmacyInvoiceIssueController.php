<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PDO;

final class PharmacyInvoiceIssueController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $invoiceId,
    ): JsonResponse {
        $staffId = (int) $request->attributes->get('staff_account')['user_id'];

        $issuedAt = DB::transaction(function () use (
            $database, $auditLogger, $invoiceId, $staffId
        ): string {
            $pdo = $database->connection();

            $lookup = $pdo->prepare(
                'SELECT consultation_id, issued_at
                 FROM invoices
                 WHERE invoice_id = :invoice_id
                 FOR UPDATE'
            );
            $lookup->execute(['invoice_id' => $invoiceId]);
            $invoice = $lookup->fetch(PDO::FETCH_ASSOC);

            abort_if($invoice === false, 404, 'Invoice not found.');
            abort_if($invoice['issued_at'] !== null, 409, 'Invoice has already been issued.');

            $lockConsultation = $pdo->prepare(
                'SELECT consultation_id FROM consultations
                 WHERE consultation_id = :consultation_id
                 FOR UPDATE'
            );
            $lockConsultation->execute([
                'consultation_id' => $invoice['consultation_id'],
            ]);
            $lockConsultation->fetchColumn();

            $lines = $pdo->prepare(
                'SELECT item_type, prescription_id, quantity
                 FROM invoice_items
                 WHERE invoice_id = :invoice_id'
            );
            $lines->execute(['invoice_id' => $invoiceId]);

            $consultationLines = 0;
            $billedQuantities = [];

            foreach ($lines->fetchAll(PDO::FETCH_ASSOC) as $line) {
                if ($line['item_type'] === 'CONSULTATION') {
                    $consultationLines++;
                    continue;
                }

                $billedQuantities[(int) $line['prescription_id']] = (int) $line['quantity'];
            }

            $prescriptions = $pdo->prepare(
                'SELECT prescription_id, medicine_id, quantity_prescribed
                 FROM prescriptions
                 WHERE consultation_id = :consultation_id'
            );
            $prescriptions->execute([
                'consultation_id' => $invoice['consultation_id'],
            ]);

            $prescribedQuantities = [];
            $requiredStock = [];

            foreach ($prescriptions->fetchAll(PDO::FETCH_ASSOC) as $prescription) {
                $prescriptionId = (int) $prescription['prescription_id'];
                $medicineId = (int) $prescription['medicine_id'];
                $quantity = (int) $prescription['quantity_prescribed'];

                $prescribedQuantities[$prescriptionId] = $quantity;
                $requiredStock[$medicineId] = ($requiredStock[$medicineId] ?? 0) + $quantity;
            }

            ksort($billedQuantities);
            ksort($prescribedQuantities);

            abort_if(
                $consultationLines !== 1 || $billedQuantities !== $prescribedQuantities,
                409,
                'The draft invoice no longer matches the consultation and prescriptions.'
            );

            $stock = $pdo->prepare(
                'SELECT quantity_in_stock
                 FROM v_medicine_stock
                 WHERE medicine_id = :medicine_id'
            );

            foreach ($requiredStock as $medicineId => $quantity) {
                $stock->execute(['medicine_id' => $medicineId]);

                abort_if(
                    (int) $stock->fetchColumn() < $quantity,
                    409,
                    "Insufficient stock for medicine {$medicineId}."
                );
            }

            $issuedAt = (new DateTimeImmutable('now', new DateTimeZone('Africa/Blantyre')))
                ->format('Y-m-d H:i:s');

            $update = $pdo->prepare(
                'UPDATE invoices SET issued_at = :issued_at
                 WHERE invoice_id = :invoice_id'
            );
            $update->execute([
                'issued_at' => $issuedAt,
                'invoice_id' => $invoiceId,
            ]);

            $auditLogger->record($staffId, 'INVOICE_ISSUED', 'invoice', (int) $invoiceId);

            return $issuedAt;
        });

        return response()->json([
            'message' => 'Invoice issued.',
            'data' => [
                'invoice_id' => (int) $invoiceId,
                'issued_at' => $issuedAt,
            ],
        ])->header('Cache-Control', 'no-store');
    }
}