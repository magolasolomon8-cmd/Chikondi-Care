<?php

namespace App\Http\Controllers\Staff;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class StaffUserIndexController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $pdo = $database->connection();

        $summary = $pdo->query(
            'SELECT COUNT(*) AS total_accounts,
                    COUNT(CASE WHEN u.is_active = 1 THEN 1 END) AS active_accounts,
                    COUNT(CASE WHEN u.is_active = 0 THEN 1 END) AS inactive_accounts
             FROM users AS u
             JOIN roles AS r ON r.role_id = u.role_id'
        )->fetch(PDO::FETCH_ASSOC);

        $staff = $pdo->query(
            'SELECT u.user_id, u.full_name, u.username, u.is_active, r.role_name, r.role_code,
                    u.must_change_password,
                    CASE WHEN u.locked_until > CURRENT_TIMESTAMP THEN 1 ELSE 0 END AS is_locked
             FROM users AS u
             JOIN roles AS r ON r.role_id = u.role_id
             ORDER BY u.username, u.user_id
             LIMIT 50'
        )->fetchAll(PDO::FETCH_ASSOC);

        return response()->json([
            'summary' => [
                'total_accounts' => (int) $summary['total_accounts'],
                'active_accounts' => (int) $summary['active_accounts'],
                'inactive_accounts' => (int) $summary['inactive_accounts'],
            ],
            'data' => $staff,
        ])->header('Cache-Control', 'no-store');
    }
}