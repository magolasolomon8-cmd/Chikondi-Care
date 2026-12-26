<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Services\StaffAuthentication;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class StaffLoginController extends Controller
{
    public function __invoke(
        Request $request,
        StaffAuthentication $authentication,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $credentials = $request->validate([
            'username' => ['required', 'string', 'max:80'],
            'password' => ['required', 'string', 'max:72'],
        ]);

    

        $account = $authentication->verifyCredentials(
            $credentials['username'],
            $credentials['password'],
        );

        if ($account === null) {
            return response()->json([
                'message' => 'Unable to sign in with those credentials.',
            ], 401);
        }

        $auditLogger->record($account['user_id'], 'LOGIN');

        $session = $request->session();
        $session->forget(['staff_user_id', 'staff_password_change_user_id', 'staff_stamp']);
        $session->regenerate(true);

        $mustChangePassword = $account['must_change_password'];

        if ($mustChangePassword) {
            $session->put('staff_password_change_user_id', $account['user_id']);
        } else {
            $session->put('staff_stamp', $account['session_stamp']);
            $session->put('staff_user_id', $account['user_id']);
        }

        return response()->json([
            'message' => $mustChangePassword
                ? 'Change your temporary password to continue.'
                : 'Signed in.',
            'must_change_password' => $mustChangePassword,
        ]);
    }
}