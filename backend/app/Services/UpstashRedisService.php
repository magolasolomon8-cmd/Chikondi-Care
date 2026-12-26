<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;

class UpstashRedisService
{
    private string $url;
    private string $token;
    private int $timeout;

    public function __construct()
    {
        $this->url = config('upstash.url');
        $this->token = config('upstash.token');
        $this->timeout = config('upstash.timeout');
    }

    private function execute(array $command): mixed
    {
        $response = Http::withToken($this->token)
            ->timeout($this->timeout)
            ->post($this->url, $command);

        if (!$response->successful()) {
            throw new RuntimeException(
                'Redis request failed. HTTP ' . $response->status()
            );
        }

        $data = $response->json();

        if (!is_array($data) || !array_key_exists('result', $data)) {
            throw new RuntimeException(
                'Unexpected response from Redis.'
            );
        }

        return $data['result'];
    }

    public function ping(): string
    {
        return $this->execute(['PING']);
    }

    public function set(
        string $key,
        string $value,
        int $seconds = 60
    ): bool {
        return $this->execute([
            'SET', $key, $value, 'EX', $seconds
        ]) === 'OK';
    }

    public function get(string $key): ?string
    {
        return $this->execute(['GET', $key]);
    }

    public function delete(string $key): int
    {
        return $this->execute(['DEL', $key]);
    }

    public function exists(string $key): bool
    {
        return $this->execute(['EXISTS', $key]) === 1;
    }

    public function incrementWithExpiry(
    string $key,
    int $seconds = 60
): array {
    if ($seconds < 1) {
        throw new \InvalidArgumentException(
            'Expiration must be at least one second.'
        );
    }

    $script = <<<'LUA'
        local count = redis.call('INCR', KEYS[1])

        if count == 1 then
            redis.call('EXPIRE', KEYS[1], ARGV[1])
        end

        local remaining = redis.call('TTL', KEYS[1])

        return {count, remaining}
    LUA;

    $result = $this->execute([
        'EVAL',
        $script,
        '1',
        $key,
        (string) $seconds
    ]);

    if (!is_array($result) || count($result) !== 2) {
        throw new RuntimeException(
            'Invalid rate limit response from Redis.'
        );
    }

    return [
        'count' => (int) $result[0],
        'remaining_seconds' => (int) $result[1],
    ];
}
}