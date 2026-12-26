<?php

use App\Http\Controllers\Auth\StaffLogoutController;
use App\Http\Controllers\Staff\StaffRoleIndexController;
use App\Http\Controllers\Staff\StaffUserIndexController;
use App\Http\Controllers\Staff\StaffUserStoreController;
use App\Http\Middleware\AccessControl;
use App\Http\Middleware\RequireStaffSession;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

require __DIR__ . '/staff/auth.php';
require __DIR__ . '/staff/accounts.php';
require __DIR__ . '/staff/doctors.php';
require __DIR__ . '/staff/patients.php';
require __DIR__ . '/staff/appointments.php';
require __DIR__ . '/staff/pharmacy.php';
require __DIR__ . '/staff/billing.php';
require __DIR__ . '/staff/reports.php';

if (app()->environment('local')) {
    Route::view('/staff/login-test', 'staff-login-test');

    Route::get('/staff/password/change-test', function (
        \Illuminate\Http\Request $request
    ) {
        if (!is_int($request->session()->get('staff_password_change_user_id'))) {
            return redirect('/staff/login-test');
        }

        return view('staff-password-change-test');
    });

    Route::post('/staff/logout', StaffLogoutController::class);

Route::get('/staff/logout-test', function (\Illuminate\Http\Request $request) {
    if (!is_int($request->session()->get('staff_user_id'))
        && !is_int($request->session()->get('staff_password_change_user_id'))) {
        return redirect('/staff/login-test');
    }

    return view('staff-logout-test');
});

Route::get('/staff/session-test', function (\Illuminate\Http\Request $request) {
    $account = $request->attributes->get('staff_account');

    return response()->json([
        'message' => 'Staff session is valid.',
        'username' => $account['username'],
    ]);
})->middleware(RequireStaffSession::class);

Route::get('/staff/permission-test/users', function () {
    return response()->json(['message' => 'Staff management access granted.']);
})->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':users.manage',
]);

Route::get('/staff/permission-test/booking', function () {
    return response()->json(['message' => 'Appointment booking access granted.']);
})->middleware([
    RequireStaffSession::class,
    AccessControl::class . ':appointments.book',
]);

Route::get('/staff/users', StaffUserIndexController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':users.manage',
    ]);

    Route::get('/staff/roles', StaffRoleIndexController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':users.manage',
    ]);

    Route::post('/staff/users', StaffUserStoreController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':users.manage',
    ]);

    Route::view('/staff/users/create-test', 'staff-user-create-test')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':users.manage',
    ]);

}
