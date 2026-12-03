import React, { useEffect, useState } from 'react';
import { BookMarked, Copy, GraduationCap, Plus, Trash2 } from 'lucide-react';
import type { AcademicProfile, Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateError } from '../i18n/translations';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader, SubtleBanner, Surface } from './ui/DesignSystem';

interface PlanResponse {
  profile: AcademicProfile | null;
  referencePlan: { id: number; version: string; effective_year: number; total_credits: number } | null;
  referenceCourses: Array<{
    id: number;
    course_id: number;
    year_number: number;
    term_number: number;
    credits: number;
    code: string | null;
    title_ar: string;
    title_en: string;
  }>;
  personalPlan: { id: number; title: string; reference_plan_id: number | null } | null;
  terms: Array<{ id: number; year_number: number; term_number: number; title: string | null }>;
  courses: Array<{
    id: number;
    personal_plan_term_id: number;
    course_id: number | null;
    course_name: string;
    credits: number;
    library_title_ar: string | null;
    library_title_en: string | null;
  }>;
  libraryCourses: Array<{ id: number; code: string | null; title_ar: string; title_en: string }>;
}

export const AcademicPlanView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [data, setData] = useState<PlanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showReference, setShowReference] = useState(false);

  // Add Term form
  const [yearNumber, setYearNumber] = useState('1');
  const [termNumber, setTermNumber] = useState('1');
  const [termTitle, setTermTitle] = useState('');

  // Add Course form
  const [selectedTermId, setSelectedTermId] = useState<string>('');
  const [courseName, setCourseName] = useState('');
  const [courseCredits, setCourseCredits] = useState('3');
  const [linkedLibCourseId, setLinkedLibCourseId] = useState('');

  const loadPlans = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<PlanResponse>('/api/plans');
      setData(res);
      if (res.terms.length > 0 && !selectedTermId) {
        setSelectedTermId(String(res.terms[0].id));
      }
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlans();
  }, []);

  const handleCloneReference = async (refId: number | null) => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/plans/clone-reference', {
        method: 'POST',
        body: { referencePlanId: refId },
      });
      setNotice(
        refId
          ? isAr
            ? 'تم نسخ الخطة المرجعية إلى خطتك الشخصية المستقلة.'
            : 'Reference plan cloned into your independent personal plan.'
          : isAr
          ? 'تم إنشاء خطة دراسية يدوية جديدة.'
          : 'Manual personal plan created.'
      );
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleAddTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/plans/terms', {
        method: 'POST',
        body: { yearNumber: Number(yearNumber), termNumber: Number(termNumber), title: termTitle || null },
      });
      setTermTitle('');
      setNotice(isAr ? 'تمت إضافة الفصل الدراسي.' : 'Academic term added.');
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTermId) return;
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/plans/courses', {
        method: 'POST',
        body: {
          termId: Number(selectedTermId),
          courseName,
          credits: Number(courseCredits),
          courseId: linkedLibCourseId ? Number(linkedLibCourseId) : null,
        },
      });
      setCourseName('');
      setLinkedLibCourseId('');
      setNotice(isAr ? 'تمت إضافة المقرر للخطة.' : 'Course added to plan.');
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleMoveCourse = async (courseId: number, targetTermId: number) => {
    setError(null);
    try {
      await apiFetch(`/api/plans/courses/${courseId}`, {
        method: 'PATCH',
        body: { termId: targetTermId },
      });
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleDeleteCourse = async (courseId: number) => {
    setError(null);
    try {
      await apiFetch(`/api/plans/courses/${courseId}`, { method: 'DELETE' });
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) return <ErrorState locale={locale} message={loadError} onRetry={() => void loadPlans()} />;

  if (!data?.profile) {
    return (
      <Surface>
        <EmptyState
          companionMood="motivating"
          title={isAr ? 'أكمل التخصيص الأكاديمي أولًا' : 'Complete Academic Setup First'}
          description={
            isAr
              ? 'حدد درجتك وتخصصك من صفحة الملف الشخصي لإدارة خطتك الدراسية الشخصية.'
              : 'Please configure your academic context from your profile to manage your personal study plan.'
          }
        />
      </Surface>
    );
  }

  const totalPlannedCredits = data.courses.reduce((sum, c) => sum + (c.credits || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAr ? `الساعات المخططة حاليًا: ${totalPlannedCredits} ساعة` : `Total Planned Credits: ${totalPlannedCredits}`}
        title={isAr ? 'خطتي الدراسية المرنة' : 'My Flexible Study Plan'}
        subtitle={
          isAr
            ? 'النسخة الشخصية مستقلة تمامًا عن الخطة المرجعية، ونسخ المقررات لا يمنح ساعات منجزة تلقائيًا.'
            : 'Your personal plan is independent of the reference plan. Planned courses do not count as completed credits.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {data.referencePlan && (
              <>
                <button
                  type="button"
                  onClick={() => setShowReference((v) => !v)}
                  className="px-3.5 py-2 min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold hover:bg-[#F8FAFC] whitespace-nowrap"
                >
                  {showReference
                    ? isAr
                      ? 'إخفاء الخطة المرجعية'
                      : 'Hide Reference Plan'
                    : isAr
                    ? `استعراض الخطة المرجعية (${data.referencePlan.version})`
                    : `View Reference (${data.referencePlan.version})`}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCloneReference(data.referencePlan!.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{isAr ? 'نسخ المرجع لخطتي' : 'Clone Reference Plan'}</span>
                </button>
              </>
            )}
            {!data.personalPlan && (
              <button
                type="button"
                onClick={() => void handleCloneReference(null)}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-[#1E3A5F] text-white text-xs font-semibold hover:bg-[#152A45] whitespace-nowrap"
              >
                {isAr ? 'إنشاء خطة يدوية' : 'Start Manual Plan'}
              </button>
            )}
          </div>
        }
      />

      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}
      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      {showReference && data.referencePlan && (
        <Surface padding="md" className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3">
            <h2 className="text-base font-bold text-[#0F172A]">
              {isAr
                ? `الخطة المرجعية — إصدار ${data.referencePlan.version} (${data.referencePlan.effective_year})`
                : `Reference Plan — Version ${data.referencePlan.version} (${data.referencePlan.effective_year})`}
            </h2>
            <span className="text-xs font-tabular text-[#475569]">
              {data.referencePlan.total_credits} {isAr ? 'ساعة' : 'cr'}
            </span>
          </div>
          <div className="divide-y divide-[#F1F5F9] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6">
            {data.referenceCourses.map((rc) => (
              <div key={rc.id} className="py-2.5 text-xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-[#0F172A] truncate">
                    {rc.code ? `${rc.code} · ` : ''}
                    {isAr ? rc.title_ar : rc.title_en}
                  </div>
                  <div className="text-[#475569] font-tabular mt-0.5">
                    {isAr
                      ? `السنة ${rc.year_number} · الفصل ${rc.term_number}`
                      : `Year ${rc.year_number} · Term ${rc.term_number}`}
                  </div>
                </div>
                <span className="font-tabular text-[#1E3A5F] font-semibold shrink-0">
                  {rc.credits} {isAr ? 'س' : 'cr'}
                </span>
              </div>
            ))}
          </div>
        </Surface>
      )}

      {/* Forms: Add Empty Term + Add Personal Course */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Surface padding="md">
          <form onSubmit={handleAddTerm} className="space-y-3.5">
            <h2 className="text-sm font-bold text-[#0F172A]">
              {isAr ? 'إضافة فصل دراسي جديد (يدعم الفصول الفارغة)' : 'Add New Term (Supports Empty Terms)'}
            </h2>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="plan-year" className="block text-xs font-semibold mb-1">
                  {isAr ? 'السنة' : 'Year'}
                </label>
                <input
                  id="plan-year"
                  type="number"
                  min={1}
                  max={10}
                  value={yearNumber}
                  onChange={(e) => setYearNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
                />
              </div>
              <div>
                <label htmlFor="plan-term" className="block text-xs font-semibold mb-1">
                  {isAr ? 'الفصل' : 'Term'}
                </label>
                <input
                  id="plan-term"
                  type="number"
                  min={1}
                  max={4}
                  value={termNumber}
                  onChange={(e) => setTermNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
                />
              </div>
              <div>
                <label htmlFor="plan-term-label" className="block text-xs font-semibold mb-1">
                  {isAr ? 'تسمية (اختياري)' : 'Label (Opt.)'}
                </label>
                <input
                  id="plan-term-label"
                  type="text"
                  value={termTitle}
                  onChange={(e) => setTermTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#1E3A5F] text-white text-xs font-semibold hover:bg-[#152A45]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'حفظ الفصل' : 'Add Term'}</span>
            </button>
          </form>
        </Surface>

        <Surface padding="md">
          <form onSubmit={handleAddCourse} className="space-y-3.5">
            <h2 className="text-sm font-bold text-[#0F172A]">
              {isAr ? 'إضافة مقرر شخصي للخطة' : 'Add Personal Course'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="plan-target-term" className="block text-xs font-semibold mb-1">
                  {isAr ? 'الفصل المستهدف' : 'Target Term'}
                </label>
                <select
                  id="plan-target-term"
                  required
                  value={selectedTermId}
                  onChange={(e) => setSelectedTermId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                >
                  <option value="">{isAr ? 'اختر فصلًا' : 'Select Term'}</option>
                  {data.terms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title || `${isAr ? 'السنة' : 'Year'} ${t.year_number} · ${isAr ? 'الفصل' : 'Term'} ${t.term_number}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="plan-course-credits" className="block text-xs font-semibold mb-1">
                  {isAr ? 'الساعات' : 'Credits'}
                </label>
                <input
                  id="plan-course-credits"
                  type="number"
                  step="0.5"
                  min={0}
                  max={15}
                  required
                  value={courseCredits}
                  onChange={(e) => setCourseCredits(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
                />
              </div>
              <div>
                <label htmlFor="plan-course-name" className="block text-xs font-semibold mb-1">
                  {isAr ? 'اسم المقرر' : 'Course Name'}
                </label>
                <input
                  id="plan-course-name"
                  type="text"
                  required
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label htmlFor="plan-lib-link" className="block text-xs font-semibold mb-1">
                  {isAr ? 'ربط بمقرر المكتبة (اختياري)' : 'Link Library Course (Opt.)'}
                </label>
                <select
                  id="plan-lib-link"
                  value={linkedLibCourseId}
                  onChange={(e) => setLinkedLibCourseId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                >
                  <option value="">{isAr ? 'بدون ربط' : 'None'}</option>
                  {data.libraryCourses.map((lc) => (
                    <option key={lc.id} value={lc.id}>
                      {lc.code ? `${lc.code} - ` : ''}
                      {isAr ? lc.title_ar : lc.title_en}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={data.terms.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'إضافة المقرر' : 'Add Course'}</span>
            </button>
          </form>
        </Surface>
      </div>

      {/* Personal Terms & Courses Grid (Flat clean rows — zero nested cards) */}
      {data.terms.length === 0 ? (
        <Surface>
          <EmptyState
            companionMood="motivating"
            title={isAr ? 'لا توجد فصول في خطتك الشخصية بعد' : 'No terms in your personal plan yet'}
            description={
              isAr
                ? 'أضف فصلًا يدويًا أعلاه أو انسخ الخطة المرجعية لتخصصك لبدء الترتيب.'
                : 'Add a term manually above or clone your major’s reference plan to begin.'
            }
          />
        </Surface>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {data.terms.map((term) => {
            const termCourses = data.courses.filter((c) => c.personal_plan_term_id === term.id);
            const termCredits = termCourses.reduce((a, b) => a + b.credits, 0);
            return (
              <Surface key={term.id} padding="md">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 mb-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {term.title || `${isAr ? 'السنة' : 'Year'} ${term.year_number} · ${isAr ? 'الفصل' : 'Term'} ${term.term_number}`}
                  </h3>
                  <span className="text-xs font-tabular font-semibold text-[#475569]">
                    {termCredits} {isAr ? 'ساعة' : 'cr'}
                  </span>
                </div>

                {termCourses.length === 0 ? (
                  <p className="text-xs text-[#475569] py-6 text-center">
                    {isAr ? 'فصل فارغ محفوظ — يمكنك إضافة مقررات إليه في أي وقت.' : 'Saved empty term — add courses anytime.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9]">
                    {termCourses.map((c) => (
                      <li key={c.id} className="py-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#0F172A] truncate">{c.course_name}</div>
                          <div className="text-xs text-[#475569] font-tabular flex flex-wrap items-center gap-2 mt-0.5">
                            <span>{c.credits} {isAr ? 'ساعة' : 'cr'}</span>
                            {(c.library_title_ar || c.library_title_en) && (
                              <span className="inline-flex items-center gap-1 text-[#0F766E]">
                                <BookMarked className="w-3 h-3" />
                                {isAr ? c.library_title_ar : c.library_title_en}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {data.terms.length > 1 && (
                            <select
                              aria-label={isAr ? `نقل ${c.course_name}` : `Move ${c.course_name}`}
                              value={c.personal_plan_term_id}
                              onChange={(e) => void handleMoveCourse(c.id, Number(e.target.value))}
                              className="px-2 py-1.5 rounded-lg border border-[#CBD5E1] text-xs bg-white min-h-[44px] sm:min-h-[36px]"
                            >
                              {data.terms.map((tOpt) => (
                                <option key={tOpt.id} value={tOpt.id}>
                                  {tOpt.title || `Y${tOpt.year_number}T${tOpt.term_number}`}
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteCourse(c.id)}
                            aria-label={`${isAr ? 'حذف' : 'Delete'} ${c.course_name}`}
                            className="p-2 rounded-lg text-[#B91C1C] hover:bg-red-50 min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Surface>
            );
          })}
        </div>
      )}
    </div>
  );
};
