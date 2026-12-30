<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class PharmacyInvoiceStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $consultationId,
    ): JsonResponse {
        $staffId = (int) $request->attributes->get('staff_account')['user_id'];
        $invoiceNumber = 'INV-' . strtoupper(bin2hex(random_bytes(12)));

        $invoice = DB::transaction(function () use (
            $database, $auditLogger, $consultationId, $staffId, $invoiceNumber
        ): array {
            $pdo = $database->connection();

            $consultation = $pdo->prepare(
                'SELECT fee_setting_id
                 FROM consultations
                 WHERE consultation_id = :consultation_id
                 FOR UPDATE'
            );
            $consultation->execute(['consultation_id' => $consultationId]);
            $feeSettingId = $consultation->fetchColumn();

            abort_if($feeSettingId === false, 404, 'Consultation not found.');

            $existing = $pdo->prepare(
                'SELECT invoice_id FROM invoices
                 WHERE consultation_id = :consultation_id'
            );
            $existing->execute(['consultation_id' => $consultationId]);

            abort_if(
                $existing->fetchColumn() !== false,
                409,
                'This consultation already has an invoice.'
            );

            $header = $pdo->prepare(
                'INSERT INTO invoices (consultation_id, invoice_number, created_by)
                 VALUES (:consultation_id, :invoice_number, :created_by)'
            );
            $header->execute([
                'consultation_id' => $consultationId,
                'invoice_number' => $invoiceNumber,
                'created_by' => $staffId,
            ]);
            $invoiceId = (int) $pdo->lastInsertId();

            $feeLine = $pdo->prepare(
                "INSERT INTO invoice_items (
                    invoice_id, item_type, description, quantity, unit_price
                 )
                 SELECT :invoice_id, 'CONSULTATION', t.type_name, 1, f.fee_amount
                 FROM consultation_fee_settings AS f
                 JOIN consultation_types AS t
                   ON t.consultation_type_id = f.consultation_type_id
                 WHERE f.fee_setting_id = :fee_setting_id"
            );
            $feeLine->execute([
                'invoice_id' => $invoiceId,
                'fee_setting_id' => $feeSettingId,
            ]);

            abort_if($feeLine->rowCount() !== 1, 409, 'Consultation fee is unavailable.');

            $medicineLines = $pdo->prepare(
                "INSERT INTO invoice_items (
                    invoice_id, prescription_id, item_type,
                    description, quantity, unit_price
                 )
                 SELECT :invoice_id, p.prescription_id, 'MEDICINE',
                        CONCAT(m.medicine_name, ' ', m.strength),
                        p.quantity_prescribed, m.unit_price
                 FROM prescriptions AS p
                 JOIN medicines AS m ON m.medicine_id = p.medicine_id
                 WHERE p.consultation_id = :consultation_id"
            );
            $medicineLines->execute([
                'invoice_id' => $invoiceId,
                'consultation_id' => $consultationId,
            ]);

            $auditLogger->record($staffId, 'INVOICE_DRAFT_CREATED', 'invoice', $invoiceId);

            return [
                'invoice_id' => $invoiceId,
                'invoice_number' => $invoiceNumber,
                'consultation_id' => (int) $consultationId,
                'line_count' => 1 + $medicineLines->rowCount(),
                'issued_at' => null,
            ];
        });

        return response()
            ->json(['message' => 'Draft invoice created.', 'data' => $invoice], 201)
            ->header('Cache-Control', 'no-store');
    }
}