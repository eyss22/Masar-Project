import React from 'react';
import type { Locale } from '../../types/masar';

export type CompanionMood =
  | 'welcome'
  | 'motivating'
  | 'celebrating'
  | 'alert'
  | 'studying'
  | 'resting';

interface MasarCompanionProps {
  mood?: CompanionMood;
  size?: number;
  className?: string;
  label?: string;
  animate?: boolean;
}

/**
 * «رفيق مسار» (Rafiq MASAR) — Original geometric Wayfinder Bird-Scholar mascot.
 * Crafted specifically for MASAR with crisp flat-vector SaaS geometry in Oxford Navy (#1E3A5F),
 * Scholarly Teal (#0F766E), and Wayfinder Gold (#F59E0B).
 */
export const MasarCompanion: React.FC<MasarCompanionProps> = ({
  mood = 'welcome',
  size = 72,
  className = '',
  label,
  animate = true,
}) => {
  const isCelebrating = mood === 'celebrating';
  const isAlert = mood === 'alert';
  const isStudying = mood === 'studying';
  const isResting = mood === 'resting';
  const isMotivating = mood === 'motivating';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`shrink-0 select-none ${animate && (mood === 'welcome' || mood === 'celebrating') ? 'masar-companion-float' : ''} ${className}`}
    >
      {/* Ground / shadow disc */}
      <ellipse cx="60" cy="109" rx="28" ry="4.5" fill="#CBD5E1" opacity="0.55" />

      {/* Celebrating Star Sparks */}
      {isCelebrating && (
        <g>
          <path d="M22 28L24.5 22L27 28L33 30.5L27 33L24.5 39L22 33L16 30.5L22 28Z" fill="#F59E0B" />
          <path d="M96 22L97.8 17.5L99.6 22L104 23.8L99.6 25.6L97.8 30L96 25.6L91.5 23.8L96 22Z" fill="#0F766E" />
          <circle cx="32" cy="16" r="2.8" fill="#1D4ED8" opacity="0.7" />
          <circle cx="92" cy="40" r="2.4" fill="#F59E0B" />
        </g>
      )}

      {/* Alert Signal Badge */}
      {isAlert && (
        <g>
          <circle cx="96" cy="24" r="11" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
          <path d="M96 18.5V24.5" stroke="#B45309" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="96" cy="28.5" r="1.4" fill="#B45309" />
        </g>
      )}

      {/* Scholarly Crest / Wayfinder Feather Tuft */}
      <path
        d="M57 18C54 11 45 10 42 15C46 16 49 18 51 22"
        fill="#0F766E"
      />
      <path
        d="M61 17C63 9 72 8 75 13C71 14.5 68 17 66 21"
        fill="#F59E0B"
      />

      {/* Feet */}
      <path d="M48 98V105M44 105H52" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M72 98V105M68 105H76" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" />

      {/* Left Wing */}
      {isCelebrating ? (
        <path
          d="M32 60C20 48 16 34 25 29C31 35 35 46 37 56Z"
          fill="#1E40AF"
        />
      ) : (
        <path
          d="M32 56C22 61 20 76 28 83C33 78 35 68 35 59Z"
          fill="#1E40AF"
        />
      )}

      {/* Right Wing (Waving in welcome, lifted in celebrating, pointing in motivating) */}
      {isCelebrating ? (
        <path
          d="M88 60C100 48 104 34 95 29C89 35 85 46 83 56Z"
          fill="#1E40AF"
        />
      ) : mood === 'welcome' ? (
        <g className={animate ? 'masar-companion-wave' : ''}>
          <path
            d="M87 58C99 52 106 39 98 33C91 37 86 47 84 56Z"
            fill="#0F766E"
          />
        </g>
      ) : isMotivating ? (
        <path
          d="M87 60C100 56 105 46 98 40C91 42 86 50 84 57Z"
          fill="#0F766E"
        />
      ) : (
        <path
          d="M88 56C98 61 100 76 92 83C87 78 85 68 85 59Z"
          fill="#1E40AF"
        />
      )}

      {/* Main Body */}
      <rect x="32" y="21" width="56" height="78" rx="28" fill="#1D4ED8" />

      {/* Crisp White Belly / Academic Page Chest */}
      <path
        d="M40 62C40 54 49 50 60 50C71 50 80 54 80 62V77C80 88 71 95 60 95C49 95 40 88 40 77V62Z"
        fill="#FFFFFF"
      />

      {/* Scholarly Teal Bookmark Scarf */}
      <path
        d="M36 53C43 58 51 60 60 60C69 60 77 58 84 53L82 61C75 65 68 67 60 67C52 67 45 65 38 61L36 53Z"
        fill="#0F766E"
      />
      {/* Scarf Ribbon Tail */}
      <path d="M68 62L75 76L69 78L64 65Z" fill="#14B8A6" />

      {/* Wayfinder Compass Pin on Scarf */}
      <circle cx="60" cy="61" r="4.2" fill="#F59E0B" />
      <circle cx="60" cy="61" r="1.6" fill="#FFFFFF" />

      {/* Face Mask */}
      <rect x="38" y="28" width="44" height="26" rx="13" fill="#F8FAFC" />

      {/* Eyes by Mood */}
      {isCelebrating ? (
        <g stroke="#0F172A" strokeWidth="2.8" strokeLinecap="round">
          <path d="M44 41C46 36.5 51 36.5 53 41" />
          <path d="M67 41C69 36.5 74 36.5 76 41" />
        </g>
      ) : isResting ? (
        <g stroke="#0F172A" strokeWidth="2.5" strokeLinecap="round">
          <path d="M44 41C46.5 43.5 50.5 43.5 53 41" />
          <path d="M67 41C69.5 43.5 73.5 43.5 76 41" />
        </g>
      ) : (
        <g>
          {/* Left Eye */}
          <circle cx="48.5" cy="40" r="4.5" fill="#0F172A" />
          <circle cx="49.8" cy="38.5" r="1.6" fill="#FFFFFF" />
          {/* Right Eye */}
          <circle cx="71.5" cy="40" r="4.5" fill="#0F172A" />
          <circle cx="72.8" cy="38.5" r="1.6" fill="#FFFFFF" />

          {/* Motivating / Alert subtle brows */}
          {isMotivating && (
            <g stroke="#1D4ED8" strokeWidth="2" strokeLinecap="round">
              <path d="M44 33.5L52 35" />
              <path d="M76 33.5L68 35" />
            </g>
          )}
          {isAlert && (
            <g stroke="#B45309" strokeWidth="2" strokeLinecap="round">
              <path d="M43 34L51 32" />
              <path d="M77 34L69 32" />
            </g>
          )}
        </g>
      )}

      {/* Studying Glasses */}
      {isStudying && (
        <g stroke="#1D4ED8" strokeWidth="2" fill="none">
          <rect x="41.5" y="34" width="14" height="12" rx="4" />
          <rect x="64.5" y="34" width="14" height="12" rx="4" />
          <path d="M55.5 40H64.5" />
        </g>
      )}

      {/* Beak */}
      <path d="M55.5 44L60 51L64.5 44H55.5Z" fill="#F59E0B" />
      <path d="M56.5 44.5H63.5L60 47.5L56.5 44.5Z" fill="#FBBF24" />

      {/* Open Folio Book held when Studying */}
      {isStudying && (
        <g>
          <path d="M41 74L60 78V94L41 90V74Z" fill="#F1F5F9" stroke="#1D4ED8" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M79 74L60 78V94L79 90V74Z" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M46 79L55 81M46 84L55 86" stroke="#0F766E" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M65 81L74 79M65 86L74 84" stroke="#0F766E" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {/* Motivating Mini Goal Flag */}
      {isMotivating && (
        <g>
          <path d="M98 44V74" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M98 44L112 49L98 55Z" fill="#F59E0B" />
        </g>
      )}
    </svg>
  );
};

interface CompanionCalloutProps {
  mood?: CompanionMood;
  eyebrow?: string;
  title: string;
  message: string;
  tone?: 'neutral' | 'success' | 'warning';
  action?: React.ReactNode;
  locale: Locale;
}

/**
 * Clean Modern SaaS companion strip with «رفيق مسار».
 * Uses subtle hairline borders and balanced whitespace (no thick left accent stripe or cluttered cards).
 */
export const CompanionBanner: React.FC<CompanionCalloutProps> = ({
  mood = 'welcome',
  eyebrow,
  title,
  message,
  tone = 'neutral',
  action,
  locale,
}) => {
  const surfaceClass = {
    neutral: 'bg-white border-[#DCE6F2]',
    success: 'bg-[#F0FDFA] border-[#99F6E4]',
    warning: 'bg-[#FFFBEB] border-[#FDE68A]',
  }[tone];

  const eyebrowClass = {
    neutral: 'text-[#0F766E]',
    success: 'text-[#0F766E]',
    warning: 'text-[#B45309]',
  }[tone];

  return (
    <section
      aria-label={locale === 'ar' ? 'رسالة رفيق مسار' : 'MASAR Companion'}
      className={`border rounded-xl px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${surfaceClass}`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="shrink-0 w-14 h-14 rounded-xl bg-[#F6F9FC] border border-[#DCE6F2] flex items-center justify-center">
          <MasarCompanion
            mood={mood}
            size={48}
            label={locale === 'ar' ? 'رفيق مسار' : 'MASAR Companion'}
          />
        </div>
        <div className="min-w-0">
          {eyebrow && <div className={`text-[11px] font-semibold mb-0.5 ${eyebrowClass}`}>{eyebrow}</div>}
          <h2 className="text-sm font-bold text-[#0F172A] leading-snug">{title}</h2>
          <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">{message}</p>
        </div>
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </section>
  );
};
