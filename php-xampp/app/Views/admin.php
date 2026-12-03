<?php
declare(strict_types=1);
use Masar\Core\I18n;
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom">
    <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'لوحة إدارة مسار (Super Admin)' : 'MASAR Super Admin Console' ?></h1>
    <p class="small text-muted mb-0"><?= $isAr ? 'إحصائيات تجميعية وإدارة الكتالوج والحسابات مع عزل كامل لبيانات الطلبة.' : 'Aggregate reporting, catalog governance, and privacy isolation.' ?></p>
  </div>

  <div class="row g-3">
    <div class="col-md-3"><div class="masar-surface p-3"><div class="small text-muted"><?= $isAr ? 'إجمالي الطلبة' : 'Students' ?></div><div class="h4 fw-bold font-tabular mb-0"><?= (int)$reports['totalStudents'] ?></div></div></div>
    <div class="col-md-3"><div class="masar-surface p-3"><div class="small text-muted"><?= $isAr ? 'الجامعات' : 'Universities' ?></div><div class="h4 fw-bold font-tabular mb-0"><?= (int)$reports['universities'] ?></div></div></div>
    <div class="col-md-3"><div class="masar-surface p-3"><div class="small text-muted"><?= $isAr ? 'المصادر' : 'Resources' ?></div><div class="h4 fw-bold font-tabular mb-0"><?= (int)$reports['resources'] ?></div></div></div>
    <div class="col-md-3"><div class="masar-surface p-3"><div class="small text-muted"><?= $isAr ? 'الطلبات المفتوحة' : 'Open Requests' ?></div><div class="h4 fw-bold font-tabular text-danger mb-0"><?= (int)$reports['openRequests'] ?></div></div></div>
  </div>

  <div class="row g-4">
    <div class="col-lg-6">
      <div class="masar-surface p-4">
        <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'إدارة الحسابات' : 'Account Governance' ?></h2>
        <ul class="list-group list-group-flush">
          <?php foreach ($users as $u): ?>
            <li class="list-group-item px-0 d-flex justify-content-between align-items-center small">
              <div>
                <div class="fw-semibold"><?= Security::e($u['full_name']) ?></div>
                <div class="text-muted font-tabular"><?= Security::e($u['email']) ?> · <?= Security::e(I18n::translateEnum('status', $u['status'], $locale)) ?></div>
              </div>
              <?php if ($u['role'] !== 'super_admin'): ?>
                <form method="post" action="<?= $navUrl('admin') ?>">
                  <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
                  <input type="hidden" name="action" value="user_status">
                  <input type="hidden" name="user_id" value="<?= (int)$u['id'] ?>">
                  <input type="hidden" name="status" value="<?= $u['status'] === 'active' ? 'suspended' : 'active' ?>">
                  <button type="submit" class="btn btn-sm btn-outline-secondary"><?= $u['status'] === 'active' ? ($isAr ? 'إيقاف' : 'Suspend') : ($isAr ? 'تفعيل' : 'Activate') ?></button>
                </form>
              <?php endif; ?>
            </li>
          <?php endforeach; ?>
        </ul>
      </div>
    </div>

    <div class="col-lg-6">
      <div class="masar-surface p-4">
        <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'مفاتيح الذكاء الاصطناعي (مقفلة)' : 'AI Feature Flags (Locked)' ?></h2>
        <?php foreach ($flags as $f): ?>
          <div class="d-flex justify-content-between align-items-center border-bottom py-2 small">
            <code><?= Security::e($f['feature_key']) ?></code>
            <form method="post" action="<?= $navUrl('admin') ?>">
              <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
              <input type="hidden" name="action" value="toggle_flag">
              <button type="submit" class="btn btn-sm btn-light border"><?= $isAr ? 'معطّل' : 'Disabled' ?></button>
            </form>
          </div>
        <?php endforeach; ?>
      </div>
    </div>
  </div>
</div>
