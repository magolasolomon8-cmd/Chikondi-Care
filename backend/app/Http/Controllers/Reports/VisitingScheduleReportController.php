<?php
namespace App\Http\Controllers\Reports;
use App\Http\Controllers\Controller;
use App\Support\Database;
use Dompdf\Dompdf;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use PDO;

final class VisitingScheduleReportController extends Controller
{
    public function __invoke(Request $request, Database $database): Response
    {
        $input = $request->validate([
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);

        $statement = $database->connection()->prepare(
            'SELECT d.doctor_number, s.start_date, s.end_date
             FROM visiting_doctor_schedules AS s
             JOIN doctors AS d ON d.doctor_id = s.doctor_id
             WHERE s.start_date <= :range_end
               AND s.end_date >= :range_start
             ORDER BY s.start_date, d.doctor_number, s.end_date'
        );

        $statement->execute([
            'range_start' => $input['from'],
            'range_end' => $input['to'],
        ]);

        $html = view('reports.visiting-schedule', [
            'from' => $input['from'],
            'to' => $input['to'],
            'schedules' => $statement->fetchAll(PDO::FETCH_ASSOC),
        ])->render();

        $pdf = new Dompdf(['isRemoteEnabled' => false]);
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->setPaper('A4', 'portrait');
        $pdf->render();

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="visiting-doctor-schedule.pdf"',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}