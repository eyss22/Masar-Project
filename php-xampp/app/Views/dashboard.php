<?php
declare(strict_types=1);
use Masar\Core\I18n;
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
$progTitle = $profile ? ($isAr ? ($profile['program_name_ar'] ?? $profile['major_custom']) : ($profile['program_name_en'] ?? $profile['major_custom'])) : ($isAr ? 'لم يحدد بعد' : 'Not set');
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom d-flex flex-wrap justify-content-between align-items-end gap-3">
    <div>
      <div class="small fw-semibold text-success"><?= Security::e($progTitle ?: ($isAr ? 'مساحة الطالب' : 'Student Workspace')) ?></div>
      <h1 class="h4 fw-bold mb-1"><?= $isAr ? 'مرحبًا، ' . Security::e($user['full_name']) : 'Welcome back, ' . Security::e($user['full_name']) ?></h1>
      <p class="small text-muted mb-0"><?= $isAr ? 'ملخص هادئ لساعاتك المنجزة ونشاطك اليومي ومواعيدك القادمة.' : 'Calm overview of your credits, daily XP, and upcoming schedule.' ?></p>
    </div>
    <a href="<?= $navUrl('onboarding') ?>" class="btn btn-outline-secondary btn-sm"><?= $isAr ? 'إعداد السياق الأكاديمي' : 'Academic Context' ?></a>
  </div>

  <div class="row g-3">
    <div class="col-md-4">
      <div class="masar-surface p-4 h-100">
        <div class="small text-muted"><?= $isAr ? 'التقدم نحو التخرج' : 'Graduation Progress' ?></div>
        <div class="h3 fw-bold font-tabular text-primary my-1"><?= $progress ? Security::e((string)$progress['summary']['completionPercent']) . '%' : '—' ?></div>
        <div class="small text-muted font-tabular">
          <?= $progress ? Security::e($progress['summary']['completedCredits'] . ' / ' . $progress['summary']['targetCredits']) : ($isAr ? 'أكمل الإعداد الأكاديمي' : 'Complete onboarding') ?>
        </div>
      </div>
    </div>
    <div class="col-md-4">
      <div class="masar-surface p-4 h-100">
        <div class="small text-muted"><?= $isAr ? 'مساري اليومي (XP)' : 'Daily MASAR (XP)' ?></div>
        <div class="h3 fw-bold font-tabular text-success my-1"><?= (int)$daily['totalXp'] ?> XP</div>
        <div class="small text-muted font-tabular"><?= $isAr ? 'اليوم:' : 'Today:' ?> <?= (int)$daily['todayCount'] ?> / <?= (int)$daily['target'] ?></div>
      </div>
    </div>
    <div class="col-md-4">
      <div class="masar-surface p-4 h-100">
        <div class="small text-muted"><?= $isAr ? 'حالة الاشتراك' : 'Subscription' ?></div>
        <div class="h6 fw-bold my-2"><?= Security::e($subscription['accessState'] === 'active_trial' ? I18n::t('trialActive', $locale) : ($subscription['accessState'] === 'active_paid' ? I18n::t('paidActive', $locale) : I18n::t('expired', $locale))) ?></div>
        <div class="small text-muted font-tabular"><?= (int)$subscription['remainingDays'] ?> <?= $isAr ? 'يوم متبقي' : 'days left' ?></div>
      </div>
    </div>
  </div>

  <div class="masar-surface p-4">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="h6 fw-bold mb-0"><?= $isAr ? 'المواعيد والمهام القادمة' : 'Upcoming Schedule & Tasks' ?></h2>
      <a href="<?= $navUrl('calendar') ?>" class="small text-decoration-none fw-semibold"><?= $isAr ? 'عرض التقويم' : 'Open Calendar' ?></a>
    </div>
    <?php if (empty($events)): ?>
      <p class="small text-muted mb-0"><?= $isAr ? 'لا توجد مواعيد مضافة بعد.' : 'No calendar events yet.' ?></p>
    <?php else: ?>
      <ul class="list-group list-group-flush">
        <?php foreach ($events as $ev): ?>
          <li class="list-group-item px-0 d-flex justify-content-between align-items-center">
            <div>
              <div class="fw-semibold small"><?= Security::e($ev['title']) ?></div>
              <div class="text-muted small"><?= Security::e(I18n::translateEnum('eventType', $ev['event_type'], $locale)) ?> · <span class="font-tabular"><?= Security::e($ev['local_date']) ?></span></div>
            </div>
            <span class="small fw-semibold"><?= Security::e(I18n::translateEnum('priority', $ev['priority'], $locale)) ?></span>
          </li>
        <?php endforeach; ?>
      </ul>
    <?php endif; ?>
  </div>
</div>
