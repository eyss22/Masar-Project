<?php
declare(strict_types=1);
use Masar\Core\I18n;
use Masar\Core\Security;
$isAr = $locale === 'ar';
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom">
    <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'إرشادات الطالب والمراجع' : 'Student Guidance & Study Tips' ?></h1>
  </div>

  <div class="row g-3">
    <?php foreach ($guidance['items'] as $g): ?>
      <div class="col-md-6">
        <div class="masar-surface p-4 h-100">
          <div class="small fw-semibold text-primary mb-1"><?= Security::e(I18n::translateEnum('guidanceType', $g['guidance_type'], $locale)) ?></div>
          <h2 class="h6 fw-bold"><?= Security::e($isAr ? $g['title_ar'] : $g['title_en']) ?></h2>
          <p class="small text-muted mb-0"><?= Security::e($isAr ? $g['content_ar'] : $g['content_en']) ?></p>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

  <?php if ($isMedicalEligible): ?>
    <div class="masar-surface p-4">
      <div class="alert alert-warning small mb-3">
        <?= $isAr
          ? 'القاموس الطبي مخصص لطلبة الطب والتمريض للمراجعة الدراسية فقط ولا يقدم تشخيصًا طبيًا.'
          : 'Medical Dictionary is restricted to Medicine & Nursing study reference only.' ?>
      </div>
      <div class="row g-3">
        <?php foreach ($guidance['medicalDictionary'] as $m): ?>
          <div class="col-md-6">
            <div class="border rounded-3 p-3">
              <div class="fw-bold small text-success"><?= Security::e($isAr ? $m['title_ar'] : $m['title_en']) ?></div>
              <p class="small text-muted mb-0 mt-1"><?= Security::e($isAr ? $m['content_ar'] : $m['content_en']) ?></p>
            </div>
          </div>
        <?php endforeach; ?>
      </div>
    </div>
  <?php endif; ?>
</div>
