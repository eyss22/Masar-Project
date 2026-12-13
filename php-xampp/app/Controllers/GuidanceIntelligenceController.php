<?php
declare(strict_types=1);

namespace Masar\Controllers;

use Masar\Core\AcademicMath;
use Masar\Core\Controller;
use Masar\Core\I18n;
use Masar\Models\StudySpaceModel;

final class GuidanceIntelligenceController extends Controller
{
    public function intelligence(): void
    {
        $user = $this->requireStudentToolAccess();
        $uid = (int)$user['id'];
        $model = new StudySpaceModel($this->pdo);
        $quizFeedback = null;

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->verifyPostCsrf();
            $submittedIds = is_array($_POST['question_ids'] ?? null) ? $_POST['question_ids'] : [];
            $submittedAnswers = is_array($_POST['answers'] ?? null) ? $_POST['answers'] : [];
            $quizFeedback = $model->submitQuizAttempt($uid, $submittedIds, $submittedAnswers);
        }

        $this->render('intelligence', [
            'questions' => $model->getQuestionBankSample(5),
            'quizFeedback' => $quizFeedback,
            'pageTitle' => I18n::t('navIntelligence', $this->locale()),
        ]);
    }

    public function guidance(): void
    {
        $user = $this->requireStudentToolAccess();
        $profile = $this->currentProfile((int)$user['id']);
        $isMedical = $profile && AcademicMath::isMedicalProgram(
            $profile['program_name_ar'] ?? $profile['major_custom'] ?? null,
            $profile['program_name_en'] ?? $profile['major_custom'] ?? null,
            $profile['college_name_ar'] ?? $profile['college_custom'] ?? null,
            $profile['college_name_en'] ?? $profile['college_custom'] ?? null
        );
        $model = new StudySpaceModel($this->pdo);
        $this->render('guidance', [
            'isMedicalEligible' => $isMedical,
            'guidance' => $model->getGuidance((bool)$isMedical),
            'pageTitle' => I18n::t('navGuidance', $this->locale()),
        ]);
    }
}
