import React, { useState } from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';
import type { Locale } from '../../types/masar';
import { evaluatePasswordStrength } from '../../shared/academicMath';

export const PasswordInputWithToggle: React.FC<{
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
  disabled?: boolean;
}> = ({
  id,
  label,
  value,
  onChange,
  locale,
  placeholder,
  required = true,
  minLength,
  autoComplete,
  disabled = false,
}) => {
  const isAr = locale === 'ar';
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-[#0F172A] mb-1.5">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          minLength={minLength}
          autoComplete={autoComplete}
          disabled={disabled}
          className="w-full ps-3 pe-11 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#0F172A] min-h-[44px] focus:outline-none focus:border-[#1D4ED8]"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? (isAr ? 'إخفاء كلمة المرور' : 'Hide password') : isAr ? 'إظهار كلمة المرور' : 'Show password'}
          className="absolute inset-y-0 end-0 px-3 flex items-center justify-center text-[#475569] hover:text-[#0F172A] min-w-[44px]"
        >
          {visible ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
};

export const PasswordStrengthMeter: React.FC<{
  password: string;
  locale: Locale;
}> = ({ password, locale }) => {
  const isAr = locale === 'ar';
  const res = evaluatePasswordStrength(password);

  const labelText = isAr
    ? { weak: 'ضعيفة', fair: 'مقبولة', good: 'جيدة', strong: 'قوية' }[res.label]
    : { weak: 'Weak', fair: 'Fair', good: 'Good', strong: 'Strong' }[res.label];

  const barColors: Record<number, string> = {
    0: 'bg-[#E2E8F0]',
    1: 'bg-[#DC2626]',
    2: 'bg-[#D97706]',
    3: 'bg-[#0284C7]',
    4: 'bg-[#0F766E]',
  };

  const textColors: Record<string, string> = {
    weak: 'text-[#B91C1C]',
    fair: 'text-[#B45309]',
    good: 'text-[#0369A1]',
    strong: 'text-[#0F766E]',
  };

  const activeSegments = password.length === 0 ? 0 : Math.max(1, res.score);

  const checks = [
    { ok: res.checks.minLength, label: isAr ? '8 أحرف فأكثر' : '8+ characters' },
    { ok: res.checks.hasUppercase && res.checks.hasLowercase, label: isAr ? 'أحرف كبيرة وصغيرة' : 'Upper & lowercase' },
    { ok: res.checks.hasDigit, label: isAr ? 'أرقام' : 'Numbers' },
    { ok: res.checks.hasSymbol, label: isAr ? 'رموز خاصة' : 'Special symbol' },
  ];

  return (
    <div className="space-y-2 pt-1" aria-live="polite">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#475569] font-medium">
          {isAr ? 'مؤشر قوة كلمة المرور' : 'Password strength'}
        </span>
        <span className={`font-bold ${password ? textColors[res.label] : 'text-[#475569]'}`}>
          {password ? labelText : isAr ? 'أدخل كلمة المرور' : 'Enter password'}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="progressbar" aria-valuenow={res.score} aria-valuemin={0} aria-valuemax={4}>
        {[1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className={`h-1.5 rounded-full transition-colors ${
              seg <= activeSegments ? barColors[activeSegments] : 'bg-[#E2E8F0]'
            }`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
        {checks.map((c) => (
          <span
            key={c.label}
            className={`inline-flex items-center gap-1 ${c.ok ? 'text-[#0F766E] font-semibold' : 'text-[#475569]'}`}
          >
            <Check className={`w-3 h-3 ${c.ok ? 'opacity-100' : 'opacity-30'}`} aria-hidden="true" />
            <span>{c.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
};
