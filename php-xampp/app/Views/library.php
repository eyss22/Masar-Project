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
      <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'المكتبة التعليمية والموضوعات' : 'Learning Library' ?></h1>
      <p class="small text-muted mb-0"><?= $isAr ? 'مقررات وموضوعات ومصادر منظمة.' : 'Structured courses, topics, and study resources.' ?></p>
    </div>
    <form method="get" action="<?= Security::e($baseUrl . '/index.php') ?>" class="d-flex gap-2">
      <input type="hidden" name="route" value="library">
      <input type="search" name="q" value="<?= Security::e($query) ?>" placeholder="<?= $isAr ? 'بحث...' : 'Search...' ?>" class="form-control form-control-sm">
      <button type="submit" class="btn btn-masar-primary btn-sm"><?= $isAr ? 'بحث' : 'Search' ?></button>
    </form>
  </div>

  <?php foreach ($library['courses'] as $c): ?>
    <div class="masar-surface p-4">
      <h2 class="h6 fw-bold mb-3"><?= Security::e(($c['code'] ? $c['code'] . ' — ' : '') . ($isAr ? $c['title_ar'] : $c['title_en'])) ?></h2>
      <ul class="list-group list-group-flush">
        <?php foreach ($library['topics'] as $tp): if ((int)$tp['course_id'] !== (int)$c['id']) continue; ?>
          <li class="list-group-item px-0">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span class="fw-semibold small"><?= Security::e($isAr ? $tp['title_ar'] : $tp['title_en']) ?></span>
              <form method="post" action="<?= $navUrl('library') ?>">
                <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
                <input type="hidden" name="topic_id" value="<?= (int)$tp['id'] ?>">
                <button type="submit" class="btn btn-sm <?= $tp['completed'] ? 'btn-success' : 'btn-outline-success' ?>">
                  <?= $tp['completed'] ? ($isAr ? 'مكتمل' : 'Completed') : ($isAr ? 'إكمال (+10 XP)' : 'Complete (+10 XP)') ?>
                </button>
              </form>
            </div>
            <?php foreach ($library['resources'] as $res): if ((int)$res['topic_id'] !== (int)$tp['id']) continue; ?>
              <div class="small text-muted mt-1">
                <?= Security::e(I18n::translateEnum('resourceType', $res['resource_type'], $locale)) ?>: <?= Security::e($isAr ? $res['title_ar'] : $res['title_en']) ?>
              </div>
            <?php endforeach; ?>
          </li>
        <?php endforeach; ?>
      </ul>
    </div>
  <?php endforeach; ?>
</div>
