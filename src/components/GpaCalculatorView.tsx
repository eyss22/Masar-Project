import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import type { Locale } from '../types/masar';
import { calculateGpa, type GradingScale } from '../shared/academicMath';
import { apiFetch, ApiError } from '../utils/api';
import { t, translateEnum, translateError } from '../i18n/translations';
import { EmptyState, PageHeader, SegmentedControl, SubtleBanner, Surface } from './ui/DesignSystem';

interface CourseRow {
  courseName: string;
  credits: string;
  grade: string;
}

interface GpaHistoryItem {
  id: number;
  grading_scale: GradingScale;
  semester_result: number;
  cumulative_result: number;
  is_estimated: number;
  label: string | null;
  created_at: string;
}

export const GpaCalculatorView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const strings = t(locale);

  const [scale, setScale] = useState<GradingScale>('percentage');
  const [previousGpa, setPreviousGpa] = useState('82');
  const [previousCredits, setPreviousCredits] = useState('60');
  const [expectedSemesterCredits, setExpectedSemesterCredits] = useState('');
  const [label, setLabel] = useState('');
  const [rows, setRows] = useState<CourseRow[]>([
    { courseName: isAr ? 'مقرر 1' : 'Course 1', credits: '3', grade: '90' },
    { courseName: isAr ? 'مقرر 2' : 'Course 2', credits: '3', grade: '85' },
    { courseName: isAr ? 'مقرر 3' : 'Course 3', credits: '3', grade: '95' },
  ]);

  const [history, setHistory] = useState<GpaHistoryItem[]>([]);
  const [terms, setTerms] = useState<Array<{ id: number; academic_year: number; term_code: string }>>([]);
  const [applyToTermId, setApplyToTermId] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadData = async () => {
    setLoadingHistory(true);
    try {
      const [hRes, pRes] = await Promise.all([
        apiFetch<{ history: GpaHistoryItem[] }>('/api/gpa/history'),
        apiFetch<{ terms: Array<{ id: number; academic_year: number; term_code: string }> }>('/api/progress'),
      ]);
      setHistory(hRes.history);
      setTerms(pRes.terms ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const liveResult = useMemo(() => {
    return calculateGpa({
      scale,
      previousGpa: previousGpa === '' ? null : Number(previousGpa),
      previousCredits: previousCredits === '' ? null : Number(previousCredits),
      expectedSemesterCredits: expectedSemesterCredits === '' ? null : Number(expectedSemesterCredits),
      courses: rows.map((r) => ({
        courseName: r.courseName,
        credits: r.credits === '' ? null : Number(r.credits),
        grade: r.grade === '' ? null : Number(r.grade),
      })),
    });
  }, [scale, previousGpa, previousCredits, expectedSemesterCredits, rows]);

  const handleSave = async (applyTerm: boolean) => {
    setError(null);
    setSavedNotice(null);
    setSaving(true);
    try {
      await apiFetch('/api/gpa/calculate', {
        method: 'POST',
        body: {
          scale,
          previousGpa: previousGpa === '' ? null : Number(previousGpa),
          previousCredits: previousCredits === '' ? null : Number(previousCredits),
          expectedSemesterCredits: expectedSemesterCredits === '' ? null : Number(expectedSemesterCredits),
          courses: rows.map((r) => ({
            courseName: r.courseName,
            credits: r.credits === '' ? null : Number(r.credits),
            grade: r.grade === '' ? null : Number(r.grade),
          })),
          saveToHistory: true,
          label: label || null,
          applyToTermId: applyTerm && applyToTermId ? Number(applyToTermId) : null,
        },
      });
      setSavedNotice(
        applyTerm && applyToTermId
          ? isAr
            ? 'تم حفظ الحساب ونقله إلى سجل الفصل المحدد.'
            : 'Calculation saved and applied to the selected term.'
          : isAr
          ? 'تم حفظ الحساب في السجل.'
          : 'Calculation saved to history.'
      );
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleScaleChange = (nextScale: GradingScale) => {
    setScale(nextScale);
    setError(null);
    const maxGrade = nextScale === 'gpa4' ? 4 : 100;
    let cleared = false;
    if (previousGpa !== '' && (Number(previousGpa) < 0 || Number(previousGpa) > maxGrade || !Number.isFinite(Number(previousGpa)))) {
      setPreviousGpa('');
      cleared = true;
    }
    setRows((prev) =>
      prev.map((r) => {
        if (r.grade !== '' && (Number(r.grade) < 0 || Number(r.grade) > maxGrade || !Number.isFinite(Number(r.grade)))) {
          cleared = true;
          return { ...r, grade: '' };
        }
        return r;
      })
    );
    if (cleared) {
      setSavedNotice(
        isAr
          ? 'تم تفريغ الدرجات خارج نطاق المقياس الجديد لتبقى تقديرية حتى إدخالها.'
          : 'Grades outside the new scale range were cleared as unknown.'
      );
    }
  };

  const handleDeleteHistory = async (calcId: number) => {
    setError(null);
    setSavedNotice(null);
    try {
      await apiFetch(`/api/gpa/history/${calcId}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'حاسبة المعدل الفصلي والتراكمي الموحدة' : 'Unified Semester & Cumulative GPA Calculator'}
        subtitle={
          isAr
            ? 'المعدل المرجح بالساعات فقط. الدرجة الفارغة تُعامل كمجهولة ولا تُحسب صفرًا.'
            : 'Credit-weighted average only. Blank grades are excluded as unknown, never treated as 0.'
        }
        action={
          <SegmentedControl
            value={scale}
            onChange={(val) => handleScaleChange(val as GradingScale)}
            ariaLabel={isAr ? 'مقياس المعدل' : 'Grading Scale'}
            options={[
              { id: 'percentage', label: isAr ? 'مئوي (100%)' : 'Percentage (100)' },
              { id: 'gpa4', label: isAr ? 'نقاط (4.00)' : '4.00 Scale' },
            ]}
          />
        }
      />

      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}
      {savedNotice && <SubtleBanner tone="success">{savedNotice}</SubtleBanner>}

      {/* Side-by-side workspace: Inputs left/start, Sticky Calculation Summary right/end */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Surface padding="md" className="lg:col-span-8 space-y-5">
          {/* Previous Cumulative Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pb-5 border-b border-[#E2E8F0]">
            <div>
              <label htmlFor="gpa-prev" className="block text-xs font-semibold mb-1">
                {isAr ? 'التراكمي السابق' : 'Previous GPA'}
              </label>
              <input
                id="gpa-prev"
                type="number"
                step="0.01"
                value={previousGpa}
                onChange={(e) => setPreviousGpa(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
              />
            </div>
            <div>
              <label htmlFor="gpa-prev-cr" className="block text-xs font-semibold mb-1">
                {isAr ? 'الساعات المحتسبة سابقًا' : 'Previous GPA Credits'}
              </label>
              <input
                id="gpa-prev-cr"
                type="number"
                step="0.5"
                value={previousCredits}
                onChange={(e) => setPreviousCredits(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
              />
            </div>
            <div>
              <label htmlFor="gpa-exp-cr" className="block text-xs font-semibold mb-1">
                {isAr ? 'ساعات الفصل المتوقعة' : 'Expected Term Credits'}
              </label>
              <input
                id="gpa-exp-cr"
                type="number"
                step="0.5"
                value={expectedSemesterCredits}
                onChange={(e) => setExpectedSemesterCredits(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
              />
            </div>
            <div>
              <label htmlFor="gpa-label" className="block text-xs font-semibold mb-1">
                {isAr ? 'تسمية الحفظ (اختياري)' : 'Save Label (Opt.)'}
              </label>
              <input
                id="gpa-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={isAr ? 'تقدير الفصل الحالي' : 'Current Term Estimate'}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm"
              />
            </div>
          </div>

          {/* Courses Table Header & Rows */}
          <div className="space-y-3">
            <div className="grid grid-cols-12 gap-2 text-xs font-semibold text-[#475569] px-1">
              <div className="col-span-6 sm:col-span-5">{isAr ? 'المقرر' : 'Course'}</div>
              <div className="col-span-2 sm:col-span-3">{isAr ? 'الساعات' : 'Credits'}</div>
              <div className="col-span-3">{isAr ? 'الدرجة' : 'Grade'}</div>
              <div className="col-span-1" />
            </div>

            {rows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-6 sm:col-span-5">
                  <input
                    type="text"
                    aria-label={isAr ? `اسم المقرر ${idx + 1}` : `Course ${idx + 1} name`}
                    value={row.courseName}
                    onChange={(e) => {
                      const next = [...rows];
                      next[idx] = { ...row, courseName: e.target.value };
                      setRows(next);
                    }}
                    placeholder={isAr ? 'اسم المقرر' : 'Course Name'}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                </div>
                <div className="col-span-2 sm:col-span-3">
                  <input
                    type="number"
                    step="0.5"
                    aria-label={isAr ? `ساعات المقرر ${idx + 1}` : `Course ${idx + 1} credits`}
                    value={row.credits}
                    onChange={(e) => {
                      const next = [...rows];
                      next[idx] = { ...row, credits: e.target.value };
                      setRows(next);
                    }}
                    placeholder={isAr ? 'الساعات' : 'Cr'}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    step="0.01"
                    aria-label={isAr ? `درجة المقرر ${idx + 1}` : `Course ${idx + 1} grade`}
                    value={row.grade}
                    onChange={(e) => {
                      const next = [...rows];
                      next[idx] = { ...row, grade: e.target.value };
                      setRows(next);
                    }}
                    placeholder={scale === 'gpa4' ? '0 - 4.0' : '0 - 100'}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
                  />
                </div>
                <div className="col-span-1 text-end">
                  <button
                    type="button"
                    onClick={() => setRows(rows.filter((_, i) => i !== idx))}
                    disabled={rows.length <= 1}
                    aria-label={isAr ? `حذف الصف ${idx + 1}` : `Remove row ${idx + 1}`}
                    className="p-2 rounded-xl text-[#B91C1C] hover:bg-red-50 disabled:text-slate-400 disabled:hover:bg-transparent disabled:cursor-not-allowed min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] inline-flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setRows([...rows, { courseName: isAr ? `مقرر ${rows.length + 1}` : `Course ${rows.length + 1}`, credits: '3', grade: '' }])
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline pt-2 min-h-[44px] sm:min-h-[36px]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{isAr ? 'إضافة مقرر' : 'Add Course Row'}</span>
            </button>
          </div>
        </Surface>

        {/* Sticky Live Output Panel */}
        <Surface padding="md" className="lg:col-span-4 lg:sticky lg:top-20 space-y-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A] border-b border-[#F1F5F9] pb-3">
            <Calculator className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <span>{isAr ? 'النتيجة المباشرة' : 'Live Weighted Result'}</span>
          </div>

          {liveResult.valid ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-[#475569]">{isAr ? 'المعدل الفصلي' : 'Semester GPA'}</div>
                  <div className="text-2xl font-bold font-tabular text-[#1D4ED8] mt-0.5">
                    {liveResult.semesterGpa?.toFixed(2)}
                    {scale === 'percentage' ? '%' : ''}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#475569]">{isAr ? 'التراكمي المتوقع' : 'Cumulative GPA'}</div>
                  <div className="text-2xl font-bold font-tabular text-[#0F766E] mt-0.5">
                    {liveResult.cumulativeGpa?.toFixed(2)}
                    {scale === 'percentage' ? '%' : ''}
                  </div>
                </div>
              </div>

              <div className="text-xs text-[#475569] font-tabular pt-3 border-t border-[#F1F5F9]">
                {isAr
                  ? `الساعات المحتسبة: ${liveResult.includedCredits} · إجمالي التراكمي: ${liveResult.totalCumulativeCredits}`
                  : `Included Credits: ${liveResult.includedCredits} · Total: ${liveResult.totalCumulativeCredits}`}
              </div>

              {liveResult.isEstimated && (
                <SubtleBanner tone="warning">{strings.estimatedBadge}</SubtleBanner>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(false)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-600"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Save className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{isAr ? 'حفظ في السجل' : 'Save Calculation'}</span>
              </button>

              {terms.length > 0 && (
                <div className="pt-3 border-t border-[#F1F5F9] space-y-2.5">
                  <label htmlFor="apply-term-select" className="block text-xs font-semibold text-[#475569]">
                    {isAr ? 'نقل النتيجة إلى سجل فصل (اختياري)' : 'Transfer GPA to Term (Optional)'}
                  </label>
                  <select
                    id="apply-term-select"
                    value={applyToTermId}
                    onChange={(e) => setApplyToTermId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
                  >
                    <option value="">{isAr ? 'اختر فصلًا' : 'Select term'}</option>
                    {terms.map((tm) => (
                      <option key={tm.id} value={tm.id}>
                        {tm.academic_year} · {translateEnum('termCode', tm.term_code, locale)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!applyToTermId || saving}
                    onClick={() => void handleSave(true)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] disabled:bg-slate-200 disabled:text-slate-600 disabled:hover:bg-slate-200"
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    <span>{isAr ? 'حفظ ونقل للسجل الشخصي' : 'Save & Apply to Term'}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <SubtleBanner tone="error">
              {isAr ? 'تحقق من المدخلات:' : 'Check inputs:'} {liveResult.errors.join(', ')}
            </SubtleBanner>
          )}
        </Surface>
      </div>

      {/* Saved History */}
      <Surface padding="md">
        <h2 className="text-base font-bold text-[#0F172A] mb-3">{isAr ? 'سجل الحسابات المحفوظة' : 'Saved GPA History'}</h2>
        {loadingHistory ? (
          <div className="h-16 bg-[#F1F5F9] rounded-xl animate-pulse" />
        ) : history.length === 0 ? (
          <EmptyState companionMood="studying" title={isAr ? 'لا توجد حسابات محفوظة بعد.' : 'No saved GPA calculations yet.'} />
        ) : (
          <ul className="divide-y divide-[#F1F5F9]">
            {history.map((h) => (
              <li key={h.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-[#0F172A]">{h.label || (isAr ? 'حساب معدل' : 'GPA Entry')}</span>
                  <span className="text-[#475569] mx-2">·</span>
                  <span className="font-tabular text-[#475569]">{h.created_at.slice(0, 10)}</span>
                  {Boolean(h.is_estimated) && (
                    <span className="ms-2 text-[#B45309] font-semibold">({isAr ? 'تقديري' : 'Estimated'})</span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="font-tabular font-semibold text-[#0F172A]">
                    {isAr ? 'فصلي:' : 'Sem:'} {h.semester_result}
                    {h.grading_scale === 'percentage' ? '%' : ''} · {isAr ? 'تراكمي:' : 'Cum:'} {h.cumulative_result}
                    {h.grading_scale === 'percentage' ? '%' : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteHistory(h.id)}
                    aria-label={`${isAr ? 'حذف' : 'Delete'} ${h.label || (isAr ? 'حساب معدل' : 'GPA Entry')}`}
                    className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-red-50 min-h-[36px] min-w-[36px] inline-flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </div>
  );
};
