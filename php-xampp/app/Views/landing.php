<?php
declare(strict_types=1);
use Masar\Core\I18n;
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="py-4">
  <div class="masar-surface p-4 p-lg-5 mb-4">
    <div class="row align-items-center g-4">
      <div class="col-lg-8">
        <span class="small fw-semibold text-success d-block mb-2"><?= $isAr ? 'بيئة شخصية متكاملة للطالب الجامعي' : 'Personal Student Academic Workspace' ?></span>
        <h1 class="display-6 fw-bold mb-3"><?= Security::e(I18n::t('tagline', $locale)) ?></h1>
        <p class="text-muted mb-4">
          <?= $isAr
            ? 'رتّب مقرراتك الفصلية، وتابع ساعاتك المنجزة والمتوقعة، واحسب معدلك بدقة، ونظّم تقويمك ومذاكرتك اليومية في مكان شخصي واضح.'
            : 'Organize semester courses, track completed credits, calculate weighted GPA accurately, and manage your calendar, library, and daily study habits.' ?>
        </p>
        <div class="d-flex flex-wrap gap-2">
          <a href="<?= $navUrl('auth&mode=register') ?>" class="btn btn-masar-primary px-4 py-2"><?= Security::e(I18n::t('register', $locale)) ?></a>
          <a href="<?= $navUrl('auth') ?>" class="btn btn-outline-secondary px-4 py-2"><?= Security::e(I18n::t('login', $locale)) ?></a>
        </div>
        <p class="small text-muted mt-3 mb-0"><?= Security::e(I18n::t('pricingSummary', $locale)) ?></p>
      </div>
      <div class="col-lg-4">
        <div class="p-4 rounded-3 bg-light border">
          <div class="small text-muted mb-1"><?= $isAr ? 'اشتراك واضح بدون تعقيد' : 'Transparent Plan' ?></div>
          <div class="h3 fw-bold text-primary font-tabular mb-1">$6 USD / <?= $isAr ? 'شهر' : 'mo' ?></div>
          <div class="small text-muted"><?= $isAr ? 'يسبقه 21 يومًا تجربة مجانية كاملة' : '21-day full free trial included' ?></div>
        </div>
      </div>
    </div>
  </div>

  <div class="row g-3">
    <div class="col-md-6">
      <div class="masar-surface p-4 h-100">
        <div class="small fw-bold text-primary font-tabular mb-1">01.</div>
        <h2 class="h6 fw-bold"><?= $isAr ? 'الخطة الدراسية والتقدم الأكاديمي' : 'Study Plan & Academic Progress' ?></h2>
        <p class="small text-muted mb-0"><?= $isAr ? 'انسخ الخطة المرجعية لتخصصك أو خصص خطتك مع تتبع دقيق للساعات المعتمدة.' : 'Adopt reference plans or customize term-by-term courses with capped visual progress.' ?></p>
      </div>
    </div>
    <div class="col-md-6">
      <div class="masar-surface p-4 h-100">
        <div class="small fw-bold text-success font-tabular mb-1">02.</div>
        <h2 class="h6 fw-bold"><?= $isAr ? 'حاسبة المعدل والتقويم الدراسي' : 'Weighted GPA & Calendar' ?></h2>
        <p class="small text-muted mb-0"><?= $isAr ? 'حساب المعدل المئوي والرباعي مع حفظ الحقول الفارغة كتقديرية دون تحويلها لصفر.' : 'Percentage & 4.0 GPA with blank grades kept unknown (never coerced to zero).' ?></p>
      </div>
    </div>
  </div>
</div>
