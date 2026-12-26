<?php

namespace App\Http\Controllers\Staff;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use PDO;

final class StaffAuditLogIndexController extends Controller
{
    public function __invoke(Database $database): JsonResponse
    {
        $statement = $database->connection()->query(
            'SELECT a.audit_log_id, u.username AS actor_username,
                    a.action, a.target_type, a.target_id, a.created_at
             FROM audit_logs AS a
             JOIN users AS u ON u.user_id = a.user_id
             ORDER BY a.audit_log_id DESC
             LIMIT 50'
        );

        return response()
            ->json(['data' => $statement->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'no-store');
    }
}