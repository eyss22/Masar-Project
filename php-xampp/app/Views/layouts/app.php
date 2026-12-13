<?php
declare(strict_types=1);

use Masar\Core\I18n;
use Masar\Core\Security;

$isAr = $locale === 'ar';
$dir = $isAr ? 'rtl' : 'ltr';
$bsCss = $isAr
    ? 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.rtl.min.css'
    : 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css';
$nextLang = $isAr ? 'en' : 'ar';
$switchLabel = $isAr ? 'English' : 'العربية';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<!doctype html>
<html lang="<?= Security::e($locale) ?>" dir="<?= $dir ?>">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="csrf-token" content="<?= Security::e($csrf) ?>">
  <title><?= Security::e(($pageTitle ?? 'MASAR') . ' — ' . I18n::t('brandFull', $locale)) ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Manrope:wght@400;500;600;700&family=Readex+Pro:wght@500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="<?= $bsCss ?>">
  <link rel="stylesheet" href="<?= Security::e($baseUrl) ?>/assets/css/masar-ds.css">
</head>
<body class="d-flex flex-column min-vh-100">
  <header class="masar-topbar sticky-top">
    <div class="container-xl h-100 d-flex align-items-center justify-content-between gap-3">
      <div class="d-flex align-items-center gap-3">
        <?php if (!empty($user)): ?>
          <button
            class="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2"
            type="button"
            data-bs-toggle="offcanvas"
            data-bs-target="#masarDrawer"
            aria-controls="masarDrawer"
            aria-label="<?= Security::e(I18n::t('openMenu', $locale)) ?>"
          >
            <span>&#9776;</span>
            <span class="d-none d-sm-inline"><?= $isAr ? 'القائمة' : 'Menu' ?></span>
          </button>
        <?php endif; ?>
        <a href="<?= $navUrl(!empty($user) ? ($user['role'] === 'super_admin' ? 'admin' : 'dashboard') : 'landing') ?>" class="text-decoration-none d-flex align-items-center gap-2">
          <svg width="28" height="28" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <rect width="36" height="36" rx="7" fill="#1E3A5F"/>
            <path d="M9 25L14.5 11.5L19.2 20.5L24 13L27 25" stroke="#FAF9F6" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M9 28H27" stroke="#D9B97E" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
          <span class="fw-bold text-dark"><?= Security::e(I18n::t('brandFull', $locale)) ?></span>
        </a>
      </div>

      <div class="d-flex align-items-center gap-2">
        <?php if (!empty($user) && $user['role'] === 'student'): ?>
          <a href="<?= $navUrl('notifications') ?>" class="btn btn-light btn-sm border position-relative">
            <?= $isAr ? 'الإشعارات' : 'Alerts' ?>
            <?php if ($unreadCount > 0): ?>
              <span class="badge bg-primary font-tabular ms-1"><?= (int)$unreadCount ?></span>
            <?php endif; ?>
          </a>
        <?php endif; ?>
        <form method="post" action="<?= $navUrl('lang') ?>" class="d-inline">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <input type="hidden" name="to" value="<?= Security::e($nextLang) ?>">
          <input type="hidden" name="back" value="<?= Security::e($route) ?>">
          <button type="submit" class="btn btn-outline-secondary btn-sm">
            <?= Security::e($switchLabel) ?>
          </button>
        </form>
        <?php if (empty($user)): ?>
          <a href="<?= $navUrl('auth') ?>" class="btn btn-masar-primary btn-sm px-3"><?= Security::e(I18n::t('login', $locale)) ?></a>
        <?php endif; ?>
      </div>
    </div>
  </header>

  <?php if (!empty($user)): ?>
    <!-- Unified Single Hamburger Sidebar Drawer (No Bottom Mobile Nav Bar) -->
    <div class="offcanvas <?= $isAr ? 'offcanvas-end' : 'offcanvas-start' ?>" tabindex="-1" id="masarDrawer" aria-labelledby="masarDrawerLabel">
      <div class="offcanvas-header border-bottom">
        <div>
          <h5 class="offcanvas-title fw-bold mb-0" id="masarDrawerLabel"><?= Security::e($user['full_name']) ?></h5>
          <small class="text-muted font-tabular"><?= Security::e($user['email']) ?></small>
        </div>
        <button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
      </div>
      <div class="offcanvas-body d-flex flex-column justify-content-between gap-4">
        <div class="d-flex flex-column gap-1">
          <?php if ($user['role'] === 'super_admin'): ?>
            <a class="masar-nav-link <?= $route === 'admin' ? 'active' : '' ?>" href="<?= $navUrl('admin') ?>"><?= Security::e(I18n::t('navAdmin', $locale)) ?></a>
            <a class="masar-nav-link <?= $route === 'profile' ? 'active' : '' ?>" href="<?= $navUrl('profile') ?>"><?= Security::e(I18n::t('navProfile', $locale)) ?></a>
          <?php else: ?>
            <?php
            $links = [
              ['dashboard', I18n::t('navDashboard', $locale)],
              ['daily', I18n::t('navDaily', $locale)],
              ['plan', I18n::t('navPlan', $locale)],
              ['progress', I18n::t('navProgress', $locale)],
              ['gpa', I18n::t('navGpa', $locale)],
              ['calendar', I18n::t('navCalendar', $locale)],
              ['library', I18n::t('navLibrary', $locale)],
              ['explore', I18n::t('navExplore', $locale)],
              ['intelligence', I18n::t('navIntelligence', $locale)],
              ['guidance', I18n::t('navGuidance', $locale)],
              ['notifications', I18n::t('navNotifications', $locale)],
              ['profile', I18n::t('navProfile', $locale)],
              ['subscription', I18n::t('navSubscription', $locale)],
            ];
            foreach ($links as [$rKey, $rLabel]): ?>
              <a class="masar-nav-link <?= $route === $rKey ? 'active' : '' ?>" href="<?= $navUrl($rKey) ?>">
                <span><?= Security::e($rLabel) ?></span>
              </a>
            <?php endforeach; ?>
          <?php endif; ?>
        </div>

        <form method="post" action="<?= $navUrl('logout') ?>" class="pt-3 border-top">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <button type="submit" class="btn btn-outline-danger w-100 btn-sm"><?= Security::e(I18n::t('logout', $locale)) ?></button>
        </form>
      </div>
    </div>
  <?php endif; ?>

  <main class="container-xl py-4 flex-grow-1">
    <div id="masar-offline-banner" class="alert alert-warning d-none mb-3" role="status">
      <?= $isAr ? 'لا يوجد اتصال بالإنترنت حاليًا.' : 'You are currently offline.' ?>
    </div>

    <?php if (!empty($subscription) && !$subscription['hasToolAccess']): ?>
      <div class="alert alert-warning d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4" role="status">
        <span><?= $isAr ? 'انتهت مدة تجربتك المجانية أو اشتراكك. بياناتك محفوظة ويمكنك التجديد أو التصدير.' : 'Your trial/subscription expired. Data remains safe; renew or export anytime.' ?></span>
        <a href="<?= $navUrl('subscription') ?>" class="btn btn-sm btn-warning fw-semibold"><?= $isAr ? 'الانتقال للاشتراك' : 'Subscription' ?></a>
      </div>
    <?php endif; ?>

    <?php if (!empty($flashSuccess)): ?>
      <div class="alert alert-success mb-4" role="status"><?= Security::e($flashSuccess) ?></div>
    <?php endif; ?>
    <?php if (!empty($flashError)): ?>
      <div class="alert alert-danger mb-4" role="alert"><?= Security::e($flashError) ?></div>
    <?php endif; ?>

    <?= $content ?>
  </main>

  <footer class="border-top bg-white py-3 mt-5">
    <div class="container-xl d-flex flex-wrap justify-content-between align-items-center gap-2 small text-muted">
      <span><?= Security::e(I18n::t('brandFull', $locale)) ?> — <?= Security::e(I18n::t('tagline', $locale)) ?></span>
      <span>PHP 8.2+ OOP MVC · PDO MySQL · Bootstrap 5 <?= $isAr ? 'RTL' : 'LTR' ?></span>
    </div>
  </footer>

  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
  <script src="<?= Security::e($baseUrl) ?>/assets/js/masar-app.js"></script>
</body>
</html>
