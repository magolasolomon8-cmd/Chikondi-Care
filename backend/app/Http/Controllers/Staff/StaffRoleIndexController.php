<?php

namespace App\Http\Controllers\Staff;

use App\Http\Controllers\Controller;
use App\Services\UpstashRedisService;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use PDO;
use Throwable;

final class StaffRoleIndexController extends Controller
{
    public function __invoke(
        Database $database,
        UpstashRedisService $redis
    ): JsonResponse {

        $cacheKey = 'chikondicare:staff:roles';
        $cacheDuration = 300;

        // Step 1: Check Redis for saved roles
        try {
            $cachedRoles = $redis->get($cacheKey);

            if ($cachedRoles !== null) {
                $roles = json_decode(
                    $cachedRoles,
                    true,
                    512,
                    JSON_THROW_ON_ERROR
                );

                if (is_array($roles)) {
                    return response()->json([
                        'data' => $roles,
                    ])->header('X-Cache', 'HIT')
                      ->header('Cache-Control', 'private, no-store');
                }
            }
        } catch (Throwable $exception) {
            Log::warning('Could not retrieve staff roles from Redis.');
        }

        // Step 2: Retrieve roles from MySQL
        $statement = $database->connection()->query(
            'SELECT role_id, role_name
             FROM roles
             ORDER BY role_name'
        );

        $roles = $statement->fetchAll(PDO::FETCH_ASSOC);

        // Step 3: Save roles in Redis for five minutes
        try {
            $redis->set(
                $cacheKey,
                json_encode($roles, JSON_THROW_ON_ERROR),
                $cacheDuration
            );
        } catch (Throwable $exception) {
            Log::warning('Could not save staff roles in Redis.');
        }

        // Step 4: Return roles to the frontend
        return response()->json([
            'data' => $roles,
        ])->header('X-Cache', 'MISS')
          ->header('Cache-Control', 'private, no-store');
    }
}