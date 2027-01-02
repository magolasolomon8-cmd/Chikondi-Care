<?php

use App\Http\Controllers\Appointments\AppointmentCancelController;
use App\Http\Controllers\Appointments\AppointmentCheckInController;
use App\Http\Controllers\Appointments\AppointmentConfirmationController;
use App\Http\Controllers\Appointments\AppointmentIndexController;
use App\Http\Controllers\Appointments\AppointmentStoreController;
use App\Http\Controllers\Appointments\ConsultationStoreController;
use App\Http\Controllers\Doctors\DoctorAvailableSlotsController;
use App\Http\Controllers\Appointments\DoctorConsultationQueueController;
use App\Http\Controllers\Appointments\PrescriptionStoreController;
use App\Http\Middleware\AccessControl;
use App\Http\Middleware\RequireStaffSession;
use App\Http\Controllers\Patients\PatientDoctorOptionsController;
use App\Http\Controllers\Appointments\ConsultationTypeOptionsController;
use App\Http\Controllers\Appointments\PrescriptionMedicineOptionsController;
use App\Http\Controllers\Appointments\CompletedConsultationIndexController;
use App\Http\Controllers\Appointments\ConsultationPrescriptionIndexController;
use Illuminate\Support\Facades\Route;

Route::get('/staff/doctors/{doctorId}/available-slots', DoctorAvailableSlotsController::class)
    ->whereNumber('doctorId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':appointments.book',
    ]);

Route::post('/staff/appointments', AppointmentStoreController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':appointments.book',
    ]);

Route::patch('/staff/appointments/{appointmentId}/cancel', AppointmentCancelController::class)
    ->whereNumber('appointmentId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':appointments.cancel',
    ]);

Route::patch('/staff/appointments/{appointmentId}/check-in', AppointmentCheckInController::class)
    ->whereNumber('appointmentId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':appointments.check_in',
    ]);

Route::get('/staff/appointments/{appointmentId}/confirmation', AppointmentConfirmationController::class)
    ->whereNumber('appointmentId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':appointments.book',
    ]);

Route::get('/staff/appointments', AppointmentIndexController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':appointments.book',
    ]);

Route::get('/staff/consultations/queue', DoctorConsultationQueueController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':consultations.record',
    ]);

Route::post('/staff/appointments/{appointmentId}/consultation', ConsultationStoreController::class)
    ->whereNumber('appointmentId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':consultations.record',
    ]);

Route::post('/staff/consultations/{consultationId}/prescriptions', PrescriptionStoreController::class)
    ->whereNumber('consultationId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':consultations.record',
    ]);

    Route::get('/staff/appointments/doctor-options', PatientDoctorOptionsController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':appointments.book',
    ]);

    Route::get('/staff/appointments/check-in-list', AppointmentIndexController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':appointments.check_in',
    ]);

    Route::get('/staff/consultations/type-options', ConsultationTypeOptionsController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':consultations.record',
    ]);

    Route::get('/staff/consultations/medicine-options', PrescriptionMedicineOptionsController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':consultations.record',
    ]);

    Route::get(
    '/staff/consultations/{consultationId}/prescriptions',
    ConsultationPrescriptionIndexController::class,
)
    ->whereNumber('consultationId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':consultations.record',
    ]);

    Route::get('/staff/consultations/completed', CompletedConsultationIndexController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':consultations.record',
    ]);

    