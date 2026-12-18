import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, RotateCw } from 'lucide-react';
import type { Locale } from '../../types/masar';
import { t } from '../../i18n/translations';
import { MasarCompanion, type CompanionMood } from './MasarCompanion';

/**
 * Architectural geometric monogram for MASAR | مسار.
 */
export const MasarBrandMark: React.FC<{ size?: number; className?: string }> = ({ size = 32, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={`flex-shrink-0 ${className}`}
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
  <header className="masar-page-header d-flex flex-wrap align-items-end justify-content-between gap-3 min-w-0">
    <div className="min-w-0" style={{ maxWidth: '42rem' }}>
      {eyebrow && <div className="masar-eyebrow">{eyebrow}</div>}
      <h1 className="masar-title">{title}</h1>
      {subtitle && <p className="masar-subtitle">{subtitle}</p>}
    </div>
    {action && <div className="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">{action}</div>}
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
    sm: 'p-3',
    md: 'p-3 p-lg-4',
    lg: 'p-4 p-lg-5',
  };
  return <section className={`masar-surface min-w-0 w-100 ${padMap[padding]} ${className}`}>{children}</section>;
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
    <div role="tablist" aria-label={ariaLabel} className="masar-segmented">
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
            className={`masar-segmented-btn ${active ? 'is-active' : ''}`}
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
  const toneClass = {
    info: 'masar-banner-info',
    warning: 'masar-banner-warning',
    success: 'masar-banner-success',
    error: 'masar-banner-error',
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
      className={`masar-banner ${toneClass} d-flex flex-wrap align-items-center justify-content-between gap-3`}
    >
      <div className="d-flex align-items-start gap-2 min-w-0 flex-grow-1">
        <Icon size={16} className="flex-shrink-0 mt-1" aria-hidden="true" />
        <div style={{ lineHeight: 1.6 }}>{children}</div>
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  );
};

/**
 * Geometry-matched loading skeleton on crisp slate canvas.
 */
export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="d-flex flex-column gap-3" aria-busy="true" aria-label="Loading">
    <div className="masar-skeleton-bar" style={{ height: '3.5rem', borderRadius: '0.75rem' }} />
    <div className="row g-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="col-12 col-md-4">
          <div className="masar-surface p-4 d-flex flex-column gap-2" style={{ minHeight: '7rem' }}>
            <div className="masar-skeleton-bar" style={{ height: '0.875rem', width: '6rem' }} />
            <div className="masar-skeleton-bar" style={{ height: '1.5rem', width: '8rem' }} />
            <div className="masar-skeleton-bar" style={{ height: '0.75rem', width: '10rem', opacity: 0.65 }} />
          </div>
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
    <Surface className="text-center py-5 mx-auto" padding="lg">
      <div className="mx-auto" style={{ maxWidth: '32rem' }}>
        <div className="d-flex justify-content-center mb-3">
          <MasarCompanion mood="alert" size={64} animate={false} />
        </div>
        <p className="small fw-medium mb-3" style={{ color: '#0F172A' }}>
          {message}
        </p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="btn-masar-primary masar-touch-btn">
            <RotateCw size={14} />
            <span>{strings.retry}</span>
          </button>
        )}
      </div>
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
  <div className="py-5 px-3 text-center mx-auto" style={{ maxWidth: '28rem' }}>
    {companionMood ? (
      <div className="d-flex justify-content-center mb-3">
        <MasarCompanion mood={companionMood} size={68} />
      </div>
    ) : (
      icon && <div className="d-flex justify-content-center mb-3 text-secondary">{icon}</div>
    )}
    <h3 className="fs-6 fw-bold mb-1" style={{ color: '#0F172A' }}>
      {title}
    </h3>
    {description && (
      <p className="small text-secondary mt-1 mb-0" style={{ lineHeight: 1.6 }}>
        {description}
      </p>
    )}
    {action && <div className="mt-3 d-flex justify-content-center">{action}</div>}
  </div>
);
