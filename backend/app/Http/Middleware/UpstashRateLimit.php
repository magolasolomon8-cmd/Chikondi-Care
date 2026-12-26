<?php

namespace App\Http\Middleware;

use App\Services\UpstashRedisService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;
use Illuminate\Http\Client\ConnectionException;
use RuntimeException;

final class UpstashRateLimit
{
    public function __construct(
        private readonly UpstashRedisService $redis
    ) {
    }

    public function handle(
        Request $request,
        Closure $next,
        string $action,
        int $limit = 10,
        int $seconds = 60
    ): Response {

        // Protect the IP address before storing it in Redis.
        $identifier = hash_hmac(
            'sha256',
            (string) $request->ip(),
            config('app.key')
        );

        $key = "chikondicare:ratelimit:{$action}:{$identifier}";

        try {
            $result = $this->redis->incrementWithExpiry(
                $key,
                $seconds
            );

            if ($result['count'] > $limit) {

                $wait = max(1, $result['remaining_seconds']);

                return response()->json([
                    'message' => "Too many requests. Please wait {$wait} seconds before trying again.",
                    'retry_after' => $wait,
                ], 429)->header('Retry-After', $wait);
            }

        } catch (ConnectionException | RuntimeException $exception) {

            Log::warning(
                'Upstash rate limiting unavailable. Using local protection.',
                ['action' => $action]
            );
        }

        return $next($request);
    }
} 