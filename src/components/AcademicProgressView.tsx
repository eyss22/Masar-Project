import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import type { AcademicProfile, Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateEnum, translateError } from '../i18n/translations';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader, SubtleBanner, Surface } from './ui/DesignSystem';
import { CompanionBanner } from './ui/MasarCompanion';
import { CreditProgressDonut, TermCreditsChart } from './ui/AcademicCharts';

interface ProgressResponse {
  profile: AcademicProfile | null;
  settings: {
    target_credits: number | null;
    initial_completed_credits: number | null;
    initial_gpa: number | null;
    initial_gpa_credits: number | null;
    grading_scale: 'percentage' | 'gpa4';
    baseline_year: number | null;
    baseline_term: string | null;
  } | null;
  terms: Array<{
    id: number;
    academic_year: number;
    term_code: string;
    tracking_state: 'open' | 'closed';
    registered_credits: number | null;
    completed_credits: number | null;
    semester_gpa: number | null;
    cumulative_gpa: number | null;
    gpa_credits: number | null;
    grading_scale: 'percentage' | 'gpa4';
  }>;
  summary: {
    targetCredits: number | null;
    baselineCompletedCredits: number;
    termCompletedCredits: number;
    actualCompletedCredits: number;
    openPendingCredits: number;
    projectedCredits: number;
    remainingCredits: number | null;
    actualPercent: number | null;
    projectedPercent: number | null;
    visualBarPercent: number;
    exceedsTarget: boolean;
    hasMissingTermData: boolean;
  } | null;
}

export const AcademicProgressView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [data, setData] = useState<ProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [targetCredits, setTargetCredits] = useState('');
  const [initialCompleted, setInitialCompleted] = useState('');
  const [baselineYear, setBaselineYear] = useState('2025');
  const [baselineTerm, setBaselineTerm] = useState('spring');
  const [scale, setScale] = useState<'percentage' | 'gpa4'>('percentage');

  const [termYear, setTermYear] = useState('2026');
  const [termCode, setTermCode] = useState('spring');
  const [trackingState, setTrackingState] = useState<'open' | 'closed'>('open');
  const [regCredits, setRegCredits] = useState('15');
  const [compCredits, setCompCredits] = useState('0');
  const [semGpa, setSemGpa] = useState('');
  const [cumGpa, setCumGpa] = useState('');
  const [compDrafts, setCompDrafts] = useState<Record<number, string>>({});

  const loadProgress = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<ProgressResponse>('/api/progress');
      setData(res);
      const nextDrafts: Record<number, string> = {};
      for (const tm of res.terms ?? []) {
        nextDrafts[tm.id] = tm.completed_credits !== null ? String(tm.completed_credits) : '';
      }
      setCompDrafts(nextDrafts);
      if (res.settings) {
        setTargetCredits(res.settings.target_credits !== null ? String(res.settings.target_credits) : '');
        setInitialCompleted(
          res.settings.initial_completed_credits !== null ? String(res.settings.initial_completed_credits) : ''
        );
        setBaselineYear(res.settings.baseline_year ? String(res.settings.baseline_year) : '2025');
        setBaselineTerm(res.settings.baseline_term ?? 'spring');
        setScale(res.settings.grading_scale);
      }
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProgress();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/progress/settings', {
        method: 'PUT',
        body: {
          targetCredits: targetCredits === '' ? null : Number(targetCredits),
          initialCompletedCredits: initialCompleted === '' ? null : Number(initialCompleted),
          baselineYear: Number(baselineYear),
          baselineTerm,
          gradingScale: scale,
        },
      });
      setNotice(isAr ? 'تم حفظ إعدادات التقدم.' : 'Progress settings saved.');
      await loadProgress();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleAddTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/progress/terms', {
        method: 'POST',
        body: {
          academicYear: Number(termYear),
          termCode,
          trackingState,
          registeredCredits: regCredits === '' ? null : Number(regCredits),
          completedCredits: compCredits === '' ? null : Number(compCredits),
          semesterGpa: semGpa === '' ? null : Number(semGpa),
          cumulativeGpa: cumGpa === '' ? null : Number(cumGpa),
          gradingScale: scale,
        },
      });
      setSemGpa('');
      setCumGpa('');
      setNotice(isAr ? 'تمت إضافة سجل الفصل الدراسي.' : 'Academic term logged.');
      await loadProgress();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleToggleTermState = async (termId: number, current: 'open' | 'closed') => {
    setError(null);
    try {
      await apiFetch(`/api/progress/terms/${termId}`, {
        method: 'PATCH',
        body: { trackingState: current === 'open' ? 'closed' : 'open' },
      });
      await loadProgress();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleUpdateCompleted = async (termId: number, newComp: number, prevComp: number | null) => {
    setError(null);
    try {
      await apiFetch(`/api/progress/terms/${termId}`, {
        method: 'PATCH',
        body: { completedCredits: newComp },
      });
      await loadProgress();
    } catch (err) {
      setCompDrafts((prev) => ({
        ...prev,
        [termId]: prevComp !== null ? String(prevComp) : '',
      }));
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleDeleteTerm = async (termId: number) => {
    setError(null);
    try {
      await apiFetch(`/api/progress/terms/${termId}`, { method: 'DELETE' });
      await loadProgress();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) return <ErrorState locale={locale} message={loadError} onRetry={() => void loadProgress()} />;

  if (!data?.profile) {
    return (
      <Surface>
        <EmptyState
          companionMood="motivating"
          title={isAr ? 'أكمل التخصيص الأكاديمي أولًا' : 'Complete Academic Setup First'}
          description={
            isAr
              ? 'أكمل إعداد تخصصك أولًا لمتابعة ساعاتك المنجزة والمتوقعة.'
              : 'Please set up your academic profile first to track completed and projected credits.'
          }
        />
      </Surface>
    );
  }

  const s = data.summary!;

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        title={isAr ? 'تقدمي الأكاديمي وساعات الخطة' : 'Academic Progress & Credit Tracker'}
        subtitle={
          isAr
            ? 'الساعات المسجلة لا تُحسب إنجازًا فعليًا. المتابعة ذاتية وليست اعتماد تخرج رسميًا.'
            : 'Registered credits count toward projection only, never actual completion. Self-tracked personal progress.'
        }
      />

      {s.actualPercent !== null && s.actualPercent >= 100 && (
        <CompanionBanner
          locale={locale}
          mood="celebrating"
          tone="success"
          eyebrow={isAr ? 'إنجاز أكاديمي شخصي' : 'Personal Academic Milestone'}
          title={
            isAr
              ? 'تهانينا! بلغت 100% من الساعات المستهدفة للمتابعة الشخصية'
              : 'Congratulations — 100% of your personal target credits reached!'
          }
          message={
            isAr
              ? 'يرجى دائمًا مراجعة البوابة الجامعية الرسمية لاعتماد متطلبات التخرج النهائية.'
              : 'Please confirm official graduation clearance directly through your university portal.'
          }
        />
      )}

      {s.exceedsTarget && (
        <SubtleBanner tone="warning">
          {isAr
            ? 'تجاوز الإنجاز الفعلي الهدف المحدد — تأكد من تحديث إجمالي الساعات المستهدفة أو مراجعة الفصول المسجلة.'
            : 'Actual completed credits exceed your target credits.'}
        </SubtleBanner>
      )}
      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}
      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      {/* Single-elevation Visual Summary Surface */}
      <Surface padding="md" className="d-flex flex-column gap-4">
        <div className="row g-4 align-items-center">
          <div className="col-12 col-lg-5">
            <CreditProgressDonut
              locale={locale}
              actualCredits={s.actualCompletedCredits}
              projectedCredits={s.projectedCredits}
              targetCredits={s.targetCredits}
            />
          </div>

          <div className="col-12 col-lg-7">
            <div className="row g-3 border-start-lg ps-lg-3">
              <div className="col-6 col-sm-3">
                <div className="small fw-semibold" style={{ color: '#475569' }}>{isAr ? 'المنجز الفعلي' : 'Actual Completed'}</div>
                <div className="fs-4 fw-bold font-tabular mt-1" style={{ color: '#0F172A' }}>
                  {s.actualCompletedCredits}
                  {s.actualPercent !== null && (
                    <span className="small fw-normal ms-1" style={{ color: '#475569' }}>({s.actualPercent}%)</span>
                  )}
                </div>
              </div>
              <div className="col-6 col-sm-3">
                <div className="small fw-semibold" style={{ color: '#475569' }}>{isAr ? 'المتوقع' : 'Projected'}</div>
                <div className="fs-4 fw-bold font-tabular mt-1" style={{ color: '#1D4ED8' }}>
                  {s.projectedCredits}
                  {s.projectedPercent !== null && (
                    <span className="small fw-normal ms-1" style={{ color: '#475569' }}>({s.projectedPercent}%)</span>
                  )}
                </div>
              </div>
              <div className="col-6 col-sm-3">
                <div className="small fw-semibold" style={{ color: '#475569' }}>{isAr ? 'المتبقي للهدف' : 'Remaining'}</div>
                <div className="fs-4 fw-bold font-tabular mt-1" style={{ color: '#0F766E' }}>
                  {s.remainingCredits !== null ? s.remainingCredits : isAr ? 'غير محدد' : 'Unset'}
                </div>
              </div>
              <div className="col-6 col-sm-3">
                <div className="small fw-semibold" style={{ color: '#475569' }}>{isAr ? 'نقطة البداية' : 'Baseline'}</div>
                <div className="fs-4 fw-bold font-tabular mt-1" style={{ color: '#0F172A' }}>{s.baselineCompletedCredits}</div>
              </div>
            </div>
          </div>
        </div>

        {s.targetCredits !== null && (
          <div className="pt-3 border-top" style={{ borderColor: '#F1F5F9' }}>
            <div className="d-flex justify-content-between small font-tabular mb-2" style={{ color: '#475569' }}>
              <span>{isAr ? 'نسبة الإنجاز البصرية' : 'Completion Meter'}</span>
              <span>{s.visualBarPercent}%</span>
            </div>
            <div className="progress" style={{ height: 10, backgroundColor: '#E2E8F0' }}>
              <div className="progress-bar" style={{ width: `${s.visualBarPercent}%`, backgroundColor: '#1D4ED8' }} />
            </div>
            {s.actualPercent !== null && s.actualPercent >= 100 && (
              <div className="mt-3 d-flex align-items-center gap-2 small fw-medium" style={{ color: '#0F766E' }}>
                <CheckCircle2 size={16} className="flex-shrink-0" />
                <span>
                  {isAr
                    ? 'بلغت 100% من الساعات المستهدفة للمتابعة الشخصية (يرجى مراجعة جامعتك للاعتماد الرسمي).'
                    : 'Reached 100% of personal target credits (confirm official graduation with your university).'}
                </span>
              </div>
            )}
          </div>
        )}

        {data.terms.length > 0 && (
          <div className="pt-3 border-top" style={{ borderColor: '#F1F5F9' }}>
            <TermCreditsChart terms={data.terms} locale={locale} />
          </div>
        )}
      </Surface>

      {/* Settings & Add Term */}
      <div className="row g-4">
        <div className="col-12 col-lg-6">
          <Surface padding="md" className="h-100">
            <form onSubmit={handleSaveSettings} className="d-flex flex-column gap-3">
              <h2 className="small fw-bold mb-0" style={{ color: '#0F172A' }}>{isAr ? 'إعدادات الهدف ونقطة البداية' : 'Target & Baseline Settings'}</h2>
              <div className="row g-2">
                <div className="col-12 col-sm-6">
                  <label htmlFor="prog-target" className="form-label small fw-semibold mb-1">
                    {isAr ? 'إجمالي الساعات المستهدفة' : 'Target Credits'}
                  </label>
                  <input
                    id="prog-target"
                    type="number"
                    step="0.5"
                    min={1}
                    value={targetCredits}
                    onChange={(e) => setTargetCredits(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label htmlFor="prog-baseline" className="form-label small fw-semibold mb-1">
                    {isAr ? 'الساعات المنجزة قبل البدء (Baseline)' : 'Initial Completed Credits'}
                  </label>
                  <input
                    id="prog-baseline"
                    type="number"
                    step="0.5"
                    min={0}
                    value={initialCompleted}
                    onChange={(e) => setInitialCompleted(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label htmlFor="prog-base-year" className="form-label small fw-semibold mb-1">
                    {isAr ? 'سنة الحد الفاصل' : 'Baseline Cutoff Year'}
                  </label>
                  <input
                    id="prog-base-year"
                    type="number"
                    value={baselineYear}
                    onChange={(e) => setBaselineYear(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label htmlFor="prog-scale" className="form-label small fw-semibold mb-1">
                    {isAr ? 'مقياس المعدل' : 'Grading Scale'}
                  </label>
                  <select
                    id="prog-scale"
                    value={scale}
                    onChange={(e) => setScale(e.target.value as 'percentage' | 'gpa4')}
                    className="masar-select"
                  >
                    <option value="percentage">{isAr ? 'نسبة مئوية (100%)' : 'Percentage (0-100)'}</option>
                    <option value="gpa4">{isAr ? 'مقياس 4 نقاط' : '4.0 Scale'}</option>
                  </select>
                </div>
              </div>
              <div>
                <button type="submit" className="btn-masar-primary masar-touch-btn">
                  {isAr ? 'حفظ الإعدادات' : 'Save Settings'}
                </button>
              </div>
            </form>
          </Surface>
        </div>

        <div className="col-12 col-lg-6">
          <Surface padding="md" className="h-100">
            <form onSubmit={handleAddTerm} className="d-flex flex-column gap-3">
              <h2 className="small fw-bold mb-0" style={{ color: '#0F172A' }}>{isAr ? 'إضافة سجل فصل دراسي' : 'Log Academic Term'}</h2>
              <div className="row g-2">
                <div className="col-6 col-sm-4">
                  <label htmlFor="term-year" className="form-label small fw-semibold mb-1">{isAr ? 'السنة' : 'Year'}</label>
                  <input
                    id="term-year"
                    type="number"
                    required
                    value={termYear}
                    onChange={(e) => setTermYear(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
                <div className="col-6 col-sm-4">
                  <label htmlFor="term-code" className="form-label small fw-semibold mb-1">{isAr ? 'الفصل' : 'Term'}</label>
                  <select
                    id="term-code"
                    value={termCode}
                    onChange={(e) => setTermCode(e.target.value)}
                    className="masar-select"
                  >
                    <option value="fall">{isAr ? 'الفصل الأول' : 'Fall'}</option>
                    <option value="spring">{isAr ? 'الفصل الثاني' : 'Spring'}</option>
                    <option value="summer">{isAr ? 'الصيفي' : 'Summer'}</option>
                  </select>
                </div>
                <div className="col-6 col-sm-4">
                  <label htmlFor="term-state" className="form-label small fw-semibold mb-1">{isAr ? 'الحالة' : 'State'}</label>
                  <select
                    id="term-state"
                    value={trackingState}
                    onChange={(e) => setTrackingState(e.target.value as 'open' | 'closed')}
                    className="masar-select"
                  >
                    <option value="open">{isAr ? 'مفتوح' : 'Open'}</option>
                    <option value="closed">{isAr ? 'مغلق' : 'Closed'}</option>
                  </select>
                </div>
                <div className="col-6 col-sm-4">
                  <label htmlFor="term-reg" className="form-label small fw-semibold mb-1">{isAr ? 'المسجلة' : 'Registered'}</label>
                  <input
                    id="term-reg"
                    type="number"
                    step="0.5"
                    min={0}
                    value={regCredits}
                    onChange={(e) => setRegCredits(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
                <div className="col-6 col-sm-4">
                  <label htmlFor="term-comp" className="form-label small fw-semibold mb-1">{isAr ? 'المنجزة فعليًا' : 'Completed'}</label>
                  <input
                    id="term-comp"
                    type="number"
                    step="0.5"
                    min={0}
                    value={compCredits}
                    onChange={(e) => setCompCredits(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
                <div className="col-6 col-sm-4">
                  <label htmlFor="term-cumgpa" className="form-label small fw-semibold mb-1">{isAr ? 'التراكمي (اختياري)' : 'Cum GPA (Opt.)'}</label>
                  <input
                    id="term-cumgpa"
                    type="number"
                    step="0.01"
                    value={cumGpa}
                    onChange={(e) => setCumGpa(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
              </div>
              <div>
                <button type="submit" className="btn-masar-teal masar-touch-btn">
                  <Plus size={14} />
                  <span>{isAr ? 'إضافة الفصل للسجل' : 'Add Term Record'}</span>
                </button>
              </div>
            </form>
          </Surface>
        </div>
      </div>

      {/* Terms Table */}
      <Surface padding="md" className="table-responsive">
        <h2 className="small fw-bold mb-3" style={{ color: '#0F172A' }}>{isAr ? 'سجل الفصول الشخصية' : 'Personal Academic Terms'}</h2>
        {data.terms.length === 0 ? (
          <EmptyState companionMood="motivating" title={isAr ? 'لم يتم تسجيل فصول بعد.' : 'No terms logged yet.'} />
        ) : (
          <table className="table table-hover align-middle small mb-0">
            <thead>
              <tr style={{ color: '#475569' }}>
                <th className="text-start">{isAr ? 'السنة والفصل' : 'Year / Term'}</th>
                <th className="text-start">{isAr ? 'الحالة' : 'State'}</th>
                <th className="text-start">{isAr ? 'المسجلة' : 'Registered'}</th>
                <th className="text-start">{isAr ? 'المنجزة' : 'Completed'}</th>
                <th className="text-start">{isAr ? 'المعدل التراكمي' : 'Cum GPA'}</th>
                <th className="text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {data.terms.map((tm) => (
                <tr key={tm.id}>
                  <td className="font-tabular fw-semibold" style={{ color: '#0F172A' }}>
                    {tm.academic_year} · {translateEnum('termCode', tm.term_code, locale)}
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => void handleToggleTermState(tm.id, tm.tracking_state)}
                      className="btn btn-link p-0 small fw-semibold text-decoration-none"
                      style={{ color: '#1D4ED8' }}
                    >
                      {tm.tracking_state === 'open'
                        ? isAr
                          ? 'مفتوح (إغلاق)'
                          : 'Open (Close)'
                        : isAr
                        ? 'مغلق (إعادة فتح)'
                        : 'Closed (Reopen)'}
                    </button>
                  </td>
                  <td className="font-tabular">{tm.registered_credits ?? '—'}</td>
                  <td className="font-tabular">
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={tm.registered_credits ?? 40}
                      aria-label={isAr ? `الساعات المنجزة ${tm.academic_year}` : `Completed credits ${tm.academic_year}`}
                      value={compDrafts[tm.id] ?? (tm.completed_credits !== null ? String(tm.completed_credits) : '')}
                      onChange={(e) => setCompDrafts((prev) => ({ ...prev, [tm.id]: e.target.value }))}
                      onBlur={(e) => {
                        const raw = e.target.value.trim();
                        if (raw !== '' && Number(raw) !== tm.completed_credits) {
                          void handleUpdateCompleted(tm.id, Number(raw), tm.completed_credits);
                        }
                      }}
                      className="masar-input font-tabular"
                      style={{ width: 84, minHeight: 36 }}
                    />
                  </td>
                  <td className="font-tabular">{tm.cumulative_gpa ?? '—'}</td>
                  <td className="text-end">
                    <button
                      type="button"
                      onClick={() => void handleDeleteTerm(tm.id)}
                      aria-label={`${isAr ? 'حذف الفصل' : 'Delete term'} ${tm.academic_year}`}
                      className="btn-masar-danger-outline p-1"
                      style={{ minWidth: 36, minHeight: 36 }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Surface>
    </div>
  );
};
