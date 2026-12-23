<?php

declare(strict_types=1);

namespace CampusAttend\Services;

use PDO;

/**
 * Centralized audit trail writer shared across all backend services.
 */
final class AuditLogger
{
    /**
     * Records an action inside the provided PDO transaction/connection.
     *
     * @param array<string, mixed>|null $oldValue
     * @param array<string, mixed>|null $newValue
     */
    public static function log(
        PDO $pdo,
        int $actorId,
        string $actorRole,
        string $action,
        string $entityType,
        int $targetId,
        ?array $oldValue = null,
        ?array $newValue = null,
        string $reason = ''
    ): void {
        $stmt = $pdo->prepare(
            'INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, target_id, old_value, new_value, reason)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $actorId,
            $actorRole,
            $action,
            $entityType,
            $targetId,
            $oldValue !== null ? json_encode($oldValue, JSON_UNESCAPED_UNICODE) : null,
            $newValue !== null ? json_encode($newValue, JSON_UNESCAPED_UNICODE) : null,
            $reason,
        ]);
    }
}
