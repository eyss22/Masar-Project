<?php
declare(strict_types=1);
use Masar\Core\I18n;
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom d-flex flex-wrap justify-content-between align-items-end gap-3">
    <div>
      <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'مساري اليومي والعادات الدراسية' : 'Daily MASAR & Study Habits' ?></h1>
      <p class="small text-muted mb-0"><?= $isAr ? 'إجمالي النقاط:' : 'Total XP:' ?> <strong class="font-tabular text-primary"><?= (int)$daily['totalXp'] ?> XP</strong></p>
    </div>
    <form method="post" action="<?= $navUrl('daily') ?>" class="d-flex align-items-center gap-2">
      <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
      <label class="small text-muted"><?= $isAr ? 'هدف اليوم:' : 'Daily Goal:' ?></label>
      <input type="number" name="target_activities" min="1" max="20" value="<?= (int)$daily['target'] ?>" class="form-control form-control-sm font-tabular" style="width: 75px;">
      <button type="submit" class="btn btn-masar-primary btn-sm"><?= $isAr ? 'حفظ' : 'Save' ?></button>
    </form>
  </div>

  <div class="masar-surface p-4">
    <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'سجل الإنجازات والنقاط' : 'XP Activity Ledger' ?></h2>
    <?php if (empty($daily['recentActivity'])): ?>
      <p class="small text-muted mb-0"><?= $isAr ? 'أكمل نشاطًا تعليميًا لكسب أول نقاط XP.' : 'Complete a learning action to earn XP.' ?></p>
    <?php else: ?>
      <ul class="list-group list-group-flush">
        <?php foreach ($daily['recentActivity'] as $act): ?>
          <li class="list-group-item px-0 d-flex justify-content-between small">
            <span><?= Security::e(I18n::translateEnum('activityType', $act['activity_type'], $locale)) ?> <span class="text-muted font-tabular">(<?= Security::e($act['activity_date']) ?>)</span></span>
            <strong class="font-tabular text-success">+<?= (int)$act['xp_awarded'] ?> XP</strong>
          </li>
        <?php endforeach; ?>
      </ul>
    <?php endif; ?>
  </div>
</div>
