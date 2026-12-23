<?php

declare(strict_types=1);

namespace CampusAttend\Security;

/**
 * Pure RFC 6238 Time-based One-Time Password (TOTP) implementation
 * using HMAC-SHA1 and 30-second time slices (same standard as Google Authenticator).
 */
final class Totp
{
    public const DEFAULT_STEP = 30;
    public const DIGITS = 6;

    public static function generateSecretHex(int $numBytes = 20): string
    {
        return bin2hex(random_bytes($numBytes));
    }

    public static function codeForTimestamp(
        string $secretHex,
        int $unixTimestamp,
        int $stepSeconds = self::DEFAULT_STEP
    ): string {
        $binarySecret = hex2bin($secretHex);
        if ($binarySecret === false || $binarySecret === '') {
            return '000000';
        }

        $timeSlice = intdiv($unixTimestamp, $stepSeconds);
        // Pack 64-bit big-endian counter per RFC 4226 / RFC 6238
        $counterBytes = pack('N*', 0) . pack('N*', $timeSlice);
        $hash = hash_hmac('sha1', $counterBytes, $binarySecret, true);

        $offset = ord($hash[19]) & 0x0F;
        $truncated =
            ((ord($hash[$offset]) & 0x7F) << 24) |
            ((ord($hash[$offset + 1]) & 0xFF) << 16) |
            ((ord($hash[$offset + 2]) & 0xFF) << 8) |
            (ord($hash[$offset + 3]) & 0xFF);

        $modulo = 10 ** self::DIGITS;
        return str_pad((string) ($truncated % $modulo), self::DIGITS, '0', STR_PAD_LEFT);
    }

    public static function secondsRemaining(
        int $unixTimestamp,
        int $stepSeconds = self::DEFAULT_STEP
    ): int {
        return $stepSeconds - ($unixTimestamp % $stepSeconds);
    }

    /**
     * Verifies a 6-digit TOTP against the current 30-second window.
     * Allows a tight boundary tolerance (default 3 seconds at slice turnover) so
     * a student submitting at 29.5s is not rejected by half-second network transit.
     */
    public static function verifyCode(
        string $secretHex,
        string $submittedCode,
        int $unixTimestamp,
        int $stepSeconds = self::DEFAULT_STEP,
        int $boundaryGraceSeconds = 3
    ): bool {
        $normalized = trim($submittedCode);
        if (!preg_match('/^\d{6}$/', $normalized)) {
            return false;
        }

        $currentCode = self::codeForTimestamp($secretHex, $unixTimestamp, $stepSeconds);
        if (hash_equals($currentCode, $normalized)) {
            return true;
        }

        if ($boundaryGraceSeconds > 0 && ($unixTimestamp % $stepSeconds) < $boundaryGraceSeconds) {
            $prevSliceCode = self::codeForTimestamp($secretHex, $unixTimestamp - $stepSeconds, $stepSeconds);
            if (hash_equals($prevSliceCode, $normalized)) {
                return true;
            }
        }

        return false;
    }
}
