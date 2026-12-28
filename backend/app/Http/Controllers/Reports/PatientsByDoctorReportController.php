<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use PDO;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use RuntimeException;

final class PatientsByDoctorReportController extends Controller
{
    // Keep RequireStaffSession and reports.patients_by_doctor.export on the route.
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $audit,
        string $doctorId
    ): Response {
        $staffId = (int) ($request->attributes->get('staff_account')['user_id'] ?? 0);
        abort_if($staffId < 1, 401);
        abort_unless(preg_match('/^[1-9][0-9]{0,9}$/D', $doctorId)
            && (int) $doctorId <= 4294967295, 404);
        $id = (int) $doctorId;
        $pdo = $database->connection();

        // Resolve the caller from the authenticated session, never a request parameter.
        $actorQuery = $pdo->prepare(
            'SELECT r.role_code, d.doctor_id
             FROM users AS u
             JOIN roles AS r ON r.role_id = u.role_id
             LEFT JOIN doctors AS d ON d.user_id = u.user_id
             WHERE u.user_id = :staff_id AND u.is_active = 1
               AND u.must_change_password = 0'
        );
        $actorQuery->execute(['staff_id' => $staffId]);
        $actor = $actorQuery->fetch(PDO::FETCH_ASSOC);
        $allowed = $actor && (
            $actor['role_code'] === 'ADMINISTRATOR'
            || ($actor['role_code'] === 'DOCTOR' && (int) $actor['doctor_id'] === $id)
        );
        abort_unless($allowed, 403, 'Permission denied.');

        $doctorQuery = $pdo->prepare(
            'SELECT d.doctor_number, u.full_name
             FROM doctors AS d JOIN users AS u ON u.user_id = d.user_id
             WHERE d.doctor_id = :doctor_id'
        );
        $doctorQuery->execute(['doctor_id' => $id]);
        $doctor = $doctorQuery->fetch(PDO::FETCH_ASSOC);
        abort_if(!$doctor, 404, 'Doctor not found.');

        // A registered patient may have no visits, or have visited another doctor.
        $query = $pdo->prepare(
            'SELECT p.patient_number, p.full_name
             FROM patients AS p
             WHERE p.primary_doctor_id = :doctor_id
             ORDER BY p.full_name, p.patient_number'
        );
        $query->execute(['doctor_id' => $id]);
        $patients = $query->fetchAll(PDO::FETCH_ASSOC);
        $audit->record($staffId, 'PATIENT_LIST_ACCESSED', 'doctor', $id);

        $stamp = now('Africa/Blantyre');
        $bytes = $this->workbook($doctor, $patients, $stamp->format('Y-m-d H:i:s'));
        $audit->record($staffId, 'PATIENT_LIST_XLSX_GENERATED', 'doctor', $id);

        $filename = 'registered-patients-doctor-' . $id . '-' . $stamp->format('Y-m-d') . '.xlsx';
        return response($bytes, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function workbook(array $doctor, array $patients, string $generated): string
    {
        $book = new Spreadsheet();
        $stream = fopen('php://memory', 'w+b');
        if ($stream === false) {
            throw new RuntimeException('Could not initialise the workbook.');
        }

        try {
            $sheet = $book->getActiveSheet();
            $sheet->setTitle('Registered patients');
            $sheet->setShowGridlines(false);
            foreach (['A' => 9, 'B' => 38, 'C' => 53] as $column => $width) {
                $sheet->getColumnDimension($column)->setWidth($width);
            }
            $sheet->getDefaultRowDimension()->setRowHeight(20);
            $headings = [
                1 => 'ChikondiCare   /   Registered patients',
                2 => 'Primary doctor: ' . $doctor['full_name'] . '   |   ' . $doctor['doctor_number'],
                3 => 'Generated ' . $generated . ' Malawi time   |   ' . count($patients) . ' registered   |   Confidential',
            ];
            foreach ($headings as $row => $text) {
                $sheet->mergeCells("A{$row}:C{$row}");
                $sheet->setCellValueExplicit("A{$row}", $text, DataType::TYPE_STRING);
            }
            $sheet->getRowDimension(1)->setRowHeight(32);
            $sheet->getRowDimension(2)->setRowHeight(34);
            $sheet->getStyle('A2')->getAlignment()->setWrapText(true);
            $sheet->getStyle('A1')->getFont()->setSize(16);
            $sheet->getStyle('A3')->getFont()->setSize(10)->getColor()->setRGB('475569');
            $sheet->fromArray([['No.', 'Patient number', 'Full name']], null, 'A5');
            foreach (['A1:C1' => '075FBD', 'A5:C5' => '087F78'] as $range => $color) {
                $sheet->getStyle($range)->getFill()->setFillType(Fill::FILL_SOLID)
                    ->getStartColor()->setRGB($color);
                $sheet->getStyle($range)->getFont()->setBold(true)->getColor()->setRGB('FFFFFF');
            }

            foreach ($patients as $index => $patient) {
                $row = $index + 6;
                $sheet->setCellValue("A{$row}", $index + 1);
                // Store database values as literal text, including formula-like names.
                $sheet->setCellValueExplicit("B{$row}", $patient['patient_number'], DataType::TYPE_STRING);
                $sheet->setCellValueExplicit("C{$row}", $patient['full_name'], DataType::TYPE_STRING);
                $sheet->getRowDimension($row)->setRowHeight(-1);
                if ($index % 2 === 1) {
                    $sheet->getStyle("A{$row}:C{$row}")->getFill()->setFillType(Fill::FILL_SOLID)
                        ->getStartColor()->setRGB('EFF6FF');
                }
            }
            if ($patients) {
                $last = count($patients) + 5;
                $sheet->getStyle("B6:C{$last}")->getAlignment()->setWrapText(true);
                $sheet->setAutoFilter("A5:C{$last}");
            } else {
                $sheet->mergeCells('A6:C6');
                $sheet->setCellValue('A6', 'No patients registered under this doctor.');
            }
            $sheet->freezePane('A6');
            $sheet->getPageSetup()->setRowsToRepeatAtTopByStartAndEnd(1, 5);
            $sheet->getPageSetup()->setFitToWidth(1)->setFitToHeight(0);
            (new Xlsx($book))->save($stream);
            rewind($stream);
            $bytes = stream_get_contents($stream);
            if ($bytes === false || !str_starts_with($bytes, "PK\x03\x04")) {
                throw new RuntimeException('Unable to generate the Excel file.');
            }
            return $bytes;
        } finally {
            fclose($stream);
            $book->disconnectWorksheets();
        }
    }
}
