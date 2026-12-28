<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Services\FinancialReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class FinancialReportController extends Controller
{
    public function __invoke(
        Request $request,
        FinancialReportService $reports,
    ): JsonResponse {
        $report = $reports->generate($request->only(['from', 'to']));

        return response()->json($report)
            ->header('Cache-Control', 'private, no-store');
    }
}
