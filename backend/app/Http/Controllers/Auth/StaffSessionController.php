<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class StaffSessionController extends Controller
{
    public function __invoke(Request $request, Database $database): JsonResponse
    {
        $staff = $request->attributes->get('staff_account');
        $userId = (int) $staff['user_id'];

        $statement = $database->connection()->prepare(
            "SELECT u.username, u.full_name, r.role_code, r.role_name,
                    CASE WHEN r.role_code = 'DOCTOR' THEN d.doctor_id END AS doctor_id
             FROM users AS u
             JOIN roles AS r ON r.role_id = u.role_id
             LEFT JOIN doctors AS d ON d.user_id = u.user_id
             WHERE u.user_id = :user_id AND u.is_active = 1"
        );

        $statement->bindValue(':user_id', $userId, PDO::PARAM_INT);
        $statement->execute();

        $account = $statement->fetch(PDO::FETCH_ASSOC);

        if ($account === false) {
            return response()->json([
                'message' => 'Sign in to continue.',
            ], 401)->header('Cache-Control', 'private, no-store');
        }

        if ($account['role_code'] !== 'DOCTOR') {
            unset($account['doctor_id']);
        } elseif ($account['doctor_id'] !== null) {
            $account['doctor_id'] = (int) $account['doctor_id'];
        }

        return response()->json($account)
            ->header('Cache-Control', 'private, no-store');
    }
}