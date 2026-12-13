import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, RotateCw } from 'lucide-react';
import type { Locale } from '../../types/masar';
import { t } from '../../i18n/translations';
import { MasarCompanion, type CompanionMood } from './MasarCompanion';

/**
 * Architectural geometric monogram for MASAR | مسار.
 * Minimal Oxford-navy crest with clean waypoint line (unified brand emblem).
 */
export const MasarBrandMark: React.FC<{ size?: number; className?: string }> = ({ size = 32, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <rect width="36" height="36" rx="9" fill="#1D4ED8" />
    <path
      d="M9 24.5L14.5 11.5L19.2 20L24 13L27 24.5"
      stroke="#FFFFFF"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M9 28H27" stroke="#14B8A6" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="24" cy="13" r="1.8" fill="#FBBF24" />
  </svg>
);

/**
 * Modern SaaS Page Header with bottom hairline divider.
 */
export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  eyebrow?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, eyebrow, action }) => (
  <header className="pb-5 border-b border-[#DCE6F2] flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0 max-w-2xl">
      {eyebrow && <div className="text-xs font-semibold text-[#0F766E] mb-1">{eyebrow}</div>}
      <h1 className="text-2xl font-bold tracking-tight text-[#152033]">{title}</h1>
      {subtitle && <p className="text-sm text-[#475569] mt-1 leading-relaxed">{subtitle}</p>}
    </div>
    {action && <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>}
  </header>
);

/**
 * Crisp single-elevation Modern SaaS container with 1px hairline border.
 */
export const Surface: React.FC<{
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}> = ({ children, className = '', padding = 'md' }) => {
  const padMap = {
    none: '',
    sm: 'p-4',
    md: 'p-5 lg:p-6',
    lg: 'p-6 lg:p-8',
  };
  return (
    <section
      className={`bg-white border border-[#DCE6F2] rounded-xl ${padMap[padding]} ${className}`}
    >
      {children}
    </section>
  );
};

/**
 * Clean Segmented Control for functional tabs & views.
 */
export const SegmentedControl: React.FC<{
  options: Array<{ id: string; label: string; icon?: React.ReactNode }>;
  value: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
}> = ({ options, value, onChange, ariaLabel }) => {
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.nativeEvent.isComposing || options.length === 0) return;
    const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = isRtl
        ? (idx - 1 + options.length) % options.length
        : (idx + 1) % options.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = isRtl
        ? (idx + 1) % options.length
        : (idx - 1 + options.length) % options.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = options.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      onChange(options[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex max-w-full overflow-x-auto sm:overflow-visible sm:flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0]"
    >
      {options.map((opt, idx) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            type="button"
            onClick={() => onChange(opt.id)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px] sm:min-h-[38px] ${
              active
                ? 'bg-white text-[#0F172A] border border-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/60'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
};

/**
 * Restrained inline notice / alert banner (icon + explicit label + 1px border).
 */
export const SubtleBanner: React.FC<{
  tone: 'info' | 'warning' | 'success' | 'error';
  children: React.ReactNode;
  action?: React.ReactNode;
}> = ({ tone, children, action }) => {
  const styles = {
    info: 'bg-[#F1F5F9] border-[#E2E8F0] text-[#0F172A]',
    warning: 'bg-amber-50/80 border-amber-300/80 text-amber-950',
    success: 'bg-teal-50/70 border-teal-300/80 text-[#0F766E]',
    error: 'bg-red-50/80 border-red-300/80 text-[#991B1B]',
  }[tone];

  const Icon = {
    info: Info,
    warning: AlertTriangle,
    success: CheckCircle2,
    error: AlertCircle,
  }[tone];

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-3 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3 ${styles}`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="leading-relaxed">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

/**
 * Geometry-matched loading skeleton on crisp slate canvas.
 */
export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="space-y-4" aria-busy="true" aria-label="Loading">
    <div className="h-14 rounded-xl bg-[#E2E8F0]/70 animate-pulse" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-28 rounded-xl bg-white border border-[#E2E8F0] p-5 space-y-3">
          <div className="h-3.5 w-24 bg-[#E2E8F0] rounded animate-pulse" />
          <div className="h-6 w-32 bg-[#E2E8F0] rounded animate-pulse" />
          <div className="h-3 w-40 bg-[#F1F5F9] rounded animate-pulse" />
        </div>
      ))}
    </div>
  </div>
);

/**
 * Unified Retryable Error State.
 */
export const ErrorState: React.FC<{
  locale: Locale;
  message: string;
  onRetry?: () => void;
}> = ({ locale, message, onRetry }) => {
  const strings = t(locale);
  return (
    <Surface className="text-center py-10 max-w-lg mx-auto">
      <div className="flex justify-center mb-3">
        <MasarCompanion mood="alert" size={64} animate={false} />
      </div>
      <p className="text-sm font-medium text-[#0F172A] mb-4">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px] sm:min-h-[40px]"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>{strings.retry}</span>
        </button>
      )}
    </Surface>
  );
};

/**
 * Unified Empty State featuring optional «رفيق مسار» expression.
 */
export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  companionMood?: CompanionMood;
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ icon, companionMood, title, description, action }) => (
  <div className="py-10 px-4 text-center max-w-md mx-auto">
    {companionMood ? (
      <div className="flex justify-center mb-3">
        <MasarCompanion mood={companionMood} size={68} />
      </div>
    ) : (
      icon && <div className="text-[#475569] flex justify-center mb-3">{icon}</div>
    )}
    <h3 className="text-sm font-bold text-[#0F172A]">{title}</h3>
    {description && <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">{description}</p>}
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);
