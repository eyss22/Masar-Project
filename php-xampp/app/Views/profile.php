<?php
declare(strict_types=1);
use Masar\Core\I18n;
use Masar\Core\Security;
$isAr = $locale === 'ar';
$navUrl = static fn(string $r): string => Security::e($baseUrl . '/index.php?route=' . urlencode($r));
?>
<div class="vstack gap-4">
  <div class="pb-3 border-bottom d-flex flex-wrap justify-content-between align-items-end gap-2">
    <h1 class="h4 fw-bold mb-0"><?= $isAr ? 'الملف الشخصي والخصوصية' : 'Profile & Privacy' ?></h1>
    <a href="<?= $navUrl('export') ?>" class="btn btn-masar-secondary btn-sm"><?= $isAr ? 'تصدير بياناتي (JSON)' : 'Export JSON' ?></a>
  </div>

  <div class="row g-4">
    <div class="col-lg-6">
      <div class="masar-surface p-4">
        <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'البيانات الشخصية' : 'Personal Info' ?></h2>
        <form method="post" action="<?= $navUrl('profile') ?>" class="vstack gap-3">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <input type="hidden" name="action" value="profile">
          <div>
            <label class="form-label small"><?= $isAr ? 'الاسم الكامل' : 'Full Name' ?></label>
            <input type="text" name="full_name" value="<?= Security::e($user['full_name']) ?>" required class="form-control">
          </div>
          <div>
            <label class="form-label small"><?= $isAr ? 'اللغة' : 'Language' ?></label>
            <select name="locale" class="form-select">
              <option value="ar" <?= $user['locale'] === 'ar' ? 'selected' : '' ?>>العربية (RTL)</option>
              <option value="en" <?= $user['locale'] === 'en' ? 'selected' : '' ?>>English (LTR)</option>
            </select>
          </div>
          <div>
            <label class="form-label small"><?= $isAr ? 'المنطقة الزمنية' : 'Timezone' ?></label>
            <input type="text" name="timezone" value="<?= Security::e($user['timezone']) ?>" class="form-control font-tabular">
          </div>
          <button type="submit" class="btn btn-masar-primary btn-sm"><?= $isAr ? 'حفظ' : 'Save' ?></button>
        </form>
      </div>
    </div>

    <div class="col-lg-6">
      <div class="masar-surface p-4">
        <h2 class="h6 fw-bold mb-3"><?= $isAr ? 'طلب دعم / محتوى مفقود' : 'Support or Content Request' ?></h2>
        <form method="post" action="<?= $navUrl('profile') ?>" class="vstack gap-2">
          <input type="hidden" name="_csrf" value="<?= Security::e($csrf) ?>">
          <input type="hidden" name="action" value="request">
          <select name="request_type" class="form-select form-select-sm">
            <option value="support"><?= $isAr ? 'دعم فني' : 'Support' ?></option>
            <option value="missing_content"><?= $isAr ? 'طلب جامعة أو تخصص مفقود' : 'Missing Catalog Content' ?></option>
            <option value="account_deletion"><?= $isAr ? 'طلب حذف الحساب' : 'Account Deletion' ?></option>
          </select>
          <input type="text" name="subject" required placeholder="<?= $isAr ? 'العنوان' : 'Subject' ?>" class="form-control form-control-sm">
          <textarea name="description" rows="2" required placeholder="<?= $isAr ? 'التفاصيل' : 'Details' ?>" class="form-control form-control-sm"></textarea>
          <button type="submit" class="btn btn-outline-primary btn-sm"><?= $isAr ? 'إرسال الطلب' : 'Submit' ?></button>
        </form>
        <?php if (!empty($requests)): ?>
          <ul class="list-group list-group-flush mt-3">
            <?php foreach ($requests as $r): ?>
              <li class="list-group-item px-0 small d-flex justify-content-between">
                <span><?= Security::e($r['subject']) ?></span>
                <strong><?= Security::e(I18n::translateEnum('status', $r['status'], $locale)) ?></strong>
              </li>
            <?php endforeach; ?>
          </ul>
        <?php endif; ?>
      </div>
    </div>
  </div>
</div>
