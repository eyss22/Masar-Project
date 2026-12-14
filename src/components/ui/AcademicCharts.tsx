import React from 'react';
import type { Locale } from '../../types/masar';
import type { CurrentTermCreditDistribution, GpaTrendSummary } from '../../shared/academicMath';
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
        <svg
          viewBox="0 0 112 112"
          className="w-full h-full -rotate-90"
          role="img"
          aria-label={
            isAr
              ? `الساعات المنجزة ${actualCredits}، المتوقع ${projectedCredits}${targetCredits ? ` من أصل ${targetCredits}` : ''}`
              : `Completed ${actualCredits} credits, projected ${projectedCredits}${targetCredits ? ` out of ${targetCredits}` : ''}`
          }
        >
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke="#DCE6F2"
            strokeWidth="10"
          />
          {targetCredits && projectedPct > actualPct && (
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke="#14B8A6"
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
            stroke="#1D4ED8"
            strokeWidth="10"
            strokeDasharray={circumference}
            strokeDashoffset={targetCredits ? actualOffset : circumference * 0.72}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span dir="ltr" className="text-xl font-bold font-tabular text-[#152033]">
            {targetCredits ? `${actualPct}%` : actualCredits}
          </span>
          <span className="text-xs font-medium text-[#475569]">
            {targetCredits ? (isAr ? 'فعلي' : 'Actual') : isAr ? 'ساعة' : 'Credits'}
          </span>
        </div>
      </div>

      <div className="space-y-2 text-xs min-w-0 leading-snug">
        <div className="flex items-start gap-2">
          <span className="w-2.5 h-2.5 mt-1 rounded-sm bg-[#1D4ED8] shrink-0" aria-hidden="true" />
          <span className="text-[#475569]">
            {isAr ? 'الساعات المنجزة:' : 'Completed:'}{' '}
            <strong className="font-tabular text-[#152033]">{actualCredits}</strong>
          </span>
        </div>
        <div className="flex items-start gap-2">
          <span className="w-2.5 h-2.5 mt-1 rounded-sm bg-[#14B8A6] shrink-0" aria-hidden="true" />
          <span className="text-[#475569]">
            {isAr ? 'المتوقع (فصول مفتوحة):' : 'Projected:'}{' '}
            <strong className="font-tabular text-[#0F766E]">{projectedCredits}</strong>
          </span>
        </div>
        <div className="flex items-start gap-2">
          <span className="w-2.5 h-2.5 mt-1 rounded-sm bg-[#DCE6F2] shrink-0" aria-hidden="true" />
          <span className="text-[#475569]">
            {isAr ? 'الهدف الإجمالي:' : 'Target:'}{' '}
            <strong className="font-tabular text-[#152033]">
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
        <div className="flex items-center gap-4 text-xs text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#CBD5E1]" aria-hidden="true" />
            {isAr ? 'مسجلة' : 'Registered'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#1D4ED8]" aria-hidden="true" />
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
                  <span className="text-xs font-tabular text-[#475569] mb-1">{reg}</span>
                  <div
                    className="w-5 bg-[#CBD5E1] rounded-t"
                    style={{ height: `${regH}%` }}
                    title={`${isAr ? 'المسجلة' : 'Registered'}: ${reg}`}
                  />
                </div>
                <div className="flex flex-col items-center justify-end h-full">
                  <span className="text-xs font-tabular font-semibold text-[#1D4ED8] mb-1">{comp}</span>
                  <div
                    className="w-5 bg-[#1D4ED8] rounded-t"
                    style={{ height: `${compH}%` }}
                    title={`${isAr ? 'المنجزة' : 'Completed'}: ${comp}`}
                  />
                </div>
              </div>
              <div className="text-center leading-tight">
                <div className="text-xs font-semibold font-tabular text-[#0F172A]">{tm.academic_year}</div>
                <div className="text-xs text-[#475569] truncate max-w-[92px]">
                  {translateEnum('termCode', tm.term_code, locale)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <table className="sr-only">
        <caption>{isAr ? 'مقارنة الساعات المسجلة والمنجزة عبر الفصول' : 'Credits Comparison Across Terms'}</caption>
        <thead>
          <tr>
            <th>{isAr ? 'الفصل' : 'Term'}</th>
            <th>{isAr ? 'مسجلة' : 'Registered'}</th>
            <th>{isAr ? 'منجزة فعليًا' : 'Completed'}</th>
          </tr>
        </thead>
        <tbody>
          {visibleTerms.map((tm) => (
            <tr key={tm.id}>
              <td>{`${tm.academic_year} ${translateEnum('termCode', tm.term_code, locale)}`}</td>
              <td>{tm.registered_credits ?? 0}</td>
              <td>{tm.completed_credits ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
                  className={`text-xs font-tabular font-semibold ${
                    d.xp > 0 ? (isToday ? 'text-[#0F766E]' : 'text-[#0F172A]') : 'text-[#475569]'
                  }`}
                >
                  {d.xp}
                </span>
                <div className="w-full flex-1 flex items-end justify-center">
                  <div
                    className={`w-full max-w-[30px] rounded-t transition-colors duration-200 ${
                      d.xp === 0
                        ? 'bg-[#E2E8F0]'
                        : isToday
                        ? 'bg-[#0F766E]'
                        : 'bg-[#1D4ED8]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                    title={`${d.date}: ${d.xp} XP (${d.activities})`}
                  />
                </div>
                <span
                  className={`text-xs font-tabular ${
                    isToday ? 'font-bold text-[#0F766E]' : 'text-[#475569]'
                  }`}
                >
                  {d.date.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <table className="sr-only">
        <caption>{isAr ? 'النقاط المكتسبة يوميًا (XP)' : 'Daily XP Momentum'}</caption>
        <thead>
          <tr>
            <th>{isAr ? 'التاريخ' : 'Date'}</th>
            <th>XP</th>
            <th>{isAr ? 'الأنشطة' : 'Activities'}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td>{d.xp}</td>
              <td>{d.activities}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
            ? 'bg-[#B45309]'
            : p.status === 'priority_review'
            ? 'bg-[#B91C1C]'
            : 'bg-[#64748B]';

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
            : 'text-[#475569]';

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

const SEGMENT_COLORS = ['#1D4ED8', '#0F766E', '#3B82F6', '#14B8A6', '#B45309', '#64748B'] as const;

function formatTrendPointLabel(
  pt: GpaTrendSummary['points'][number],
  locale: Locale,
  short = false
): string {
  const isAr = locale === 'ar';
  if (pt.labelKind === 'baseline') {
    if (pt.academicYear && pt.termCode) {
      const shortTermMap: Record<string, string> = isAr
        ? { fall: 'خريف', spring: 'ربيع', summer: 'صيف' }
        : { fall: 'Fall', spring: 'Spring', summer: 'Summer' };
      const termLabel = short ? shortTermMap[pt.termCode] ?? translateEnum('termCode', pt.termCode, locale) : translateEnum('termCode', pt.termCode, locale);
      return `${pt.academicYear} · ${termLabel}`;
    }
    return isAr ? 'المبدئي' : 'Baseline';
  }
  if (pt.labelKind === 'calculation') {
    return pt.customLabel?.trim() || (isAr ? 'حساب محفوظ' : 'Saved Calc');
  }
  if (pt.academicYear && pt.termCode) {
    const shortTermMap: Record<string, string> = isAr
      ? { fall: 'خريف', spring: 'ربيع', summer: 'صيف' }
      : { fall: 'Fall', spring: 'Spring', summer: 'Summer' };
    const termLabel = short ? shortTermMap[pt.termCode] ?? translateEnum('termCode', pt.termCode, locale) : translateEnum('termCode', pt.termCode, locale);
    return `${pt.academicYear} · ${termLabel}`;
  }
  return pt.customLabel ?? '';
}

/**
 * Clean SVG Area/Line Chart for Historical GPA Trend across terms.
 */
export const GpaTrendChart: React.FC<{
  summary: GpaTrendSummary;
  locale: Locale;
}> = ({ summary, locale }) => {
  const isAr = locale === 'ar';
  const points = summary.points;

  if (points.length === 0) {
    return null;
  }

  const maxScale = summary.scale === 'gpa4' ? 4 : 100;
  const rawMin = summary.minValue ?? 0;
  const rawMax = summary.maxValue ?? maxScale;
  const minSpread = summary.scale === 'gpa4' ? 0.5 : 5;
  const pad = Math.max((rawMax - rawMin) * 0.25, summary.scale === 'gpa4' ? 0.25 : 2.5);

  let yMin = Math.max(0, rawMin - pad);
  let yMax = Math.min(maxScale, rawMax + pad);
  if (yMax - yMin < minSpread) {
    const center = (yMin + yMax) / 2;
    yMin = Math.max(0, center - minSpread / 2);
    yMax = Math.min(maxScale, yMin + minSpread);
    yMin = Math.max(0, yMax - minSpread);
  }
  const yMid = (yMin + yMax) / 2;

  const width = 460;
  const height = 172;
  const padLeft = 52;
  const padRight = 46;
  const padTop = 26;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const toX = (idx: number) =>
    points.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (points.length - 1)) * plotW;
  const toY = (val: number) => {
    const ratio = (val - yMin) / Math.max(0.001, yMax - yMin);
    return padTop + plotH - Math.max(0, Math.min(1, ratio)) * plotH;
  };

  const coords = points.map((p, i) => ({
    x: toX(i),
    y: toY(p.value),
    semY: p.semesterValue !== null ? toY(p.semesterValue) : null,
    point: p,
  }));

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const semCoords = coords.filter((c) => c.semY !== null);
  const showSemesterLine =
    semCoords.length >= 2 &&
    semCoords.some((c) => Math.abs((c.point.semesterValue ?? c.point.value) - c.point.value) >= 0.05);
  const semPath = showSemesterLine
    ? semCoords
        .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.semY!.toFixed(1)}`)
        .join(' ')
    : '';

  const formatTick = (v: number) =>
    summary.scale === 'gpa4' ? v.toFixed(2) : v.toFixed(0);
  const formatVal = (v: number) =>
    summary.scale === 'gpa4' ? v.toFixed(2) : `${v.toFixed(1)}%`;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#1D4ED8] inline-block" aria-hidden="true" />
            <span>{isAr ? 'المعدل التراكمي' : 'Cumulative GPA'}</span>
          </span>
          {showSemesterLine && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t-2 border-dashed border-[#0F766E] inline-block" aria-hidden="true" />
              <span>{isAr ? 'المعدل الفصلي' : 'Semester GPA'}</span>
            </span>
          )}
        </div>
        <span className="font-tabular text-xs text-[#475569]">
          {isAr ? `عدد النقاط: ${points.length}` : `${points.length} ${points.length === 1 ? 'record' : 'records'}`}
        </span>
      </div>

      <div dir="ltr" className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-44 select-none"
          role="img"
          aria-label={
            isAr
              ? `مسار المعدل التراكمي عبر ${points.length} نقاط، آخر معدل ${formatVal(points[points.length - 1].value)}`
              : `Cumulative GPA trend across ${points.length} records, latest ${formatVal(points[points.length - 1].value)}`
          }
        >
          {/* Horizontal grid lines & Y ticks */}
          {[yMax, yMid, yMin].map((tickVal, idx) => {
            const y = toY(tickVal);
            return (
              <g key={idx}>
                <line
                  x1={padLeft - 8}
                  y1={y}
                  x2={width - padRight + 10}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 14}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#475569"
                  fontSize="10.5"
                  className="font-tabular"
                >
                  {formatTick(tickVal)}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="#1D4ED8" fillOpacity="0.08" />}

          {semPath && (
            <path
              d={semPath}
              fill="none"
              stroke="#0F766E"
              strokeWidth="1.8"
              strokeDasharray="4 3"
              strokeLinecap="round"
            />
          )}

          {coords.length >= 2 && (
            <path
              d={linePath}
              fill="none"
              stroke="#1D4ED8"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c, idx) => {
            const isLast = idx === coords.length - 1;
            const xLabel = formatTrendPointLabel(c.point, locale, true);
            const labelText =
              xLabel.length > 18 ? `${xLabel.slice(0, 17)}…` : xLabel;
            return (
              <g key={c.point.id}>
                {showSemesterLine && c.semY !== null && (
                  <circle
                    cx={c.x}
                    cy={c.semY}
                    r="3"
                    fill="#FFFFFF"
                    stroke="#0F766E"
                    strokeWidth="1.6"
                  />
                )}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isLast ? 4.8 : 3.8}
                  fill={isLast ? '#0F766E' : '#FFFFFF'}
                  stroke={isLast ? '#FFFFFF' : '#1D4ED8'}
                  strokeWidth={isLast ? 2 : 2.2}
                />
                {isLast && (
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r="6.5"
                    fill="none"
                    stroke="#0F766E"
                    strokeOpacity="0.3"
                    strokeWidth="2"
                  />
                )}
                <text
                  x={c.x}
                  y={Math.max(13, c.y - 11)}
                  textAnchor="middle"
                  fill={isLast ? '#0F766E' : '#152033'}
                  stroke="#FFFFFF"
                  strokeWidth="4"
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  fontSize="11"
                  fontWeight={isLast ? '700' : '600'}
                  className="font-tabular"
                >
                  {formatVal(c.point.value)}
                </text>
                <text
                  x={c.x}
                  y={height - 8}
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="10"
                >
                  {labelText}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <table className="sr-only">
        <caption>{isAr ? 'مسار المعدل التراكمي عبر الفصول' : 'Historical GPA Trend'}</caption>
        <thead>
          <tr>
            <th>{isAr ? 'الفترة' : 'Period'}</th>
            <th>{isAr ? 'المعدل التراكمي' : 'Cumulative GPA'}</th>
            <th>{isAr ? 'المعدل الفصلي' : 'Semester GPA'}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((pt) => (
            <tr key={pt.id}>
              <td>{formatTrendPointLabel(pt, locale)}</td>
              <td>{formatVal(pt.value)}</td>
              <td>{pt.semesterValue !== null ? formatVal(pt.semesterValue) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/**
 * Stacked Proportional Horizontal Distribution Bar + Breakdown for Current Term Credit Load.
 */
export const CurrentTermLoadChart: React.FC<{
  distribution: CurrentTermCreditDistribution;
  locale: Locale;
}> = ({ distribution, locale }) => {
  const isAr = locale === 'ar';
  const maxVisibleCourses = 5;
  const visibleItems = distribution.items.slice(0, maxVisibleCourses);
  const overflowItems = distribution.items.slice(maxVisibleCourses);
  const overflowCredits = overflowItems.reduce((s, item) => s + item.credits, 0);
  const overflowShare = overflowItems.reduce((s, item) => s + item.sharePercent, 0);

  const segments = [
    ...visibleItems.map((item, idx) => ({
      key: `course-${item.id}`,
      label: item.courseName,
      credits: item.credits,
      sharePercent: item.sharePercent,
      color: SEGMENT_COLORS[idx % (SEGMENT_COLORS.length - 1)],
    })),
    ...(overflowItems.length > 0
      ? [
          {
            key: 'other-courses',
            label: isAr
              ? `مقررات أخرى (${overflowItems.length})`
              : `Other courses (${overflowItems.length})`,
            credits: Number(overflowCredits.toFixed(2)),
            sharePercent: Number(overflowShare.toFixed(1)),
            color: SEGMENT_COLORS[SEGMENT_COLORS.length - 1],
          },
        ]
      : []),
  ];

  const hasCourses = segments.length > 0 && distribution.totalCourseCredits > 0;
  const hasRegisteredOnly =
    !hasCourses &&
    distribution.registeredCredits !== null &&
    distribution.registeredCredits > 0;

  return (
    <div className="space-y-4">
      {hasCourses ? (
        <>
          {/* Proportional Course Load Bar */}
          <div>
            <div
              className="w-full h-3 rounded-md overflow-hidden bg-[#F1F5F9] flex gap-[2px]"
              role="img"
              aria-label={
                isAr
                  ? `توزيع ${distribution.totalCourseCredits} ساعة معتمدة على ${distribution.courseCount} مقررات في الفصل الحالي`
                  : `Distribution of ${distribution.totalCourseCredits} credits across ${distribution.courseCount} courses in current term`
              }
            >
              {segments.map((seg) => (
                <div
                  key={seg.key}
                  style={{ width: `${Math.max(3, seg.sharePercent)}%`, backgroundColor: seg.color }}
                  className="h-full first:rounded-s-md last:rounded-e-md"
                  title={`${seg.label}: ${seg.credits} (${seg.sharePercent}%)`}
                />
              ))}
            </div>
          </div>

          {/* Course Share Rows */}
          <ul className="divide-y divide-[#F1F5F9]">
            {segments.map((seg) => (
              <li key={seg.key} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-[#152033] truncate">{seg.label}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-tabular">
                  <span className="text-[#475569]">{seg.sharePercent}%</span>
                  <span className="font-semibold text-[#0F172A] min-w-[44px] text-end">
                    {seg.credits} {isAr ? 'س' : 'cr'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : hasRegisteredOnly ? (
        <div className="space-y-2">
          <div className="w-full h-3 rounded-md overflow-hidden bg-[#E2E8F0] flex">
            <div
              className="h-full bg-[#1D4ED8]"
              style={{ width: `${distribution.completionPercent ?? 0}%` }}
            />
          </div>
          <div className="text-xs text-[#475569]">
            {isAr
              ? 'لا توجد مقررات تفصيلية في الخطة لهذا الفصل بعد؛ يُعرض توزيع الساعات المسجلة مقابل المنجزة.'
              : 'No individual plan courses logged for this term yet; showing registered vs. completed hours.'}
          </div>
        </div>
      ) : null}

      {/* Registered vs Completed Completion Strip */}
      {distribution.registeredCredits !== null && distribution.registeredCredits > 0 && (
        <div className="pt-3 border-t border-[#F1F5F9] space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#475569] font-medium">
              {isAr ? 'حالة تسجيل الفصل الحالي' : 'Term Registration Progress'}
            </span>
            <span className="font-tabular font-semibold text-[#0F172A]">
              {isAr
                ? `${distribution.completedCredits ?? 0} منجزة · ${distribution.inProgressCredits ?? 0} قيد الدراسة / ${distribution.registeredCredits}`
                : `${distribution.completedCredits ?? 0} done · ${distribution.inProgressCredits ?? 0} in progress / ${distribution.registeredCredits} cr`}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden">
            <div
              className="h-full bg-[#0F766E] rounded-full"
              style={{ width: `${Math.min(100, distribution.completionPercent ?? 0)}%` }}
            />
          </div>
        </div>
      )}

      <table className="sr-only">
        <caption>{isAr ? 'توزيع عبء الساعات للفصل الحالي' : 'Current Term Credit Load Distribution'}</caption>
        <thead>
          <tr>
            <th>{isAr ? 'المقرر' : 'Course'}</th>
            <th>{isAr ? 'الساعات' : 'Credits'}</th>
            <th>{isAr ? 'النسبة' : 'Share'}</th>
          </tr>
        </thead>
        <tbody>
          {distribution.items.map((item) => (
            <tr key={item.id}>
              <td>{item.courseName}</td>
              <td>{item.credits}</td>
              <td>{item.sharePercent}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

