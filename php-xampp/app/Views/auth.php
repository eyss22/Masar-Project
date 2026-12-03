<?php
declare(strict_types=1);
use Masar\Core\I18n;
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="row justify-content-center py-4">
  <div class="col-md-7 col-lg-5">
    <div class="masar-surface p-4 p-lg-5">
      <?php if ($mode === 'mfa'): ?>
        <h1 class="h5 fw-bold mb-2"><?= $isAr ? 'التحقق الثنائي للمشرف (TOTP)' : 'Admin TOTP Verification' ?></h1>
        <p class="small text-muted mb-3"><?= $isAr ? 'أدخل رمز التحقق المكون من 6 أرقام.' : 'Enter the 6-digit verification code.' ?></p>
        <?php if (!empty($previewCode)): ?>
          <div class="alert alert-info small py-2">
            <?= $isAr ? 'رمز التطوير الاختباري الحالي:' : 'Local Dev TOTP Preview:' ?>
            <strong class="font-tabular ms-1"><?= Security::e($previewCode) ?></strong>
          </div>
        <?php endif; ?>
        <form method="post" action="<?= $navUrl('admin-mfa') ?>" class="vstack gap-3">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'الرمز السداسي' : '6-Digit Code' ?></label>
            <input type="text" name="code" required maxlength="6" class="form-control font-tabular text-center fs-5" placeholder="000000">
          </div>
          <button type="submit" class="btn btn-masar-primary w-100"><?= $isAr ? 'تأكيد الدخول' : 'Verify & Enter Console' ?></button>
        </form>
      <?php elseif ($mode === 'register'): ?>
        <h1 class="h5 fw-bold mb-3"><?= Security::e(I18n::t('register', $locale)) ?></h1>
        <form method="post" action="<?= $navUrl('register') ?>" class="vstack gap-3">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'الاسم الكامل' : 'Full Name' ?></label>
            <input type="text" name="full_name" required class="form-control">
          </div>
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'البريد الإلكتروني' : 'Email' ?></label>
            <input type="email" name="email" required class="form-control">
          </div>
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'كلمة المرور (15 حرفًا فأكثر)' : 'Password (min 15 chars)' ?></label>
            <input type="password" name="password" required minlength="15" class="form-control">
          </div>
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'تأكيد كلمة المرور' : 'Confirm Password' ?></label>
            <input type="password" name="confirm_password" required minlength="15" class="form-control">
          </div>
          <div class="form-check small">
            <input class="form-check-input" type="checkbox" name="accept_terms" value="1" id="acceptTerms" required>
            <label class="form-check-label" for="acceptTerms"><?= $isAr ? 'أوافق على الشروط والأحكام وسياسة الخصوصية' : 'I agree to Terms & Privacy Policy' ?></label>
          </div>
          <button type="submit" class="btn btn-masar-primary w-100"><?= Security::e(I18n::t('register', $locale)) ?></button>
          <a href="<?= $navUrl('auth') ?>" class="btn btn-link btn-sm text-decoration-none"><?= $isAr ? 'لديك حساب؟ تسجيل الدخول' : 'Already registered? Sign In' ?></a>
        </form>
      <?php else: ?>
        <h1 class="h5 fw-bold mb-3"><?= Security::e(I18n::t('login', $locale)) ?></h1>
        <form method="post" action="<?= $navUrl('login') ?>" class="vstack gap-3">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'البريد الإلكتروني' : 'Email' ?></label>
            <input type="email" name="email" required class="form-control" placeholder="student1@masar.test">
          </div>
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'كلمة المرور' : 'Password' ?></label>
            <input type="password" name="password" required class="form-control">
          </div>
          <button type="submit" class="btn btn-masar-primary w-100"><?= Security::e(I18n::t('login', $locale)) ?></button>
          <a href="<?= $navUrl('auth&mode=register') ?>" class="btn btn-outline-secondary btn-sm w-100"><?= Security::e(I18n::t('register', $locale)) ?></a>
        </form>
        <div class="mt-4 pt-3 border-top small text-muted">
          <div class="fw-semibold mb-1"><?= $isAr ? 'حسابات Demo التجريبية (كلمة المرور للطلبة: Masar@Student2026!):' : 'Demo Test Accounts (Student PW: Masar@Student2026!):' ?></div>
          <div class="font-tabular">student1@masar.test · student2@masar.test (Expired) · student3@masar.test (Nursing)</div>
          <div class="font-tabular mt-1">admin@masar.test / Masar@Admin#2026!Dev</div>
        </div>
      <?php endif; ?>
    </div>
  </div>
</div>
