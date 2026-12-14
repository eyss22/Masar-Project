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
    <div className="space-y-6">
      {/* Header Row */}
      <header className="pb-5 border-b border-[#DCE6F2] flex flex-col md:flex-row items-start md:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#0F766E] mb-1">{contextLabel}</div>
          <h1 className="text-2xl lg:text-[26px] font-bold tracking-tight text-[#152033]">
            {isAr ? `مرحبًا، ${user.fullName}` : `Welcome back, ${user.fullName}`}
          </h1>
        </div>

        {!data.profile && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onStartOnboarding}
              className="px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] whitespace-nowrap"
            >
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
            <button
              type="button"
              onClick={() => onNavigate('subscription')}
              className="px-3.5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] whitespace-nowrap min-h-[44px] sm:min-h-[36px]"
            >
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
            <button
              type="button"
              onClick={() => onNavigate('subscription')}
              className="px-3.5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] whitespace-nowrap min-h-[44px] sm:min-h-[36px]"
            >
              {strings.renewNow}
            </button>
          ) : data.mascotMood === 'exam_soon' ? (
            <button
              type="button"
              onClick={() => onNavigate('intelligence')}
              className="px-3.5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] whitespace-nowrap min-h-[44px] sm:min-h-[36px]"
            >
              {isAr ? 'تنظيم المراجعة' : 'Plan Review'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('daily')}
              className="px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-[#0F172A] text-xs font-semibold hover:bg-[#F1F5F9] whitespace-nowrap min-h-[44px] sm:min-h-[36px]"
            >
              {isAr ? 'سجل اليوم' : 'Daily Habits'}
            </button>
          )
        }
      />

      {/* Unified 3-Column Visual KPI Strip with SVG Credit Ring */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-[#E2E8F0]">
        {/* Credits Progress Ring (5 cols) */}
        <div className="lg:col-span-5 p-5 lg:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#475569] mb-4">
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
              <div className="text-sm text-[#475569] py-4">{strings.notSet}</div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('progress')}
            className="pt-3 border-t border-[#F1F5F9] text-xs font-semibold text-[#1D4ED8] flex items-center justify-between hover:underline min-h-[44px] sm:min-h-[36px]"
          >
            <span>{isAr ? 'تفاصيل التقدم الأكاديمي' : 'View Academic Progress'}</span>
            <ArrowIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Last Reliable Student-Entered GPA (3 cols) */}
        <div className="lg:col-span-3 p-5 lg:p-6 flex flex-col justify-between">
          <div>
            <div className="text-xs font-semibold text-[#475569] mb-2.5">
              {isAr ? 'آخر معدل موثوق (مدخل من الطالب)' : 'Last Reliable Student GPA'}
            </div>
            {data.lastReliableGpa ? (
              <>
                <div dir="ltr" className="text-3xl font-bold font-tabular text-[#0F172A] inline-block">
                  {data.lastReliableGpa.value}
                  {data.lastReliableGpa.scale === 'percentage' ? (
                    <span>%</span>
                  ) : (
                    <span className="text-sm font-normal text-[#475569] ms-1">/ 4.00</span>
                  )}
                </div>
                <div className="text-xs text-[#475569] mt-2.5 leading-relaxed">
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
                <div className="text-xl font-bold text-[#475569]">{strings.notSet}</div>
                <div className="text-xs text-[#475569] mt-1.5">
                  {isAr ? 'لا يُعرض صفر عند غياب المعدل الفعلي.' : 'Unknown GPA is never shown as 0.'}
                </div>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('gpa')}
            className="mt-4 pt-3 border-t border-[#F1F5F9] text-xs font-semibold text-[#0F766E] flex items-center justify-between hover:underline min-h-[44px] sm:min-h-[36px]"
          >
            <span>{isAr ? 'فتح حاسبة المعدل' : 'Open GPA Calculator'}</span>
            <ArrowIcon className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Daily MASAR Summary (4 cols) */}
        <div className="lg:col-span-4 p-5 lg:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-semibold text-[#475569]">{strings.navDaily}</span>
              <span className="inline-flex items-center gap-1 text-xs font-tabular font-semibold text-[#B45309]">
                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                {data.dailySummary.currentStreak} {isAr ? 'يوم' : 'd'}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <div dir="ltr" className="text-3xl font-bold font-tabular text-[#0F172A]">{data.dailySummary.totalXp} XP</div>
              <div className="text-xs font-tabular text-[#475569]">
                {isAr
                  ? `اليوم: ${data.dailySummary.todayQualifyingActivities} / ${data.dailySummary.todayTargetActivities}`
                  : `Today: ${data.dailySummary.todayQualifyingActivities} / ${data.dailySummary.todayTargetActivities}`}
              </div>
            </div>
            <div className="w-full h-2 rounded-full bg-[#E2E8F0] mt-3.5 overflow-hidden">
              <div className="h-full bg-[#0F766E] rounded-full" style={{ width: `${dailyPct}%` }} />
            </div>
            <div className="text-xs text-[#475569] mt-2 font-tabular">
              {isAr ? `نقاط اليوم المكتسبة: ${data.dailySummary.todayXp} XP` : `Earned today: ${data.dailySummary.todayXp} XP`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('daily')}
            className="mt-4 pt-3 border-t border-[#F1F5F9] text-xs font-semibold text-[#1D4ED8] flex items-center justify-between hover:underline min-h-[44px] sm:min-h-[36px]"
          >
            <span>{isAr ? 'متابعة النشاط اليومي' : 'Open Daily MASAR'}</span>
            <ArrowIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Quick Analytics Summary: Historical GPA Trend + Current Term Credit Load */}
      <section
        aria-label={isAr ? 'ملخص التحليلات السريع' : 'Quick Analytics Summary'}
        className="bg-white border border-[#E2E8F0] rounded-xl grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-[#E2E8F0]"
      >
        {/* Historical GPA Trend (7 cols) */}
        <div className="lg:col-span-7 p-5 lg:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#0F172A]">
                {isAr ? 'ملخص التحليلات: مسار المعدل التاريخي' : 'Quick Analytics: Historical GPA Trend'}
              </h2>
              <div className="text-xs text-[#475569] mt-1 flex flex-wrap items-center gap-2">
                {data.gpaTrend.delta !== null ? (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        data.gpaTrend.direction === 'up'
                          ? 'text-[#0F766E]'
                          : data.gpaTrend.direction === 'down'
                          ? 'text-[#B91C1C]'
                          : 'text-[#475569]'
                      }`}
                    >
                      {data.gpaTrend.direction === 'up' ? (
                        <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : data.gpaTrend.direction === 'down' ? (
                        <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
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
              className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1 min-h-[40px] sm:min-h-[36px] px-1"
            >
              <span>{isAr ? 'حاسبة المعدل' : 'GPA Calculator'}</span>
              <ArrowIcon className="w-3.5 h-3.5" aria-hidden="true" />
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
                <button
                  type="button"
                  onClick={() => onNavigate('gpa')}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  {isAr ? 'تسجيل أو حساب المعدل' : 'Record or Calculate GPA'}
                </button>
              }
            />
          )}
        </div>

        {/* Current Term Credit Load Distribution (5 cols) */}
        <div className="lg:col-span-5 p-5 lg:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#0F172A]">
                {isAr ? 'توزيع عبء الفصل الحالي' : 'Current Term Credit Load'}
              </h2>
              <div className="text-xs text-[#475569] mt-1 flex flex-wrap items-center gap-1.5">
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
                    <span className="font-tabular font-semibold text-[#152033]">
                      {data.currentTermLoad.effectiveLoadCredits} {isAr ? 'ساعة' : 'cr'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        data.currentTermLoad.loadBand === 'heavy'
                          ? 'text-[#B45309]'
                          : data.currentTermLoad.loadBand === 'balanced'
                          ? 'text-[#0F766E]'
                          : 'text-[#475569]'
                      }`}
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
              className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1 min-h-[40px] sm:min-h-[36px] px-1"
            >
              <span>{isAr ? 'تعديل الخطة' : 'Edit Plan'}</span>
              <ArrowIcon className="w-3.5 h-3.5" aria-hidden="true" />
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
                <button
                  type="button"
                  onClick={() => onNavigate('plan')}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  {isAr ? 'إضافة مقررات الفصل' : 'Add Term Courses'}
                </button>
              }
            />
          )}
        </div>
      </section>

      {/* Lower Asymmetric Workspace Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Surface padding="md" className="lg:col-span-7">
          <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] mb-2">
            <h2 className="text-base font-bold text-[#0F172A]">
              {isAr ? 'أهم المهام والمواعيد القادمة' : 'Upcoming Schedule & Tasks'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap min-h-[44px] sm:min-h-[36px] px-1"
            >
              {isAr ? 'فتح التقويم' : 'Open Calendar'}
            </button>
          </div>

          {data.upcomingEvents.length === 0 ? (
            <EmptyState
              companionMood="resting"
              title={isAr ? 'لا توجد مواعيد قادمة غير مكتملة حاليًا.' : 'No upcoming incomplete events right now.'}
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('calendar')}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-lg border border-[#E2E8F0] text-xs font-semibold hover:bg-[#F8FAFC]"
                >
                  {isAr ? 'إضافة موعد جديد' : 'Add Calendar Event'}
                </button>
              }
            />
          ) : (
            <ul className="divide-y divide-[#F1F5F9]">
              {data.upcomingEvents.map((ev) => (
                <li key={ev.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0F172A] truncate">{ev.title}</div>
                    <div className="text-xs text-[#475569] mt-1 flex flex-wrap items-center gap-1.5">
                      <span>{translateEnum('eventType', ev.event_type, locale)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-tabular">{ev.local_date ?? (ev.start_at || ev.due_at || '').slice(0, 10)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={ev.priority === 'high' ? 'text-[#B91C1C] font-semibold' : ''}>
                        {translateEnum('priority', ev.priority, locale)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('calendar')}
                    className="px-3 py-1.5 min-h-[44px] sm:min-h-[36px] rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] shrink-0"
                  >
                    {isAr ? 'عرض' : 'View'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Surface>

        <div className="lg:col-span-5 space-y-6">
          <Surface padding="md">
            <h2 className="text-base font-bold text-[#0F172A] pb-3 border-b border-[#F1F5F9] mb-3">
              {isAr ? 'وصول سريع' : 'Quick Access'}
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { sec: 'plan' as NavSection, label: strings.navPlan, icon: <GraduationCap className="w-4 h-4" /> },
                { sec: 'library' as NavSection, label: strings.navLibrary, icon: <BookOpen className="w-4 h-4" /> },
                { sec: 'calendar' as NavSection, label: strings.navCalendar, icon: <Calendar className="w-4 h-4" /> },
                { sec: 'explore' as NavSection, label: strings.navExplore, icon: <Compass className="w-4 h-4" /> },
              ].map((s) => (
                <button
                  key={s.sec}
                  type="button"
                  onClick={() => onNavigate(s.sec)}
                  className="flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] rounded-lg border border-[#E2E8F0] hover:border-[#1D4ED8] hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A]"
                >
                  <span className="text-[#1D4ED8] shrink-0">{s.icon}</span>
                  <span className="truncate">{s.label}</span>
                </button>
              ))}
            </div>
          </Surface>

          <Surface padding="md">
            <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] mb-1">
              <h2 className="text-base font-bold text-[#0F172A]">
                {isAr ? 'مصادر مقترحة لك' : 'Suggested Resources'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('intelligence')}
                className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap min-h-[40px] px-1"
              >
                {isAr ? 'المزيد' : 'More'}
              </button>
            </div>
            <ul className="divide-y divide-[#F1F5F9]">
              {data.quickRecommendations.map((r) => (
                <li key={r.id} className="text-xs text-[#0F172A] flex items-center justify-between gap-2 py-2.5">
                  <span className="truncate font-medium">{isAr ? r.title_ar : r.title_en}</span>
                  <span className="text-[#475569] shrink-0">{translateEnum('resourceType', r.resource_type, locale)}</span>
                </li>
              ))}
            </ul>
          </Surface>
        </div>
      </section>
    </div>
  );
};
