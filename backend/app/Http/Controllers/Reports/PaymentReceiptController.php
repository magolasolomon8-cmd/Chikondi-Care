<?php
namespace App\Http\Controllers\Reports;
use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use PDO;

final class PaymentReceiptController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $paymentId,
    ): Response {
        $statement = $database->connection()->prepare(
            'SELECT pay.payment_id, pay.receipt_number, pay.amount_paid,
                    pay.payment_method, pay.paid_at, i.invoice_number,
                    p.patient_number, p.full_name
             FROM payments AS pay
             JOIN invoices AS i ON i.invoice_id = pay.invoice_id
             JOIN consultations AS c ON c.consultation_id = i.consultation_id
             JOIN appointments AS a ON a.appointment_id = c.appointment_id
             JOIN patients AS p ON p.patient_id = a.patient_id
             WHERE pay.payment_id = :payment_id'
        );
        $statement->execute(['payment_id' => $paymentId]);
        $receipt = $statement->fetch(PDO::FETCH_ASSOC);

        abort_if($receipt === false, 404, 'Payment not found.');

        $options = new Options();
        $options->setIsRemoteEnabled(false);

        $pdf = new Dompdf($options);
        $pdf->loadHtml(view('reports.payment-receipt', ['receipt' => $receipt])->render());
        $pdf->setPaper('A4');
        $pdf->render();

        $staffId = (int) $request->attributes->get('staff_account')['user_id'];
        $auditLogger->record(
            $staffId,
            'PAYMENT_RECEIPT_EXPORTED',
            'payment',
            (int) $receipt['payment_id'],
        );

        $filename = 'payment-receipt-' . (int) $receipt['payment_id'] . '.pdf';

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="' . $filename . '"',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}