import React, { useEffect, useState } from 'react';
import { Flame, Loader2, Trophy } from 'lucide-react';
import type { Locale } from '../types/masar';
import { translateEnum, translateError } from '../i18n/translations';
import { apiFetch, ApiError } from '../utils/api';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  SubtleBanner,
  Surface,
} from './ui/DesignSystem';
import { CompanionBanner } from './ui/MasarCompanion';
import { WeeklyMomentumChart } from './ui/AcademicCharts';

interface DailyResponse {
  todayDate: string;
  summary: {
    totalXp: number;
    todayXp: number;
    todayQualifyingActivities: number;
    todayTargetActivities: number;
    todayGoalMet: boolean;
    currentStreak: number;
  };
  weeklyChart: Array<{ date: string; xp: number; activities: number }>;
  recentActivity: Array<{
    activity_type: string;
    source_key: string;
    activity_date: string;
    xp_awarded: number;
  }>;
}

export const DailyMasarView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [data, setData] = useState<DailyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [goalInput, setGoalInput] = useState('3');
  const [savingGoal, setSavingGoal] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  const loadDaily = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<DailyResponse>('/api/daily');
      setData(res);
      setGoalInput(String(res.summary.todayTargetActivities));
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDaily();
  }, []);

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(false);
    setActionError(null);
    setSavingGoal(true);
    try {
      await apiFetch('/api/daily/goal', {
        method: 'PUT',
        body: { targetActivities: Number(goalInput) },
      });
      setSavedMsg(true);
      await loadDaily();
    } catch (err) {
      setActionError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setSavingGoal(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={3} />;
  if (loadError || !data) {
    return (
      <ErrorState
        locale={locale}
        message={loadError ?? (isAr ? 'تعذر تحميل بيانات مسارك اليومي.' : 'Unable to load Daily MASAR.')}
        onRetry={() => void loadDaily()}
      />
    );
  }

  const goalPct = Math.min(
    100,
    Math.round((data.summary.todayQualifyingActivities / Math.max(1, data.summary.todayTargetActivities)) * 100)
  );
  const remainingToday = Math.max(0, data.summary.todayTargetActivities - data.summary.todayQualifyingActivities);

  const companionMood = data.summary.todayGoalMet
    ? 'celebrating'
    : data.summary.currentStreak > 0
    ? 'motivating'
    : 'welcome';

  const companionTitle = data.summary.todayGoalMet
    ? isAr
      ? 'إنجاز رائع! أكملت هدفك اليومي بنجاح'
      : 'Milestone achieved — daily target complete!'
    : data.summary.currentStreak > 0
    ? isAr
      ? `استمرارية ${data.summary.currentStreak} يومًا — بقي ${remainingToday} أنشطة لهدف اليوم`
      : `${data.summary.currentStreak}-day streak — ${remainingToday} more actions for today’s goal`
    : isAr
    ? 'ابدأ خطوتك الأولى اليوم مع رفيق مسار'
    : 'Take your first study step today with Rafiq MASAR';

  const companionMessage = data.summary.todayGoalMet
    ? isAr
      ? `حصلت على مكافأة +25 XP لإتمام ${data.summary.todayTargetActivities} أنشطة حقيقية اليوم.`
      : `You earned the +25 XP goal bonus for completing ${data.summary.todayTargetActivities} real learning actions.`
    : isAr
    ? 'كل موضوع تكمله في المكتبة أو مهمة في التقويم أو درس مهاري يُحتسب تلقائيًا في رصيدك.'
    : 'Every completed library topic, calendar task, or skill lesson automatically builds your streak.';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAr ? 'المتابعة اليومية والعادات' : 'Daily Study Habits'}
        title={isAr ? 'مساري اليومي والعادات الدراسية' : 'Daily MASAR & Study Habits'}
        subtitle={
          isAr
            ? 'تُمنح نقاط XP للأنشطة التعليمية الحقيقية فقط: موضوع +10، درس +15، مهمة +10، اختبار +20، هدف اليوم +25.'
            : 'XP is awarded exclusively for verified learning actions: Topic +10, Lesson +15, Task +10, Quiz +20, Daily Goal +25.'
        }
      />

      {/* «رفيق مسار» Achievement & Motivation Banner */}
      <CompanionBanner
        locale={locale}
        mood={companionMood}
        tone={data.summary.todayGoalMet ? 'success' : 'neutral'}
        eyebrow={isAr ? 'إنجازات وتحفيز رفيق مسار' : 'Rafiq MASAR · Streaks & Milestones'}
        title={companionTitle}
        message={companionMessage}
      />

      {/* Unified 3-column hairline KPI strip */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-[#E2E8F0]">
        <div className="p-5">
          <div className="text-xs font-semibold text-[#475569] font-tabular">
            {isAr ? `تقدم اليوم · ${data.todayDate}` : `Today · ${data.todayDate}`}
          </div>
          <div className="text-base font-bold text-[#0F172A] mt-1">
            {data.summary.todayGoalMet
              ? isAr
                ? 'تم تحقيق هدف اليوم الدراسي'
                : 'Daily goal complete'
              : isAr
              ? `${data.summary.todayQualifyingActivities} / ${data.summary.todayTargetActivities} أنشطة اليوم`
              : `${data.summary.todayQualifyingActivities} / ${data.summary.todayTargetActivities} activities today`}
          </div>
          <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden mt-3">
            <div className="h-full bg-[#0F766E] rounded-full" style={{ width: `${goalPct}%` }} />
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-semibold text-[#475569]">{isAr ? 'إجمالي النقاط' : 'Total XP'}</div>
          <div dir="ltr" className="text-3xl font-bold font-tabular text-[#1D4ED8] mt-1 w-fit">{data.summary.totalXp} XP</div>
          <div className="text-xs text-[#475569] font-tabular mt-1">
            {isAr ? `نقاط اليوم: ${data.summary.todayXp} XP` : `Earned today: ${data.summary.todayXp} XP`}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-semibold text-[#475569]">{isAr ? 'أيام الاستمرارية' : 'Day Streak'}</div>
          <div className="text-3xl font-bold font-tabular text-[#0F766E] flex items-center gap-2 mt-1">
            <Flame className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
            <span>{data.summary.currentStreak}</span>
          </div>
          <div className="text-xs text-[#475569] mt-1">
            {isAr ? 'تحتسب الأيام عند إكمال هدفك اليومي' : 'Counts consecutive days meeting your target'}
          </div>
        </div>
      </section>

      {actionError && <SubtleBanner tone="error">{actionError}</SubtleBanner>}
      {savedMsg && (
        <SubtleBanner tone="success">
          {isAr
            ? 'تم تحديث هدف اليوم دون تعديل سجل الأيام السابقة.'
            : 'Today’s goal updated without altering past days.'}
        </SubtleBanner>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Surface className="lg:col-span-7 space-y-6">
          <form onSubmit={handleSaveGoal} className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#F1F5F9]">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">{isAr ? 'هدف اليوم' : "Today's Activity Goal"}</h2>
              <div className="text-xs text-[#475569] font-tabular mt-1">
                {isAr
                  ? `أنجزت اليوم: ${data.summary.todayQualifyingActivities} / ${data.summary.todayTargetActivities} أنشطة`
                  : `Today's Progress: ${data.summary.todayQualifyingActivities} / ${data.summary.todayTargetActivities} activities`}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="daily-goal-input" className="sr-only">
                {isAr ? 'الهدف اليومي' : 'Daily goal'}
              </label>
              <input
                id="daily-goal-input"
                type="number"
                min={1}
                max={20}
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                className="w-20 px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm font-tabular min-h-[44px] sm:min-h-[40px]"
              />
              <button
                type="submit"
                disabled={savingGoal}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-600 min-h-[44px] sm:min-h-[40px] whitespace-nowrap"
              >
                {savingGoal && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{isAr ? 'تحديث الهدف' : 'Update Goal'}</span>
              </button>
            </div>
          </form>

          <div>
            <h3 className="text-sm font-bold text-[#0F172A] mb-3">
              {isAr ? 'الرسم البياني الأسبوعي للنشاط (آخر 7 أيام)' : '7-Day Weekly Activity Chart'}
            </h3>
            <WeeklyMomentumChart
              days={data.weeklyChart}
              todayDate={data.todayDate}
              locale={locale}
            />
          </div>
        </Surface>

        <Surface className="lg:col-span-5">
          <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2 pb-3 border-b border-[#F1F5F9] mb-2">
            <Trophy className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
            <span>{isAr ? 'سجل الإنجازات والنقاط' : 'XP Achievement Log'}</span>
          </h2>
          {data.recentActivity.length === 0 ? (
            <EmptyState
              companionMood="motivating"
              title={isAr ? 'لا توجد نقاط مسجلة بعد' : 'No XP earned yet'}
              description={
                isAr
                  ? 'أكمل موضوعًا في المكتبة أو مهمة في التقويم أو درسًا مهاريًا لكسب أول نقاط XP.'
                  : 'Complete a library topic, calendar task, or skill lesson to earn your first XP.'
              }
            />
          ) : (
            <ul className="divide-y divide-[#F1F5F9] max-h-80 overflow-y-auto">
              {data.recentActivity.map((act, idx) => (
                <li key={idx} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A]">
                      {translateEnum('activityType', act.activity_type, locale)}
                    </div>
                    <div className="text-[#475569] font-tabular mt-0.5">{act.activity_date}</div>
                  </div>
                  <span dir="ltr" className="font-tabular font-bold text-[#0F766E] shrink-0">+{act.xp_awarded} XP</span>
                </li>
              ))}
            </ul>
          )}
        </Surface>
      </div>
    </div>
  );
};
