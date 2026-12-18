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

  const [quizTopicId, setQuizTopicId] = useState<string>('');
  const [quizCount, setQuizCount] = useState('5');
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);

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
    <div className="d-flex flex-column gap-4">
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
        <div className="d-flex flex-column gap-3">
          {data.recommendations.length === 0 ? (
            <Surface>
              <EmptyState
                companionMood="motivating"
                title={isAr ? 'لا توجد توصيات مخصصة حاليًا' : 'No recommendations available yet'}
                description={isAr ? 'أكمل إعداد تخصصك أو ابدأ اختبارًا تدريبيًا لتوليد توصيات أدق.' : 'Complete onboarding or take a quiz to tailor recommendations.'}
              />
            </Surface>
          ) : (
            <div className="row g-3">
              {data.recommendations.map((rec) => (
                <div key={`${rec.type}-${rec.id}`} className="col-12 col-md-6">
                  <Surface className="h-100">
                    <div className="fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F766E' }}>
                      {rec.type === 'resource' ? (isAr ? 'مصدر تعليمي' : 'Library Resource') : isAr ? 'مسار مهاري' : 'Skill Path'}
                    </div>
                    <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                      {isAr ? rec.titleAr : rec.titleEn}
                    </h2>
                    <div className="mt-2" style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.65 }}>
                      {rec.reasonCodes.map(reasonLabel).join(' · ')}
                    </div>
                  </Surface>
                </div>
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
        <Surface className="d-flex flex-column gap-4">
          {!activeQuiz && !quizResult && (
            <div className="d-flex flex-column gap-3">
              <h2 className="fs-6 fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
                <ClipboardCheck size={18} style={{ color: '#1D4ED8' }} aria-hidden="true" />
                <span>{isAr ? 'بدء اختبار تدريبي من بنك الأسئلة' : 'Start Traditional Question Bank Quiz'}</span>
              </h2>
              <div className="row g-3">
                <div className="col-12 col-sm-8">
                  <label htmlFor="quiz-topic" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                    {isAr ? 'الموضوع (أو عام)' : 'Topic (or General)'}
                  </label>
                  <select
                    id="quiz-topic"
                    value={quizTopicId}
                    onChange={(e) => setQuizTopicId(e.target.value)}
                    className="masar-select"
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
                <div className="col-12 col-sm-4">
                  <label htmlFor="quiz-count" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                    {isAr ? 'عدد الأسئلة' : 'Question Count'}
                  </label>
                  <select
                    id="quiz-count"
                    value={quizCount}
                    onChange={(e) => setQuizCount(e.target.value)}
                    className="masar-select font-tabular"
                  >
                    <option value="3">3</option>
                    <option value="5">5</option>
                    <option value="10">10</option>
                  </select>
                </div>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => void startQuiz()}
                  className="btn-masar-primary masar-touch-btn"
                >
                  {isAr ? 'بدء الاختبار الآن' : 'Start Quiz'}
                </button>
              </div>
            </div>
          )}

          {activeQuiz && (
            <div className="d-flex flex-column gap-4">
              <div className="d-flex align-items-center justify-content-between border-bottom pb-3">
                <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                  {isAr ? `محاولة اختبار #${activeQuiz.attemptId}` : `Quiz Attempt #${activeQuiz.attemptId}`}
                </h2>
                <span className="font-tabular fw-semibold" style={{ fontSize: '0.75rem', color: '#475569' }}>
                  {Object.keys(answers).length} / {activeQuiz.questions.length}
                </span>
              </div>

              <div className="d-flex flex-column divide-y">
                {activeQuiz.questions.map((q, qi) => (
                  <div key={q.questionId} className={`d-flex flex-column gap-2 ${qi > 0 ? 'pt-3 border-top' : ''} pb-3`}>
                    <div className="small fw-bold" style={{ color: '#0F172A' }}>
                      {qi + 1}. {isAr ? q.questionTextAr : q.questionTextEn}
                    </div>
                    <div className="d-flex flex-column gap-1">
                      {q.options.map((opt) => (
                        <label key={opt.id} className="d-flex align-items-center gap-2 p-2 rounded-3 small cursor-pointer">
                          <input
                            type="radio"
                            name={`q-${q.questionId}`}
                            checked={answers[q.questionId] === opt.id}
                            onChange={() => setAnswers({ ...answers, [q.questionId]: opt.id })}
                            className="form-check-input m-0"
                          />
                          <span>{isAr ? opt.optionTextAr : opt.optionTextEn}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => void submitQuiz()}
                  className="btn-masar-teal masar-touch-btn"
                >
                  {isAr ? 'تسليم وتصحيح الاختبار' : 'Submit & Grade Quiz'}
                </button>
              </div>
            </div>
          )}

          {quizResult && (
            <div className="d-flex flex-column gap-3">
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
                    className="btn-masar-primary masar-touch-btn text-nowrap"
                  >
                    {isAr ? 'اختبار جديد' : 'Take Another Quiz'}
                  </button>
                }
              />

              <ul className="list-group rounded-3">
                {quizResult.review.map((r, idx) => (
                  <li key={r.questionId} className="list-group-item p-3 small d-flex flex-column gap-1">
                    <div className="fw-bold" style={{ color: '#0F172A' }}>
                      {idx + 1}. {isAr ? r.questionTextAr : r.questionTextEn}
                    </div>
                    <div className="fw-semibold" style={{ fontSize: '0.75rem', color: r.isCorrect ? '#0F766E' : '#B91C1C' }}>
                      {r.isCorrect ? (isAr ? 'إجابة صحيحة' : 'Correct') : isAr ? 'إجابة غير صحيحة' : 'Incorrect'}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.6 }}>
                      {isAr ? r.explanationAr : r.explanationEn}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Surface>
      )}

      {tab === 'analytics' && (
        <Surface className="d-flex flex-column gap-3">
          <h2 className="fs-6 fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
            <BarChart3 size={18} style={{ color: '#1D4ED8' }} aria-hidden="true" />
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
        <Surface className="d-flex flex-column gap-4">
          <form onSubmit={previewStudyPlan} className="d-flex flex-column gap-3">
            <h2 className="fs-6 fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
              <CalendarPlus size={18} style={{ color: '#1D4ED8' }} aria-hidden="true" />
              <span>{isAr ? 'مخطط المراجعة قبل الامتحان' : 'Local Exam Study Planner'}</span>
            </h2>
            <div className="row g-3">
              <div className="col-12 col-sm-6">
                <label htmlFor="planner-exam-date" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                  {isAr ? 'تاريخ الامتحان' : 'Exam Date'}
                </label>
                <input
                  id="planner-exam-date"
                  type="date"
                  required
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="masar-input font-tabular"
                />
              </div>
              <div className="col-12 col-sm-6">
                <label htmlFor="planner-daily-mins" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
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
                  className="masar-input font-tabular"
                />
              </div>
            </div>

            <div>
              <div className="fw-semibold mb-2" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                {isAr ? 'اختر الموضوعات للمراجعة:' : 'Select Topics to Review:'}
              </div>
              <div
                className="row g-2 overflow-y-auto p-3 border rounded-3"
                style={{ maxHeight: '12rem', backgroundColor: '#F8FAFC' }}
              >
                {data.availableTopics.slice(0, 14).map((tp) => {
                  const checked = selectedTopics.includes(tp.id);
                  return (
                    <div key={tp.id} className="col-12 col-sm-6">
                      <label className="d-flex align-items-center gap-2 cursor-pointer" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedTopics([...selectedTopics, tp.id]);
                            else setSelectedTopics(selectedTopics.filter((id) => id !== tp.id));
                          }}
                          className="form-check-input m-0 flex-shrink-0"
                        />
                        <span className="text-truncate">{isAr ? tp.title_ar : tp.title_en}</span>
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <button type="submit" className="btn-masar-primary masar-touch-btn">
                {isAr ? 'توليد مقترح الخطة (معاينة)' : 'Generate Plan Preview'}
              </button>
            </div>
          </form>

          {proposal && (
            <div className="pt-4 border-top d-flex flex-column gap-3">
              {proposal.insufficientTime && (
                <SubtleBanner tone="warning">
                  <span className="d-inline-flex align-items-center gap-2">
                    <AlertTriangle size={16} className="flex-shrink-0" aria-hidden="true" />
                    {isAr
                      ? `تنبيه: الوقت المطلوب (${proposal.totalRequiredMinutes} د) يتجاوز المتاح (${proposal.totalAvailableMinutes} د).`
                      : `Notice: Required time (${proposal.totalRequiredMinutes}m) exceeds available time (${proposal.totalAvailableMinutes}m).`}
                  </span>
                </SubtleBanner>
              )}

              <ul className="list-group rounded-3">
                {proposal.sessions.map((s, idx) => (
                  <li
                    key={idx}
                    className="list-group-item p-3 d-flex flex-wrap align-items-center justify-content-between gap-2"
                    style={{ fontSize: '0.75rem' }}
                  >
                    <div>
                      <span className="fw-bold" style={{ color: '#0F172A' }}>{isAr ? s.titleAr : s.titleEn}</span>
                      {s.hasConflict && (
                        <span className="ms-2 fw-semibold" style={{ color: '#B91C1C' }}>
                          ({isAr ? 'تعارض مع التقويم' : 'Calendar Conflict'})
                        </span>
                      )}
                    </div>
                    <div className="font-tabular" style={{ color: '#475569' }}>
                      {s.date} · {s.startTime}–{s.endTime} ({s.durationMinutes} {isAr ? 'د' : 'm'}) ·{' '}
                      {translateEnum('priority', s.priority, locale)}
                    </div>
                  </li>
                ))}
              </ul>

              <div className="d-flex flex-wrap align-items-center gap-2">
                <button
                  type="button"
                  onClick={() => void commitStudyPlan()}
                  className="btn-masar-teal masar-touch-btn"
                >
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{isAr ? 'الموافقة وحفظ الجلسات في التقويم' : 'Approve & Save to Calendar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProposal(null)}
                  className="btn-masar-outline masar-touch-btn"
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
