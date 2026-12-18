import React from 'react';
import type { Locale } from '../../types/masar';
import type { CurrentTermCreditDistribution, GpaTrendSummary } from '../../shared/academicMath';
import { translateEnum } from '../../i18n/translations';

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
    <div className="d-flex align-items-center gap-3">
      <div className="position-relative flex-shrink-0" style={{ width: '6.5rem', height: '6.5rem' }}>
        <svg
          viewBox="0 0 112 112"
          className="w-100 h-100"
          style={{ transform: 'rotate(-90deg)' }}
          role="img"
          aria-label={
            isAr
              ? `الساعات المنجزة ${actualCredits}، المتوقع ${projectedCredits}${targetCredits ? ` من أصل ${targetCredits}` : ''}`
              : `Completed ${actualCredits} credits, projected ${projectedCredits}${targetCredits ? ` out of ${targetCredits}` : ''}`
          }
        >
          <circle cx="56" cy="56" r={radius} fill="none" stroke="#DCE6F2" strokeWidth="10" />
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
        <div className="position-absolute top-0 start-0 end-0 bottom-0 d-flex flex-column align-items-center justify-content-center text-center">
          <span dir="ltr" className="fs-5 fw-bold font-tabular" style={{ color: '#152033' }}>
            {targetCredits ? `${actualPct}%` : actualCredits}
          </span>
          <span className="fw-medium text-secondary" style={{ fontSize: '0.72rem' }}>
            {targetCredits ? (isAr ? 'فعلي' : 'Actual') : isAr ? 'ساعة' : 'Credits'}
          </span>
        </div>
      </div>

      <div className="d-flex flex-column gap-2 min-w-0" style={{ fontSize: '0.75rem', lineHeight: 1.4 }}>
        <div className="d-flex align-items-start gap-2">
          <span className="rounded-1 flex-shrink-0 mt-1" style={{ width: 10, height: 10, backgroundColor: '#1D4ED8' }} aria-hidden="true" />
          <span className="text-secondary">
            {isAr ? 'الساعات المنجزة:' : 'Completed:'}{' '}
            <strong className="font-tabular" style={{ color: '#152033' }}>{actualCredits}</strong>
          </span>
        </div>
        <div className="d-flex align-items-start gap-2">
          <span className="rounded-1 flex-shrink-0 mt-1" style={{ width: 10, height: 10, backgroundColor: '#14B8A6' }} aria-hidden="true" />
          <span className="text-secondary">
            {isAr ? 'المتوقع (فصول مفتوحة):' : 'Projected:'}{' '}
            <strong className="font-tabular" style={{ color: '#0F766E' }}>{projectedCredits}</strong>
          </span>
        </div>
        <div className="d-flex align-items-start gap-2">
          <span className="rounded-1 flex-shrink-0 mt-1" style={{ width: 10, height: 10, backgroundColor: '#DCE6F2' }} aria-hidden="true" />
          <span className="text-secondary">
            {isAr ? 'الهدف الإجمالي:' : 'Target:'}{' '}
            <strong className="font-tabular" style={{ color: '#152033' }}>
              {targetCredits ?? (isAr ? 'غير محدد' : 'Unset')}
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
};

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
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ fontSize: '0.75rem' }}>
        <span className="fw-bold" style={{ color: '#0F172A' }}>
          {isAr ? 'مقارنة الساعات المسجلة والمنجزة عبر الفصول' : 'Credits Comparison Across Terms'}
        </span>
        <div className="d-flex align-items-center gap-3 text-secondary">
          <span className="d-inline-flex align-items-center gap-1">
            <span className="rounded-1" style={{ width: 10, height: 10, backgroundColor: '#CBD5E1' }} aria-hidden="true" />
            {isAr ? 'مسجلة' : 'Registered'}
          </span>
          <span className="d-inline-flex align-items-center gap-1">
            <span className="rounded-1" style={{ width: 10, height: 10, backgroundColor: '#1D4ED8' }} aria-hidden="true" />
            {isAr ? 'منجزة فعليًا' : 'Completed'}
          </span>
        </div>
      </div>

      <div className="row g-2 align-items-end pt-3 pb-1 border-bottom">
        {visibleTerms.map((tm) => {
          const reg = tm.registered_credits ?? 0;
          const comp = tm.completed_credits ?? 0;
          const regH = Math.max(4, Math.round((reg / maxVal) * 100));
          const compH = Math.max(4, Math.round((comp / maxVal) * 100));
          return (
            <div key={tm.id} className="col-6 col-sm-4 col-md-2 d-flex flex-column align-items-center gap-2">
              <div className="d-flex align-items-end justify-content-center gap-1 w-100" style={{ height: '7rem' }}>
                <div className="d-flex flex-column align-items-center justify-content-end h-100">
                  <span className="font-tabular text-secondary mb-1" style={{ fontSize: '0.72rem' }}>{reg}</span>
                  <div
                    className="rounded-top"
                    style={{ width: '1.25rem', backgroundColor: '#CBD5E1', height: `${regH}%` }}
                    title={`${isAr ? 'المسجلة' : 'Registered'}: ${reg}`}
                  />
                </div>
                <div className="d-flex flex-column align-items-center justify-content-end h-100">
                  <span className="font-tabular fw-semibold mb-1" style={{ fontSize: '0.72rem', color: '#1D4ED8' }}>{comp}</span>
                  <div
                    className="rounded-top"
                    style={{ width: '1.25rem', backgroundColor: '#1D4ED8', height: `${compH}%` }}
                    title={`${isAr ? 'المنجزة' : 'Completed'}: ${comp}`}
                  />
                </div>
              </div>
              <div className="text-center lh-sm">
                <div className="fw-semibold font-tabular" style={{ fontSize: '0.75rem', color: '#0F172A' }}>{tm.academic_year}</div>
                <div className="text-secondary text-truncate" style={{ fontSize: '0.72rem', maxWidth: '92px' }}>
                  {translateEnum('termCode', tm.term_code, locale)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <table className="visually-hidden">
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

export const WeeklyMomentumChart: React.FC<{
  days: Array<{ date: string; xp: number; activities: number }>;
  todayDate: string;
  locale: Locale;
}> = ({ days, todayDate, locale }) => {
  const isAr = locale === 'ar';
  const maxXp = Math.max(40, ...days.map((d) => d.xp));

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex align-items-center justify-content-between text-secondary" style={{ fontSize: '0.75rem' }}>
        <span>{isAr ? 'النقاط المكتسبة يوميًا (XP)' : 'Daily XP Momentum'}</span>
        <span className="font-tabular">{isAr ? `الذروة: ${maxXp} XP` : `Peak: ${maxXp} XP`}</span>
      </div>

      <div className="position-relative pt-3 pb-2 border-bottom" style={{ height: '11rem' }}>
        <div
          className="position-relative h-100 d-grid gap-2 align-items-end"
          style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}
        >
          {days.map((d) => {
            const isToday = d.date === todayDate;
            const heightPct = d.xp > 0 ? Math.max(10, Math.round((d.xp / maxXp) * 100)) : 4;
            return (
              <div key={d.date} className="d-flex flex-column align-items-center justify-content-end h-100 gap-1">
                <span
                  className="font-tabular fw-semibold"
                  style={{
                    fontSize: '0.72rem',
                    color: d.xp > 0 ? (isToday ? '#0F766E' : '#0F172A') : '#475569',
                  }}
                >
                  {d.xp}
                </span>
                <div className="w-100 flex-grow-1 d-flex align-items-end justify-content-center">
                  <div
                    className="w-100 rounded-top"
                    style={{
                      maxWidth: '30px',
                      height: `${heightPct}%`,
                      backgroundColor: d.xp === 0 ? '#E2E8F0' : isToday ? '#0F766E' : '#1D4ED8',
                    }}
                    title={`${d.date}: ${d.xp} XP (${d.activities})`}
                  />
                </div>
                <span
                  className={`font-tabular ${isToday ? 'fw-bold' : ''}`}
                  style={{ fontSize: '0.72rem', color: isToday ? '#0F766E' : '#475569' }}
                >
                  {d.date.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <table className="visually-hidden">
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
    <ul className="list-unstyled mb-0">
      {items.map((p, idx) => {
        const barColor =
          p.status === 'good'
            ? '#0F766E'
            : p.status === 'needs_review'
            ? '#B45309'
            : p.status === 'priority_review'
            ? '#B91C1C'
            : '#64748B';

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

        return (
          <li key={p.topicId} className={`py-3 ${idx < items.length - 1 ? 'border-bottom' : ''}`}>
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 small mb-2">
              <div className="fw-bold" style={{ color: '#0F172A' }}>{isAr ? p.topicTitleAr : p.topicTitleEn}</div>
              <div className="d-flex align-items-center gap-3" style={{ fontSize: '0.75rem' }}>
                <span className="font-tabular text-secondary">
                  {p.correctCount} / {p.answeredCount} ({p.accuracyPercent}%)
                </span>
                <span className="fw-semibold" style={{ color: barColor }}>{statusLabel}</span>
              </div>
            </div>
            <div className="w-100 rounded-pill overflow-hidden" style={{ height: '8px', backgroundColor: '#F1F5F9' }}>
              <div
                className="h-100 rounded-pill"
                style={{ width: `${Math.max(4, p.accuracyPercent)}%`, backgroundColor: barColor }}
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
  const padLeft = 68;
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

  const formatTick = (v: number) => (summary.scale === 'gpa4' ? v.toFixed(2) : v.toFixed(0));
  const formatVal = (v: number) => (summary.scale === 'gpa4' ? v.toFixed(2) : `${v.toFixed(1)}%`);

  return (
    <div className="d-flex flex-column gap-2">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 text-secondary" style={{ fontSize: '0.75rem' }}>
        <div className="d-flex align-items-center gap-3">
          <span className="d-inline-flex align-items-center gap-1">
            <span className="d-inline-block" style={{ width: 12, height: 2, backgroundColor: '#1D4ED8' }} aria-hidden="true" />
            <span>{isAr ? 'المعدل التراكمي' : 'Cumulative GPA'}</span>
          </span>
          {showSemesterLine && (
            <span className="d-inline-flex align-items-center gap-1">
              <span className="d-inline-block" style={{ width: 12, borderTop: '2px dashed #0F766E' }} aria-hidden="true" />
              <span>{isAr ? 'المعدل الفصلي' : 'Semester GPA'}</span>
            </span>
          )}
        </div>
        <span className="font-tabular text-secondary" style={{ fontSize: '0.75rem' }}>
          {isAr ? `عدد النقاط: ${points.length}` : `${points.length} ${points.length === 1 ? 'record' : 'records'}`}
        </span>
      </div>

      <div dir="ltr" className="w-100 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-100 user-select-none"
          style={{ height: '11rem' }}
          role="img"
          aria-label={
            isAr
              ? `مسار المعدل التراكمي عبر ${points.length} نقاط، آخر معدل ${formatVal(points[points.length - 1].value)}`
              : `Cumulative GPA trend across ${points.length} records, latest ${formatVal(points[points.length - 1].value)}`
          }
        >
          {[yMax, yMid, yMin].map((tickVal, idx) => {
            const y = toY(tickVal);
            return (
              <g key={idx}>
                <line x1={padLeft - 14} y1={y} x2={width - padRight + 10} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" strokeWidth="1" />
                <text x={padLeft - 22} y={y + 3.5} textAnchor="end" fill="#475569" fontSize="10.5" className="font-tabular">
                  {formatTick(tickVal)}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="#1D4ED8" fillOpacity="0.08" />}

          {semPath && (
            <path d={semPath} fill="none" stroke="#0F766E" strokeWidth="1.8" strokeDasharray="4 3" strokeLinecap="round" />
          )}

          {coords.length >= 2 && (
            <path d={linePath} fill="none" stroke="#1D4ED8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          )}

          {coords.map((c, idx) => {
            const isLast = idx === coords.length - 1;
            const xLabel = formatTrendPointLabel(c.point, locale, true);
            const labelText = xLabel.length > 18 ? `${xLabel.slice(0, 17)}…` : xLabel;
            return (
              <g key={c.point.id}>
                {showSemesterLine && c.semY !== null && (
                  <circle cx={c.x} cy={c.semY} r="3" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.6" />
                )}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isLast ? 4.8 : 3.8}
                  fill={isLast ? '#0F766E' : '#FFFFFF'}
                  stroke={isLast ? '#FFFFFF' : '#1D4ED8'}
                  strokeWidth={isLast ? 2 : 2.2}
                />
                {isLast && <circle cx={c.x} cy={c.y} r="6.5" fill="none" stroke="#0F766E" strokeOpacity="0.3" strokeWidth="2" />}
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
                <text x={c.x} y={height - 8} textAnchor="middle" fill="#475569" fontSize="10">
                  {labelText}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <table className="visually-hidden">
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
    <div className="d-flex flex-column gap-3">
      {hasCourses ? (
        <>
          <div>
            <div
              className="w-100 rounded-2 overflow-hidden d-flex"
              style={{ height: '12px', backgroundColor: '#F1F5F9', gap: '2px' }}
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
                  className="h-100"
                  title={`${seg.label}: ${seg.credits} (${seg.sharePercent}%)`}
                />
              ))}
            </div>
          </div>

          <ul className="list-unstyled mb-0">
            {segments.map((seg, idx) => (
              <li
                key={seg.key}
                className={`py-2 d-flex align-items-center justify-content-between gap-3 ${idx < segments.length - 1 ? 'border-bottom' : ''}`}
                style={{ fontSize: '0.75rem' }}
              >
                <div className="d-flex align-items-center gap-2 min-w-0">
                  <span className="rounded-1 flex-shrink-0" style={{ width: 10, height: 10, backgroundColor: seg.color }} aria-hidden="true" />
                  <span className="fw-medium text-truncate" style={{ color: '#152033' }}>{seg.label}</span>
                </div>
                <div className="d-flex align-items-center gap-3 flex-shrink-0 font-tabular">
                  <span className="text-secondary">{seg.sharePercent}%</span>
                  <span className="fw-semibold text-end" style={{ color: '#0F172A', minWidth: '44px' }}>
                    {seg.credits} {isAr ? 'س' : 'cr'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : hasRegisteredOnly ? (
        <div className="d-flex flex-column gap-2">
          <div className="w-100 rounded-2 overflow-hidden d-flex" style={{ height: '12px', backgroundColor: '#E2E8F0' }}>
            <div className="h-100" style={{ width: `${distribution.completionPercent ?? 0}%`, backgroundColor: '#1D4ED8' }} />
          </div>
          <div className="text-secondary" style={{ fontSize: '0.75rem' }}>
            {isAr
              ? 'لا توجد مقررات تفصيلية في الخطة لهذا الفصل بعد؛ يُعرض توزيع الساعات المسجلة مقابل المنجزة.'
              : 'No individual plan courses logged for this term yet; showing registered vs. completed hours.'}
          </div>
        </div>
      ) : null}

      {distribution.registeredCredits !== null && distribution.registeredCredits > 0 && (
        <div className="pt-2 border-top d-flex flex-column gap-1">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ fontSize: '0.75rem' }}>
            <span className="text-secondary fw-medium">
              {isAr ? 'حالة تسجيل الفصل الحالي' : 'Term Registration Progress'}
            </span>
            <span className="font-tabular fw-semibold" style={{ color: '#0F172A' }}>
              {isAr
                ? `${distribution.completedCredits ?? 0} منجزة · ${distribution.inProgressCredits ?? 0} قيد الدراسة / ${distribution.registeredCredits}`
                : `${distribution.completedCredits ?? 0} done · ${distribution.inProgressCredits ?? 0} in progress / ${distribution.registeredCredits} cr`}
            </span>
          </div>
          <div className="w-100 rounded-pill overflow-hidden" style={{ height: '6px', backgroundColor: '#E2E8F0' }}>
            <div
              className="h-100 rounded-pill"
              style={{ width: `${Math.min(100, distribution.completionPercent ?? 0)}%`, backgroundColor: '#0F766E' }}
            />
          </div>
        </div>
      )}

      <table className="visually-hidden">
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
