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
      <label htmlFor={id} className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
        {label}
      </label>
      <div className="position-relative">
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
          className="masar-input pe-5"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? (isAr ? 'إخفاء كلمة المرور' : 'Hide password') : isAr ? 'إظهار كلمة المرور' : 'Show password'}
          className="position-absolute top-0 bottom-0 end-0 btn border-0 bg-transparent d-flex align-items-center justify-content-center px-3 text-secondary"
          style={{ minWidth: '44px' }}
        >
          {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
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
    0: '#E2E8F0',
    1: '#DC2626',
    2: '#B45309',
    3: '#0284C7',
    4: '#0F766E',
  };

  const textColors: Record<string, string> = {
    weak: '#B91C1C',
    fair: '#B45309',
    good: '#0369A1',
    strong: '#0F766E',
  };

  const activeSegments = password.length === 0 ? 0 : Math.max(1, res.score);

  const checks = [
    { ok: res.checks.minLength, label: isAr ? '8 أحرف فأكثر' : '8+ characters' },
    { ok: res.checks.hasUppercase && res.checks.hasLowercase, label: isAr ? 'أحرف كبيرة وصغيرة' : 'Upper & lowercase' },
    { ok: res.checks.hasDigit, label: isAr ? 'أرقام' : 'Numbers' },
    { ok: res.checks.hasSymbol, label: isAr ? 'رموز خاصة' : 'Special symbol' },
  ];

  return (
    <div className="d-flex flex-column gap-2 pt-1" aria-live="polite">
      <div className="d-flex align-items-center justify-content-between" style={{ fontSize: '0.75rem' }}>
        <span className="text-secondary fw-medium">
          {isAr ? 'مؤشر قوة كلمة المرور' : 'Password strength'}
        </span>
        <span className="fw-bold" style={{ color: password ? textColors[res.label] : '#475569' }}>
          {password ? labelText : isAr ? 'أدخل كلمة المرور' : 'Enter password'}
        </span>
      </div>
      <div
        className="row g-1"
        role="progressbar"
        aria-valuenow={res.score}
        aria-valuemin={0}
        aria-valuemax={4}
      >
        {[1, 2, 3, 4].map((seg) => (
          <div key={seg} className="col-3">
            <div
              className="rounded-pill"
              style={{
                height: '6px',
                backgroundColor: seg <= activeSegments ? barColors[activeSegments] : '#E2E8F0',
              }}
            />
          </div>
        ))}
      </div>
      <div className="d-flex flex-wrap gap-3" style={{ fontSize: '0.75rem' }}>
        {checks.map((c) => (
          <span
            key={c.label}
            className={`d-inline-flex align-items-center gap-1 ${c.ok ? 'fw-semibold' : 'text-secondary'}`}
            style={c.ok ? { color: '#0F766E' } : undefined}
          >
            <Check size={12} style={{ opacity: c.ok ? 1 : 0.3 }} aria-hidden="true" />
            <span>{c.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
};
