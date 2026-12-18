import React, { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, RefreshCw, ShieldCheck, X } from 'lucide-react';
import type { Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateError } from '../i18n/translations';
import { evaluatePasswordStrength } from '../shared/academicMath';
import { SegmentedControl, SubtleBanner } from './ui/DesignSystem';
import { PasswordInputWithToggle, PasswordStrengthMeter } from './ui/PasswordFields';

export interface AdminUserSummary {
  id: number;
  full_name: string;
  email: string;
  role: string;
  status: 'active' | 'suspended';
  must_change_password?: number;
  password_changed_at?: string | null;
}

export const AdminPasswordModal: React.FC<{
  locale: Locale;
  user: AdminUserSummary;
  onClose: () => void;
  onSuccess: (message: string) => void;
}> = ({ locale, user, onClose, onSuccess }) => {
  const isAr = locale === 'ar';
  const [mode, setMode] = useState<'manual' | 'generate'>('manual');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forceChange, setForceChange] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setForceChange(mode === 'generate');
    setError(null);
  }, [mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'manual') {
      const check = evaluatePasswordStrength(newPassword);
      if (!check.meetsPolicy) {
        setError(
          isAr
            ? 'كلمة المرور يجب أن تتكون من 8 أحرف على الأقل وتجنب الكلمات الشائعة.'
            : 'Password must be at least 8 characters and avoid common passphrases.'
        );
        return;
      }
      if (newPassword !== confirmPassword) {
        setError(translateError(locale, 'password_mismatch'));
        return;
      }
    }

    setBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        mode: 'manual' | 'generate';
        forceChangeOnNextLogin: boolean;
        temporaryPassword: string | null;
      }>(`/api/admin/users/${user.id}/password`, {
        method: 'POST',
        body: {
          mode,
          newPassword: mode === 'manual' ? newPassword : '',
          confirmPassword: mode === 'manual' ? confirmPassword : '',
          forceChangeOnNextLogin: forceChange,
        },
      });

      if (res.temporaryPassword) {
        setGeneratedPassword(res.temporaryPassword);
        onSuccess(
          isAr
            ? `تم إنشاء كلمة مرور مؤقتة للحساب ${user.email} وإنهاء جميع جلساته النشطة.`
            : `Temporary password generated for ${user.email} and active sessions were revoked.`
        );
      } else {
        onSuccess(
          isAr
            ? `تم تحديث كلمة مرور الحساب ${user.email} وإنهاء جميع جلساته النشطة.`
            : `Password updated for ${user.email} and active sessions were revoked.`
        );
        onClose();
      }
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedPassword) return;
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored if blocked in non-HTTPS context
    }
  };

  return (
    <div
      className="masar-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-pw-modal-title"
    >
      <div
        className="masar-modal-card p-4 d-flex flex-column gap-3"
        style={{ maxWidth: 520, maxHeight: '90vh', overflowY: 'auto' }}
      >
        <div className="d-flex align-items-start justify-content-between gap-3 pb-3 border-bottom" style={{ borderColor: '#F1F5F9' }}>
          <div className="min-w-0">
            <h2 id="admin-pw-modal-title" className="h6 fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
              <KeyRound size={16} className="flex-shrink-0" style={{ color: '#1D4ED8' }} aria-hidden="true" />
              <span>{isAr ? 'إدارة كلمة مرور المستخدم' : 'Manage User Password'}</span>
            </h2>
            <p className="small mb-0 mt-1 text-truncate" style={{ color: '#475569' }}>
              {user.full_name} · <span className="font-tabular">{user.email}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="btn-masar-outline p-2 flex-shrink-0"
            style={{ minWidth: 44, minHeight: 44 }}
          >
            <X size={18} />
          </button>
        </div>

        {generatedPassword ? (
          <div className="d-flex flex-column gap-3">
            <SubtleBanner tone="success">
              {isAr
                ? 'تم إنشاء كلمة المرور المؤقتة القوية وإلغاء جميع جلسات الطالب النشطة. انسخها الآن لأنها لن تُعرض مجددًا.'
                : 'Strong temporary password created and all active sessions revoked. Copy it now—it will not be shown again.'}
            </SubtleBanner>

            <div className="p-3 rounded-3 border d-flex flex-column gap-2" style={{ backgroundColor: '#F8FAFC', borderColor: '#DCE6F2' }}>
              <div className="small fw-semibold" style={{ color: '#475569' }}>
                {isAr ? 'كلمة المرور المؤقتة (تُعرض لمرة واحدة)' : 'One-Time Temporary Password'}
              </div>
              <div className="d-flex align-items-center justify-content-between gap-2">
                <code dir="ltr" className="font-code small fw-bold text-break user-select-all" style={{ color: '#0F172A' }}>
                  {generatedPassword}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="btn-masar-outline masar-touch-btn flex-shrink-0"
                >
                  {copied ? <Check size={14} style={{ color: '#0F766E' }} /> : <Copy size={14} />}
                  <span>{copied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                </button>
              </div>
              {forceChange && (
                <div className="small fw-medium pt-1" style={{ color: '#0F766E' }}>
                  {isAr
                    ? 'سيُطلب من الطالب تعيين كلمة مرور جديدة فور تسجيل الدخول.'
                    : 'The student will be required to set a new password upon sign-in.'}
                </div>
              )}
            </div>

            <div className="d-flex justify-content-end">
              <button type="button" onClick={onClose} className="btn-masar-primary masar-touch-btn px-4">
                {isAr ? 'تم' : 'Done'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
            <SegmentedControl
              value={mode}
              onChange={(id) => setMode(id as 'manual' | 'generate')}
              options={[
                { id: 'manual', label: isAr ? 'تعديل يدوي' : 'Manual Password' },
                { id: 'generate', label: isAr ? 'توليد كلمة مؤقتة' : 'Generate Temp', icon: <RefreshCw size={14} /> },
              ]}
            />

            {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

            {mode === 'manual' ? (
              <div className="d-flex flex-column gap-3">
                <PasswordInputWithToggle
                  id="admin-set-pw"
                  label={isAr ? 'كلمة المرور الجديدة (8 أحرف فأكثر)' : 'New Password (min 8 chars)'}
                  value={newPassword}
                  onChange={setNewPassword}
                  locale={locale}
                  minLength={8}
                  autoComplete="new-password"
                />
                <PasswordStrengthMeter password={newPassword} locale={locale} />
                <PasswordInputWithToggle
                  id="admin-confirm-pw"
                  label={isAr ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'}
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  locale={locale}
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>
            ) : (
              <div className="p-3 rounded-3 border d-flex flex-column gap-2 small" style={{ backgroundColor: '#F8FAFC', borderColor: '#DCE6F2', color: '#334155' }}>
                <div className="fw-semibold d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
                  <ShieldCheck size={16} style={{ color: '#0F766E' }} aria-hidden="true" />
                  <span>{isAr ? 'إعادة تعيين آمنة لمرة واحدة' : 'Secure One-Time Reset'}</span>
                </div>
                <p className="mb-0" style={{ color: '#475569', lineHeight: 1.65 }}>
                  {isAr
                    ? 'سيقوم النظام بتوليد كلمة مرور عشوائية قوية مكونة من 16 خانة وعرضها لك لمرة واحدة لتسليمها للطالب، مع إنهاء أي جلسات مفتوحة حاليًا.'
                    : 'Generates a strong 16-character random passphrase shown once for delivery to the student, and immediately terminates all active sessions.'}
                </p>
              </div>
            )}

            <div className="form-check pt-1">
              <input
                id="admin-force-pw-change"
                type="checkbox"
                checked={forceChange}
                onChange={(e) => setForceChange(e.target.checked)}
                className="form-check-input"
              />
              <label htmlFor="admin-force-pw-change" className="form-check-label small fw-medium" style={{ color: '#0F172A' }}>
                {isAr
                  ? 'إلزام الطالب بتغيير كلمة المرور فور تسجيل الدخول القادم'
                  : 'Force student to change password on next login'}
              </label>
            </div>

            <div className="d-flex flex-wrap align-items-center justify-content-end gap-2 pt-2 border-top" style={{ borderColor: '#F1F5F9' }}>
              <button type="button" onClick={onClose} className="btn-masar-outline masar-touch-btn">
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="btn-masar-primary masar-touch-btn">
                {busy
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : mode === 'generate'
                  ? isAr
                    ? 'توليد وتطبيق الإعادة'
                    : 'Generate & Apply Reset'
                  : isAr
                  ? 'حفظ كلمة المرور الجديدة'
                  : 'Save New Password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
