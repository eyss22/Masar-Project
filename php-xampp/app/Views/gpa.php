<?php
declare(strict_types=1);
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom">
    <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'حاسبة المعدل الأكاديمي' : 'Weighted GPA Calculator' ?></h1>
    <p class="small text-muted mb-0"><?= $isAr ? 'الحقول الفارغة تُعامل كدرجة غير معروفة وتُعلم النتيجة كتقديرية دون تحويلها لصفر.' : 'Blank grades remain unknown (estimated), never coerced to zero.' ?></p>
  </div>

  <div class="row g-4">
    <div class="col-lg-8">
      <div class="masar-surface p-4">
        <form id="php-gpa-form" method="post" action="<?= $navUrl('gpa') ?>" class="vstack gap-3">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <div class="row g-2">
            <div class="col-md-4">
              <label class="form-label small"><?= $isAr ? 'نظام العلامات' : 'Scale' ?></label>
              <select name="grading_scale" class="form-select">
                <option value="percentage"><?= $isAr ? 'مئوي (0-100)' : 'Percentage (0-100)' ?></option>
                <option value="gpa4"><?= $isAr ? 'رباعي (0-4.0)' : '4.0 Scale' ?></option>
              </select>
            </div>
            <div class="col-md-4">
              <label class="form-label small"><?= $isAr ? 'المعدل السابق' : 'Previous GPA' ?></label>
              <input type="number" step="0.01" name="previous_gpa" class="form-control font-tabular">
            </div>
            <div class="col-md-4">
              <label class="form-label small"><?= $isAr ? 'الساعات السابقة' : 'Previous Credits' ?></label>
              <input type="number" step="0.5" name="previous_credits" class="form-control font-tabular">
            </div>
          </div>

          <hr>
          <?php for ($i = 1; $i <= 4; $i++): ?>
            <div class="row g-2">
              <div class="col-6"><input type="text" name="course_name[]" value="<?= ($isAr ? 'مقرر ' : 'Course ') . $i ?>" class="form-control form-control-sm"></div>
              <div class="col-3"><input type="number" step="0.5" name="credits[]" value="3" class="form-control form-control-sm font-tabular"></div>
              <div class="col-3"><input type="number" step="0.01" name="grade[]" placeholder="<?= $isAr ? 'الدرجة (اختياري)' : 'Grade (opt)' ?>" class="form-control form-control-sm font-tabular"></div>
            </div>
          <?php endfor; ?>

          <div class="d-flex flex-wrap gap-2 pt-2">
            <button type="button" id="php-live-gpa-btn" data-endpoint="<?= $navUrl('api/gpa') ?>" class="btn btn-outline-primary btn-sm">
              <?= $isAr ? 'حساب فوري (Fetch)' : 'Live Calculate (Fetch)' ?>
            </button>
            <button type="submit" class="btn btn-masar-primary btn-sm"><?= $isAr ? 'حساب وحفظ في السجل' : 'Calculate & Save' ?></button>
          </div>
        </form>
      </div>
    </div>

    <div class="col-lg-4">
      <div class="masar-surface p-4">
        <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'النتيجة الفورية' : 'Live Result' ?></h2>
        <div class="mb-3">
          <div class="small text-muted"><?= $isAr ? 'المعدل الفصلي' : 'Semester GPA' ?></div>
          <div id="php-gpa-sem-out" class="h3 fw-bold font-tabular text-primary"><?= $latestResult ? Security::e((string)$latestResult['semesterGpa']) : '—' ?></div>
        </div>
        <div class="mb-3">
          <div class="small text-muted"><?= $isAr ? 'المعدل التراكمي المتوقع' : 'Cumulative GPA' ?></div>
          <div id="php-gpa-cum-out" class="h3 fw-bold font-tabular text-success"><?= $latestResult ? Security::e((string)$latestResult['cumulativeGpa']) : '—' ?></div>
        </div>
        <div id="php-gpa-est-out" class="alert alert-warning small py-2 mb-0 <?= (!empty($latestResult['isEstimated'])) ? '' : 'd-none' ?>">
          <?= $isAr ? 'نتيجة تقديرية (توجد مواد بدرجة غير مدخلة).' : 'Estimated result (some grades blank).' ?>
        </div>
      </div>
    </div>
  </div>
</div>
