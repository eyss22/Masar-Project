import React, { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, RefreshCw, ShieldCheck, X } from 'lucide-react';
import type { Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateError } from '../i18n/translations';
import { evaluatePasswordStrength } from '../shared/academicMath';
import { SubtleBanner } from './ui/DesignSystem';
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
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-pw-modal-title"
    >
      <div className="bg-white border border-[#DCE6F2] rounded-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto space-y-5">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
          <div className="min-w-0">
            <h2 id="admin-pw-modal-title" className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
              <span>{isAr ? 'إدارة كلمة مرور المستخدم' : 'Manage User Password'}</span>
            </h2>
            <p className="text-xs text-[#475569] mt-1 truncate">
              {user.full_name} · <span className="font-tabular">{user.email}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {generatedPassword ? (
          <div className="space-y-4">
            <SubtleBanner tone="success">
              {isAr
                ? 'تم إنشاء كلمة المرور المؤقتة القوية وإلغاء جميع جلسات الطالب النشطة. انسخها الآن لأنها لن تُعرض مجددًا.'
                : 'Strong temporary password created and all active sessions revoked. Copy it now—it will not be shown again.'}
            </SubtleBanner>

            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] space-y-2">
              <div className="text-xs font-semibold text-[#475569]">
                {isAr ? 'كلمة المرور المؤقتة (تُعرض لمرة واحدة)' : 'One-Time Temporary Password'}
              </div>
              <div className="flex items-center justify-between gap-2">
                <code
                  dir="ltr"
                  className="font-code text-sm font-bold text-[#0F172A] break-all select-all"
                >
                  {generatedPassword}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] min-h-[44px] sm:min-h-[36px] shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#0F766E]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                </button>
              </div>
              {forceChange && (
                <div className="text-xs text-[#0F766E] font-medium pt-1">
                  {isAr
                    ? 'سيُطلب من الطالب تعيين كلمة مرور جديدة فور تسجيل الدخول.'
                    : 'The student will be required to set a new password upon sign-in.'}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px]"
              >
                {isAr ? 'تم' : 'Done'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setMode('manual')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold min-h-[44px] sm:min-h-[38px] ${
                  mode === 'manual' ? 'bg-white text-[#0F172A] border border-[#E2E8F0]' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {isAr ? 'تعديل يدوي' : 'Manual Password'}
              </button>
              <button
                type="button"
                onClick={() => setMode('generate')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 ${
                  mode === 'generate' ? 'bg-white text-[#0F172A] border border-[#E2E8F0]' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isAr ? 'توليد كلمة مؤقتة' : 'Generate Temp'}</span>
              </button>
            </div>

            {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

            {mode === 'manual' ? (
              <div className="space-y-3.5">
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
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] space-y-1.5 text-xs text-[#334155]">
                <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                  <span>{isAr ? 'إعادة تعيين آمنة لمرة واحدة' : 'Secure One-Time Reset'}</span>
                </div>
                <p className="leading-relaxed text-[#475569]">
                  {isAr
                    ? 'سيقوم النظام بتوليد كلمة مرور عشوائية قوية مكونة من 16 خانة وعرضها لك لمرة واحدة لتسليمها للطالب، مع إنهاء أي جلسات مفتوحة حاليًا.'
                    : 'Generates a strong 16-character random passphrase shown once for delivery to the student, and immediately terminates all active sessions.'}
                </p>
              </div>
            )}

            <label className="flex items-start gap-2.5 text-xs text-[#0F172A] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={forceChange}
                onChange={(e) => setForceChange(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#1D4ED8]"
              />
              <span className="leading-relaxed font-medium">
                {isAr
                  ? 'إلزام الطالب بتغيير كلمة المرور فور تسجيل الدخول القادم'
                  : 'Force student to change password on next login'}
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px]"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed min-h-[44px]"
              >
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
