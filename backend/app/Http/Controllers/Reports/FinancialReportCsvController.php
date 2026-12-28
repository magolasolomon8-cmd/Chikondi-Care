<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Services\FinancialReportService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use RuntimeException;

final class FinancialReportCsvController extends Controller
{
    public function __invoke(
        Request $request,
        FinancialReportService $reports,
        AuditLogger $auditLogger,
    ): Response {
        $staffId = (int) ($request->attributes->get('staff_account')['user_id'] ?? 0);
        abort_if($staffId < 1, 401, 'Sign in to continue.');

        $report = $reports->generate($request->only(['from', 'to']));
        $summary = $report['summary'];
        $period = [$report['from'], $report['to'], $report['currency']];
        $stream = fopen('php://temp', 'w+b');
        if ($stream === false) {
            throw new RuntimeException('Could not prepare the financial export.');
        }

        try {
            // Keep total, source, method and daily amounts in separate columns.
            // Summing a column will never add the same revenue twice.
            $headers = [
                'section', 'from', 'to', 'currency', 'label',
                'total_payments', 'total_revenue', 'payments_needing_review',
                'source_revenue', 'method_payments', 'method_revenue',
                'daily_payments', 'daily_revenue',
            ];
            $write = static function (array $row) use ($stream, $headers): void {
                if (count($row) !== count($headers)
                    || fputcsv($stream, $row, ',', '"', '', "\r\n") === false) {
                    throw new RuntimeException('Could not write a financial report row.');
                }
            };
            $write($headers);
            $write([
                'SUMMARY', ...$period, 'All payments',
                $summary['payment_count'], $summary['total_paid'], $summary['payments_needing_review'],
                '', '', '', '', '',
            ]);

            foreach ([
                'Consultations' => $summary['consultation_revenue'],
                'Medicines' => $summary['medicine_revenue'],
                'Unallocated' => $summary['unallocated_amount'],
            ] as $label => $amount) {
                $write(['SOURCE', ...$period, $label, '', '', '', $amount, '', '', '', '']);
            }

            foreach ($report['by_method'] as $row) {
                $method = (string) $row['payment_method'];
                // Only export plain method codes, never spreadsheet expressions.
                if (!preg_match('/\A[A-Z][A-Z0-9_]{0,29}\z/', $method)) {
                    $method = 'OTHER';
                }
                $write([
                    'METHOD', ...$period, $method, '', '', '', '',
                    $row['payment_count'], $row['total_paid'], '', '',
                ]);
            }

            foreach ($report['daily'] as $row) {
                $write([
                    'DAY', ...$period, $row['business_date'], '', '', '', '', '', '',
                    $row['payment_count'], $row['total_paid'],
                ]);
            }

            if (!rewind($stream)) {
                throw new RuntimeException('Could not rewind the financial export.');
            }
            $csv = stream_get_contents($stream);
            if ($csv === false || $csv === '') {
                throw new RuntimeException('Could not read the financial export.');
            }
        } finally {
            fclose($stream);
        }

        $auditLogger->record($staffId, 'FINANCIAL_CSV_EXPORTED', 'financial_report', null);
        $filename = sprintf('ChikondiCare-financial-%s-to-%s.csv', $report['from'], $report['to']);

        // UTF-8 byte order mark for desktop spreadsheet applications.
        return response("\xEF\xBB\xBF" . $csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
