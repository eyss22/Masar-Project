<?php
declare(strict_types=1);
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom">
    <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'خطتي الدراسية' : 'My Study Plan' ?></h1>
    <p class="small text-muted mb-0"><?= $isAr ? 'نظّم مقرراتك حسب السنة والفصل الدراسي وقارنها بالخطة المرجعية.' : 'Organize semester courses and compare with reference catalog plans.' ?></p>
  </div>

  <div class="masar-surface p-4">
    <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'إضافة مقرر إلى خطتي' : 'Add Course to Plan' ?></h2>
    <form method="post" action="<?= $navUrl('plan') ?>" class="row g-2 align-items-end">
      <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
      <div class="col-md-2">
        <label class="form-label small"><?= $isAr ? 'السنة' : 'Year' ?></label>
        <input type="number" name="year_number" value="2" min="1" max="8" class="form-control font-tabular">
      </div>
      <div class="col-md-2">
        <label class="form-label small"><?= $isAr ? 'الفصل' : 'Term' ?></label>
        <input type="number" name="term_number" value="2" min="1" max="3" class="form-control font-tabular">
      </div>
      <div class="col-md-4">
        <label class="form-label small"><?= $isAr ? 'اسم المقرر' : 'Course Name' ?></label>
        <input type="text" name="course_name" required class="form-control">
      </div>
      <div class="col-md-2">
        <label class="form-label small"><?= $isAr ? 'الساعات' : 'Credits' ?></label>
        <input type="number" name="credits" value="3" min="0" step="0.5" class="form-control font-tabular">
      </div>
      <div class="col-md-2">
        <button type="submit" class="btn btn-masar-primary w-100"><?= $isAr ? 'إضافة' : 'Add' ?></button>
      </div>
    </form>
  </div>

  <div class="masar-surface p-4">
    <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'مقررات خطتي الحالية' : 'Current Personal Plan Courses' ?></h2>
    <?php if (empty($planData['courses'])): ?>
      <p class="small text-muted mb-0"><?= $isAr ? 'لا توجد مقررات مضافة بعد.' : 'No courses added yet.' ?></p>
    <?php else: ?>
      <ul class="list-group list-group-flush">
        <?php foreach ($planData['courses'] as $c): ?>
          <li class="list-group-item px-0 d-flex justify-content-between">
            <span class="fw-semibold small"><?= Security::e($c['course_name']) ?></span>
            <span class="small text-muted font-tabular"><?= Security::e((string)$c['credits']) ?> <?= $isAr ? 'س' : 'cr' ?></span>
          </li>
        <?php endforeach; ?>
      </ul>
    <?php endif; ?>
  </div>
</div>
