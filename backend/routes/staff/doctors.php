<?php

use App\Http\Controllers\Doctors\StaffDoctorAvailabilityIndexController;
use App\Http\Controllers\Doctors\StaffDoctorAvailabilityStoreController;
use App\Http\Controllers\Doctors\StaffDoctorIndexController;
use App\Http\Controllers\Doctors\StaffDoctorStoreController;
use App\Http\Middleware\AccessControl;
use App\Http\Middleware\RequireStaffSession;
use Illuminate\Support\Facades\Route;

Route::post('/staff/doctors', StaffDoctorStoreController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':doctors.manage',
    ]);

Route::post('/staff/doctors/{doctorId}/availability', StaffDoctorAvailabilityStoreController::class)
    ->where(['doctorId' => '[0-9]+'])
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':doctors.manage',
    ]);

Route::get('/staff/doctors', StaffDoctorIndexController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':doctors.manage',
    ]);

Route::get('/staff/doctors/{doctorId}/availability', StaffDoctorAvailabilityIndexController::class)
    ->where(['doctorId' => '[0-9]+'])
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':doctors.manage',
    ]);


Route::get(
    '/staff/doctors/account-options',
    \App\Http\Controllers\Doctors\DoctorAccountOptionsController::class
)->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':doctors.manage',
]);

Route::patch('/staff/doctors/{doctorId}/availability/{availabilityId}',
    \App\Http\Controllers\Doctors\ChangeWeeklyHoursController::class)
    ->whereNumber('doctorId')->whereNumber('availabilityId')
    ->middleware([RequireStaffSession::class, AccessControl::class . ':doctors.manage']);

Route::post('/staff/doctors/{doctorId}/availability/{availabilityId}/remove',
    \App\Http\Controllers\Doctors\ChangeWeeklyHoursController::class)
    ->whereNumber('doctorId')->whereNumber('availabilityId')
    ->middleware([RequireStaffSession::class, AccessControl::class . ':doctors.manage']);

Route::prefix('staff/doctors/{doctorId}/visiting-dates')
    ->where(['doctorId' => '[0-9]+'])
    ->middleware([RequireStaffSession::class, AccessControl::class . ':doctors.manage'])
    ->group(function () {
        $controller = \App\Http\Controllers\Doctors\VisitingDatesController::class;
        Route::get('/', [$controller, 'index']);
        Route::post('/', [$controller, 'store']);
        Route::patch('/{visitId}', [$controller, 'update'])->whereNumber('visitId');
        Route::post('/{visitId}/remove', [$controller, 'remove'])->whereNumber('visitId');
    });

// Update a doctor's profile details (FR-ADM-010)
Route::patch('/staff/doctors/{doctorId}', \App\Http\Controllers\Doctors\StaffDoctorUpdateController::class)
    ->whereNumber('doctorId')
    ->middleware([RequireStaffSession::class, AccessControl::class . ':doctors.manage']);

// Records of patients the Doctor has seen (FR-CON-011)
Route::middleware([RequireStaffSession::class, AccessControl::class . ':prescriptions.view'])->group(function () {
    Route::get('/staff/doctors/patient-records', [\App\Http\Controllers\Doctors\PatientRecordsController::class, 'index']);
    Route::get('/staff/doctors/patient-records/{patientId}', [\App\Http\Controllers\Doctors\PatientRecordsController::class, 'show'])
        ->whereNumber('patientId');
});