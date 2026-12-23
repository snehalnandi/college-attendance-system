<?php

declare(strict_types=1);

namespace CampusAttend\Models;

/**
 * Faculty / classroom instructor user with session and attendance control privileges.
 */
class Teacher extends User
{
    public function canManageSessions(): bool
    {
        return $this->isActive;
    }

    public function canCorrectAttendance(): bool
    {
        return $this->isActive;
    }
}
