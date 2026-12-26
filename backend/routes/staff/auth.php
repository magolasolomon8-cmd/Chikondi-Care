<?php

use App\Http\Controllers\Auth\StaffLoginController;
use App\Http\Controllers\Auth\StaffPasswordChangeController;
use App\Http\Controllers\Auth\StaffSessionController;
use App\Http\Middleware\RequireStaffSession;
use App\Http\Middleware\UpstashRateLimit;
use Illuminate\Support\Facades\Route;
use Illuminate\Http\Request;

// Staff login
Route::post('/staff/login', StaffLoginController::class)
    ->middleware([
        'throttle:10,1,staff-login-',
        UpstashRateLimit::class . ':login,10,60',
    ]);

// Password change
Route::post('/staff/password/change', StaffPasswordChangeController::class)
    ->middleware([
        'throttle:5,1,staff-password-change-',
        UpstashRateLimit::class . ':password-change,5,60',
    ]);

// Staff session verification
Route::get('/staff/session', StaffSessionController::class)
    ->middleware(RequireStaffSession::class);

    // Provide CSRF token to the frontend
Route::get('/staff/csrf-token', function (Request $request) {
    return response()->json([
        'token' => $request->session()->token(),
    ])->header('Cache-Control', 'private, no-store');
})->middleware('throttle:90,1,staff-csrf-');