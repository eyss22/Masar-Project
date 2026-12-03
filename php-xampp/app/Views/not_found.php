<?php
declare(strict_types=1);
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="masar-surface p-5 text-center mx-auto" style="max-width: 520px;">
  <h1 class="h3 fw-bold font-tabular mb-2">404</h1>
  <p class="small text-muted mb-4"><?= $isAr ? 'الصفحة المطلوبة غير موجودة.' : 'The requested page could not be found.' ?></p>
  <a href="<?= $navUrl('dashboard') ?>" class="btn btn-masar-primary btn-sm"><?= $isAr ? 'العودة للرئيسية' : 'Return Home' ?></a>
</div>
