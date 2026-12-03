<?php
declare(strict_types=1);
use Masar\Core\I18n;
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom">
    <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'اكتشف مسارك المهني والمهاري' : 'Explore Your Career & Skill Path' ?></h1>
    <p class="small text-muted mb-0"><?= $isAr ? 'المسارات المهارية والدورات والشهادات الرسمية من جهاتها.' : 'Structured skill tracks and official external opportunities.' ?></p>
  </div>

  <div class="row g-3">
    <?php foreach ($explore['paths'] as $p): ?>
      <div class="col-md-6">
        <div class="masar-surface p-4 h-100 d-flex flex-column justify-content-between gap-3">
          <div>
            <h2 class="h6 fw-bold"><?= Security::e($isAr ? $p['title_ar'] : $p['title_en']) ?></h2>
            <p class="small text-muted mb-2"><?= Security::e($isAr ? $p['description_ar'] : $p['description_en']) ?></p>
            <?php foreach ($explore['lessons'] as $ls): if ((int)$ls['path_id'] !== (int)$p['id']) continue; ?>
              <div class="border-top pt-2 mt-2 d-flex justify-content-between align-items-center gap-2">
                <span class="small"><?= Security::e($isAr ? $ls['title_ar'] : $ls['title_en']) ?></span>
                <?php if ($p['enrolled']): ?>
                  <form method="post" action="<?= $navUrl('explore') ?>">
                    <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
                    <input type="hidden" name="action" value="complete_lesson">
                    <input type="hidden" name="lesson_id" value="<?= (int)$ls['id'] ?>">
                    <button type="submit" class="btn btn-sm <?= $ls['completed'] ? 'btn-success' : 'btn-outline-success' ?>">
                      <?= $ls['completed'] ? ($isAr ? 'مكتمل' : 'Done') : '+15 XP' ?>
                    </button>
                  </form>
                <?php endif; ?>
              </div>
            <?php endforeach; ?>
          </div>
          <?php if (!$p['enrolled']): ?>
            <form method="post" action="<?= $navUrl('explore') ?>">
              <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
              <input type="hidden" name="action" value="enroll">
              <input type="hidden" name="path_id" value="<?= (int)$p['id'] ?>">
              <button type="submit" class="btn btn-masar-primary btn-sm"><?= $isAr ? 'الالتحاق بالمسار' : 'Enroll in Path' ?></button>
            </form>
          <?php endif; ?>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

  <div class="masar-surface p-4">
    <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'الدورات التدريبية والشهادات المهنية (روابط رسمية)' : 'Training Courses & Professional Certificates' ?></h2>
    <div class="row g-3">
      <?php foreach ($explore['opportunities'] as $o): ?>
        <div class="col-md-6">
          <div class="border rounded-3 p-3 h-100">
            <div class="small text-muted"><?= Security::e($o['provider_name']) ?> · <?= Security::e(I18n::translateEnum('level', $o['level'], $locale)) ?></div>
            <div class="fw-bold small my-1"><?= Security::e($isAr ? $o['title_ar'] : $o['title_en']) ?></div>
            <a href="<?= Security::e($o['external_url']) ?>" target="_blank" rel="noopener noreferrer" class="small fw-semibold text-decoration-none">
              <?= $isAr ? 'الرابط الرسمي للجهة' : 'Official Provider Link' ?> &#8599;
            </a>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</div>
