import React from 'react';
import type { Locale } from '../../types/masar';
import { translateEnum } from '../../i18n/translations';

/**
 * Clean SVG Donut Progress Ring for Actual vs. Projected Credits.
 */
export const CreditProgressDonut: React.FC<{
  actualCredits: number;
  projectedCredits: number;
  targetCredits: number | null;
  locale: Locale;
}> = ({ actualCredits, projectedCredits, targetCredits, locale }) => {
  const isAr = locale === 'ar';
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  const actualPct = targetCredits && targetCredits > 0 ? Math.min(100, Math.round((actualCredits / targetCredits) * 100)) : 0;
  const projectedPct =
    targetCredits && targetCredits > 0 ? Math.min(100, Math.round((projectedCredits / targetCredits) * 100)) : 0;

  const actualOffset = circumference - (actualPct / 100) * circumference;
  const projectedOffset = circumference - (projectedPct / 100) * circumference;

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0">
        <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90" aria-hidden="true">
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="10"
          />
          {targetCredits && projectedPct > actualPct && (
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke="#99F6E4"
              strokeWidth="10"
              strokeDasharray={circumference}
              strokeDashoffset={projectedOffset}
              strokeLinecap="round"
            />
          )}
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke="#1E3A5F"
            strokeWidth="10"
            strokeDasharray={circumference}
            strokeDashoffset={targetCredits ? actualOffset : circumference * 0.72}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span dir="ltr" className="text-xl font-bold font-tabular text-[#0F172A]">
            {targetCredits ? `${actualPct}%` : actualCredits}
          </span>
          <span className="text-[10px] font-medium text-[#64748B]">
            {targetCredits ? (isAr ? 'فعلي' : 'Actual') : isAr ? 'ساعة' : 'Credits'}
          </span>
        </div>
      </div>

      <div className="space-y-2 text-xs min-w-0 leading-snug">
        <div className="flex items-start gap-2">
          <span className="w-2.5 h-2.5 mt-1 rounded-sm bg-[#1E3A5F] shrink-0" aria-hidden="true" />
          <span className="text-[#475569]">
            {isAr ? 'الساعات المنجزة:' : 'Completed:'}{' '}
            <strong className="font-tabular text-[#0F172A]">{actualCredits}</strong>
          </span>
        </div>
        <div className="flex items-start gap-2">
          <span className="w-2.5 h-2.5 mt-1 rounded-sm bg-[#5EEAD4] shrink-0" aria-hidden="true" />
          <span className="text-[#475569]">
            {isAr ? 'المتوقع (فصول مفتوحة):' : 'Projected:'}{' '}
            <strong className="font-tabular text-[#0F766E]">{projectedCredits}</strong>
          </span>
        </div>
        <div className="flex items-start gap-2">
          <span className="w-2.5 h-2.5 mt-1 rounded-sm bg-[#E2E8F0] shrink-0" aria-hidden="true" />
          <span className="text-[#475569]">
            {isAr ? 'الهدف الإجمالي:' : 'Target:'}{' '}
            <strong className="font-tabular text-[#0F172A]">
              {targetCredits ?? (isAr ? 'غير محدد' : 'Unset')}
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
};

/**
 * Clean SVG Grouped Bar Chart for Academic Term Registered vs. Completed Credits.
 */
export const TermCreditsChart: React.FC<{
  terms: Array<{
    id: number;
    academic_year: number;
    term_code: string;
    registered_credits: number | null;
    completed_credits: number | null;
    cumulative_gpa: number | null;
  }>;
  locale: Locale;
}> = ({ terms, locale }) => {
  const isAr = locale === 'ar';
  const visibleTerms = terms.slice(-6);

  if (visibleTerms.length === 0) {
    return null;
  }

  const maxVal = Math.max(
    18,
    ...visibleTerms.map((tm) => Math.max(tm.registered_credits ?? 0, tm.completed_credits ?? 0))
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#0F172A]">
          {isAr ? 'مقارنة الساعات المسجلة والمنجزة عبر الفصول' : 'Credits Comparison Across Terms'}
        </span>
        <div className="flex items-center gap-4 text-[11px] text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#CBD5E1]" aria-hidden="true" />
            {isAr ? 'مسجلة' : 'Registered'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#1E3A5F]" aria-hidden="true" />
            {isAr ? 'منجزة فعليًا' : 'Completed'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 items-end pt-3 pb-1 border-b border-[#E2E8F0]">
        {visibleTerms.map((tm) => {
          const reg = tm.registered_credits ?? 0;
          const comp = tm.completed_credits ?? 0;
          const regH = Math.max(4, Math.round((reg / maxVal) * 100));
          const compH = Math.max(4, Math.round((comp / maxVal) * 100));
          return (
            <div key={tm.id} className="flex flex-col items-center gap-2">
              <div className="flex items-end gap-1.5 h-28 w-full justify-center">
                <div className="flex flex-col items-center justify-end h-full">
                  <span className="text-[10px] font-tabular text-[#64748B] mb-1">{reg}</span>
                  <div
                    className="w-5 bg-[#CBD5E1] rounded-t"
                    style={{ height: `${regH}%` }}
                    title={`${isAr ? 'المسجلة' : 'Registered'}: ${reg}`}
                  />
                </div>
                <div className="flex flex-col items-center justify-end h-full">
                  <span className="text-[10px] font-tabular font-semibold text-[#1E3A5F] mb-1">{comp}</span>
                  <div
                    className="w-5 bg-[#1E3A5F] rounded-t"
                    style={{ height: `${compH}%` }}
                    title={`${isAr ? 'المنجزة' : 'Completed'}: ${comp}`}
                  />
                </div>
              </div>
              <div className="text-center leading-tight">
                <div className="text-[11px] font-semibold font-tabular text-[#0F172A]">{tm.academic_year}</div>
                <div className="text-[10px] text-[#64748B] truncate max-w-[82px]">
                  {translateEnum('termCode', tm.term_code, locale)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Clean 7-Day Weekly Momentum Column Chart for Daily MASAR.
 */
export const WeeklyMomentumChart: React.FC<{
  days: Array<{ date: string; xp: number; activities: number }>;
  todayDate: string;
  locale: Locale;
}> = ({ days, todayDate, locale }) => {
  const isAr = locale === 'ar';
  const maxXp = Math.max(40, ...days.map((d) => d.xp));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-[#475569]">
        <span>{isAr ? 'النقاط المكتسبة يوميًا (XP)' : 'Daily XP Momentum'}</span>
        <span className="font-tabular">{isAr ? `الذروة: ${maxXp} XP` : `Peak: ${maxXp} XP`}</span>
      </div>

      <div className="relative h-44 pt-5 pb-2 border-b border-[#E2E8F0]">
        {/* Subtle horizontal reference lines */}
        <div className="absolute inset-x-0 top-5 bottom-8 flex flex-col justify-between pointer-events-none" aria-hidden="true">
          <div className="border-t border-dashed border-[#E2E8F0]" />
          <div className="border-t border-dashed border-[#E2E8F0]" />
          <div className="border-t border-dashed border-[#E2E8F0]" />
        </div>

        <div className="relative h-full grid grid-cols-7 gap-2 items-end">
          {days.map((d) => {
            const isToday = d.date === todayDate;
            const heightPct = d.xp > 0 ? Math.max(10, Math.round((d.xp / maxXp) * 100)) : 4;
            return (
              <div key={d.date} className="flex flex-col items-center justify-end h-full gap-1.5">
                <span
                  className={`text-[11px] font-tabular font-semibold ${
                    d.xp > 0 ? (isToday ? 'text-[#0F766E]' : 'text-[#0F172A]') : 'text-[#94A3B8]'
                  }`}
                >
                  {d.xp}
                </span>
                <div className="w-full flex-1 flex items-end justify-center">
                  <div
                    className={`w-full max-w-[30px] rounded-t transition-all ${
                      d.xp === 0
                        ? 'bg-[#E2E8F0]'
                        : isToday
                        ? 'bg-[#0F766E]'
                        : 'bg-[#1E3A5F]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                    title={`${d.date}: ${d.xp} XP (${d.activities})`}
                  />
                </div>
                <span
                  className={`text-[11px] font-tabular ${
                    isToday ? 'font-bold text-[#0F766E]' : 'text-[#64748B]'
                  }`}
                >
                  {d.date.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/**
 * Horizontal Analytical Accuracy Bars for Study Analytics.
 */
export const TopicAccuracyBars: React.FC<{
  items: Array<{
    topicId: number;
    topicTitleAr: string;
    topicTitleEn: string;
    answeredCount: number;
    correctCount: number;
    accuracyPercent: number;
    status: 'insufficient_evidence' | 'good' | 'needs_review' | 'priority_review';
  }>;
  locale: Locale;
}> = ({ items, locale }) => {
  const isAr = locale === 'ar';

  return (
    <ul className="divide-y divide-[#F1F5F9]">
      {items.map((p) => {
        const barColor =
          p.status === 'good'
            ? 'bg-[#0F766E]'
            : p.status === 'needs_review'
            ? 'bg-[#D97706]'
            : p.status === 'priority_review'
            ? 'bg-[#B91C1C]'
            : 'bg-[#94A3B8]';

        const statusLabel =
          p.status === 'good'
            ? isAr
              ? 'أداء جيد (80%+)'
              : 'Good (80%+)'
            : p.status === 'needs_review'
            ? isAr
              ? 'مراجعة إضافية (60–79%)'
              : 'Needs Review (60–79%)'
            : p.status === 'priority_review'
            ? isAr
              ? 'أولوية مراجعة (<60%)'
              : 'Priority Review (<60%)'
            : isAr
            ? 'أدلة غير كافية (< 3 أسئلة)'
            : 'Insufficient evidence (< 3 Q)';

        const textColor =
          p.status === 'good'
            ? 'text-[#0F766E]'
            : p.status === 'needs_review'
            ? 'text-[#B45309]'
            : p.status === 'priority_review'
            ? 'text-[#B91C1C]'
            : 'text-[#64748B]';

        return (
          <li key={p.topicId} className="py-4 first:pt-1 last:pb-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="font-bold text-[#0F172A]">{isAr ? p.topicTitleAr : p.topicTitleEn}</div>
              <div className="flex items-center gap-3 text-xs">
                <span className="font-tabular text-[#475569]">
                  {p.correctCount} / {p.answeredCount} ({p.accuracyPercent}%)
                </span>
                <span className={`font-semibold ${textColor}`}>{statusLabel}</span>
              </div>
            </div>
            <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
              <div
                className={`h-full rounded-full ${barColor}`}
                style={{ width: `${Math.max(4, p.accuracyPercent)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
};
