<?php

declare(strict_types=1);

namespace CampusAttend\Models;

/**
 * Encapsulates a single recorded attendance punch and serializes its receipt payload.
 */
final class PunchRecord
{
    public function __construct(
        private int $id,
        private int $sessionId,
        private int $studentId,
        private string $subjectName,
        private string $subjectCode,
        private string $attendanceStatus,
        private string $punchTime,
        private string $punchMethod,
        private bool $totpVerified = false
    ) {
    }

    public function getId(): int
    {
        return $this->id;
    }

    public function getSessionId(): int
    {
        return $this->sessionId;
    }

    public function getStudentId(): int
    {
        return $this->studentId;
    }

    public function getSubjectName(): string
    {
        return $this->subjectName;
    }

    public function getSubjectCode(): string
    {
        return $this->subjectCode;
    }

    public function getAttendanceStatus(): string
    {
        return $this->attendanceStatus;
    }

    public function getPunchTime(): string
    {
        return $this->punchTime;
    }

    public function getPunchMethod(): string
    {
        return $this->punchMethod;
    }

    public function isTotpVerified(): bool
    {
        return $this->totpVerified;
    }

    /**
     * Serializes the punch record to the exact receipt shape used by the API.
     *
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'id' => $this->id,
            'session_id' => $this->sessionId,
            'subject_name' => $this->subjectName,
            'subject_code' => $this->subjectCode,
            'attendance_status' => $this->attendanceStatus,
            'punch_time' => $this->punchTime,
            'punch_method' => $this->punchMethod,
            'totp_verified' => $this->totpVerified,
        ];
    }
}
