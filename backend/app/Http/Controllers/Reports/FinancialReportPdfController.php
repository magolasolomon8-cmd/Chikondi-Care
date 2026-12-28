<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Services\FinancialReportService;
use DateTimeImmutable;
use DateTimeZone;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

final class FinancialReportPdfController extends Controller
{
    public function __invoke(
        Request $request,
        FinancialReportService $reports,
        AuditLogger $auditLogger,
    ): Response {
        $staff = $request->attributes->get('staff_account');
        $staffId = (int) ($staff['user_id'] ?? 0);
        abort_if($staffId < 1, 401, 'Sign in to continue.');

        $report = $reports->generate($request->only(['from', 'to']));
        $generatedAt = new DateTimeImmutable('now', new DateTimeZone('Africa/Blantyre'));

        // Group digits without converting exact database decimals to floats.
        $money = static function (string $amount): string {
            [$whole, $fraction] = explode('.', $amount, 2);
            return preg_replace('/\B(?=(\d{3})+(?!\d))/', ',', $whole) . '.' . $fraction;
        };

        $html = view('reports.financial-report', [
            'report' => $report,
            'summary' => $report['summary'],
            'money' => $money,
            'generatedBy' => $staff['username'] ?? ('Staff #' . $staffId),
            'generatedAt' => $generatedAt->format('d M Y, H:i:s'),
        ])->render();

        $options = new Options();
        $options->setIsRemoteEnabled(false);
        $options->setIsPhpEnabled(false);
        $options->setIsJavascriptEnabled(false);
        $pdf = new Dompdf($options);
        $pdf->setPaper('A4', 'portrait');
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->render();

        $canvas = $pdf->getCanvas();
        $font = $pdf->getFontMetrics()->getFont('Helvetica', 'normal');
        $canvas->page_text(474, 805, 'Page {PAGE_NUM} of {PAGE_COUNT}', $font, 8, [0.25, 0.34, 0.44]);
        $bytes = $pdf->output();
        abort_unless(is_string($bytes) && str_starts_with($bytes, '%PDF-'), 500, 'PDF generation failed.');

        // The report is generated on demand and has no persistent record ID.
        $auditLogger->record($staffId, 'FINANCIAL_PDF_EXPORTED', 'financial_report', null);

        $filename = sprintf('ChikondiCare-financial-%s-to-%s.pdf', $report['from'], $report['to']);

        return response($bytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="' . $filename . '"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
