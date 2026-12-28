<?php
namespace App\Http\Controllers\Reports;
use App\Http\Controllers\Controller;
use App\Support\Database;
use Dompdf\Dompdf;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use PDO;

final class PatientPrescriptionReportController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        int $patientId
    ): Response {
        $staff = $request->attributes->get('staff_account');
        $pdo = $database->connection();

        $statement = $pdo->prepare(
            "SELECT p.patient_number,
                    p.full_name AS patient_name,
                    a.appointment_date,
                    m.medicine_name,
                    rx.dosage,
                    rx.frequency,
                    rx.duration,
                    rx.quantity_prescribed,
                    rx.instructions
             FROM prescriptions AS rx
             JOIN medicines AS m ON m.medicine_id = rx.medicine_id
             JOIN consultations AS c ON c.consultation_id = rx.consultation_id
             JOIN appointments AS a ON a.appointment_id = c.appointment_id
             JOIN patients AS p ON p.patient_id = a.patient_id
             JOIN doctors AS d ON d.doctor_id = a.doctor_id
             JOIN users AS viewer ON viewer.user_id = :staff_id
             JOIN roles AS r ON r.role_id = viewer.role_id
             WHERE p.patient_id = :patient_id
               AND (
                   r.role_code = 'ADMINISTRATOR'
                   OR (r.role_code = 'DOCTOR' AND d.user_id = viewer.user_id)
               )
             ORDER BY a.appointment_date DESC, rx.prescription_id DESC"
        );

        $statement->bindValue(':patient_id', $patientId, PDO::PARAM_INT);
        $statement->bindValue(':staff_id', (int) $staff['user_id'], PDO::PARAM_INT);
        $statement->execute();

        $prescriptions = $statement->fetchAll(PDO::FETCH_ASSOC);
        abort_if($prescriptions === [], 404, 'No prescription records found.');

        $html = view('reports.patient-prescriptions', [
            'patient' => $prescriptions[0],
            'prescriptions' => $prescriptions,
        ])->render();

        $pdf = new Dompdf(['isRemoteEnabled' => false]);
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->setPaper('A4', 'portrait');
        $pdf->render();

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="prescriptions-' . $patientId . '.pdf"',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}