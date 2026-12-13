<?php
declare(strict_types=1);

namespace Masar\Core;

use PDO;

final class Security
{
    private const BLOCKED_PASSWORDS = [
        'password',
        'password123',
        'password1234',
        'password123456789',
        '12345678',
        '123456789',
        '123456789012345',
        'qwerty123',
        'qwertyuiop12345',
        'masar1234',
        'masarmasarmasar',
        'administrator123',
    ];

    public static function e(?string $value): string
    {
        return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    public static function utcNow(): string
    {
        return gmdate('Y-m-d H:i:s');
    }

    public static function hashPassword(string $password): string
    {
        return password_hash($password, PASSWORD_DEFAULT);
    }

    public static function verifyPassword(string $password, string $hash): bool
    {
        return password_verify($password, $hash);
    }

    public static function validatePassphrase(string $password): ?string
    {
        if (mb_strlen($password, 'UTF-8') < 8) {
            return 'password_too_short';
        }
        $normalized = strtolower(trim($password));
        if (in_array($normalized, self::BLOCKED_PASSWORDS, true)) {
            return 'password_too_common';
        }
        return null;
    }

    public static function csrfToken(): string
    {
        if (empty($_SESSION['_csrf_token'])) {
            $_SESSION['_csrf_token'] = bin2hex(random_bytes(32));
        }
        return (string)$_SESSION['_csrf_token'];
    }

    public static function verifyCsrf(?string $submitted): bool
    {
        $expected = (string)($_SESSION['_csrf_token'] ?? '');
        if ($expected === '' || !$submitted) {
            return false;
        }
        return hash_equals($expected, $submitted);
    }

    public static function requireAjaxHeaders(): bool
    {
        $xrw = $_SERVER['HTTP_X_REQUESTED_WITH'] ?? '';
        return strtolower($xrw) === 'xmlhttprequest';
    }

    public static function encryptSecret(string $plaintext, string $appKey): string
    {
        $key = hash('sha256', $appKey, true);
        $iv = random_bytes(16);
        $cipher = openssl_encrypt($plaintext, 'aes-256-cbc', $key, OPENSSL_RAW_DATA, $iv);
        return base64_encode($iv . $cipher);
    }

    public static function decryptSecret(string $encoded, string $appKey): string
    {
        $raw = base64_decode($encoded, true);
        if ($raw === false || strlen($raw) <= 16) {
            throw new \RuntimeException('Invalid encrypted payload');
        }
        $key = hash('sha256', $appKey, true);
        $iv = substr($raw, 0, 16);
        $cipher = substr($raw, 16);
        $plain = openssl_decrypt($cipher, 'aes-256-cbc', $key, OPENSSL_RAW_DATA, $iv);
        if ($plain === false) {
            throw new \RuntimeException('Decryption failed');
        }
        return $plain;
    }

    public static function base32Decode(string $b32): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $b32 = strtoupper(preg_replace('/[^A-Z2-7]/', '', $b32) ?? '');
        $bits = '';
        for ($i = 0, $len = strlen($b32); $i < $len; $i++) {
            $val = strpos($alphabet, $b32[$i]);
            if ($val === false) {
                continue;
            }
            $bits .= str_pad(decbin($val), 5, '0', STR_PAD_LEFT);
        }
        $out = '';
        foreach (str_split($bits, 8) as $byte) {
            if (strlen($byte) === 8) {
                $out .= chr(bindec($byte));
            }
        }
        return $out;
    }

    public static function generateTotpCode(string $base32Secret, ?int $step = null): string
    {
        $step ??= (int)floor(time() / 30);
        $secret = self::base32Decode($base32Secret);
        $counter = pack('N*', 0, $step);
        $hash = hash_hmac('sha1', $counter, $secret, true);
        $offset = ord(substr($hash, -1)) & 0x0F;
        $bin = (
            ((ord($hash[$offset]) & 0x7F) << 24) |
            ((ord($hash[$offset + 1]) & 0xFF) << 16) |
            ((ord($hash[$offset + 2]) & 0xFF) << 8) |
            (ord($hash[$offset + 3]) & 0xFF)
        ) % 1000000;
        return str_pad((string)$bin, 6, '0', STR_PAD_LEFT);
    }

    public static function verifyTotp(string $base32Secret, string $code, ?int $lastUsedStep = null): ?int
    {
        $clean = preg_replace('/\D/', '', $code) ?? '';
        if (strlen($clean) !== 6) {
            return null;
        }
        $currentStep = (int)floor(time() / 30);
        for ($delta = -1; $delta <= 1; $delta++) {
            $step = $currentStep + $delta;
            if ($lastUsedStep !== null && $step <= $lastUsedStep) {
                continue;
            }
            if (hash_equals(self::generateTotpCode($base32Secret, $step), $clean)) {
                return $step;
            }
        }
        return null;
    }

    public static function checkRateLimit(PDO $pdo, string $key, string $action, int $maxAttempts = 10, int $windowMinutes = 15): bool
    {
        $keyHash = hash('sha256', $key);
        $now = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        $stmt = $pdo->prepare('SELECT attempts, window_start, blocked_until FROM rate_limits WHERE key_hash = ? AND action = ?');
        $stmt->execute([$keyHash, $action]);
        $row = $stmt->fetch();

        if ($row && !empty($row['blocked_until']) && $row['blocked_until'] > $now->format('Y-m-d H:i:s')) {
            return false;
        }

        $windowCutoff = $now->modify("-{$windowMinutes} minutes")->format('Y-m-d H:i:s');
        if (!$row || $row['window_start'] < $windowCutoff) {
            $up = $pdo->prepare('REPLACE INTO rate_limits (key_hash, action, attempts, window_start, blocked_until) VALUES (?, ?, 1, ?, NULL)');
            $up->execute([$keyHash, $action, $now->format('Y-m-d H:i:s')]);
            return true;
        }

        $nextAttempts = ((int)$row['attempts']) + 1;
        $blockedUntil = $nextAttempts > $maxAttempts
            ? $now->modify('+15 minutes')->format('Y-m-d H:i:s')
            : null;
        $up = $pdo->prepare('UPDATE rate_limits SET attempts = ?, blocked_until = ? WHERE key_hash = ? AND action = ?');
        $up->execute([$nextAttempts, $blockedUntil, $keyHash, $action]);
        return $blockedUntil === null;
    }

    public static function writeAudit(PDO $pdo, ?int $actorUserId, string $action, string $entityType, string $entityId, array $changes = []): void
    {
        $forbiddenKeys = ['password', 'password_hash', 'token', 'secret', 'secret_encrypted', 'mfa_code'];
        $safe = [];
        foreach ($changes as $k => $v) {
            if (!in_array(strtolower((string)$k), $forbiddenKeys, true)) {
                $safe[$k] = $v;
            }
        }
        $stmt = $pdo->prepare(
            'INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, changes_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $actorUserId,
            $action,
            $entityType,
            $entityId,
            json_encode($safe, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}',
            self::utcNow(),
        ]);
    }

    public static function validateMagicBytes(string $binary): ?string
    {
        if (str_starts_with($binary, '%PDF-')) {
            return 'pdf';
        }
        if (str_starts_with($binary, "\x89PNG\r\n\x1a\n")) {
            return 'png';
        }
        if (str_starts_with($binary, "\xFF\xD8\xFF")) {
            return 'jpg';
        }
        return null;
    }
}
