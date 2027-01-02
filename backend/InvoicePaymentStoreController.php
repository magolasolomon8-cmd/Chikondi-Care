<?php

namespace App\Http\Controllers\Billing;

use App\Domain\Payment;
use App\Exceptions\ValidationException;
use App\Http\Controllers\Controller;
use App\Validation\Validator;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PDO;

final class InvoicePaymentStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $invoiceId,
    ): JsonResponse {
        $staffId = (int) $request->attributes->get('staff_account')['user_id'];

        try {
            $input = (new Validator($request->all()))->validate([
                'amount_paid' => ['required', 'regex:/\A[0-9]{1,10}\.[0-9]{2}\z/'],
                'payment_method' => ['required', 'in:CASH,MOBILE_MONEY,BANK_TRANSFER'],
            ]);

            $payment = DB::transaction(function () use (
                $database, $auditLogger, $invoiceId, $input, $staffId
            ): array {
                $pdo = $database->connection();

                $invoiceLookup = $pdo->prepare(
                    'SELECT invoice_id, issued_at
                     FROM invoices
                     WHERE invoice_id = :invoice_id
                     FOR UPDATE'
                );
                $invoiceLookup->execute(['invoice_id' => $invoiceId]);
                $invoice = $invoiceLookup->fetch(PDO::FETCH_ASSOC);

                abort_if($invoice === false, 404, 'Invoice not found.');
                abort_if($invoice['issued_at'] === null, 409, 'Issue the invoice before recording payment.');

                $existingPayment = $pdo->prepare(
                    'SELECT payment_id FROM payments WHERE invoice_id = :invoice_id'
                );
                $existingPayment->execute(['invoice_id' => $invoiceId]);

                abort_if(
                    $existingPayment->fetchColumn() !== false,
                    409,
                    'This invoice has already been paid.'
                );

                $record = new Payment((int) $invoiceId, $input['amount_paid'], $input['payment_method']);
                $total = $record->checkAmount($pdo);

                abort_if($total === null, 409, 'This invoice does not require a payment.');

                $paymentId = $record->save($pdo, $staffId);
                $auditLogger->record($staffId, 'PAYMENT_RECORDED', 'payment', $paymentId);

                return [
                    'payment_id' => $paymentId,
                    'invoice_id' => (int) $invoice['invoice_id'],
                    'receipt_number' => $record->receiptNumber(),
                    'amount_paid' => $total,
                    'payment_method' => $input['payment_method'],
                ];
            });
        } catch (ValidationException $error) {
            return response()->json(['message' => $error->getMessage(), 'errors' => $error->errors()], 422);
        }

        return response()
            ->json(['message' => 'Full payment recorded.', 'data' => $payment], 201)
            ->header('Cache-Control', 'no-store');
    }
}