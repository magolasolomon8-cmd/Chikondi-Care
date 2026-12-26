<?php

namespace App\Services;

use App\Support\Database;

final class AuditLogger
{
    public function __construct(private readonly Database $database)
    {
    }

    public function record(
        int $userId,
        string $action,
        ?string $targetType = null,
        ?int $targetId = null,
    ): void {
        $statement = $this->database->connection()->prepare(
            'INSERT INTO audit_logs (user_id, action, target_type, target_id)
             VALUES (:user_id, :action, :target_type, :target_id)'
        );

        $statement->execute([
            'user_id' => $userId,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
        ]);
    }
}