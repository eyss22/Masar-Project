import React, { useEffect, useState } from 'react';
import { BookMarked, Check, Copy, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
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
  const [busyAction, setBusyAction] = useState<'clone' | 'term' | 'course' | null>(null);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);

  const [yearNumber, setYearNumber] = useState('1');
  const [termNumber, setTermNumber] = useState('1');
  const [termTitle, setTermTitle] = useState('');

  const [editingTermId, setEditingTermId] = useState<number | null>(null);
  const [editTermYear, setEditTermYear] = useState('1');
  const [editTermNumber, setEditTermNumber] = useState('1');
  const [editTermTitle, setEditTermTitle] = useState('');
  const [confirmDeleteTermId, setConfirmDeleteTermId] = useState<number | null>(null);

  const [selectedTermId, setSelectedTermId] = useState<string>('');
  const [courseName, setCourseName] = useState('');
  const [courseCredits, setCourseCredits] = useState('3');
  const [linkedLibCourseId, setLinkedLibCourseId] = useState('');

  const [editingCourseId, setEditingCourseId] = useState<number | null>(null);
  const [editCourseName, setEditCourseName] = useState('');
  const [editCourseCredits, setEditCourseCredits] = useState('3');
  const [editCourseLibId, setEditCourseLibId] = useState('');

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
    setConfirmOverwriteOpen(false);
    setBusyAction('clone');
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
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusyAction('term');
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
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveTermEdit = async (e: React.FormEvent, termId: number) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusyAction('term');
    try {
      await apiFetch(`/api/plans/terms/${termId}`, {
        method: 'PATCH',
        body: {
          yearNumber: Number(editTermYear),
          termNumber: Number(editTermNumber),
          title: editTermTitle,
        },
      });
      setEditingTermId(null);
      setNotice(isAr ? 'تم تحديث بيانات الفصل الدراسي.' : 'Term updated.');
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteTerm = async (termId: number) => {
    setError(null);
    setNotice(null);
    setConfirmDeleteTermId(null);
    setBusyAction('term');
    try {
      await apiFetch(`/api/plans/terms/${termId}`, { method: 'DELETE' });
      if (selectedTermId === String(termId)) setSelectedTermId('');
      setNotice(isAr ? 'تم حذف الفصل ومقرراته الشخصية.' : 'Term and its courses removed.');
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTermId) return;
    setError(null);
    setNotice(null);
    setBusyAction('course');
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
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveCourseEdit = async (e: React.FormEvent, courseId: number) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusyAction('course');
    try {
      await apiFetch(`/api/plans/courses/${courseId}`, {
        method: 'PATCH',
        body: {
          courseName: editCourseName,
          credits: Number(editCourseCredits),
          courseId: editCourseLibId ? Number(editCourseLibId) : null,
        },
      });
      setEditingCourseId(null);
      setNotice(isAr ? 'تم تحديث بيانات المقرر.' : 'Course updated.');
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusyAction(null);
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
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow={isAr ? `الساعات المخططة حاليًا: ${totalPlannedCredits} ساعة` : `Total Planned Credits: ${totalPlannedCredits}`}
        title={isAr ? 'خطتي الدراسية المرنة' : 'My Flexible Study Plan'}
        subtitle={
          isAr
            ? 'النسخة الشخصية مستقلة تمامًا عن الخطة المرجعية، ونسخ المقررات لا يمنح ساعات منجزة تلقائيًا.'
            : 'Your personal plan is independent of the reference plan. Planned courses do not count as completed credits.'
        }
        action={
          <div className="d-flex flex-wrap align-items-center gap-2">
            {data.referencePlan && (
              <>
                <button
                  type="button"
                  onClick={() => setShowReference((v) => !v)}
                  className="btn-masar-outline masar-touch-btn text-nowrap"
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
                  disabled={busyAction !== null}
                  onClick={() => {
                    if (data.personalPlan) {
                      setConfirmOverwriteOpen(true);
                    } else {
                      void handleCloneReference(data.referencePlan!.id);
                    }
                  }}
                  className="btn-masar-teal masar-touch-btn text-nowrap"
                >
                  {busyAction === 'clone' ? <Loader2 size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  <span>{isAr ? 'نسخ المرجع لخطتي' : 'Clone Reference Plan'}</span>
                </button>
              </>
            )}
            {!data.personalPlan && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleCloneReference(null)}
                className="btn-masar-primary masar-touch-btn text-nowrap"
              >
                {busyAction === 'clone' && <Loader2 size={14} aria-hidden="true" />}
                <span>{isAr ? 'إنشاء خطة يدوية' : 'Start Manual Plan'}</span>
              </button>
            )}
          </div>
        }
      />

      {confirmOverwriteOpen && data.referencePlan && (
        <div className="masar-banner masar-banner-warning d-flex flex-column gap-3">
          <div className="small fw-semibold" style={{ color: '#92400E' }}>
            {isAr
              ? 'لديك خطة شخصية حالية. استبدالها بالخطة المرجعية سيحذف الفصول والمقررات الشخصية الحالية.'
              : 'You already have a personal plan. Cloning the reference plan will replace your existing personal terms and courses.'}
          </div>
          <div className="d-flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleCloneReference(data.referencePlan!.id)}
              className="btn btn-sm fw-semibold text-white px-3"
              style={{ backgroundColor: '#B45309', minHeight: 40 }}
            >
              {isAr ? 'تأكيد الاستبدال بالخطة المرجعية' : 'Confirm Replace Personal Plan'}
            </button>
            <button type="button" onClick={() => setConfirmOverwriteOpen(false)} className="btn-masar-outline">
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}
      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      {showReference && data.referencePlan && (
        <Surface padding="md" className="d-flex flex-column gap-3">
          <div className="d-flex align-items-center justify-content-between border-bottom pb-3" style={{ borderColor: '#F1F5F9' }}>
            <h2 className="h6 fw-bold mb-0" style={{ color: '#0F172A' }}>
              {isAr
                ? `الخطة المرجعية — إصدار ${data.referencePlan.version} (${data.referencePlan.effective_year})`
                : `Reference Plan — Version ${data.referencePlan.version} (${data.referencePlan.effective_year})`}
            </h2>
            <span className="small font-tabular" style={{ color: '#475569' }}>
              {data.referencePlan.total_credits} {isAr ? 'ساعة' : 'cr'}
            </span>
          </div>
          <div className="row g-3">
            {data.referenceCourses.map((rc) => (
              <div key={rc.id} className="col-12 col-md-6 col-lg-4">
                <div className="py-2 border-bottom small d-flex align-items-center justify-content-between gap-2" style={{ borderColor: '#F1F5F9' }}>
                  <div className="min-w-0">
                    <div className="fw-semibold text-truncate" style={{ color: '#0F172A' }}>
                      {rc.code ? `${rc.code} · ` : ''}
                      {isAr ? rc.title_ar : rc.title_en}
                    </div>
                    <div className="font-tabular mt-1" style={{ color: '#475569', fontSize: '0.75rem' }}>
                      {isAr
                        ? `السنة ${rc.year_number} · الفصل ${rc.term_number}`
                        : `Year ${rc.year_number} · Term ${rc.term_number}`}
                    </div>
                  </div>
                  <span className="font-tabular fw-semibold flex-shrink-0" style={{ color: '#1D4ED8' }}>
                    {rc.credits} {isAr ? 'س' : 'cr'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Surface>
      )}

      {/* Forms: Add Empty Term + Add Personal Course */}
      <div className="row g-4">
        <div className="col-12 col-lg-6">
          <Surface padding="md" className="h-100">
            <form onSubmit={handleAddTerm} className="d-flex flex-column gap-3">
              <h2 className="small fw-bold mb-0" style={{ color: '#0F172A' }}>
                {isAr ? 'إضافة فصل دراسي جديد (يدعم الفصول الفارغة)' : 'Add New Term (Supports Empty Terms)'}
              </h2>
              <div className="row g-2">
                <div className="col-4">
                  <label htmlFor="plan-year" className="form-label small fw-semibold mb-1">
                    {isAr ? 'السنة' : 'Year'}
                  </label>
                  <input
                    id="plan-year"
                    type="number"
                    min={1}
                    max={10}
                    value={yearNumber}
                    onChange={(e) => setYearNumber(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
                <div className="col-4">
                  <label htmlFor="plan-term" className="form-label small fw-semibold mb-1">
                    {isAr ? 'الفصل' : 'Term'}
                  </label>
                  <input
                    id="plan-term"
                    type="number"
                    min={1}
                    max={4}
                    value={termNumber}
                    onChange={(e) => setTermNumber(e.target.value)}
                    className="masar-input font-tabular"
                  />
                </div>
                <div className="col-4">
                  <label htmlFor="plan-term-label" className="form-label small fw-semibold mb-1">
                    {isAr ? 'تسمية (اختياري)' : 'Label (Opt.)'}
                  </label>
                  <input
                    id="plan-term-label"
                    type="text"
                    value={termTitle}
                    onChange={(e) => setTermTitle(e.target.value)}
                    placeholder={isAr ? 'مثال: صيفي' : 'e.g. Summer'}
                    className="masar-input"
                  />
                </div>
              </div>
              <div>
                <button type="submit" disabled={busyAction !== null} className="btn-masar-primary masar-touch-btn">
                  {busyAction === 'term' ? <Loader2 size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                  <span>{isAr ? 'حفظ الفصل' : 'Add Term'}</span>
                </button>
              </div>
            </form>
          </Surface>
        </div>

        <div className="col-12 col-lg-6">
          <Surface padding="md" className="h-100">
            <form onSubmit={handleAddCourse} className="d-flex flex-column gap-3">
              <h2 className="small fw-bold mb-0" style={{ color: '#0F172A' }}>
                {isAr ? 'إضافة مقرر شخصي للخطة' : 'Add Personal Course'}
              </h2>
              <div className="row g-2">
                <div className="col-12 col-sm-6">
                  <label htmlFor="plan-target-term" className="form-label small fw-semibold mb-1">
                    {isAr ? 'الفصل المستهدف' : 'Target Term'}
                  </label>
                  <select
                    id="plan-target-term"
                    required
                    value={selectedTermId}
                    onChange={(e) => setSelectedTermId(e.target.value)}
                    className="masar-select"
                  >
                    <option value="">{isAr ? 'اختر فصلًا' : 'Select Term'}</option>
                    {data.terms.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title || `${isAr ? 'السنة' : 'Year'} ${t.year_number} · ${isAr ? 'الفصل' : 'Term'} ${t.term_number}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-12 col-sm-6">
                  <label htmlFor="plan-course-credits" className="form-label small fw-semibold mb-1">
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
                    className="masar-input font-tabular"
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label htmlFor="plan-course-name" className="form-label small fw-semibold mb-1">
                    {isAr ? 'اسم المقرر' : 'Course Name'}
                  </label>
                  <input
                    id="plan-course-name"
                    type="text"
                    required
                    value={courseName}
                    onChange={(e) => setCourseName(e.target.value)}
                    className="masar-input"
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label htmlFor="plan-lib-link" className="form-label small fw-semibold mb-1">
                    {isAr ? 'ربط بمقرر المكتبة (اختياري)' : 'Link Library Course (Opt.)'}
                  </label>
                  <select
                    id="plan-lib-link"
                    value={linkedLibCourseId}
                    onChange={(e) => setLinkedLibCourseId(e.target.value)}
                    className="masar-select"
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
              <div>
                <button
                  type="submit"
                  disabled={data.terms.length === 0 || busyAction !== null}
                  className="btn-masar-teal masar-touch-btn"
                >
                  {busyAction === 'course' ? <Loader2 size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                  <span>{isAr ? 'إضافة المقرر' : 'Add Course'}</span>
                </button>
              </div>
            </form>
          </Surface>
        </div>
      </div>

      {/* Personal Terms & Courses Grid */}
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
        <div className="row g-4">
          {data.terms.map((term) => {
            const termCourses = data.courses.filter((c) => c.personal_plan_term_id === term.id);
            const termCredits = termCourses.reduce((a, b) => a + b.credits, 0);
            const isEditingTerm = editingTermId === term.id;
            const isConfirmDeleteTerm = confirmDeleteTermId === term.id;
            return (
              <div key={term.id} className="col-12 col-md-6">
                <Surface padding="md" className="h-100">
                  {isEditingTerm ? (
                    <form onSubmit={(e) => void handleSaveTermEdit(e, term.id)} className="border-bottom pb-3 mb-2 d-flex flex-column gap-2" style={{ borderColor: '#E2E8F0' }}>
                      <div className="row g-2">
                        <div className="col-4">
                          <input
                            type="number"
                            min={1}
                            max={10}
                            aria-label={isAr ? 'السنة' : 'Year'}
                            value={editTermYear}
                            onChange={(e) => setEditTermYear(e.target.value)}
                            className="masar-input font-tabular"
                          />
                        </div>
                        <div className="col-4">
                          <input
                            type="number"
                            min={1}
                            max={4}
                            aria-label={isAr ? 'الفصل' : 'Term'}
                            value={editTermNumber}
                            onChange={(e) => setEditTermNumber(e.target.value)}
                            className="masar-input font-tabular"
                          />
                        </div>
                        <div className="col-4">
                          <input
                            type="text"
                            aria-label={isAr ? 'اسم الفصل' : 'Term title'}
                            value={editTermTitle}
                            onChange={(e) => setEditTermTitle(e.target.value)}
                            placeholder={isAr ? 'اسم الفصل' : 'Title'}
                            className="masar-input"
                          />
                        </div>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <button type="submit" disabled={busyAction !== null} className="btn-masar-primary">
                          <Check size={14} aria-hidden="true" />
                          <span>{isAr ? 'حفظ' : 'Save'}</span>
                        </button>
                        <button type="button" onClick={() => setEditingTermId(null)} className="btn-masar-outline">
                          <X size={14} aria-hidden="true" />
                          <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="d-flex align-items-center justify-content-between gap-2 border-bottom pb-3 mb-2" style={{ borderColor: '#E2E8F0' }}>
                      <h3 className="small fw-bold mb-0 min-w-0 text-truncate" style={{ color: '#0F172A' }}>
                        {term.title || `${isAr ? 'السنة' : 'Year'} ${term.year_number} · ${isAr ? 'الفصل' : 'Term'} ${term.term_number}`}
                      </h3>
                      <div className="d-flex align-items-center gap-1 flex-shrink-0">
                        <span className="small font-tabular fw-semibold me-1" style={{ color: '#475569' }}>
                          {termCredits} {isAr ? 'ساعة' : 'cr'}
                        </span>
                        <button
                          type="button"
                          aria-label={isAr ? `تعديل ${term.title || 'الفصل'}` : `Edit term ${term.year_number}.${term.term_number}`}
                          onClick={() => {
                            setEditingTermId(term.id);
                            setEditTermYear(String(term.year_number));
                            setEditTermNumber(String(term.term_number));
                            setEditTermTitle(term.title ?? '');
                            setConfirmDeleteTermId(null);
                          }}
                          className="btn-masar-outline p-1"
                          style={{ minWidth: 36, minHeight: 36 }}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={isAr ? `حذف ${term.title || 'الفصل'}` : `Delete term ${term.year_number}.${term.term_number}`}
                          onClick={() => setConfirmDeleteTermId(isConfirmDeleteTerm ? null : term.id)}
                          className="btn-masar-danger-outline p-1"
                          style={{ minWidth: 36, minHeight: 36 }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  )}

                  {isConfirmDeleteTerm && (
                    <div className="mb-3 masar-banner masar-banner-error d-flex flex-wrap align-items-center justify-content-between gap-2">
                      <span className="fw-medium">
                        {isAr ? 'حذف هذا الفصل وجميع مقرراته؟' : 'Delete this term and all its courses?'}
                      </span>
                      <div className="d-flex align-items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDeleteTerm(term.id)}
                          className="btn btn-danger btn-sm fw-semibold"
                        >
                          {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
                        </button>
                        <button type="button" onClick={() => setConfirmDeleteTermId(null)} className="btn-masar-outline">
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  )}

                  {termCourses.length === 0 ? (
                    <p className="small py-4 text-center mb-0" style={{ color: '#475569' }}>
                      {isAr ? 'فصل فارغ محفوظ — يمكنك إضافة مقررات إليه في أي وقت.' : 'Saved empty term — add courses anytime.'}
                    </p>
                  ) : (
                    <ul className="list-unstyled mb-0">
                      {termCourses.map((c, idx) => {
                        const isEditingCourse = editingCourseId === c.id;
                        return (
                          <li key={c.id} className={`py-3 ${idx > 0 ? 'border-top' : ''}`} style={{ borderColor: '#F1F5F9' }}>
                            {isEditingCourse ? (
                              <form onSubmit={(e) => void handleSaveCourseEdit(e, c.id)} className="d-flex flex-column gap-2">
                                <div className="row g-2">
                                  <div className="col-12 col-sm-8">
                                    <input
                                      type="text"
                                      required
                                      aria-label={isAr ? 'اسم المقرر' : 'Course name'}
                                      value={editCourseName}
                                      onChange={(e) => setEditCourseName(e.target.value)}
                                      className="masar-input"
                                    />
                                  </div>
                                  <div className="col-12 col-sm-4">
                                    <input
                                      type="number"
                                      step="0.5"
                                      min={0}
                                      max={30}
                                      required
                                      aria-label={isAr ? 'الساعات' : 'Credits'}
                                      value={editCourseCredits}
                                      onChange={(e) => setEditCourseCredits(e.target.value)}
                                      className="masar-input font-tabular"
                                    />
                                  </div>
                                </div>
                                <div className="d-flex flex-wrap align-items-center gap-2">
                                  <select
                                    aria-label={isAr ? 'ربط بمقرر المكتبة' : 'Link library course'}
                                    value={editCourseLibId}
                                    onChange={(e) => setEditCourseLibId(e.target.value)}
                                    className="masar-select flex-grow-1"
                                    style={{ minWidth: 160 }}
                                  >
                                    <option value="">{isAr ? 'بدون ربط' : 'No library link'}</option>
                                    {data.libraryCourses.map((lc) => (
                                      <option key={lc.id} value={lc.id}>
                                        {lc.code ? `${lc.code} - ` : ''}
                                        {isAr ? lc.title_ar : lc.title_en}
                                      </option>
                                    ))}
                                  </select>
                                  <button type="submit" disabled={busyAction !== null} className="btn-masar-teal">
                                    {isAr ? 'حفظ' : 'Save'}
                                  </button>
                                  <button type="button" onClick={() => setEditingCourseId(null)} className="btn-masar-outline">
                                    {isAr ? 'إلغاء' : 'Cancel'}
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <div className="d-flex align-items-center justify-content-between gap-2">
                                <div className="min-w-0">
                                  <div className="small fw-semibold text-truncate" style={{ color: '#0F172A' }}>{c.course_name}</div>
                                  <div className="small font-tabular d-flex flex-wrap align-items-center gap-2 mt-1" style={{ color: '#475569' }}>
                                    <span>{c.credits} {isAr ? 'ساعة' : 'cr'}</span>
                                    {(c.library_title_ar || c.library_title_en) && (
                                      <span className="d-inline-flex align-items-center gap-1" style={{ color: '#0F766E' }}>
                                        <BookMarked size={12} />
                                        {isAr ? c.library_title_ar : c.library_title_en}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="d-flex align-items-center gap-1 flex-shrink-0">
                                  {data.terms.length > 1 && (
                                    <select
                                      aria-label={isAr ? `نقل ${c.course_name}` : `Move ${c.course_name}`}
                                      value={c.personal_plan_term_id}
                                      onChange={(e) => void handleMoveCourse(c.id, Number(e.target.value))}
                                      className="masar-select w-auto"
                                      style={{ minHeight: 36, fontSize: '0.75rem' }}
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
                                    onClick={() => {
                                      setEditingCourseId(c.id);
                                      setEditCourseName(c.course_name);
                                      setEditCourseCredits(String(c.credits));
                                      setEditCourseLibId(c.course_id ? String(c.course_id) : '');
                                    }}
                                    aria-label={`${isAr ? 'تعديل' : 'Edit'} ${c.course_name}`}
                                    className="btn-masar-outline p-1"
                                    style={{ minWidth: 36, minHeight: 36 }}
                                  >
                                    <Pencil size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteCourse(c.id)}
                                    aria-label={`${isAr ? 'حذف' : 'Delete'} ${c.course_name}`}
                                    className="btn-masar-danger-outline p-1"
                                    style={{ minWidth: 36, minHeight: 36 }}
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Surface>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
