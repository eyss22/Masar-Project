<?php
declare(strict_types=1);
use Masar\Core\I18n;
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom d-flex flex-wrap justify-content-between align-items-end">
    <div>
      <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'الاشتراك والتجربة المجانية (21 يومًا)' : 'Subscription & 21-Day Free Trial' ?></h1>
      <p class="small text-muted mb-0"><?= Security::e(I18n::t('pricingSummary', $locale)) ?></p>
    </div>
    <div class="h4 fw-bold font-tabular text-primary mb-0">$6.00 USD / <?= $isAr ? 'شهر' : 'mo' ?></div>
  </div>

  <div class="row g-3">
    <div class="col-md-4"><div class="masar-surface p-4"><div class="small text-muted"><?= $isAr ? 'الحالة' : 'Status' ?></div><div class="fw-bold mt-1"><?= Security::e($sub['accessState']) ?></div></div></div>
    <div class="col-md-4"><div class="masar-surface p-4"><div class="small text-muted"><?= $isAr ? 'المتبقي' : 'Remaining' ?></div><div class="fw-bold font-tabular text-success mt-1"><?= (int)$sub['remainingDays'] ?> <?= $isAr ? 'يوم' : 'days' ?></div></div></div>
    <div class="col-md-4"><div class="masar-surface p-4"><div class="small text-muted"><?= $isAr ? 'سارية حتى (UTC)' : 'Active Until' ?></div><div class="fw-bold font-tabular mt-1"><?= Security::e($sub['activeUntil']) ?></div></div></div>
  </div>

  <?php if ($simulatedEnabled): ?>
    <div class="masar-surface p-4">
      <h2 class="h6 fw-bold mb-2"><?= $isAr ? 'محاكاة الدفع الاختبارية (بيئة محلية فقط)' : 'Simulated Test Checkout (Local Dev Only)' ?></h2>
      <p class="small text-muted"><?= $isAr ? 'لا يتم خصم أي رسوم مالية حقيقية في وضع المحاكاة.' : 'No real card or money is charged in simulation mode.' ?></p>
      <form method="post" action="<?= $navUrl('subscription') ?>" class="vstack gap-3">
        <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
        <div class="form-check small">
          <input class="form-check-input" type="checkbox" name="explicit_consent" value="1" id="simConsent" required>
          <label class="form-check-label" for="simConsent"><?= $isAr ? 'أوافق صراحة على تنفيذ معاملة اختبارية محاكاة بقيمة $6 USD/شهر.' : 'I explicitly consent to this simulated $6 USD/mo test renewal.' ?></label>
        </div>
        <div><button type="submit" class="btn btn-masar-primary btn-sm"><?= $isAr ? 'تنفيذ الدفع الاختباري (+30 يومًا)' : 'Run Simulated Checkout (+30 days)' ?></button></div>
      </form>
    </div>
  <?php endif; ?>
</div>
