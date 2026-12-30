<?php

use App\Http\Controllers\Billing\InvoicePaymentStoreController;
use App\Http\Controllers\Billing\PaymentReconciliationStoreController;
use App\Http\Controllers\Billing\PharmacyInvoiceIssueController;
use App\Http\Controllers\Billing\PharmacyInvoiceStoreController;
use App\Http\Middleware\AccessControl;
use App\Http\Middleware\RequireStaffSession;
use App\Http\Controllers\Billing\PharmacyInvoiceShowController;
use App\Http\Controllers\Billing\AccountantInvoiceShowController;
use App\Http\Controllers\Billing\PharmacyInvoiceRefreshPricesController;
use App\Http\Controllers\Billing\ConsultationFeeIndexController;
use App\Http\Controllers\Billing\ConsultationTypeStoreController;
use App\Http\Controllers\Billing\ConsultationFeeScheduleController;
use App\Http\Controllers\Billing\ConsultationFeeHistoryController;
use App\Http\Controllers\Billing\ConsultationTypeStatusController;
use Illuminate\Support\Facades\Route;

Route::post(
    '/staff/pharmacy/consultations/{consultationId}/invoice',
    PharmacyInvoiceStoreController::class,
)
    ->whereNumber('consultationId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':invoices.manage',
    ]);

Route::patch('/staff/pharmacy/invoices/{invoiceId}/issue', PharmacyInvoiceIssueController::class)
    ->whereNumber('invoiceId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':invoices.manage',
    ]);

Route::post('/staff/invoices/{invoiceId}/payments', InvoicePaymentStoreController::class)
    ->whereNumber('invoiceId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':payments.record',
    ]);

Route::post('/staff/payment-reconciliations', PaymentReconciliationStoreController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':payments.reconcile',
    ]);

    Route::get(
    '/staff/pharmacy/invoices/{invoiceId}',
    PharmacyInvoiceShowController::class
)
    ->whereNumber('invoiceId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':invoices.manage',
    ]);

    Route::get(
    '/staff/invoices/{invoiceId}',
    AccountantInvoiceShowController::class
)
    ->whereNumber('invoiceId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':invoices.view',
        AccessControl::class . ':payments.view',
    ]);

    // Preview draft invoice price changes
Route::get(
    '/staff/pharmacy/invoices/{invoiceId}/refresh-prices',
    PharmacyInvoiceRefreshPricesController::class
)
    ->whereNumber('invoiceId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':invoices.manage',
    ]);

// Confirm and save draft invoice price changes
Route::patch(
    '/staff/pharmacy/invoices/{invoiceId}/refresh-prices',
    PharmacyInvoiceRefreshPricesController::class
)
    ->whereNumber('invoiceId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':invoices.manage',
    ]);

    // Retrieve consultation types and applicable fees
Route::get(
    '/staff/consultation-fees',
    ConsultationFeeIndexController::class
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':consultation_fees.manage',
]);

// Register a consultation type with its initial fee
Route::post(
    '/staff/consultation-fees',
    ConsultationTypeStoreController::class
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':consultation_fees.manage',
]);

// Schedule a new consultation fee
Route::post(
    '/staff/consultation-fees/{consultationTypeId}/schedule',
    ConsultationFeeScheduleController::class
)
    ->whereNumber('consultationTypeId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':consultation_fees.manage',
    ]);

    // Retrieve consultation fee history
Route::get(
    '/staff/consultation-fees/{consultationTypeId}/history',
    ConsultationFeeHistoryController::class
)
    ->whereNumber('consultationTypeId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':consultation_fees.manage',
    ]);

    Route::patch(
    '/staff/consultation-fees/{consultationTypeId}/status',
    ConsultationTypeStatusController::class
)
    ->whereNumber('consultationTypeId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':consultation_fees.manage',
    ]);

// Patients waiting for the Pharmacist to invoice them
Route::get('/staff/pharmacy/billing-queue', \App\Http\Controllers\Billing\PharmacyBillingQueueController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':invoices.manage',
    ]);


// Patients waiting for the Accountant to take payment
Route::get('/staff/payment-queue', \App\Http\Controllers\Billing\PaymentQueueController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':payments.record',
    ]);