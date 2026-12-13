import React, { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, CalendarPlus, CheckCircle2, ClipboardCheck } from 'lucide-react';
import type { Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateEnum, translateError } from '../i18n/translations';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  SegmentedControl,
  SubtleBanner,
  Surface,
} from './ui/DesignSystem';
import { TopicAccuracyBars } from './ui/AcademicCharts';
import { CompanionBanner } from './ui/MasarCompanion';

interface OverviewResponse {
  recommendations: Array<{
    id: number;
    type: 'resource' | 'path';
    titleAr: string;
    titleEn: string;
    reasonCodes: string[];
  }>;
  performance: Array<{
    topicId: number;
    topicTitleAr: string;
    topicTitleEn: string;
    answeredCount: number;
    correctCount: number;
    accuracyPercent: number;
    status: 'insufficient_evidence' | 'good' | 'needs_review' | 'priority_review';
  }>;
  availableTopics: Array<{
    id: number;
    title_ar: string;
    title_en: string;
    course_title_ar: string;
    course_title_en: string;
    question_count: number;
  }>;
  generativeAiFeatures: Array<{ key: string; enabled: boolean }>;
}

interface ActiveQuiz {
  attemptId: number;
  questions: Array<{
    questionId: number;
    questionType: string;
    questionTextAr: string;
    questionTextEn: string;
    difficulty: string;
    options: Array<{ id: number; optionTextAr: string; optionTextEn: string }>;
  }>;
}

interface QuizResult {
  score: number;
  correctCount: number;
  totalQuestions: number;
  xpAwarded: number;
  review: Array<{
    questionId: number;
    questionTextAr: string;
    questionTextEn: string;
    selectedOptionId: number | null;
    correctOptionId: number | null;
    isCorrect: boolean;
    explanationAr: string;
    explanationEn: string;
  }>;
}

export const IntelligenceView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [tab, setTab] = useState<'recs' | 'quiz' | 'analytics' | 'planner'>('recs');
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Quiz state
  const [quizTopicId, setQuizTopicId] = useState<string>('');
  const [quizCount, setQuizCount] = useState('5');
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);

  // Study Planner state
  const defaultExamDate = new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const [examDate, setExamDate] = useState(defaultExamDate);
  const [dailyMinutes, setDailyMinutes] = useState('90');
  const [selectedTopics, setSelectedTopics] = useState<number[]>([]);
  const [proposal, setProposal] = useState<{
    insufficientTime: boolean;
    totalRequiredMinutes: number;
    totalAvailableMinutes: number;
    sessions: Array<{
      date: string;
      startTime: string;
      endTime: string;
      topicId: number;
      titleAr: string;
      titleEn: string;
      durationMinutes: number;
      priority: string;
      hasConflict: boolean;
    }>;
  } | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<OverviewResponse>('/api/intelligence/overview');
      setData(res);
      if (res.availableTopics.length > 0 && selectedTopics.length === 0) {
        setSelectedTopics(res.availableTopics.slice(0, 2).map((t) => t.id));
      }
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const startQuiz = async () => {
    setError(null);
    setQuizResult(null);
    setAnswers({});
    try {
      const res = await apiFetch<ActiveQuiz>('/api/intelligence/quizzes/start', {
        method: 'POST',
        body: {
          topicId: quizTopicId ? Number(quizTopicId) : null,
          count: Number(quizCount),
        },
      });
      setActiveQuiz(res);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const submitQuiz = async () => {
    if (!activeQuiz) return;
    setError(null);
    try {
      const res = await apiFetch<QuizResult>(`/api/intelligence/quizzes/${activeQuiz.attemptId}/submit`, {
        method: 'POST',
        body: { answers },
      });
      setQuizResult(res);
      setActiveQuiz(null);
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const previewStudyPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ proposal: typeof proposal }>('/api/intelligence/study-plan/preview', {
        method: 'POST',
        body: { examDate, dailyMinutes: Number(dailyMinutes), topicIds: selectedTopics },
      });
      setProposal(res.proposal);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const commitStudyPlan = async () => {
    if (!proposal) return;
    setError(null);
    try {
      const res = await apiFetch<{ savedSessionsCount: number }>('/api/intelligence/study-plan/commit', {
        method: 'POST',
        body: { approved: true, sessions: proposal.sessions },
      });
      setNotice(
        isAr
          ? `تم حفظ ${res.savedSessionsCount} جلسات مراجعة في تقويمك بعد موافقتك.`
          : `Saved ${res.savedSessionsCount} review sessions to your calendar.`
      );
      setProposal(null);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const reasonLabel = (code: string) => {
    const map: Record<string, { ar: string; en: string }> = {
      major_match: { ar: 'يطابق تخصصك الأكاديمي', en: 'Matches your major' },
      current_course_match: { ar: 'يرتبط بمقرر في خطتك الحالية', en: 'Linked to your current plan' },
      level_need_match: { ar: 'أولوية مراجعة حسب أدائك', en: 'Recommended based on quiz review' },
      interest_match: { ar: 'يتوافق مع اهتماماتك', en: 'Matches your interests' },
      verified_quality: { ar: 'محتوى مرجعي منشور', en: 'Published reference content' },
      general_published: { ar: 'توصية عامة من المكتبة المنشورة', en: 'General published recommendation' },
    };
    return isAr ? map[code]?.ar ?? code : map[code]?.en ?? code;
  };

  if (loading) return <LoadingSkeleton rows={3} />;
  if (loadError || !data) {
    return (
      <ErrorState
        locale={locale}
        message={loadError ?? (isAr ? 'تعذر تحميل محرك التحليل والمراجعة.' : 'Unable to load Analytics & Review.')}
        onRetry={() => void loadOverview()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAr ? 'خوارزميات محلية 100% دون استدعاءات خارجية' : '100% Local Rule-Based Engine'}
        title={isAr ? 'التحليل والمراجعة الذاتية' : 'Study Analytics & Review'}
        subtitle={
          isAr
            ? 'توصيات تعليمية مفسَّرة، بنك أسئلة تدريبي، تحليل موضوعات، ومخطط مراجعة يعتمد على جدولك دون تفعيل الذكاء التوليدي في هذا الإصدار.'
            : 'Explainable study recommendations, question-bank quizzes, topic accuracy analytics, and conflict-aware exam scheduling.'
        }
        action={
          <SegmentedControl
            ariaLabel={isAr ? 'أقسام التحليل والمراجعة' : 'Analytics sections'}
            value={tab}
            onChange={(next) => setTab(next as typeof tab)}
            options={[
              { id: 'recs', label: isAr ? 'التوصيات' : 'Recommendations' },
              { id: 'quiz', label: isAr ? 'بنك الأسئلة' : 'Practice Quiz' },
              { id: 'analytics', label: isAr ? 'تحليل الأداء' : 'Analytics' },
              { id: 'planner', label: isAr ? 'مخطط المراجعة' : 'Study Planner' },
            ]}
          />
        }
      />

      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}
      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}

      {tab === 'recs' && (
        <div className="space-y-4">
          {data.recommendations.length === 0 ? (
            <Surface>
              <EmptyState
                companionMood="motivating"
                title={isAr ? 'لا توجد توصيات مخصصة حاليًا' : 'No recommendations available yet'}
                description={isAr ? 'أكمل إعداد تخصصك أو ابدأ اختبارًا تدريبيًا لتوليد توصيات أدق.' : 'Complete onboarding or take a quiz to tailor recommendations.'}
              />
            </Surface>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.recommendations.map((rec) => (
                <Surface key={`${rec.type}-${rec.id}`}>
                  <div className="text-xs text-[#0F766E] font-semibold mb-1.5">
                    {rec.type === 'resource' ? (isAr ? 'مصدر تعليمي' : 'Library Resource') : isAr ? 'مسار مهاري' : 'Skill Path'}
                  </div>
                  <h2 className="text-base font-bold text-[#0F172A]">{isAr ? rec.titleAr : rec.titleEn}</h2>
                  <div className="text-xs text-[#475569] mt-2 leading-relaxed">
                    {rec.reasonCodes.map(reasonLabel).join(' · ')}
                  </div>
                </Surface>
              ))}
            </div>
          )}

          <SubtleBanner tone="info">
            {isAr
              ? 'ملاحظة تقنية: ميزات الذكاء التوليدي (التلخيص، البطاقات التفاعلية، وتوليد الأسئلة التلقائي) معطلة بالكامل في هذا الإصدار دون إرسال بياناتك لأي مزود خارجي.'
              : 'Note: Generative AI features (summarization, flashcards, AI quiz generation) remain intentionally disabled until an approved provider is configured.'}
          </SubtleBanner>
        </div>
      )}

      {tab === 'quiz' && (
        <Surface className="space-y-5">
          {!activeQuiz && !quizResult && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-[#1D4ED8]" aria-hidden="true" />
                <span>{isAr ? 'بدء اختبار تدريبي من بنك الأسئلة' : 'Start Traditional Question Bank Quiz'}</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="quiz-topic" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    {isAr ? 'الموضوع (أو عام)' : 'Topic (or General)'}
                  </label>
                  <select
                    id="quiz-topic"
                    value={quizTopicId}
                    onChange={(e) => setQuizTopicId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white min-h-[42px]"
                  >
                    <option value="">{isAr ? 'اختبار عام من البنك المنشور' : 'General Published Bank'}</option>
                    {data.availableTopics
                      .filter((t) => t.question_count > 0)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {isAr ? t.title_ar : t.title_en} ({t.question_count} {isAr ? 'سؤال' : 'Q'})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="quiz-count" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    {isAr ? 'عدد الأسئلة' : 'Question Count'}
                  </label>
                  <select
                    id="quiz-count"
                    value={quizCount}
                    onChange={(e) => setQuizCount(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white font-tabular min-h-[42px]"
                  >
                    <option value="3">3</option>
                    <option value="5">5</option>
                    <option value="10">10</option>
                  </select>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void startQuiz()}
                className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px] sm:min-h-[42px]"
              >
                {isAr ? 'بدء الاختبار الآن' : 'Start Quiz'}
              </button>
            </div>
          )}

          {activeQuiz && (
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h2 className="text-base font-bold text-[#0F172A]">
                  {isAr ? `محاولة اختبار #${activeQuiz.attemptId}` : `Quiz Attempt #${activeQuiz.attemptId}`}
                </h2>
                <span className="text-xs font-tabular font-semibold text-[#475569]">
                  {Object.keys(answers).length} / {activeQuiz.questions.length}
                </span>
              </div>

              <div className="divide-y divide-slate-200">
                {activeQuiz.questions.map((q, qi) => (
                  <div key={q.questionId} className="py-4 first:pt-0 space-y-2.5">
                    <div className="text-sm font-bold text-[#0F172A]">
                      {qi + 1}. {isAr ? q.questionTextAr : q.questionTextEn}
                    </div>
                    <div className="space-y-1.5">
                      {q.options.map((opt) => (
                        <label key={opt.id} className="flex items-center gap-2.5 p-2.5 rounded-xl hover:bg-[#F8FAFC] cursor-pointer text-sm">
                          <input
                            type="radio"
                            name={`q-${q.questionId}`}
                            checked={answers[q.questionId] === opt.id}
                            onChange={() => setAnswers({ ...answers, [q.questionId]: opt.id })}
                          />
                          <span>{isAr ? opt.optionTextAr : opt.optionTextEn}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void submitQuiz()}
                className="px-6 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#115E59] min-h-[42px]"
              >
                {isAr ? 'تسليم وتصحيح الاختبار' : 'Submit & Grade Quiz'}
              </button>
            </div>
          )}

          {quizResult && (
            <div className="space-y-4">
              <CompanionBanner
                locale={locale}
                mood={quizResult.score >= 80 ? 'celebrating' : 'motivating'}
                tone={quizResult.score >= 80 ? 'success' : 'neutral'}
                eyebrow={isAr ? 'تصحيح فوري من رفيق مسار' : 'Quiz Feedback'}
                title={
                  quizResult.score >= 80
                    ? isAr
                      ? `نتيجة مميزة: ${quizResult.score}% (+${quizResult.xpAwarded} XP)`
                      : `Strong mastery: ${quizResult.score}% (+${quizResult.xpAwarded} XP)`
                    : isAr
                    ? `أحسنت على المحاولة: ${quizResult.score}% (+${quizResult.xpAwarded} XP)`
                    : `Good effort: ${quizResult.score}% (+${quizResult.xpAwarded} XP)`
                }
                message={
                  quizResult.score >= 80
                    ? isAr
                      ? `أجبت عن ${quizResult.correctCount} من ${quizResult.totalQuestions} أسئلة بنجاح. استمر بهذا الثبات.`
                      : `You answered ${quizResult.correctCount} of ${quizResult.totalQuestions} questions accurately.`
                    : isAr
                    ? 'راجع الشروحات أدناه لتعزيز النقاط التي تحتاج تركيزًا إضافيًا في جدول مراجعتك.'
                    : 'Review the explanations below to strengthen the topics flagged for follow-up.'
                }
                action={
                  <button
                    type="button"
                    onClick={() => setQuizResult(null)}
                    className="px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] whitespace-nowrap min-h-[44px] sm:min-h-[38px]"
                  >
                    {isAr ? 'اختبار جديد' : 'Take Another Quiz'}
                  </button>
                }
              />

              <ul className="divide-y divide-slate-200 border border-[#E2E8F0] rounded-xl">
                {quizResult.review.map((r, idx) => (
                  <li key={r.questionId} className="p-4 text-sm space-y-1">
                    <div className="font-bold text-[#0F172A]">
                      {idx + 1}. {isAr ? r.questionTextAr : r.questionTextEn}
                    </div>
                    <div className={`text-xs font-semibold ${r.isCorrect ? 'text-[#0F766E]' : 'text-[#B91C1C]'}`}>
                      {r.isCorrect ? (isAr ? 'إجابة صحيحة' : 'Correct') : isAr ? 'إجابة غير صحيحة' : 'Incorrect'}
                    </div>
                    <div className="text-xs text-[#475569] leading-relaxed">{isAr ? r.explanationAr : r.explanationEn}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Surface>
      )}

      {tab === 'analytics' && (
        <Surface className="space-y-4">
          <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#1D4ED8]" aria-hidden="true" />
            <span>{isAr ? 'تحليل أداء التدريب حسب الموضوع' : 'Topic Performance Analytics'}</span>
          </h2>
          {data.performance.length === 0 ? (
            <EmptyState
              companionMood="studying"
              title={isAr ? 'لا توجد بيانات اختبار كافية بعد' : 'No quiz evidence yet'}
              description={
                isAr
                  ? 'أكمل اختبارًا تدريبيًا من بنك الأسئلة لعرض التحليل الإحصائي لأدائك.'
                  : 'Complete a practice quiz from the question bank to view performance breakdown.'
              }
            />
          ) : (
            <TopicAccuracyBars items={data.performance} locale={locale} />
          )}
        </Surface>
      )}

      {tab === 'planner' && (
        <Surface className="space-y-5">
          <form onSubmit={previewStudyPlan} className="space-y-4">
            <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <CalendarPlus className="w-5 h-5 text-[#1D4ED8]" aria-hidden="true" />
              <span>{isAr ? 'مخطط المراجعة قبل الامتحان' : 'Local Exam Study Planner'}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="planner-exam-date" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'تاريخ الامتحان' : 'Exam Date'}
                </label>
                <input
                  id="planner-exam-date"
                  type="date"
                  required
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-tabular min-h-[42px]"
                />
              </div>
              <div>
                <label htmlFor="planner-daily-mins" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'الوقت المتاح يوميًا (دقيقة)' : 'Daily Minutes Available'}
                </label>
                <input
                  id="planner-daily-mins"
                  type="number"
                  min={20}
                  max={600}
                  required
                  value={dailyMinutes}
                  onChange={(e) => setDailyMinutes(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-tabular min-h-[42px]"
                />
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-[#0F172A] mb-2">
                {isAr ? 'اختر الموضوعات للمراجعة:' : 'Select Topics to Review:'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-48 overflow-y-auto p-3 border border-[#E2E8F0] rounded-xl bg-[#F8FAFC]">
                {data.availableTopics.slice(0, 14).map((tp) => {
                  const checked = selectedTopics.includes(tp.id);
                  return (
                    <label key={tp.id} className="flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedTopics([...selectedTopics, tp.id]);
                          else setSelectedTopics(selectedTopics.filter((id) => id !== tp.id));
                        }}
                      />
                      <span className="truncate">{isAr ? tp.title_ar : tp.title_en}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px] sm:min-h-[42px]"
            >
              {isAr ? 'توليد مقترح الخطة (معاينة)' : 'Generate Plan Preview'}
            </button>
          </form>

          {proposal && (
            <div className="pt-5 border-t border-[#E2E8F0] space-y-4">
              {proposal.insufficientTime && (
                <SubtleBanner tone="warning">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {isAr
                      ? `تنبيه: الوقت المطلوب (${proposal.totalRequiredMinutes} د) يتجاوز المتاح (${proposal.totalAvailableMinutes} د).`
                      : `Notice: Required time (${proposal.totalRequiredMinutes}m) exceeds available time (${proposal.totalAvailableMinutes}m).`}
                  </span>
                </SubtleBanner>
              )}

              <ul className="divide-y divide-slate-100 border border-[#E2E8F0] rounded-xl">
                {proposal.sessions.map((s, idx) => (
                  <li key={idx} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-[#0F172A]">{isAr ? s.titleAr : s.titleEn}</span>
                      {s.hasConflict && (
                        <span className="ms-2 text-[#B91C1C] font-semibold">
                          ({isAr ? 'تعارض مع التقويم' : 'Calendar Conflict'})
                        </span>
                      )}
                    </div>
                    <div className="font-tabular text-[#475569]">
                      {s.date} · {s.startTime}–{s.endTime} ({s.durationMinutes} {isAr ? 'د' : 'm'}) ·{' '}
                      {translateEnum('priority', s.priority, locale)}
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void commitStudyPlan()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] min-h-[40px]"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>{isAr ? 'الموافقة وحفظ الجلسات في التقويم' : 'Approve & Save to Calendar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProposal(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold hover:bg-[#F8FAFC] min-h-[40px]"
                >
                  {isAr ? 'إلغاء المقترح' : 'Discard'}
                </button>
              </div>
            </div>
          )}
        </Surface>
      )}
    </div>
  );
};
