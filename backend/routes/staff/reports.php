<?php

use App\Http\Controllers\Reports\DailyAppointmentsReportController;
use App\Http\Controllers\Reports\DailyPaymentSummaryController;
use App\Http\Controllers\Reports\PatientPrescriptionReportController;
use App\Http\Controllers\Reports\PatientsByDoctorReportController;
use App\Http\Controllers\Reports\PaymentReceiptController;
use App\Http\Controllers\Reports\RevenueAttendanceReportController;
use App\Http\Controllers\Reports\VisitingScheduleReportController;
use App\Http\Middleware\AccessControl;
use App\Http\Middleware\RequireStaffSession;
use App\Http\Controllers\Reports\PaymentReconciliationHistoryController;
use App\Http\Controllers\Reports\PaymentTransactionHistoryController;
use App\Http\Controllers\Reports\FinancialReportController;
use App\Http\Controllers\Reports\FinancialReportPdfController;
use App\Http\Controllers\Reports\FinancialReportCsvController;
use App\Http\Controllers\Reports\DailyAppointmentListController;
use Illuminate\Support\Facades\Route;

Route::get('/staff/payments/{paymentId}/receipt', PaymentReceiptController::class)
    ->whereNumber('paymentId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':reports.payment_receipt.export',
    ]);

Route::get('/staff/reports/daily-payments', DailyPaymentSummaryController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':payments.reconcile',
    ]);

Route::get('/staff/reports/daily-appointments', DailyAppointmentsReportController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':reports.daily_appointments.export',
    ]);

Route::get('/staff/reports/patients-by-doctor/{doctorId}', PatientsByDoctorReportController::class)
    ->whereNumber('doctorId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':reports.patients_by_doctor.export',
    ]);

Route::get('/staff/reports/patients/{patientId}/prescriptions', PatientPrescriptionReportController::class)
    ->whereNumber('patientId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':reports.prescription_record.export',
    ]);

Route::get('/staff/reports/visiting-schedule', VisitingScheduleReportController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':reports.visiting_schedule.export',
    ]);

Route::get('/staff/reports/revenue-attendance', RevenueAttendanceReportController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':reports.revenue_attendance.view',
    ]);

    Route::get(
    '/staff/reports/reconciliation-history',
    PaymentReconciliationHistoryController::class
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':payments.reconcile',
]);

// Retrieve individual payment transactions
Route::get(
    '/staff/reports/payment-transactions',
    PaymentTransactionHistoryController::class
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':payments.view',
    AccessControl::class . ':payments.reconcile',
]);

// Retrieve financial reports and revenue analytics
Route::get(
    '/staff/reports/financial',
    FinancialReportController::class
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':reports.financial.view',
]);

// Export financial report as PDF
Route::get(
    '/staff/reports/financial/pdf',
    FinancialReportPdfController::class
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':reports.financial.view',
    AccessControl::class . ':reports.financial.export',
]);

// Export financial report as CSV
Route::get(
    '/staff/reports/financial/csv',
    FinancialReportCsvController::class
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':reports.financial.view',
    AccessControl::class . ':reports.financial.export',
]);

// Administrator read-only appointment monitoring
Route::get(
    '/staff/reports/daily-appointments/list',
    DailyAppointmentListController::class
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':reports.daily_appointments.view',
]);

// Patient list for the prescription record dropdown
Route::get('/staff/reports/prescription-patients', \App\Http\Controllers\Reports\PrescriptionPatientsController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':reports.prescription_record.export',
    ]);

// Revenue and attendance as PDF or Excel
Route::get('/staff/reports/revenue-attendance/export', \App\Http\Controllers\Reports\RevenueAttendanceExportController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':reports.revenue_attendance.view',
    ]);
