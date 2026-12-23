<?php

declare(strict_types=1);

namespace CampusAttend\Models;

/**
 * Student user model encapsulating enrollment metadata alongside base account identity.
 */
final class Student extends User
{
    public function __construct(
        int $id,
        string $fullName,
        string $email,
        bool $mustChangePassword,
        bool $isActive,
        private int $studentId,
        private string $rollNumber,
        private string $registrationNumber,
        private int $classId,
        private string $className,
        private string $enrollmentStatus
    ) {
        parent::__construct($id, $fullName, $email, 'student', $mustChangePassword, $isActive);
    }

    public function getStudentId(): int
    {
        return $this->studentId;
    }

    public function getRollNumber(): string
    {
        return $this->rollNumber;
    }

    public function getRegistrationNumber(): string
    {
        return $this->registrationNumber;
    }

    public function getClassId(): int
    {
        return $this->classId;
    }

    public function getClassName(): string
    {
        return $this->className;
    }

    public function getEnrollmentStatus(): string
    {
        return $this->enrollmentStatus;
    }

    public function isEnrollmentActive(): bool
    {
        return $this->enrollmentStatus === 'active';
    }

    public function canPunchAttendance(): bool
    {
        return $this->isActive && $this->isEnrollmentActive();
    }

    /**
     * Extends the base user payload with nested student profile details.
     *
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        $payload = parent::toArray();
        $payload['student'] = [
            'id' => $this->studentId,
            'roll_number' => $this->rollNumber,
            'registration_number' => $this->registrationNumber,
            'class_id' => $this->classId,
            'class_name' => $this->className,
            'status' => $this->enrollmentStatus,
        ];

        return $payload;
    }
}
