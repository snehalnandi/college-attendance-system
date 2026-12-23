<?php

declare(strict_types=1);

namespace CampusAttend\Models;

/**
 * College Teacher/Administrator account keeping full 'admin' role permissions.
 */
final class Admin extends Teacher
{
    public function canManageStudents(): bool
    {
        return $this->isActive && $this->isAdmin();
    }

    public function canManageSettings(): bool
    {
        return $this->isActive && $this->isAdmin();
    }
}
