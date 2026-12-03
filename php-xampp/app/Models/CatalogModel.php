<?php
declare(strict_types=1);

namespace Masar\Models;

use Masar\Core\Security;
use PDO;

final class CatalogModel
{
    public function __construct(private PDO $pdo) {}

    public function getOnboardingCatalog(): array
    {
        return [
            'universities' => $this->pdo->query("SELECT id, name_ar, name_en FROM universities WHERE status = 'published' ORDER BY id")->fetchAll(),
            'colleges'     => $this->pdo->query("SELECT id, university_id, name_ar, name_en FROM colleges WHERE status = 'published' ORDER BY id")->fetchAll(),
            'degrees'      => $this->pdo->query("SELECT id, code, name_ar, name_en FROM academic_degrees ORDER BY id")->fetchAll(),
            'programs'     => $this->pdo->query("SELECT id, college_id, degree_id, name_ar, name_en FROM programs WHERE status = 'published' ORDER BY id")->fetchAll(),
        ];
    }

    public function saveAcademicProfile(int $userId, array $input, bool $switchMode = false): int
    {
        $now = Security::utcNow();
        $this->pdo->beginTransaction();
        try {
            if ($switchMode) {
                $this->pdo->prepare("UPDATE academic_profiles SET status = 'archived', updated_at = ? WHERE user_id = ? AND status = 'current'")
                    ->execute([$now, $userId]);
            } else {
                $existing = $this->pdo->prepare("SELECT id FROM academic_profiles WHERE user_id = ? AND status = 'current' LIMIT 1");
                $existing->execute([$userId]);
                $row = $existing->fetch();
                if ($row) {
                    $st = $this->pdo->prepare(
                        "UPDATE academic_profiles
                         SET program_id = ?, degree_id = ?, university_custom = ?, college_custom = ?, major_custom = ?,
                             admission_year = ?, current_level = ?, current_term = ?, updated_at = ?
                         WHERE id = ?"
                    );
                    $st->execute([
                        $input['program_id'] ?: null,
                        $input['degree_id'] ?: null,
                        $input['university_custom'] ?: null,
                        $input['college_custom'] ?: null,
                        $input['major_custom'] ?: null,
                        $input['admission_year'] ?: null,
                        $input['current_level'] ?: null,
                        $input['current_term'] ?: null,
                        $now,
                        (int)$row['id'],
                    ]);
                    $this->pdo->commit();
                    return (int)$row['id'];
                }
            }

            $st = $this->pdo->prepare(
                "INSERT INTO academic_profiles (user_id, program_id, degree_id, university_custom, college_custom, major_custom, admission_year, current_level, current_term, status, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'current', ?, ?)"
            );
            $st->execute([
                $userId,
                $input['program_id'] ?: null,
                $input['degree_id'] ?: null,
                $input['university_custom'] ?: null,
                $input['college_custom'] ?: null,
                $input['major_custom'] ?: null,
                $input['admission_year'] ?: null,
                $input['current_level'] ?: null,
                $input['current_term'] ?: null,
                $now,
                $now,
            ]);
            $profileId = (int)$this->pdo->lastInsertId();
            $this->pdo->prepare("INSERT INTO personal_plans (academic_profile_id, title, created_at, updated_at) VALUES (?, 'خطتي الدراسية', ?, ?)")
                ->execute([$profileId, $now, $now]);
            $this->pdo->prepare("INSERT INTO academic_progress_settings (academic_profile_id, target_credits, initial_completed_credits, grading_scale, updated_at) VALUES (?, 130, 0, 'percentage', ?)")
                ->execute([$profileId, $now]);
            $this->pdo->commit();
            return $profileId;
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }
    }
}
