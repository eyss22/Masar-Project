<?php
declare(strict_types=1);

namespace Masar\Models;

use Masar\Core\Security;
use PDO;

final class StudySpaceModel
{
    public function __construct(private PDO $pdo) {}

    public function getCalendarEvents(int $userId): array
    {
        $st = $this->pdo->prepare('SELECT * FROM calendar_events WHERE user_id = ? ORDER BY COALESCE(local_date, DATE(start_at), DATE(created_at)) ASC, id DESC');
        $st->execute([$userId]);
        return $st->fetchAll();
    }

    public function createEvent(int $userId, string $title, string $type, string $date, string $priority): void
    {
        $now = Security::utcNow();
        $st = $this->pdo->prepare(
            "INSERT INTO calendar_events (user_id, title, description, event_type, local_date, priority, created_at, updated_at)
             VALUES (?, ?, '', ?, ?, ?, ?, ?)"
        );
        $st->execute([$userId, $title, $type, $date ?: gmdate('Y-m-d'), $priority, $now, $now]);
    }

    public function toggleEventComplete(int $userId, int $eventId): void
    {
        $st = $this->pdo->prepare('SELECT id, completed_at FROM calendar_events WHERE id = ? AND user_id = ? LIMIT 1');
        $st->execute([$eventId, $userId]);
        $row = $st->fetch();
        if (!$row) {
            return;
        }
        $now = Security::utcNow();
        $next = $row['completed_at'] ? null : $now;
        $this->pdo->prepare('UPDATE calendar_events SET completed_at = ?, updated_at = ? WHERE id = ? AND user_id = ?')
            ->execute([$next, $now, $eventId, $userId]);

        if ($next !== null) {
            $this->awardActivityXp($userId, 'task_completed', 'event_' . $eventId, 10);
        }
    }

    public function getLibraryOverview(int $userId, string $q = ''): array
    {
        $where = "c.status = 'published'";
        $params = [];
        if ($q !== '') {
            $where .= " AND (c.title_ar LIKE ? OR c.title_en LIKE ? OR c.code LIKE ?)";
            $like = '%' . $q . '%';
            $params = [$like, $like, $like];
        }
        $stC = $this->pdo->prepare("SELECT * FROM courses c WHERE {$where} ORDER BY c.id LIMIT 30");
        $stC->execute($params);
        $courses = $stC->fetchAll();

        $topics = $this->pdo->prepare(
            "SELECT t.*, (SELECT 1 FROM user_topic_progress utp WHERE utp.user_id = ? AND utp.topic_id = t.id) AS completed
             FROM topics t WHERE t.status = 'published' ORDER BY t.sort_order, t.id"
        );
        $topics->execute([$userId]);

        $resources = $this->pdo->prepare(
            "SELECT tr.topic_id, r.*, (SELECT 1 FROM user_favorites uf WHERE uf.user_id = ? AND uf.resource_id = r.id) AS favorited
             FROM resources r
             INNER JOIN topic_resources tr ON tr.resource_id = r.id
             WHERE r.status = 'published' ORDER BY tr.sort_order, r.id"
        );
        $resources->execute([$userId]);

        return [
            'courses'   => $courses,
            'topics'    => $topics->fetchAll(),
            'resources' => $resources->fetchAll(),
        ];
    }

    public function completeTopic(int $userId, int $topicId): void
    {
        $now = Security::utcNow();
        $this->pdo->prepare('INSERT IGNORE INTO user_topic_progress (user_id, topic_id, completed_at) VALUES (?, ?, ?)')->execute([$userId, $topicId, $now]);
        $this->awardActivityXp($userId, 'topic_completed', 'topic_' . $topicId, 10);
    }

    public function getDailySummary(int $userId): array
    {
        $today = gmdate('Y-m-d');
        $stGoal = $this->pdo->prepare('SELECT target_activities FROM daily_goals WHERE user_id = ? AND goal_date = ? LIMIT 1');
        $stGoal->execute([$userId, $today]);
        $target = (int)($stGoal->fetchColumn() ?: 3);

        $stXp = $this->pdo->prepare('SELECT COALESCE(SUM(xp_awarded), 0) FROM activity_log WHERE user_id = ?');
        $stXp->execute([$userId]);
        $totalXp = (int)$stXp->fetchColumn();

        $stToday = $this->pdo->prepare("SELECT COUNT(*) FROM activity_log WHERE user_id = ? AND activity_date = ? AND activity_type != 'daily_goal_bonus'");
        $stToday->execute([$userId, $today]);
        $todayCount = (int)$stToday->fetchColumn();

        $stLog = $this->pdo->prepare('SELECT * FROM activity_log WHERE user_id = ? ORDER BY id DESC LIMIT 20');
        $stLog->execute([$userId]);

        return [
            'todayDate' => $today,
            'totalXp' => $totalXp,
            'todayCount' => $todayCount,
            'target' => $target,
            'goalMet' => $todayCount >= $target,
            'recentActivity' => $stLog->fetchAll(),
        ];
    }

    public function updateDailyGoal(int $userId, int $target): void
    {
        $today = gmdate('Y-m-d');
        $this->pdo->prepare(
            "INSERT INTO daily_goals (user_id, goal_date, target_activities, timezone) VALUES (?, ?, ?, 'UTC')
             ON DUPLICATE KEY UPDATE target_activities = VALUES(target_activities)"
        )->execute([$userId, $today, max(1, min(20, $target))]);
    }

    public function awardActivityXp(int $userId, string $type, string $sourceKey, int $xp): void
    {
        $now = Security::utcNow();
        $today = gmdate('Y-m-d');
        $this->pdo->prepare(
            "INSERT IGNORE INTO activity_log (user_id, activity_type, source_key, activity_date, xp_awarded, timezone, created_at)
             VALUES (?, ?, ?, ?, ?, 'UTC', ?)"
        )->execute([$userId, $type, $sourceKey, $today, $xp, $now]);
    }

    public function getExploreData(int $userId): array
    {
        $fields = $this->pdo->query("SELECT * FROM skill_fields WHERE status = 'published' ORDER BY id")->fetchAll();
        $stPaths = $this->pdo->prepare(
            "SELECT lp.*, (SELECT 1 FROM path_enrollments pe WHERE pe.user_id = ? AND pe.path_id = lp.id) AS enrolled
             FROM learning_paths lp WHERE lp.status = 'published' ORDER BY lp.id"
        );
        $stPaths->execute([$userId]);
        $lessons = $this->pdo->prepare(
            "SELECT pl.*, pst.level_id, plv.path_id,
                    (SELECT 1 FROM user_lesson_progress ulp WHERE ulp.user_id = ? AND ulp.lesson_id = pl.id) AS completed
             FROM path_lessons pl
             INNER JOIN path_stages pst ON pst.id = pl.stage_id
             INNER JOIN path_levels plv ON plv.id = pst.level_id
             WHERE pl.status = 'published' ORDER BY pl.sort_order, pl.id"
        );
        $lessons->execute([$userId]);
        $opps = $this->pdo->query("SELECT * FROM professional_opportunities WHERE status = 'published' ORDER BY id")->fetchAll();
        return [
            'fields' => $fields,
            'paths' => $stPaths->fetchAll(),
            'lessons' => $lessons->fetchAll(),
            'opportunities' => $opps,
        ];
    }

    public function enrollPath(int $userId, int $pathId): void
    {
        $this->pdo->prepare('INSERT IGNORE INTO path_enrollments (user_id, path_id, enrolled_at) VALUES (?, ?, ?)')->execute([$userId, $pathId, Security::utcNow()]);
    }

    public function completeLesson(int $userId, int $lessonId): void
    {
        $this->pdo->prepare('INSERT IGNORE INTO user_lesson_progress (user_id, lesson_id, completed_at) VALUES (?, ?, ?)')->execute([$userId, $lessonId, Security::utcNow()]);
        $this->awardActivityXp($userId, 'lesson_completed', 'lesson_' . $lessonId, 15);
    }

    public function getGuidance(bool $isMedicalEligible): array
    {
        $general = $this->pdo->query("SELECT * FROM guidance_items WHERE status = 'published' AND audience_scope != 'medical_only' ORDER BY id DESC")->fetchAll();
        $medical = $isMedicalEligible
            ? $this->pdo->query("SELECT * FROM guidance_items WHERE status = 'published' AND audience_scope = 'medical_only' ORDER BY id DESC")->fetchAll()
            : [];
        return ['items' => $general, 'medicalDictionary' => $medical];
    }

    public function getQuestionBankSample(int $limit = 5): array
    {
        $safeLimit = max(1, min(10, $limit));
        $st = $this->pdo->prepare("SELECT * FROM question_bank WHERE status = 'published' ORDER BY id LIMIT {$safeLimit}");
        $st->execute();
        $qs = $st->fetchAll();
        foreach ($qs as &$q) {
            $opt = $this->pdo->prepare('SELECT * FROM question_options WHERE question_id = ? ORDER BY sort_order');
            $opt->execute([(int)$q['id']]);
            $q['options'] = $opt->fetchAll();
        }
        return $qs;
    }

    public function submitQuizAttempt(int $userId, array $submittedQuestionIds, array $submittedAnswers): array
    {
        $cleanIds = array_values(array_unique(array_filter(
            array_map('intval', $submittedQuestionIds),
            static fn(int $id): bool => $id > 0
        )));
        if ($cleanIds === []) {
            $cleanIds = array_values(array_unique(array_filter(
                array_map('intval', array_keys($submittedAnswers)),
                static fn(int $id): bool => $id > 0
            )));
        }
        $cleanIds = array_slice($cleanIds, 0, 10);
        if ($cleanIds === []) {
            return ['attemptId' => 0, 'correct' => 0, 'total' => 0, 'score' => 0.0];
        }

        $placeholders = implode(',', array_fill(0, count($cleanIds), '?'));
        $st = $this->pdo->prepare("SELECT * FROM question_bank WHERE id IN ({$placeholders}) AND status = 'published' ORDER BY id");
        $st->execute($cleanIds);
        $questions = $st->fetchAll();
        $total = count($questions);
        if ($total === 0) {
            return ['attemptId' => 0, 'correct' => 0, 'total' => 0, 'score' => 0.0];
        }

        $now = Security::utcNow();
        $this->pdo->beginTransaction();
        try {
            $insAttempt = $this->pdo->prepare(
                "INSERT INTO quiz_attempts (user_id, context_label, started_at, completed_at, score, total_questions, correct_answers, status)
                 VALUES (?, 'PHP Practice Quiz', ?, ?, 0, ?, 0, 'submitted')"
            );
            $insAttempt->execute([$userId, $now, $now, $total]);
            $attemptId = (int)$this->pdo->lastInsertId();

            $correct = 0;
            $optStmt = $this->pdo->prepare('SELECT * FROM question_options WHERE question_id = ? ORDER BY sort_order');
            $ansStmt = $this->pdo->prepare(
                "INSERT INTO quiz_attempt_answers (attempt_id, question_id, snapshot_json, selected_option_id, is_correct)
                 VALUES (?, ?, ?, ?, ?)"
            );

            foreach ($questions as $q) {
                $qid = (int)$q['id'];
                $optStmt->execute([$qid]);
                $options = $optStmt->fetchAll();
                $chosen = (int)($submittedAnswers[$qid] ?? 0);
                $matchedOption = null;
                $isCorrect = 0;
                foreach ($options as $opt) {
                    if ((int)$opt['id'] === $chosen) {
                        $matchedOption = (int)$opt['id'];
                        if ((int)$opt['is_correct'] === 1) {
                            $isCorrect = 1;
                            $correct++;
                        }
                        break;
                    }
                }
                $snapshot = json_encode([
                    'question_text_ar' => $q['question_text_ar'],
                    'question_text_en' => $q['question_text_en'],
                ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}';
                $ansStmt->execute([$attemptId, $qid, $snapshot, $matchedOption, $isCorrect]);
            }

            $score = round(($correct / $total) * 100, 1);
            $this->pdo->prepare('UPDATE quiz_attempts SET score = ?, correct_answers = ? WHERE id = ?')
                ->execute([$score, $correct, $attemptId]);

            $this->pdo->commit();
            $this->awardActivityXp($userId, 'quiz_completed', 'quiz_' . $attemptId, 20);
            return ['attemptId' => $attemptId, 'correct' => $correct, 'total' => $total, 'score' => $score];
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }
    }
}
