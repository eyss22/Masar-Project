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
    <div className="d-flex flex-column gap-4">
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
      <section className="masar-surface overflow-hidden">
        <div className="row g-0">
          <div className="col-12 col-md-4 p-4">
            <div className="small fw-semibold font-tabular" style={{ color: '#475569' }}>
              {isAr ? `تقدم اليوم · ${data.todayDate}` : `Today · ${data.todayDate}`}
            </div>
            <div className="fs-6 fw-bold mt-1" style={{ color: '#0F172A' }}>
              {data.summary.todayGoalMet
                ? isAr
                  ? 'تم تحقيق هدف اليوم الدراسي'
                  : 'Daily goal complete'
                : isAr
                ? `${data.summary.todayQualifyingActivities} / ${data.summary.todayTargetActivities} أنشطة اليوم`
                : `${data.summary.todayQualifyingActivities} / ${data.summary.todayTargetActivities} activities today`}
            </div>
            <div className="progress mt-3" style={{ height: 8, backgroundColor: '#E2E8F0' }}>
              <div className="progress-bar" style={{ width: `${goalPct}%`, backgroundColor: '#0F766E' }} />
            </div>
          </div>

          <div className="col-12 col-md-4 p-4 border-top border-md-start" style={{ borderColor: '#E2E8F0' }}>
            <div className="small fw-semibold" style={{ color: '#475569' }}>{isAr ? 'إجمالي النقاط' : 'Total XP'}</div>
            <div dir="ltr" className="fs-2 fw-bold font-tabular mt-1 d-inline-block" style={{ color: '#1D4ED8' }}>{data.summary.totalXp} XP</div>
            <div className="small font-tabular mt-1" style={{ color: '#475569' }}>
              {isAr ? `نقاط اليوم: ${data.summary.todayXp} XP` : `Earned today: ${data.summary.todayXp} XP`}
            </div>
          </div>

          <div className="col-12 col-md-4 p-4 border-top border-md-start" style={{ borderColor: '#E2E8F0' }}>
            <div className="small fw-semibold" style={{ color: '#475569' }}>{isAr ? 'أيام الاستمرارية' : 'Day Streak'}</div>
            <div className="fs-2 fw-bold font-tabular d-flex align-items-center gap-2 mt-1" style={{ color: '#0F766E' }}>
              <Flame size={20} style={{ color: '#B45309' }} aria-hidden="true" />
              <span>{data.summary.currentStreak}</span>
            </div>
            <div className="small mt-1" style={{ color: '#475569' }}>
              {isAr ? 'تحتسب الأيام عند إكمال هدفك اليومي' : 'Counts consecutive days meeting your target'}
            </div>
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

      <div className="row g-4">
        <div className="col-12 col-lg-7">
          <Surface className="d-flex flex-column gap-4 h-100">
            <form onSubmit={handleSaveGoal} className="d-flex flex-wrap align-items-end justify-content-between gap-3 pb-3 border-bottom" style={{ borderColor: '#F1F5F9' }}>
              <div>
                <h2 className="h6 fw-bold mb-0" style={{ color: '#0F172A' }}>{isAr ? 'هدف اليوم' : "Today's Activity Goal"}</h2>
                <div className="small font-tabular mt-1" style={{ color: '#475569' }}>
                  {isAr
                    ? `أنجزت اليوم: ${data.summary.todayQualifyingActivities} / ${data.summary.todayTargetActivities} أنشطة`
                    : `Today's Progress: ${data.summary.todayQualifyingActivities} / ${data.summary.todayTargetActivities} activities`}
                </div>
              </div>
              <div className="d-flex align-items-center gap-2">
                <label htmlFor="daily-goal-input" className="visually-hidden">
                  {isAr ? 'الهدف اليومي' : 'Daily goal'}
                </label>
                <input
                  id="daily-goal-input"
                  type="number"
                  min={1}
                  max={20}
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  className="masar-input font-tabular"
                  style={{ width: 84 }}
                />
                <button type="submit" disabled={savingGoal} className="btn-masar-primary masar-touch-btn text-nowrap">
                  {savingGoal && <Loader2 size={14} aria-hidden="true" />}
                  <span>{isAr ? 'تحديث الهدف' : 'Update Goal'}</span>
                </button>
              </div>
            </form>

            <div>
              <h3 className="small fw-bold mb-3" style={{ color: '#0F172A' }}>
                {isAr ? 'الرسم البياني الأسبوعي للنشاط (آخر 7 أيام)' : '7-Day Weekly Activity Chart'}
              </h3>
              <WeeklyMomentumChart
                days={data.weeklyChart}
                todayDate={data.todayDate}
                locale={locale}
              />
            </div>
          </Surface>
        </div>

        <div className="col-12 col-lg-5">
          <Surface className="h-100">
            <h2 className="h6 fw-bold d-flex align-items-center gap-2 pb-3 border-bottom mb-2" style={{ color: '#0F172A', borderColor: '#F1F5F9' }}>
              <Trophy size={16} style={{ color: '#B45309' }} aria-hidden="true" />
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
              <ul className="list-unstyled mb-0 overflow-y-auto" style={{ maxHeight: 320 }}>
                {data.recentActivity.map((act, idx) => (
                  <li
                    key={idx}
                    className={`py-3 d-flex align-items-center justify-content-between gap-3 small ${idx > 0 ? 'border-top' : ''}`}
                    style={{ borderColor: '#F1F5F9' }}
                  >
                    <div className="min-w-0">
                      <div className="fw-semibold" style={{ color: '#0F172A' }}>
                        {translateEnum('activityType', act.activity_type, locale)}
                      </div>
                      <div className="font-tabular mt-1" style={{ color: '#475569' }}>{act.activity_date}</div>
                    </div>
                    <span dir="ltr" className="font-tabular fw-bold flex-shrink-0" style={{ color: '#0F766E' }}>+{act.xp_awarded} XP</span>
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        </div>
      </div>
    </div>
  );
};
