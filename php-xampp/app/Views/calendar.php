<?php
declare(strict_types=1);
use Masar\Core\I18n;
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom">
    <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'التقويم والجداول والمهام' : 'Calendar & Study Schedule' ?></h1>
  </div>
  <div class="masar-surface p-4">
    <form method="post" action="<?= $navUrl('calendar') ?>" class="row g-2 align-items-end">
      <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
      <input type="hidden" name="action" value="create">
      <div class="col-md-4"><input type="text" name="title" required placeholder="<?= $isAr ? 'عنوان الموعد أو المهمة' : 'Event title' ?>" class="form-control"></div>
      <div class="col-md-3">
        <select name="event_type" class="form-select">
          <option value="lecture"><?= $isAr ? 'محاضرة' : 'Lecture' ?></option>
          <option value="exam"><?= $isAr ? 'امتحان' : 'Exam' ?></option>
          <option value="assignment"><?= $isAr ? 'واجب' : 'Assignment' ?></option>
          <option value="study_task"><?= $isAr ? 'مهمة دراسية' : 'Study Task' ?></option>
        </select>
      </div>
      <div class="col-md-3"><input type="date" name="local_date" value="<?= gmdate('Y-m-d') ?>" class="form-control font-tabular"></div>
      <div class="col-md-2"><button type="submit" class="btn btn-masar-primary w-100"><?= $isAr ? 'إضافة' : 'Add' ?></button></div>
    </form>
  </div>
  <div class="masar-surface p-4">
    <?php if (empty($events)): ?>
      <p class="small text-muted mb-0"><?= $isAr ? 'لا توجد مواعيد مسجلة حاليًا.' : 'No scheduled events yet.' ?></p>
    <?php else: ?>
      <ul class="list-group list-group-flush">
        <?php foreach ($events as $ev): ?>
          <li class="list-group-item px-0 d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <div class="fw-semibold small <?= $ev['completed_at'] ? 'text-decoration-line-through text-muted' : '' ?>"><?= Security::e($ev['title']) ?></div>
              <div class="small text-muted"><?= Security::e(I18n::translateEnum('eventType', $ev['event_type'], $locale)) ?> · <span class="font-tabular"><?= Security::e($ev['local_date']) ?></span></div>
            </div>
            <form method="post" action="<?= $navUrl('calendar') ?>">
              <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
              <input type="hidden" name="action" value="toggle">
              <input type="hidden" name="event_id" value="<?= (int)$ev['id'] ?>">
              <button type="submit" class="btn btn-sm <?= $ev['completed_at'] ? 'btn-success' : 'btn-outline-secondary' ?>">
                <?= $ev['completed_at'] ? ($isAr ? 'مكتمل' : 'Done') : ($isAr ? 'إنجاز (+10 XP)' : 'Complete (+10 XP)') ?>
              </button>
            </form>
          </li>
        <?php endforeach; ?>
      </ul>
    <?php endif; ?>
  </div>
</div>
