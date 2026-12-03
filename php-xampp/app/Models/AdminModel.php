<?php
declare(strict_types=1);

namespace Masar\Models;

use Masar\Core\Security;
use PDO;

final class AdminModel
{
    public function __construct(private PDO $pdo) {}

    public function getAggregateReports(): array
    {
        return [
            'totalStudents' => (int)$this->pdo->query("SELECT COUNT(*) FROM users WHERE role = 'student'")->fetchColumn(),
            'activeStudents' => (int)$this->pdo->query("SELECT COUNT(*) FROM users WHERE role = 'student' AND status = 'active'")->fetchColumn(),
            'suspendedStudents' => (int)$this->pdo->query("SELECT COUNT(*) FROM users WHERE role = 'student' AND status = 'suspended'")->fetchColumn(),
            'universities' => (int)$this->pdo->query("SELECT COUNT(*) FROM universities")->fetchColumn(),
            'courses' => (int)$this->pdo->query("SELECT COUNT(*) FROM courses")->fetchColumn(),
            'resources' => (int)$this->pdo->query("SELECT COUNT(*) FROM resources")->fetchColumn(),
            'openRequests' => (int)$this->pdo->query("SELECT COUNT(*) FROM user_requests WHERE status = 'open'")->fetchColumn(),
        ];
    }

    public function listUsers(): array
    {
        return $this->pdo->query("SELECT id, full_name, email, role, status, created_at FROM users ORDER BY id")->fetchAll();
    }

    public function setUserStatus(int $actorId, int $targetUserId, string $status): void
    {
        $safe = $status === 'suspended' ? 'suspended' : 'active';
        $now = Security::utcNow();
        $this->pdo->prepare("UPDATE users SET status = ?, session_version = session_version + 1, updated_at = ? WHERE id = ? AND role != 'super_admin'")
            ->execute([$safe, $now, $targetUserId]);
        Security::writeAudit($this->pdo, $actorId, 'user.status_changed', 'user', (string)$targetUserId, ['status' => $safe]);
    }

    public function listFeatureFlags(): array
    {
        return $this->pdo->query("SELECT * FROM feature_flags ORDER BY feature_key")->fetchAll();
    }

    public function listAuditLogs(): array
    {
        return $this->pdo->query(
            "SELECT al.*, u.email AS actor_email
             FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_user_id
             ORDER BY al.id DESC LIMIT 50"
        )->fetchAll();
    }

    public function listRequests(): array
    {
        return $this->pdo->query(
            "SELECT ur.*, u.full_name, u.email FROM user_requests ur INNER JOIN users u ON u.id = ur.user_id ORDER BY ur.id DESC LIMIT 50"
        )->fetchAll();
    }

    public function updateRequestStatus(int $actorId, int $reqId, string $status): void
    {
        $safe = $status === 'rejected' ? 'rejected' : 'resolved';
        $this->pdo->prepare("UPDATE user_requests SET status = ?, resolution_note = ?, updated_at = ? WHERE id = ?")
            ->execute([$safe, 'Reviewed via MASAR PHP Admin Console.', Security::utcNow(), $reqId]);
        Security::writeAudit($this->pdo, $actorId, 'request.updated', 'user_request', (string)$reqId, ['status' => $safe]);
    }

    public function addUniversity(int $actorId, string $nameAr, string $nameEn): void
    {
        $countryId = (int)($this->pdo->query("SELECT id FROM countries ORDER BY id LIMIT 1")->fetchColumn() ?: 1);
        $st = $this->pdo->prepare("INSERT INTO universities (country_id, name_ar, name_en, status) VALUES (?, ?, ?, 'published')");
        $st->execute([$countryId, $nameAr, $nameEn]);
        Security::writeAudit($this->pdo, $actorId, 'university.created', 'university', (string)$this->pdo->lastInsertId());
    }
}
