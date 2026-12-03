<?php
declare(strict_types=1);
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
$s = $progress['summary'];
$set = $progress['settings'];
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom">
    <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'تقدمي الأكاديمي' : 'Academic Progress' ?></h1>
    <p class="small text-muted mb-0"><?= $isAr ? 'متابعة الساعات المنجزة والمتبقية بدقة مع تقييد الشريط البصري عند 100%.' : 'Track completed vs remaining credits with 100%-capped visual indicator.' ?></p>
  </div>

  <div class="masar-surface p-4">
    <div class="d-flex justify-content-between small mb-2">
      <span class="fw-semibold"><?= $isAr ? 'نسبة الإنجاز' : 'Completion Progress' ?></span>
      <span class="font-tabular fw-bold"><?= Security::e($s['completedCredits'] . ' / ' . $s['targetCredits']) ?> (<?= Security::e((string)$s['completionPercent']) ?>%)</span>
    </div>
    <div class="progress" style="height: 10px;">
      <div class="progress-bar bg-success" role="progressbar" style="width: <?= (int)$s['visualBarPercent'] ?>%"></div>
    </div>
  </div>

  <div class="row g-4">
    <div class="col-lg-5">
      <div class="masar-surface p-4">
        <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'إعدادات خط الأساس' : 'Baseline Settings' ?></h2>
        <form method="post" action="<?= $navUrl('progress') ?>" class="vstack gap-3">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <input type="hidden" name="action" value="settings">
          <div>
            <label class="form-label small"><?= $isAr ? 'ساعات التخرج المطلوبة' : 'Target Credits' ?></label>
            <input type="number" name="target_credits" step="0.5" value="<?= Security::e((string)$set['target_credits']) ?>" class="form-control font-tabular">
          </div>
          <div>
            <label class="form-label small"><?= $isAr ? 'الساعات المنجزة السابقة' : 'Initial Completed Credits' ?></label>
            <input type="number" name="initial_completed_credits" step="0.5" value="<?= Security::e((string)$set['initial_completed_credits']) ?>" class="form-control font-tabular">
          </div>
          <div>
            <label class="form-label small"><?= $isAr ? 'المعدل التراكمي السابق' : 'Initial GPA' ?></label>
            <input type="number" name="initial_gpa" step="0.01" value="<?= Security::e((string)($set['initial_gpa'] ?? '')) ?>" class="form-control font-tabular">
          </div>
          <select name="grading_scale" class="form-select">
            <option value="percentage" <?= $set['grading_scale'] === 'percentage' ? 'selected' : '' ?>><?= $isAr ? 'المئوي (0 - 100)' : 'Percentage (0-100)' ?></option>
            <option value="gpa4" <?= $set['grading_scale'] === 'gpa4' ? 'selected' : '' ?>><?= $isAr ? 'الرباعي (0 - 4.0)' : '4.0 Scale' ?></option>
          </select>
          <button type="submit" class="btn btn-masar-primary"><?= $isAr ? 'حفظ الإعدادات' : 'Save Settings' ?></button>
        </form>
      </div>
    </div>

    <div class="col-lg-7">
      <div class="masar-surface p-4">
        <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'إضافة / تحديث فصل دراسي' : 'Add / Update Academic Term' ?></h2>
        <form method="post" action="<?= $navUrl('progress') ?>" class="row g-2">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <input type="hidden" name="action" value="term">
          <div class="col-md-4"><input type="number" name="academic_year" value="<?= gmdate('Y') ?>" class="form-control font-tabular" placeholder="Year"></div>
          <div class="col-md-4">
            <select name="term_code" class="form-select">
              <option value="fall"><?= $isAr ? 'الفصل الأول' : 'Fall' ?></option>
              <option value="spring"><?= $isAr ? 'الفصل الثاني' : 'Spring' ?></option>
              <option value="summer"><?= $isAr ? 'الفصل الصيفي' : 'Summer' ?></option>
            </select>
          </div>
          <div class="col-md-4">
            <select name="tracking_state" class="form-select">
              <option value="open"><?= $isAr ? 'فصل حالي (مفتوح)' : 'Open' ?></option>
              <option value="closed"><?= $isAr ? 'فصل منتهي (مغلق)' : 'Closed' ?></option>
            </select>
          </div>
          <div class="col-md-4"><input type="number" step="0.5" name="registered_credits" placeholder="<?= $isAr ? 'ساعات مسجلة' : 'Reg cr' ?>" class="form-control font-tabular"></div>
          <div class="col-md-4"><input type="number" step="0.5" name="completed_credits" placeholder="<?= $isAr ? 'ساعات منجزة' : 'Comp cr' ?>" class="form-control font-tabular"></div>
          <div class="col-md-4"><input type="number" step="0.01" name="semester_gpa" placeholder="<?= $isAr ? 'معدل الفصل' : 'Term GPA' ?>" class="form-control font-tabular"></div>
          <div class="col-12"><button type="submit" class="btn btn-masar-secondary btn-sm"><?= $isAr ? 'حفظ الفصل' : 'Save Term' ?></button></div>
        </form>
      </div>
    </div>
  </div>
</div>
