<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Dompdf\Dompdf;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use PDO;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

// Daily appointment list per doctor, as PDF or Excel.
// A Doctor only ever receives their own appointments.
final class DailyAppointmentsReportController extends Controller
{
    public function __invoke(Request $request, Database $database, AuditLogger $audit): Response
    {
        $input = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'format' => ['nullable', 'in:pdf,xlsx'],
        ]);

        $date = $input['date'];
        $format = $input['format'] ?? 'pdf';
        $staffId = (int) $request->attributes->get('staff_account')['user_id'];
        $pdo = $database->connection();

        // The role comes from the database, never from the request.
        $actorQuery = $pdo->prepare(
            'SELECT r.role_code, d.doctor_id, u.full_name
             FROM users AS u
             JOIN roles AS r ON r.role_id = u.role_id
             LEFT JOIN doctors AS d ON d.user_id = u.user_id
             WHERE u.user_id = :user_id'
        );
        $actorQuery->execute(['user_id' => $staffId]);
        $actor = $actorQuery->fetch(PDO::FETCH_ASSOC);
        abort_if(!$actor, 403, 'Permission denied.');

        $where = 'a.appointment_date = :appointment_date';
        $parameters = ['appointment_date' => $date];
        $scope = 'All doctors';

        if ($actor['role_code'] === 'DOCTOR') {
            abort_if($actor['doctor_id'] === null, 403, 'No doctor profile is linked to your account.');
            $where .= ' AND a.doctor_id = :doctor_id';
            $parameters['doctor_id'] = (int) $actor['doctor_id'];
            $scope = 'Doctor: ' . $actor['full_name'];
        }

        $statement = $pdo->prepare(
            "SELECT a.appointment_id, a.start_time, a.status,
                    p.full_name AS patient_name, p.patient_number,
                    d.doctor_number, u.full_name AS doctor_name
             FROM appointments AS a
             JOIN patients AS p ON p.patient_id = a.patient_id
             JOIN doctors AS d ON d.doctor_id = a.doctor_id
             JOIN users AS u ON u.user_id = d.user_id
             WHERE {$where}
             ORDER BY u.full_name, a.start_time, a.appointment_id"
        );
        $statement->execute($parameters);
        $appointments = $statement->fetchAll(PDO::FETCH_ASSOC);

        $audit->record($staffId, 'DAILY_APPOINTMENTS_EXPORTED', 'user', $staffId);

        $generated = now('Africa/Blantyre')->format('Y-m-d H:i');
        $filename = "daily-appointments-{$date}.{$format}";

        if ($format === 'xlsx') {
            return response($this->workbook($date, $scope, $appointments), 200, [
                'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition' => 'attachment; filename="' . $filename . '"',
                'Cache-Control' => 'private, no-store',
            ]);
        }

        $html = view('reports.daily-appointments', compact('date', 'scope', 'generated', 'appointments'))->render();

        $pdf = new Dompdf(['isRemoteEnabled' => false]);
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->setPaper('A4', 'portrait');
        $pdf->render();

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="' . $filename . '"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    private function workbook(string $date, string $scope, array $appointments): string
    {
        $book = new Spreadsheet();
        $sheet = $book->getActiveSheet();
        $sheet->setTitle('Appointments');
        $sheet->setCellValue('A1', "ChikondiCare daily appointments {$date}");
        $sheet->setCellValueExplicit('A2', $scope, DataType::TYPE_STRING);
        $sheet->fromArray([['Doctor', 'Time', 'Patient number', 'Patient', 'Status']], null, 'A4');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);
        $sheet->getStyle('A4:E4')->getFont()->setBold(true);

        foreach ($appointments as $index => $appointment) {
            $values = [
                $appointment['doctor_name'],
                substr($appointment['start_time'], 0, 5),
                $appointment['patient_number'],
                $appointment['patient_name'],
                str_replace('_', ' ', $appointment['status']),
            ];

            // Written as text, so a name can never run as a formula.
            foreach ($values as $column => $value) {
                $sheet->setCellValueExplicit(
                    chr(65 + $column) . ($index + 5),
                    (string) $value,
                    DataType::TYPE_STRING,
                );
            }
        }

        foreach (['A' => 28, 'B' => 10, 'C' => 34, 'D' => 30, 'E' => 16] as $column => $width) {
            $sheet->getColumnDimension($column)->setWidth($width);
        }

        ob_start();
        (new Xlsx($book))->save('php://output');
        $book->disconnectWorksheets();

        return (string) ob_get_clean();
    }
}