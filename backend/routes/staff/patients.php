<?php

use App\Http\Controllers\Patients\PatientDoctorOptionsController;
use App\Http\Controllers\Patients\PatientIndexController;
use App\Http\Controllers\Patients\PatientShowController;
use App\Http\Controllers\Patients\PatientStoreController;
use App\Http\Controllers\Patients\PatientUpdateController;
use App\Http\Middleware\AccessControl;
use App\Http\Middleware\RequireStaffSession;
use Illuminate\Support\Facades\Route;

Route::get('/staff/patients/doctor-options', PatientDoctorOptionsController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':patients.register',
    ]);

Route::post('/staff/patients', PatientStoreController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':patients.register',
    ]);

Route::get('/staff/patients', PatientIndexController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':patients.search',
    ]);

Route::get('/staff/patients/{patientId}', PatientShowController::class)
    ->whereNumber('patientId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':patients.update',
    ]);

Route::patch('/staff/patients/{patientId}', PatientUpdateController::class)
    ->whereNumber('patientId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':patients.update',
    ]);
