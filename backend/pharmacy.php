<?php

use App\Http\Controllers\Pharmacy\PharmacyDispensationStoreController;
use App\Http\Controllers\Pharmacy\PharmacyPrescriptionIndexController;
use App\Http\Controllers\Pharmacy\PharmacyStockReceiptController;
use App\Http\Middleware\AccessControl;
use App\Http\Middleware\RequireStaffSession;
use App\Http\Controllers\Pharmacy\PharmacyMedicineCollectionController;
use App\Http\Controllers\Pharmacy\MedicineIndexController;
use App\Http\Controllers\Pharmacy\MedicineStoreController;
use App\Http\Controllers\Pharmacy\MedicineUpdateController;
use App\Http\Controllers\Pharmacy\StockMovementIndexController;
use App\Http\Controllers\Pharmacy\StockAdjustmentController;
use Illuminate\Support\Facades\Route;

Route::post('/staff/pharmacy/stock-receipts', PharmacyStockReceiptController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':inventory.receive',
    ]);

Route::get(
    '/staff/pharmacy/consultations/{consultationId}/prescriptions',
    PharmacyPrescriptionIndexController::class,
)
    ->whereNumber('consultationId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':prescriptions.dispense',
    ]);

Route::post(
    '/staff/pharmacy/invoice-items/{invoiceItemId}/dispensations',
    PharmacyDispensationStoreController::class,
)
    ->whereNumber('invoiceItemId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':prescriptions.dispense',
    ]);

    Route::get(
    '/staff/pharmacy/dispensing-summary',
    \App\Http\Controllers\Pharmacy\PharmacyDispensingSummaryController::class,
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':prescriptions.dispense',
]);

Route::get(
    '/staff/pharmacy/invoices/{invoiceId}/medicines',
    PharmacyMedicineCollectionController::class
)
    ->whereNumber('invoiceId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':prescriptions.dispense',
    ]);

    // Retrieve medicines and available stock
Route::get(
    '/staff/pharmacy/medicines',
    MedicineIndexController::class,
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':inventory.view',
]);

// Register a new medicine
Route::post(
    '/staff/pharmacy/medicines',
    MedicineStoreController::class,
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':medicines.manage',
]);

// Update medicine details and prices
Route::patch(
    '/staff/pharmacy/medicines/{medicineId}',
    MedicineUpdateController::class,
)
    ->whereNumber('medicineId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':medicines.manage',
    ]);

    // View medicine stock movement history
Route::get(
    '/staff/pharmacy/stock-movements',
    StockMovementIndexController::class
)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':inventory.view',
    ]);

    // Record medicine stock adjustments
Route::post(
    '/staff/pharmacy/stock-adjustments',
    StockAdjustmentController::class
)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':inventory.adjust',
    ]);

// Paid patients waiting for their medicine
Route::get('/staff/pharmacy/dispensing-queue', \App\Http\Controllers\Pharmacy\DispensingQueueController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':prescriptions.dispense',
    ]);