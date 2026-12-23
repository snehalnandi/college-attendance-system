<?php

declare(strict_types=1);

namespace CampusAttend\Models;

/**
 * Base domain model representing any authenticated user account in CampusAttend.
 */
class User
{
    public function __construct(
        protected int $id,
        protected string $fullName,
        protected string $email,
        protected string $role,
        protected bool $mustChangePassword,
        protected bool $isActive
    ) {
    }

    public function getId(): int
    {
        return $this->id;
    }

    public function getFullName(): string
    {
        return $this->fullName;
    }

    public function getEmail(): string
    {
        return $this->email;
    }

    public function getRole(): string
    {
        return $this->role;
    }

    public function mustChangePassword(): bool
    {
        return $this->mustChangePassword;
    }

    public function isActive(): bool
    {
        return $this->isActive;
    }

    public function hasRole(string $requiredRole): bool
    {
        return $this->role === $requiredRole;
    }

    public function isStudent(): bool
    {
        return $this->role === 'student';
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    /**
     * Serializes the model to the JSON structure expected by the React frontend.
     *
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'id' => $this->id,
            'full_name' => $this->fullName,
            'email' => $this->email,
            'role' => $this->role,
            'must_change_password' => $this->mustChangePassword,
            'is_active' => $this->isActive,
            'student' => null,
        ];
    }
}
