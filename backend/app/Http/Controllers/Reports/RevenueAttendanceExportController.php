<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Dompdf\Dompdf;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

// Revenue and attendance summary for a date range, as PDF or Excel.
final class RevenueAttendanceExportController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        RevenueAttendanceReportController $report,
    ): Response {
        $format = $request->validate(['format' => ['required', 'in:pdf,xlsx']])['format'];

        // Reuse the on-screen report, so both always show the same figures.
        $data = $report($request, $database)->getData(true);
        $tables = $this->tables($data);
        $title = "ChikondiCare revenue and attendance: {$data['from']} to {$data['to']}";
        $filename = "revenue-attendance-{$data['from']}-to-{$data['to']}.{$format}";

        if ($format === 'xlsx') {
            return response($this->workbook($title, $tables), 200, [
                'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition' => 'attachment; filename="' . $filename . '"',
                'Cache-Control' => 'private, no-store',
            ]);
        }

        $pdf = new Dompdf(['isRemoteEnabled' => false]);
        $pdf->loadHtml($this->html($title, $tables), 'UTF-8');
        $pdf->setPaper('A4', 'portrait');
        $pdf->render();

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="' . $filename . '"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    // The same three tables are used for both file types.
    private function tables(array $data): array
    {
        $attendance = $data['attendance'];

        return [
            'Summary' => [
                ['Measure', 'Value'],
                ['Total revenue (MWK)', $data['revenue']['total_paid']],
                ['Payments', $data['revenue']['payment_count']],
                ['Appointments', $attendance['total_appointments']],
                ['Attended', $attendance['attended']],
                ['Cancelled', $attendance['cancelled']],
                ['Attendance rate (%)', $attendance['attendance_rate_percent'] ?? 'No appointments'],
            ],
            'Revenue by day' => array_merge(
                [['Date', 'Payments', 'Total (MWK)']],
                array_map(fn (array $day): array => [
                    $day['business_date'], $day['payment_count'], $day['total_paid'],
                ], $data['daily_revenue']),
            ),
            'Attendance by day' => array_merge(
                [['Date', 'Appointments', 'Booked', 'Checked in', 'Completed', 'Cancelled']],
                array_map(fn (array $day): array => [
                    $day['appointment_date'], $day['total_appointments'], $day['booked'],
                    $day['checked_in'], $day['completed'], $day['cancelled'],
                ], $data['daily_appointments']),
            ),
        ];
    }

    private function html(string $title, array $tables): string
    {
        $html = '<style>body{font:9pt "DejaVu Sans",sans-serif;color:#17334d}'
            . 'h1{font-size:14pt;color:#075fbd}h2{font-size:11pt;margin-top:16pt}'
            . 'table{width:100%;border-collapse:collapse}td,th{padding:5pt;border-bottom:1px solid #dbe7ef;text-align:left}'
            . 'th{background:#075fbd;color:#fff}</style><h1>' . e($title) . '</h1>';

        foreach ($tables as $heading => $rows) {
            $html .= '<h2>' . e($heading) . '</h2><table>';

            foreach ($rows as $index => $row) {
                $tag = $index === 0 ? 'th' : 'td';
                $html .= '<tr>';

                foreach ($row as $value) {
                    $html .= "<{$tag}>" . e((string) $value) . "</{$tag}>";
                }

                $html .= '</tr>';
            }

            $html .= count($rows) === 1 ? '<tr><td colspan="6">No records in this range.</td></tr>' : '';
            $html .= '</table>';
        }

        return $html;
    }

    private function workbook(string $title, array $tables): string
    {
        $book = new Spreadsheet();
        $book->removeSheetByIndex(0);

        foreach ($tables as $heading => $rows) {
            $sheet = $book->createSheet();
            $sheet->setTitle($heading);
            $sheet->setCellValue('A1', $title);
            $sheet->fromArray($rows, null, 'A3', true);
            $sheet->getStyle('A1')->getFont()->setBold(true);
            $sheet->getStyle('A3:F3')->getFont()->setBold(true);

            foreach (range('A', 'F') as $column) {
                $sheet->getColumnDimension($column)->setWidth(22);
            }
        }

        ob_start();
        (new Xlsx($book))->save('php://output');
        $book->disconnectWorksheets();

        return (string) ob_get_clean();
    }
}