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
      <?php if ($mode === 'register'): ?>
        <h1 class="h5 fw-bold mb-3"><?= Security::e(I18n::t('register', $locale)) ?></h1>
        <form method="post" action="<?= $navUrl('register') ?>" class="vstack gap-3">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'الاسم الكامل' : 'Full Name' ?></label>
            <input type="text" name="full_name" required minlength="2" maxlength="160" class="form-control">
          </div>
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'البريد الإلكتروني' : 'Email' ?></label>
            <input type="email" name="email" required maxlength="190" class="form-control" placeholder="student@university.edu">
          </div>
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'كلمة المرور (8 أحرف فأكثر)' : 'Password (min 8 chars)' ?></label>
            <input type="password" name="password" required minlength="8" class="form-control">
          </div>
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'تأكيد كلمة المرور' : 'Confirm Password' ?></label>
            <input type="password" name="confirm_password" required minlength="8" class="form-control">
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
            <input type="email" name="email" required class="form-control" placeholder="student@university.edu">
          </div>
          <div>
            <label class="form-label small fw-semibold"><?= $isAr ? 'كلمة المرور' : 'Password' ?></label>
            <input type="password" name="password" required class="form-control">
          </div>
          <button type="submit" class="btn btn-masar-primary w-100"><?= Security::e(I18n::t('login', $locale)) ?></button>
          <a href="<?= $navUrl('auth&mode=register') ?>" class="btn btn-outline-secondary btn-sm w-100"><?= Security::e(I18n::t('register', $locale)) ?></a>
        </form>
      <?php endif; ?>
    </div>
  </div>
</div>
