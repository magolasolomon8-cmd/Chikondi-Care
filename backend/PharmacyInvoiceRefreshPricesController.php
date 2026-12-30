<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PDO;

final class PharmacyInvoiceRefreshPricesController extends Controller
{
    // GET previews the changes. PATCH confirms exactly the reviewed prices.
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $invoiceId,
    ): JsonResponse {
        $staffId = (int) ($request->attributes->get('staff_account')['user_id'] ?? 0);
        abort_if($staffId < 1, 401, 'Sign in to continue.');
        abort_unless($request->isMethod('GET') || $request->isMethod('HEAD')
            || $request->isMethod('PATCH'), 405);

        $save = $request->isMethod('PATCH');
        $input = $save ? $request->validate([
            'confirmed' => ['required', 'accepted'],
            'preview_token' => ['required', 'string', 'size:64'],
        ]) : [];

        $result = DB::transaction(function () use (
            $database, $auditLogger, $invoiceId, $staffId, $save, $input
        ): array {
            $pdo = $database->connection();
            $invoiceQuery = $pdo->prepare(
                'SELECT consultation_id, issued_at FROM invoices
                 WHERE invoice_id = ? FOR UPDATE'
            );
            $invoiceQuery->execute([$invoiceId]);
            $invoice = $invoiceQuery->fetch(PDO::FETCH_ASSOC);
            abort_if(!$invoice, 404, 'Invoice not found.');
            abort_if($invoice['issued_at'] !== null, 409, 'Issued invoices cannot be changed.');

            $paid = $pdo->prepare('SELECT payment_id FROM payments WHERE invoice_id = ? LIMIT 1');
            $paid->execute([$invoiceId]);
            abort_if($paid->fetchColumn() !== false, 409, 'Paid invoices cannot be changed.');

            $query = $pdo->prepare(
                "SELECT i.invoice_item_id, i.item_type, i.quantity, i.prescription_id,
                        i.unit_price AS old_price, m.medicine_id, m.is_active,
                        p.quantity_prescribed,
                        CASE WHEN i.item_type = 'MEDICINE' THEN m.unit_price
                             ELSE i.unit_price END AS new_price
                 FROM invoice_items i
                 LEFT JOIN prescriptions p ON p.prescription_id = i.prescription_id
                     AND p.consultation_id = ?
                 LEFT JOIN medicines m ON m.medicine_id = p.medicine_id
                 WHERE i.invoice_id = ?
                 ORDER BY i.invoice_item_id FOR UPDATE"
            );
            $query->execute([$invoice['consultation_id'], $invoiceId]);
            $rows = $query->fetchAll(PDO::FETCH_ASSOC);
            $changes = [];
            $fees = 0;
            foreach ($rows as $row) {
                if ($row['item_type'] === 'CONSULTATION') {
                    $fees++;
                    continue;
                }
                abort_if(
                    $row['medicine_id'] === null || (int) $row['is_active'] !== 1
                    || (int) $row['quantity_prescribed'] !== (int) $row['quantity']
                    || $row['new_price'] === null,
                    409, 'Review the prescription and medicine before refreshing prices.'
                );
                if ((string) $row['old_price'] !== (string) $row['new_price']) {
                    $changes[] = $row;
                }
            }
            abort_if($fees !== 1, 409, 'Review the consultation fee before continuing.');

            $token = hash_hmac('sha256', json_encode(
                [$staffId, $invoiceId, $invoice['consultation_id'], $rows], JSON_THROW_ON_ERROR
            ), (string) config('app.key'));

            $totals = $pdo->prepare(
                "SELECT SUM(i.quantity * i.unit_price) AS current_total,
                        SUM(i.quantity * CASE WHEN i.item_type = 'MEDICINE'
                            THEN m.unit_price ELSE i.unit_price END) AS proposed_total
                 FROM invoice_items i
                 LEFT JOIN prescriptions p ON p.prescription_id = i.prescription_id
                 LEFT JOIN medicines m ON m.medicine_id = p.medicine_id
                 WHERE i.invoice_id = ? FOR UPDATE"
            );
            $totals->execute([$invoiceId]);
            $amounts = $totals->fetch(PDO::FETCH_ASSOC);
            $data = ['invoice_id' => (int) $invoiceId, 'changes' => $changes];
            if (!$save) {
                return ['message' => 'Draft price preview.',
                    'data' => $data + $amounts + ['preview_token' => $token]];
            }

            abort_unless(hash_equals($token, $input['preview_token']), 409,
                'The draft or catalogue changed. Preview prices again.');

            if ($changes) {
                $update = $pdo->prepare(
                    "UPDATE invoice_items SET unit_price = ?
                     WHERE invoice_id = ? AND invoice_item_id = ? AND item_type = 'MEDICINE'
                       AND unit_price = ?"
                );
                foreach ($changes as $line) {
                    $update->execute([$line['new_price'], $invoiceId,
                        $line['invoice_item_id'], $line['old_price']]);
                    abort_unless($update->rowCount() === 1, 409, 'Reload the draft and try again.');
                }
                $auditLogger->record($staffId, 'INVOICE_PRICES_REFRESHED', 'invoice', (int) $invoiceId);
            }
            return [
                'message' => $changes ? 'Draft medicine prices refreshed.' : 'Prices are current.',
                'data' => $data + ['grand_total' => $amounts['proposed_total']],
            ];
        }, 3);

        return response()->json($result)->header('Cache-Control', 'no-store');
    }
}
