<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

final class StaffLogoutController extends Controller
{
    public function __invoke(
        Request $request,
        AuditLogger $auditLogger,
    ): JsonResponse|RedirectResponse {
        $session = $request->session();
        $userId = $session->get('staff_user_id')
            ?? $session->get('staff_password_change_user_id');

        try {
            if (is_int($userId)) {
                $auditLogger->record($userId, 'LOGOUT');
            }
        } finally {
            $session->invalidate();
            $session->regenerateToken();
        }

        if ($request->expectsJson()) {
            return response()->json(['message' => 'Signed out.']);
        }

        return redirect('/staff/login-test');
    }
}