<?php
declare(strict_types=1);
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
$switchMode = ($_GET['switch'] ?? '') === '1';
?>
<div class="masar-surface p-4 p-lg-5 mx-auto" style="max-width: 760px;">
  <h1 class="h5 fw-bold mb-2"><?= $switchMode ? ($isAr ? 'بدء سياق / تخصص جديد' : 'Switch Academic Context') : ($isAr ? 'إعداد البيانات الأكاديمية للطالب' : 'Academic Onboarding') ?></h1>
  <p class="small text-muted mb-4"><?= $isAr ? 'اختر تخصصك من الدليل الجامعي أو أدخل بيانات جامعتك وتخصصك يدويًا.' : 'Select your program from the catalog or enter your university and major manually.' ?></p>

  <form method="post" action="<?= $navUrl('onboarding') ?>" class="row g-3">
    <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
    <input type="hidden" name="switch_mode" value="<?= $switchMode ? '1' : '0' ?>">

    <div class="col-md-6">
      <label class="form-label small fw-semibold"><?= $isAr ? 'الدرجة الأكاديمية' : 'Degree' ?></label>
      <select name="degree_id" class="form-select">
        <?php foreach ($catalog['degrees'] as $d): ?>
          <option value="<?= (int)$d['id'] ?>"><?= Security::e($isAr ? $d['name_ar'] : $d['name_en']) ?></option>
        <?php endforeach; ?>
      </select>
    </div>

    <div class="col-md-6">
      <label class="form-label small fw-semibold"><?= $isAr ? 'التخصص من الدليل' : 'Catalog Program' ?></label>
      <select name="program_id" class="form-select">
        <option value=""><?= $isAr ? '— إدخال يدوي مخصص —' : '— Manual Custom Entry —' ?></option>
        <?php foreach ($catalog['programs'] as $p): ?>
          <option value="<?= (int)$p['id'] ?>"><?= Security::e($isAr ? $p['name_ar'] : $p['name_en']) ?></option>
        <?php endforeach; ?>
      </select>
    </div>

    <div class="col-md-6">
      <label class="form-label small fw-semibold"><?= $isAr ? 'جامعة مخصصة (اختياري)' : 'Custom University (Optional)' ?></label>
      <input type="text" name="university_custom" class="form-control">
    </div>
    <div class="col-md-6">
      <label class="form-label small fw-semibold"><?= $isAr ? 'تخصص مخصص (اختياري)' : 'Custom Major (Optional)' ?></label>
      <input type="text" name="major_custom" class="form-control">
    </div>

    <div class="col-md-4">
      <label class="form-label small fw-semibold"><?= $isAr ? 'سنة القبول' : 'Admission Year' ?></label>
      <input type="number" name="admission_year" value="2024" class="form-control font-tabular">
    </div>
    <div class="col-md-4">
      <label class="form-label small fw-semibold"><?= $isAr ? 'السنة الحالية' : 'Current Level' ?></label>
      <input type="number" name="current_level" value="1" min="1" max="8" class="form-control font-tabular">
    </div>
    <div class="col-md-4">
      <label class="form-label small fw-semibold"><?= $isAr ? 'الفصل الحالي' : 'Current Term' ?></label>
      <input type="number" name="current_term" value="1" min="1" max="3" class="form-control font-tabular">
    </div>

    <div class="col-12 d-flex justify-content-end gap-2 pt-2">
      <a href="<?= $navUrl('dashboard') ?>" class="btn btn-outline-secondary"><?= $isAr ? 'تخطي / عودة' : 'Skip / Back' ?></a>
      <button type="submit" class="btn btn-masar-primary px-4"><?= $isAr ? 'حفظ السياق الأكاديمي' : 'Save Context' ?></button>
    </div>
  </form>
</div>
