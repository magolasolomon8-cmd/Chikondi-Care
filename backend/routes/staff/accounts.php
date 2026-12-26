<?php

use App\Http\Controllers\Staff\StaffAuditLogIndexController;
use App\Http\Controllers\Staff\StaffUserStatusController;
use App\Http\Controllers\Staff\StaffUserUpdateController;
use App\Http\Middleware\AccessControl;
use App\Http\Middleware\RequireStaffSession;
use Illuminate\Support\Facades\Route;

Route::patch('/staff/users/{userId}', StaffUserUpdateController::class)
    ->whereNumber('userId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':users.manage',
    ]);

Route::get('/staff/audit-logs', StaffAuditLogIndexController::class)
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':audit_logs.view',
    ]);

Route::patch('/staff/users/{userId}/status', StaffUserStatusController::class)
    ->whereNumber('userId')
    ->middleware([
        RequireStaffSession::class,
        AccessControl::class . ':users.manage',
    ]);

Route::post('/staff/users/{userId}/reset-password', [\App\Http\Controllers\Staff\StaffRecoveryController::class, 'reset'])
    ->whereNumber('userId')
    ->middleware([RequireStaffSession::class, AccessControl::class . ':users.manage', 'throttle:5,1']);

Route::post('/staff/users/{userId}/unlock', [\App\Http\Controllers\Staff\StaffRecoveryController::class, 'unlock'])
    ->whereNumber('userId')
    ->middleware([RequireStaffSession::class, AccessControl::class . ':users.manage', 'throttle:5,1']);
