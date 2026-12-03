<?php
declare(strict_types=1);
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom d-flex justify-content-between align-items-end">
    <h1 class="h4 fw-bold mb-0"><?= $isAr ? 'الإشعارات والتنبيهات' : 'Notifications & Alerts' ?></h1>
    <?php if (!empty($notifications)): ?>
      <form method="post" action="<?= $navUrl('notifications') ?>">
        <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
        <button type="submit" class="btn btn-outline-secondary btn-sm"><?= $isAr ? 'تحديد الكل كمقروء' : 'Mark All Read' ?></button>
      </form>
    <?php endif; ?>
  </div>
  <div class="masar-surface p-4">
    <?php if (empty($notifications)): ?>
      <p class="small text-muted mb-0"><?= $isAr ? 'لا توجد إشعارات حاليًا.' : 'No notifications right now.' ?></p>
    <?php else: ?>
      <ul class="list-group list-group-flush">
        <?php foreach ($notifications as $n): ?>
          <li class="list-group-item px-0">
            <div class="fw-bold small"><?= Security::e($isAr ? $n['title_ar'] : $n['title_en']) ?></div>
            <div class="small text-muted"><?= Security::e($isAr ? $n['message_ar'] : $n['message_en']) ?></div>
          </li>
        <?php endforeach; ?>
      </ul>
    <?php endif; ?>
  </div>
</div>
