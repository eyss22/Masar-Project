<?php
declare(strict_types=1);

namespace Masar\Models;

use Masar\Core\Security;
use PDO;

final class UserModel
{
    public function __construct(private PDO $pdo) {}

    public function findByEmail(string $email): ?array
    {
        $st = $this->pdo->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
        $st->execute([strtolower(trim($email))]);
        $row = $st->fetch();
        return $row ?: null;
    }

    public function createStudent(string $fullName, string $email, string $passwordHash, string $locale = 'ar', string $timezone = 'Asia/Gaza'): int
    {
        $now = Security::utcNow();
        $trialEnd = gmdate('Y-m-d H:i:s', time() + 504 * 3600);
        $this->pdo->beginTransaction();
        try {
            $st = $this->pdo->prepare(
                "INSERT INTO users (full_name, email, password_hash, role, status, locale, timezone, terms_version, terms_accepted_at, created_at, updated_at)
                 VALUES (?, ?, ?, 'student', 'active', ?, ?, '1.0', ?, ?, ?)"
            );
            $st->execute([$fullName, strtolower(trim($email)), $passwordHash, $locale, $timezone, $now, $now, $now]);
            $uid = (int)$this->pdo->lastInsertId();

            $this->pdo->prepare("INSERT INTO user_preferences (user_id, interests_json, updated_at) VALUES (?, '[]', ?)")->execute([$uid, $now]);
            $this->pdo->prepare("INSERT INTO subscriptions (user_id, trial_started_at, trial_ends_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")->execute([$uid, $now, $trialEnd, $now, $now]);
            $this->pdo->commit();
            return $uid;
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }
    }

    public function getAdminMfa(int $userId): ?array
    {
        $st = $this->pdo->prepare('SELECT * FROM admin_mfa WHERE user_id = ? LIMIT 1');
        $st->execute([$userId]);
        $row = $st->fetch();
        return $row ?: null;
    }

    public function updateMfaLastStep(int $userId, int $step): void
    {
        $st = $this->pdo->prepare('UPDATE admin_mfa SET last_used_step = ? WHERE user_id = ?');
        $st->execute([$step, $userId]);
    }
}
