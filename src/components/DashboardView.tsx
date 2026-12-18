import React, { useEffect, useState } from 'react';
import {
  ArrowUpLeft,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Compass,
  Flame,
  GraduationCap,
  Minus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AcademicProfile, AuthUser, Locale, NavSection, SubscriptionSummary } from '../types/masar';
import type { CurrentTermCreditDistribution, GpaTrendSummary } from '../shared/academicMath';
import { t, translateEnum, translateError } from '../i18n/translations';
import { ApiError, apiFetch } from '../utils/api';
import { EmptyState, ErrorState, LoadingSkeleton, Surface } from './ui/DesignSystem';
import { CompanionBanner, type CompanionMood } from './ui/MasarCompanion';
import { CreditProgressDonut, CurrentTermLoadChart, GpaTrendChart } from './ui/AcademicCharts';

interface DashboardData {
  profile: AcademicProfile | null;
  subscription: SubscriptionSummary | null;
  progressSummary: {
    targetCredits: number | null;
    actualCompletedCredits: number;
    projectedCredits: number;
    remainingCredits: number | null;
    actualPercent: number | null;
    projectedPercent: number | null;
    visualBarPercent: number;
    exceedsTarget: boolean;
  } | null;
  lastReliableGpa: {
    value: number;
    scale: 'percentage' | 'gpa4';
    sourceLabel: string;
  } | null;
  gpaTrend: GpaTrendSummary;
  currentTermLoad: CurrentTermCreditDistribution;
  upcomingEvents: Array<{
    id: number;
    title: string;
    event_type: string;
    start_at: string | null;
    due_at: string | null;
    local_date: string | null;
    priority: string;
  }>;
  dailySummary: {
    totalXp: number;
    todayXp: number;
    todayQualifyingActivities: number;
    todayTargetActivities: number;
    todayGoalMet: boolean;
    currentStreak: number;
  };
  mascotMood: 'welcome' | 'streak' | 'exam_soon' | 'trial_ending';
  quickRecommendations: Array<{ id: number; title_ar: string; title_en: string; resource_type: string }>;
}

interface DashboardViewProps {
  locale: Locale;
  user: AuthUser;
  onNavigate: (section: NavSection) => void;
  onStartOnboarding: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  locale,
  user,
  onNavigate,
  onStartOnboarding,
}) => {
  const isAr = locale === 'ar';
  const strings = t(locale);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DashboardData>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error || !data) {
    return (
      <ErrorState
        locale={locale}
        message={error ?? (isAr ? 'تعذر تحميل لوحة الطالب.' : 'Failed to load dashboard.')}
        onRetry={() => void loadDashboard()}
      />
    );
  }

  const companionConfig: Record<
    DashboardData['mascotMood'],
    { mood: CompanionMood; tone: 'neutral' | 'success' | 'warning'; titleAr: string; titleEn: string; bodyAr: string; bodyEn: string }
  > = {
    welcome: {
      mood: data.dailySummary.todayGoalMet ? 'celebrating' : 'welcome',
      tone: data.dailySummary.todayGoalMet ? 'success' : 'neutral',
      titleAr: data.dailySummary.todayGoalMet
        ? 'أحسنت! أنجزت هدف اليوم بالكامل'
        : 'رفيق مسار يرافق يومك الدراسي',
      titleEn: data.dailySummary.todayGoalMet
        ? 'Well done — today’s study target is complete'
        : 'Rafiq MASAR is tracking your academic day',
      bodyAr: 'نظرة مباشرة على ساعاتك المنجزة، معدلك الموثوق، وأقرب المواعيد في خطتك.',
      bodyEn: 'A clear snapshot of completed credits, student-entered GPA, and upcoming calendar dates.',
    },
    streak: {
      mood: 'celebrating',
      tone: 'success',
      titleAr: `سلسلة منتظمة لمدة ${data.dailySummary.currentStreak} يوم`,
      titleEn: `${data.dailySummary.currentStreak}-day consistent study streak`,
      bodyAr: 'استمراريتك اليومية تبني تقدمًا حقيقيًا — حافظ على وتيرة هادئة ومستقرة.',
      bodyEn: 'Steady daily sessions add up — keep pacing at a sustainable rhythm.',
    },
    exam_soon: {
      mood: 'alert',
      tone: 'warning',
      titleAr: 'تنبيه: امتحان قريب في تقويمك',
      titleEn: 'Heads up: upcoming exam on your calendar',
      bodyAr: 'يمكنك مراجعة جدول الجلسات وتنظيم المراجعة من قسم التحليل والمراجعة.',
      bodyEn: 'Review your upcoming dates and schedule focused revision blocks in Study Analytics.',
    },
    trial_ending: {
      mood: 'alert',
      tone: 'warning',
      titleAr: 'تقترب نهاية فترة التجربة المجانية',
      titleEn: 'Your 21-day free trial is ending soon',
      bodyAr: 'تبقى جميع خططك الدراسية وساعاتك وبياناتك محفوظة ومتاحة للتصدير دائمًا.',
      bodyEn: 'All your academic plans, logs, and JSON exports remain safely preserved.',
    },
  };

  const activeCompanion = companionConfig[data.mascotMood];

  const contextLabel = data.profile
    ? isAr
      ? `${data.profile.programNameAr ?? data.profile.majorCustom ?? ''} · ${data.profile.universityNameAr ?? data.profile.universityCustom ?? ''}`
      : `${data.profile.programNameEn ?? data.profile.majorCustom ?? ''} · ${data.profile.universityNameEn ?? data.profile.universityCustom ?? ''}`
    : isAr
    ? 'لم يكتمل التخصيص الأكاديمي بعد'
    : 'Academic context not set yet';

  const ArrowIcon = isAr ? ArrowUpLeft : ArrowUpRight;
  const dailyPct = Math.min(
    100,
    Math.round((data.dailySummary.todayQualifyingActivities / Math.max(1, data.dailySummary.todayTargetActivities)) * 100)
  );

  return (
    <div className="d-flex flex-column gap-4">
      {/* Header Row */}
      <header className="masar-page-header d-flex flex-column flex-md-row align-items-start align-items-md-end justify-content-between gap-3">
        <div className="min-w-0">
          <div className="masar-eyebrow">{contextLabel}</div>
          <h1 className="masar-title">
            {isAr ? `مرحبًا، ${user.fullName}` : `Welcome back, ${user.fullName}`}
          </h1>
        </div>

        {!data.profile && (
          <div className="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
            <button type="button" onClick={onStartOnboarding} className="btn-masar-primary masar-touch-btn text-nowrap">
              {isAr ? 'إكمال التخصيص الأكاديمي' : 'Complete Academic Setup'}
            </button>
          </div>
        )}
      </header>

      {data.subscription?.accessState === 'expired' && (
        <CompanionBanner
          locale={locale}
          mood="resting"
          tone="warning"
          eyebrow={strings.expiredLabel}
          title={isAr ? 'بياناتك محفوظة بأمان ويمكنك تجديد الاشتراك في أي وقت' : 'Your academic records are safely preserved'}
          message={strings.expiredBannerText}
          action={
            <button type="button" onClick={() => onNavigate('subscription')} className="btn-masar-primary masar-touch-btn text-nowrap">
              {strings.renewNow}
            </button>
          }
        />
      )}

      {/* «رفيق مسار» Dynamic Companion Strip */}
      <CompanionBanner
        locale={locale}
        mood={activeCompanion.mood}
        tone={activeCompanion.tone}
        eyebrow={isAr ? 'رفيق مسار' : 'Rafiq MASAR'}
        title={isAr ? activeCompanion.titleAr : activeCompanion.titleEn}
        message={isAr ? activeCompanion.bodyAr : activeCompanion.bodyEn}
        action={
          data.mascotMood === 'trial_ending' ? (
            <button type="button" onClick={() => onNavigate('subscription')} className="btn-masar-primary masar-touch-btn text-nowrap">
              {strings.renewNow}
            </button>
          ) : data.mascotMood === 'exam_soon' ? (
            <button type="button" onClick={() => onNavigate('intelligence')} className="btn-masar-primary masar-touch-btn text-nowrap">
              {isAr ? 'تنظيم المراجعة' : 'Plan Review'}
            </button>
          ) : (
            <button type="button" onClick={() => onNavigate('daily')} className="btn-masar-outline masar-touch-btn text-nowrap">
              {isAr ? 'سجل اليوم' : 'Daily Habits'}
            </button>
          )
        }
      />

      {/* Unified 3-Column Visual KPI Strip with SVG Credit Ring */}
      <section className="masar-surface overflow-hidden">
        <div className="row g-0">
          {/* Credits Progress Ring (5 cols) */}
          <div className="col-12 col-lg-5 p-4 d-flex flex-column justify-content-between gap-3 border-bottom border-lg-bottom-0">
            <div>
              <div className="small fw-semibold mb-3" style={{ color: '#475569' }}>
                {isAr ? 'التقدم الأكاديمي (الساعات المعتمدة)' : 'Academic Credit Progress'}
              </div>
              {data.progressSummary ? (
                <CreditProgressDonut
                  locale={locale}
                  actualCredits={data.progressSummary.actualCompletedCredits}
                  projectedCredits={data.progressSummary.projectedCredits}
                  targetCredits={data.progressSummary.targetCredits}
                />
              ) : (
                <div className="small py-3" style={{ color: '#475569' }}>{strings.notSet}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="btn btn-link text-decoration-none pt-3 px-0 border-top small fw-semibold d-flex align-items-center justify-content-between"
              style={{ color: '#1D4ED8', borderColor: '#F1F5F9', minHeight: 40 }}
            >
              <span>{isAr ? 'تفاصيل التقدم الأكاديمي' : 'View Academic Progress'}</span>
              <ArrowIcon size={14} />
            </button>
          </div>

          {/* Last Reliable Student-Entered GPA (3 cols) */}
          <div
            className="col-12 col-lg-3 p-4 d-flex flex-column justify-content-between border-top border-lg-top-0 border-lg-start"
            style={{ borderColor: '#E2E8F0' }}
          >
            <div>
              <div className="small fw-semibold mb-2" style={{ color: '#475569' }}>
                {isAr ? 'آخر معدل موثوق (مدخل من الطالب)' : 'Last Reliable Student GPA'}
              </div>
              {data.lastReliableGpa ? (
                <>
                  <div dir="ltr" className="fs-2 fw-bold font-tabular d-inline-block" style={{ color: '#0F172A' }}>
                    {data.lastReliableGpa.value}
                    {data.lastReliableGpa.scale === 'percentage' ? (
                      <span>%</span>
                    ) : (
                      <span className="small fw-normal ms-1" style={{ color: '#475569' }}>/ 4.00</span>
                    )}
                  </div>
                  <div className="small mt-2" style={{ color: '#475569', lineHeight: 1.6 }}>
                    {strings.studentEnteredNote} ·{' '}
                    {(() => {
                      const src = data.lastReliableGpa.sourceLabel;
                      if (src === 'baseline') {
                        return isAr ? 'معدل مبدئي مُدخل' : 'Initial baseline';
                      }
                      const parts = src.split(' · ');
                      if (parts.length === 2) {
                        return `${parts[0]} · ${translateEnum('termCode', parts[1], locale)}`;
                      }
                      return src;
                    })()}
                  </div>
                </>
              ) : (
                <>
                  <div className="h5 fw-bold mb-1" style={{ color: '#475569' }}>{strings.notSet}</div>
                  <div className="small" style={{ color: '#475569' }}>
                    {isAr ? 'لا يُعرض صفر عند غياب المعدل الفعلي.' : 'Unknown GPA is never shown as 0.'}
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('gpa')}
              className="btn btn-link text-decoration-none mt-3 pt-3 px-0 border-top small fw-semibold d-flex align-items-center justify-content-between"
              style={{ color: '#0F766E', borderColor: '#F1F5F9', minHeight: 40 }}
            >
              <span>{isAr ? 'فتح حاسبة المعدل' : 'Open GPA Calculator'}</span>
              <ArrowIcon size={14} aria-hidden="true" />
            </button>
          </div>

          {/* Daily MASAR Summary (4 cols) */}
          <div
            className="col-12 col-lg-4 p-4 d-flex flex-column justify-content-between border-top border-lg-top-0 border-lg-start"
            style={{ borderColor: '#E2E8F0' }}
          >
            <div>
              <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                <span className="small fw-semibold" style={{ color: '#475569' }}>{strings.navDaily}</span>
                <span className="d-inline-flex align-items-center gap-1 small font-tabular fw-semibold" style={{ color: '#B45309' }}>
                  <Flame size={14} aria-hidden="true" />
                  {data.dailySummary.currentStreak} {isAr ? 'يوم' : 'd'}
                </span>
              </div>
              <div className="d-flex align-items-baseline justify-content-between gap-3">
                <div dir="ltr" className="fs-2 fw-bold font-tabular" style={{ color: '#0F172A' }}>{data.dailySummary.totalXp} XP</div>
                <div className="small font-tabular" style={{ color: '#475569' }}>
                  {isAr
                    ? `اليوم: ${data.dailySummary.todayQualifyingActivities} / ${data.dailySummary.todayTargetActivities}`
                    : `Today: ${data.dailySummary.todayQualifyingActivities} / ${data.dailySummary.todayTargetActivities}`}
                </div>
              </div>
              <div className="progress mt-3" style={{ height: 8, backgroundColor: '#E2E8F0' }}>
                <div className="progress-bar" style={{ width: `${dailyPct}%`, backgroundColor: '#0F766E' }} />
              </div>
              <div className="small mt-2 font-tabular" style={{ color: '#475569' }}>
                {isAr ? `نقاط اليوم المكتسبة: ${data.dailySummary.todayXp} XP` : `Earned today: ${data.dailySummary.todayXp} XP`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('daily')}
              className="btn btn-link text-decoration-none mt-3 pt-3 px-0 border-top small fw-semibold d-flex align-items-center justify-content-between"
              style={{ color: '#1D4ED8', borderColor: '#F1F5F9', minHeight: 40 }}
            >
              <span>{isAr ? 'متابعة النشاط اليومي' : 'Open Daily MASAR'}</span>
              <ArrowIcon size={14} />
            </button>
          </div>
        </div>
      </section>

      {/* Quick Analytics Summary: Historical GPA Trend + Current Term Credit Load */}
      <section aria-label={isAr ? 'ملخص التحليلات السريع' : 'Quick Analytics Summary'} className="masar-surface overflow-hidden">
        <div className="row g-0">
          {/* Historical GPA Trend (7 cols) */}
          <div className="col-12 col-lg-7 p-4 d-flex flex-column justify-content-between gap-3">
            <div className="d-flex align-items-start justify-content-between gap-2 pb-3 border-bottom" style={{ borderColor: '#F1F5F9' }}>
              <div className="min-w-0">
                <h2 className="h6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                  {isAr ? 'ملخص التحليلات: مسار المعدل التاريخي' : 'Quick Analytics: Historical GPA Trend'}
                </h2>
                <div className="small mt-1 d-flex flex-wrap align-items-center gap-2" style={{ color: '#475569' }}>
                  {data.gpaTrend.delta !== null ? (
                    <>
                      <span
                        className="d-inline-flex align-items-center gap-1 fw-semibold"
                        style={{
                          color:
                            data.gpaTrend.direction === 'up'
                              ? '#0F766E'
                              : data.gpaTrend.direction === 'down'
                              ? '#B91C1C'
                              : '#475569',
                        }}
                      >
                        {data.gpaTrend.direction === 'up' ? (
                          <TrendingUp size={14} aria-hidden="true" />
                        ) : data.gpaTrend.direction === 'down' ? (
                          <TrendingDown size={14} aria-hidden="true" />
                        ) : (
                          <Minus size={14} aria-hidden="true" />
                        )}
                        <span dir="ltr" className="font-tabular">
                          {data.gpaTrend.delta > 0 ? `+${data.gpaTrend.delta}` : data.gpaTrend.delta}
                          {data.gpaTrend.scale === 'percentage' ? '%' : ''}
                        </span>
                        <span>
                          {data.gpaTrend.direction === 'up'
                            ? isAr
                              ? 'تحسن'
                              : 'up'
                            : data.gpaTrend.direction === 'down'
                            ? isAr
                              ? 'تراجع'
                              : 'down'
                            : isAr
                            ? 'مستقر'
                            : 'steady'}
                        </span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{isAr ? 'مقارنة بالسجل السابق' : 'vs previous record'}</span>
                    </>
                  ) : data.gpaTrend.points.length === 1 ? (
                    <span>
                      {isAr
                        ? 'سجل واحد حتى الآن · أضف فصلاً جديداً لإظهار المسار'
                        : 'Single record logged · add another term to plot change'}
                    </span>
                  ) : (
                    <span>{isAr ? 'لا توجد سجلات معدل مدخلة بعد' : 'No student-entered GPA history yet'}</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('gpa')}
                className="btn btn-link text-decoration-none p-1 small fw-semibold text-nowrap flex-shrink-0 d-inline-flex align-items-center gap-1"
                style={{ color: '#1D4ED8', minHeight: 38 }}
              >
                <span>{isAr ? 'حاسبة المعدل' : 'GPA Calculator'}</span>
                <ArrowIcon size={14} aria-hidden="true" />
              </button>
            </div>

            {data.gpaTrend.points.length > 0 ? (
              <GpaTrendChart summary={data.gpaTrend} locale={locale} />
            ) : (
              <EmptyState
                companionMood="motivating"
                title={isAr ? 'ابدأ بتوثيق مسار معدلك' : 'Start tracking your GPA history'}
                description={
                  isAr
                    ? 'أدخل معدلك المبدئي أو احسب درجات فصلك لتظهر لك نقطة البداية والمسار عبر الفصول.'
                    : 'Enter your baseline GPA or save a semester calculation to track your trend over time.'
                }
                action={
                  <button type="button" onClick={() => onNavigate('gpa')} className="btn-masar-outline masar-touch-btn">
                    {isAr ? 'تسجيل أو حساب المعدل' : 'Record or Calculate GPA'}
                  </button>
                }
              />
            )}
          </div>

          {/* Current Term Credit Load Distribution (5 cols) */}
          <div
            className="col-12 col-lg-5 p-4 d-flex flex-column justify-content-between gap-3 border-top border-lg-top-0 border-lg-start"
            style={{ borderColor: '#E2E8F0' }}
          >
            <div className="d-flex align-items-start justify-content-between gap-2 pb-3 border-bottom" style={{ borderColor: '#F1F5F9' }}>
              <div className="min-w-0">
                <h2 className="h6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                  {isAr ? 'توزيع عبء الفصل الحالي' : 'Current Term Credit Load'}
                </h2>
                <div className="small mt-1 d-flex flex-wrap align-items-center gap-2" style={{ color: '#475569' }}>
                  <span>
                    {data.currentTermLoad.termLabel ||
                      (data.currentTermLoad.yearNumber && data.currentTermLoad.termNumber
                        ? isAr
                          ? `السنة ${data.currentTermLoad.yearNumber} · الفصل ${data.currentTermLoad.termNumber}`
                          : `Year ${data.currentTermLoad.yearNumber} · Term ${data.currentTermLoad.termNumber}`
                        : isAr
                        ? 'الفصل الحالي'
                        : 'Current Term')}
                  </span>
                  {data.currentTermLoad.effectiveLoadCredits > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-tabular fw-semibold" style={{ color: '#152033' }}>
                        {data.currentTermLoad.effectiveLoadCredits} {isAr ? 'ساعة' : 'cr'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className="fw-semibold"
                        style={{
                          color:
                            data.currentTermLoad.loadBand === 'heavy'
                              ? '#B45309'
                              : data.currentTermLoad.loadBand === 'balanced'
                              ? '#0F766E'
                              : '#475569',
                        }}
                      >
                        {data.currentTermLoad.loadBand === 'heavy'
                          ? isAr
                            ? 'عبء مكثف'
                            : 'Heavy load'
                          : data.currentTermLoad.loadBand === 'balanced'
                          ? isAr
                            ? 'عبء متوازن'
                            : 'Balanced load'
                          : isAr
                          ? 'عبء خفيف'
                          : 'Light load'}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('plan')}
                className="btn btn-link text-decoration-none p-1 small fw-semibold text-nowrap flex-shrink-0 d-inline-flex align-items-center gap-1"
                style={{ color: '#0F766E', minHeight: 38 }}
              >
                <span>{isAr ? 'تعديل الخطة' : 'Edit Plan'}</span>
                <ArrowIcon size={14} aria-hidden="true" />
              </button>
            </div>

            {data.currentTermLoad.effectiveLoadCredits > 0 ? (
              <CurrentTermLoadChart distribution={data.currentTermLoad} locale={locale} />
            ) : (
              <EmptyState
                companionMood="resting"
                title={isAr ? 'لا توجد مقررات مضافة للفصل الحالي' : 'No current term courses yet'}
                description={
                  isAr
                    ? 'أضف مقرراتك وساعاتها في خطتي الدراسية لعرض توزيع العبء الفصلي هنا.'
                    : 'Add courses and credits in My Study Plan to visualize your term credit load.'
                }
                action={
                  <button type="button" onClick={() => onNavigate('plan')} className="btn-masar-outline masar-touch-btn">
                    {isAr ? 'إضافة مقررات الفصل' : 'Add Term Courses'}
                  </button>
                }
              />
            )}
          </div>
        </div>
      </section>

      {/* Lower Asymmetric Workspace Split */}
      <section className="row g-4">
        <div className="col-12 col-lg-7">
          <Surface padding="md" className="h-100">
            <div className="d-flex align-items-center justify-content-between pb-3 border-bottom mb-2" style={{ borderColor: '#F1F5F9' }}>
              <h2 className="h6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                {isAr ? 'أهم المهام والمواعيد القادمة' : 'Upcoming Schedule & Tasks'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="btn btn-link text-decoration-none p-1 small fw-semibold text-nowrap"
                style={{ color: '#1D4ED8', minHeight: 38 }}
              >
                {isAr ? 'فتح التقويم' : 'Open Calendar'}
              </button>
            </div>

            {data.upcomingEvents.length === 0 ? (
              <EmptyState
                companionMood="resting"
                title={isAr ? 'لا توجد مواعيد قادمة غير مكتملة حاليًا.' : 'No upcoming incomplete events right now.'}
                action={
                  <button type="button" onClick={() => onNavigate('calendar')} className="btn-masar-outline masar-touch-btn">
                    {isAr ? 'إضافة موعد جديد' : 'Add Calendar Event'}
                  </button>
                }
              />
            ) : (
              <ul className="list-unstyled mb-0">
                {data.upcomingEvents.map((ev, idx) => (
                  <li
                    key={ev.id}
                    className={`py-3 d-flex align-items-center justify-content-between gap-3 ${idx > 0 ? 'border-top' : ''}`}
                    style={{ borderColor: '#F1F5F9' }}
                  >
                    <div className="min-w-0">
                      <div className="small fw-semibold text-truncate" style={{ color: '#0F172A' }}>{ev.title}</div>
                      <div className="small mt-1 d-flex flex-wrap align-items-center gap-2" style={{ color: '#475569' }}>
                        <span>{translateEnum('eventType', ev.event_type, locale)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-tabular">{ev.local_date ?? (ev.start_at || ev.due_at || '').slice(0, 10)}</span>
                        <span aria-hidden="true">·</span>
                        <span style={ev.priority === 'high' ? { color: '#B91C1C', fontWeight: 600 } : undefined}>
                          {translateEnum('priority', ev.priority, locale)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('calendar')}
                      className="btn-masar-outline flex-shrink-0"
                    >
                      {isAr ? 'عرض' : 'View'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        </div>

        <div className="col-12 col-lg-5 d-flex flex-column gap-4">
          <Surface padding="md">
            <h2 className="h6 fw-bold pb-3 border-bottom mb-3" style={{ color: '#0F172A', borderColor: '#F1F5F9' }}>
              {isAr ? 'وصول سريع' : 'Quick Access'}
            </h2>
            <div className="row g-2">
              {[
                { sec: 'plan' as NavSection, label: strings.navPlan, icon: <GraduationCap size={16} /> },
                { sec: 'library' as NavSection, label: strings.navLibrary, icon: <BookOpen size={16} /> },
                { sec: 'calendar' as NavSection, label: strings.navCalendar, icon: <Calendar size={16} /> },
                { sec: 'explore' as NavSection, label: strings.navExplore, icon: <Compass size={16} /> },
              ].map((s) => (
                <div key={s.sec} className="col-6">
                  <button
                    type="button"
                    onClick={() => onNavigate(s.sec)}
                    className="btn-masar-outline w-100 justify-content-start masar-touch-btn"
                  >
                    <span className="flex-shrink-0" style={{ color: '#1D4ED8' }}>{s.icon}</span>
                    <span className="text-truncate">{s.label}</span>
                  </button>
                </div>
              ))}
            </div>
          </Surface>

          <Surface padding="md">
            <div className="d-flex align-items-center justify-content-between pb-3 border-bottom mb-1" style={{ borderColor: '#F1F5F9' }}>
              <h2 className="h6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                {isAr ? 'مصادر مقترحة لك' : 'Suggested Resources'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('intelligence')}
                className="btn btn-link text-decoration-none p-1 small fw-semibold text-nowrap"
                style={{ color: '#0F766E', minHeight: 38 }}
              >
                {isAr ? 'المزيد' : 'More'}
              </button>
            </div>
            <ul className="list-unstyled mb-0">
              {data.quickRecommendations.map((r, idx) => (
                <li
                  key={r.id}
                  className={`small d-flex align-items-center justify-content-between gap-2 py-2 ${idx > 0 ? 'border-top' : ''}`}
                  style={{ color: '#0F172A', borderColor: '#F1F5F9' }}
                >
                  <span className="text-truncate fw-medium">{isAr ? r.title_ar : r.title_en}</span>
                  <span className="flex-shrink-0" style={{ color: '#475569' }}>{translateEnum('resourceType', r.resource_type, locale)}</span>
                </li>
              ))}
            </ul>
          </Surface>
        </div>
      </section>
    </div>
  );
};
