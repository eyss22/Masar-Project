<?php
declare(strict_types=1);
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom">
    <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'التحليل والمراجعة وبنك الأسئلة' : 'Local Study Analytics & Question Bank' ?></h1>
    <p class="small text-muted mb-0"><?= $isAr ? 'بنك أسئلة تقليدي محلي بالكامل؛ أدوات الذكاء التوليدي معطلة رسميًا في هذا الإصدار.' : 'Local question bank quiz engine; generative AI remains disabled in v1.' ?></p>
  </div>

  <?php if (!empty($quizFeedback)): ?>
    <div class="alert alert-success">
      <?= $isAr ? 'النتيجة المعتمدة:' : 'Graded Score:' ?>
      <strong class="font-tabular"><?= Security::e($quizFeedback['score'] . '% (' . $quizFeedback['correct'] . '/' . $quizFeedback['total'] . ')') ?></strong>
    </div>
  <?php endif; ?>

  <div class="masar-surface p-4">
    <form method="post" action="<?= $navUrl('intelligence') ?>" class="vstack gap-4">
      <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
      <?php foreach ($questions as $idx => $q): ?>
        <div>
          <input type="hidden" name="question_ids[]" value="<?= (int)$q['id'] ?>">
          <div class="fw-bold small mb-2"><?= ($idx + 1) ?>. <?= Security::e($isAr ? $q['question_text_ar'] : $q['question_text_en']) ?></div>
          <?php foreach ($q['options'] as $opt): ?>
            <div class="form-check small mb-1">
              <input class="form-check-input" type="radio" name="answers[<?= (int)$q['id'] ?>]" value="<?= (int)$opt['id'] ?>" id="opt-<?= (int)$opt['id'] ?>">
              <label class="form-check-label" for="opt-<?= (int)$opt['id'] ?>"><?= Security::e($isAr ? $opt['option_text_ar'] : $opt['option_text_en']) ?></label>
            </div>
          <?php endforeach; ?>
        </div>
      <?php endforeach; ?>
      <div>
        <button type="submit" class="btn btn-masar-secondary"><?= $isAr ? 'تسليم وتصحيح الاختبار' : 'Submit & Grade Quiz' ?></button>
      </div>
    </form>
  </div>
</div>
