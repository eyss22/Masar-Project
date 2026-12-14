import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Calculator,
  Eye,
  EyeOff,
  Flame,
  GraduationCap,
  Languages,
  Loader2,
} from 'lucide-react';
import type { Locale } from '../types/masar';
import { t, translateError } from '../i18n/translations';
import { ApiError, apiFetch } from '../utils/api';
import { MasarBrandMark, SubtleBanner } from './ui/DesignSystem';
import { MasarCompanion } from './ui/MasarCompanion';
import { CreditProgressDonut } from './ui/AcademicCharts';
import { PasswordInputWithToggle, PasswordStrengthMeter } from './ui/PasswordFields';

interface WelcomeAuthProps {
  locale: Locale;
  onToggleLocale: () => void;
  onAuthSuccess: () => Promise<void>;
}

type AuthScreen = 'welcome' | 'login' | 'register' | 'forgot' | 'reset' | 'verify' | 'setupAdmin';

export const WelcomeAuth: React.FC<WelcomeAuthProps> = ({ locale, onToggleLocale, onAuthSuccess }) => {
  const strings = t(locale);
  const isRtl = locale === 'ar';
  const isAr = locale === 'ar';
  const ArrowNext = isRtl ? ArrowLeft : ArrowRight;

  const [screen, setScreen] = useState<AuthScreen>('welcome');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [skipEmail, setSkipEmail] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);

  const [tokenInput, setTokenInput] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [screen]);

  useEffect(() => {
    let active = true;
    apiFetch<{ needsAdminSetup: boolean }>('/api/auth/bootstrap-status')
      .then((res) => {
        if (active) setNeedsAdminSetup(Boolean(res.needsAdminSetup));
      })
      .catch(() => {
        // ignore non-fatal status check failure
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      await onAuthSuccess();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: { fullName, email: skipEmail ? '' : email, skipEmail, password, confirmPassword, locale },
      });
      await onAuthSuccess();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/forgot-password', { method: 'POST', body: { email } });
      setInfoMsg(
        isAr
          ? 'إذا كان البريد مسجلًا لدينا، فقد تم إنشاء رمز إعادة التعيين (صالح 30 دقيقة).'
          : 'If an account matches this email, a 30-minute reset token has been generated.'
      );
      setScreen('reset');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: { token: tokenInput, newPassword: password, confirmPassword },
      });
      setInfoMsg(isAr ? 'تم تحديث كلمة المرور بنجاح. سجل الدخول الآن.' : 'Password updated. You can now sign in.');
      setPassword('');
      setConfirmPassword('');
      setScreen('login');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/verify-email', { method: 'POST', body: { token: tokenInput } });
      setInfoMsg(isAr ? 'تم تأكيد البريد الإلكتروني بنجاح.' : 'Email verified successfully.');
      setScreen('login');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/bootstrap-admin', {
        method: 'POST',
        body: { fullName, email, password, confirmPassword, locale },
      });
      setNeedsAdminSetup(false);
      await onAuthSuccess();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusy(false);
    }
  };

  const sampleTermCourses = isAr
    ? [
        { code: 'MIS 201', name: 'تحليل وتصميم النظم', hrs: 3, grade: '90%' },
        { code: 'SE 102', name: 'تراكيب البيانات والخوارزميات', hrs: 3, grade: '85%' },
        { code: 'FIN 210', name: 'مبادئ الإدارة المالية', hrs: 3, grade: '—' },
      ]
    : [
        { code: 'MIS 201', name: 'Systems Analysis & Design', hrs: 3, grade: '90%' },
        { code: 'SE 102', name: 'Data Structures & Algorithms', hrs: 3, grade: '85%' },
        { code: 'FIN 210', name: 'Principles of Finance', hrs: 3, grade: '—' },
      ];

  const capabilityRows = isAr
    ? [
        {
          idx: '01',
          title: 'خطة دراسية مرنة ومكتبة مقررات',
          body: 'انسخ الخطة المرجعية لتخصصك أو رتّب الفصول يدويًا، واحفظ فصولك الفارغة، واربط كل مقرر بموضوعات ومصادر المكتبة التعليمية دون التأثير على ساعاتك الرسمية.',
          meta: 'دبلوم · بكالوريوس · ماجستير · عزل آمن عند تغيير التخصص',
        },
        {
          idx: '02',
          title: 'حاسبة معدل مرجّحة وفصل المنجز عن المتوقع',
          body: 'احسب معدلك المئوي أو الرباعي بدقة حسب الساعات المعتمدة. أي مقرر تترك درجته فارغة يبقى مجهولًا (تقديريًا) ولا يُحسب صفرًا أبدًا.',
          meta: 'تقدير مرجّح بالساعات · التقدم الفعلي مقابل المتوقع',
        },
        {
          idx: '03',
          title: 'تقويم موحّد وجدول محاضرات أسبوعي',
          body: 'اجمع المحاضرات والامتحانات والواجبات وجلسات المراجعة في جدول واحد، مع تنبيه هادئ عند تعارض المواعيد وتذكيرات متزامنة.',
          meta: 'محاضرات · امتحانات · مهام · تنبيه تعارض',
        },
        {
          idx: '04',
          title: 'مساري اليومي واكتشف مسارك المهاري',
          body: 'تابع عاداتك الدراسية بسلسلة أيام واقعية ونقاط XP مرتبطة بإنجاز الموضوعات والمهام والاختبارات الفعلية، وتصفح دورات وشهادات بروابط جهاتها الرسمية.',
          meta: 'بنك أسئلة محلي · تصدير JSON بأي وقت',
        },
      ]
    : [
        {
          idx: '01',
          title: 'Flexible Study Plan & Course Library',
          body: 'Clone your program reference plan or arrange terms manually, keep empty semesters, and pair every course with organized library topics and saved references.',
          meta: 'Diploma · Bachelor · Master · Safe archival on major change',
        },
        {
          idx: '02',
          title: 'Credit-Weighted GPA & Actual vs. Projected Hours',
          body: 'Calculate percentage or 4.00 GPA strictly weighted by course credits. Any blank grade stays unknown (estimated) and is never treated as zero.',
          meta: 'Credit-weighted math · Capped graduation meter',
        },
        {
          idx: '03',
          title: 'Unified Academic Calendar & Weekly Grid',
          body: 'Keep lectures, exams, assignments, and review sessions in one timeline with quiet overlap detection and custom reminders.',
          meta: 'Lectures · Exams · Assignments · Conflict alerts',
        },
        {
          idx: '04',
          title: 'Daily Study Habits & Career Skill Tracks',
          body: 'Build consistent streaks with XP tied strictly to real completed topics, tasks, and local review quizzes, plus official external courses and certificates.',
          meta: 'Local analytics · JSON data export anytime',
        },
      ];

  const capabilityIcons = [
    <GraduationCap key="plan" className="w-5 h-5 text-[#1D4ED8]" aria-hidden="true" />,
    <Calculator key="gpa" className="w-5 h-5 text-[#0F766E]" aria-hidden="true" />,
    <Calendar key="cal" className="w-5 h-5 text-[#1D4ED8]" aria-hidden="true" />,
    <Flame key="daily" className="w-5 h-5 text-[#B45309]" aria-hidden="true" />,
  ];

  const capabilityIconBgs = [
    'bg-[#EFF6FF]',
    'bg-[#ECFDF5]',
    'bg-[#EFF6FF]',
    'bg-[#FFFBEB]',
  ];

  const authCompanionMood = errorMsg
    ? 'alert'
    : screen === 'verify' || screen === 'reset'
    ? 'studying'
    : 'welcome';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#F6F9FC] text-[#152033] flex flex-col selection:bg-[#1D4ED8]/15 selection:text-[#1E40AF]"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 85% 44% at 50% -6%, rgba(29, 78, 216, 0.055), transparent 72%)',
      }}
    >
      <a
        href="#welcome-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-lg focus:bg-[#1D4ED8] focus:text-white focus:text-xs focus:font-semibold"
      >
        {isAr ? 'تخطي إلى المحتوى الرئيسي' : 'Skip to main content'}
      </a>

      {/* Clean 3-Zone Educational Top Bar */}
      <header className="bg-[#F6F9FC]/90 backdrop-blur-md border-b border-[#DCE6F2] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setScreen('welcome');
              setErrorMsg(null);
            }}
            className="flex items-center gap-2.5 text-base font-bold tracking-tight text-[#152033] whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <MasarBrandMark size={28} />
            <span>{strings.brandFull}</span>
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475569]">
            <button
              type="button"
              onClick={() => setScreen('welcome')}
              className="hover:text-[#1D4ED8] hover:underline underline-offset-4 whitespace-nowrap shrink-0 min-h-[44px]"
            >
              {isAr ? 'نظرة عامة' : 'Overview'}
            </button>
            <a
              href="#capabilities-heading"
              onClick={() => setScreen('welcome')}
              className="hover:text-[#1D4ED8] hover:underline underline-offset-4 whitespace-nowrap shrink-0 min-h-[44px] flex items-center"
            >
              {isAr ? 'الأدوات التعليمية' : 'Learning Tools'}
            </a>
            <button
              type="button"
              onClick={onToggleLocale}
              className="flex items-center gap-1.5 hover:text-[#1D4ED8] whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Languages className="w-4 h-4 shrink-0" />
              <span>{strings.switchLang}</span>
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLocale}
              className="md:hidden px-3 py-2 rounded-xl border border-[#DCE6F2] bg-white text-xs font-semibold text-[#152033] whitespace-nowrap min-h-[44px]"
            >
              {strings.switchLang}
            </button>
            <button
              type="button"
              onClick={() => {
                setScreen('login');
                setErrorMsg(null);
              }}
              className="px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] whitespace-nowrap shrink-0 min-h-[44px]"
            >
              {strings.login}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="welcome-main" tabIndex={-1} className="flex-1 max-w-6xl w-full mx-auto px-4 lg:px-8 py-12 lg:py-20 focus:outline-none">
        {screen === 'welcome' ? (
          <div className="space-y-24 lg:space-y-28">
            {/* Educational Hero + Unified «رفيق مسار» Preview Card */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="text-xs font-semibold text-[#0F766E] tracking-wide">
                  {isAr ? 'دبلوم · بكالوريوس · ماجستير · مساحة تعليمية ذكية' : 'Diploma · Bachelor · Master · Personal Study Hub'}
                </div>

                <h1 className="text-[clamp(2.05rem,3.4vw,2.95rem)] font-bold text-[#152033] leading-[1.3] tracking-tight text-balance">
                  {strings.tagline}
                </h1>

                <p className="text-base text-[#475569] leading-[1.8] max-w-lg">
                  {strings.heroSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('register');
                      setErrorMsg(null);
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] shadow-[0_8px_22px_-10px_rgba(29,78,216,0.5)] whitespace-nowrap min-h-[44px]"
                  >
                    <span>{strings.register}</span>
                    <ArrowNext className="w-4 h-4 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('login');
                      setErrorMsg(null);
                    }}
                    className="px-5 py-3 rounded-xl bg-white border border-[#DCE6F2] text-[#152033] text-sm font-semibold hover:bg-[#EEF4FB] whitespace-nowrap min-h-[44px]"
                  >
                    {strings.login}
                  </button>
                </div>

                <div className="pt-5 border-t border-[#DCE6F2] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#475569]">
                  <span className="font-semibold text-[#152033]">
                    {isAr ? 'خطط دراسية مرنة' : 'Flexible study plans'}
                  </span>
                  <span aria-hidden="true" className="text-[#475569]">·</span>
                  <span>{isAr ? 'حاسبة معدل مرجّحة' : 'Credit-weighted GPA'}</span>
                  <span aria-hidden="true" className="text-[#475569]">·</span>
                  <span>{isAr ? 'عربي RTL وإنجليزي LTR' : 'Arabic RTL & English LTR'}</span>
                </div>
              </div>

              {/* Unified Educational Companion & Study Snapshot Card */}
              <div className="lg:col-span-6">
                <div
                  aria-label={isAr ? 'نموذج حي من مساحة الطالب في مسار' : 'Preview of MASAR student ledger'}
                  className="bg-white border border-[#DCE6F2] rounded-2xl overflow-hidden shadow-[0_18px_45px_-28px_rgba(29,78,216,0.14)]"
                >
                  {/* Integrated Rafiq Header Strip */}
                  <div className="px-6 py-4 bg-[#EEF4FB]/85 border-b border-[#DCE6F2] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="shrink-0 w-12 h-12 rounded-xl bg-white border border-[#DCE6F2] flex items-center justify-center">
                        <MasarCompanion
                          mood="welcome"
                          size={42}
                          label={isAr ? 'شخصية رفيق مسار الترحيبية' : 'Rafiq MASAR Companion'}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#1D4ED8]">
                          {isAr ? 'رفيق مسار · مساحتك التعليمية' : 'Rafiq MASAR · Learning Hub'}
                        </div>
                        <div className="text-sm font-bold text-[#152033]">
                          {isAr ? 'نظم المعلومات الإدارية · الفصل الأول 2026' : 'Management Information Systems · Fall 2026'}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold font-tabular text-[#475569] shrink-0">
                      {isAr ? '65 / 130 ساعة' : '65 / 130 hrs'}
                    </span>
                  </div>

                  {/* Balanced Progress Ring + Educational Metrics */}
                  <div className="p-6 border-b border-[#EBF1F7] grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                    <div className="sm:col-span-8">
                      <CreditProgressDonut
                        locale={locale}
                        actualCredits={65}
                        projectedCredits={80}
                        targetCredits={130}
                      />
                    </div>
                    <div className="sm:col-span-4 sm:border-s sm:border-[#EBF1F7] sm:ps-5 space-y-4">
                      <div>
                        <div className="text-xs text-[#475569] mb-0.5">{isAr ? 'المعدل التراكمي' : 'Weighted GPA'}</div>
                        <div className="text-2xl font-bold font-tabular text-[#0F766E]">83.04%</div>
                      </div>
                      <div className="pt-3 border-t border-[#F1F5F9]">
                        <div className="text-xs text-[#475569] mb-0.5">{isAr ? 'الاستمرارية' : 'Study Streak'}</div>
                        <div className="text-base font-bold font-tabular text-[#152033]">
                          <span dir="ltr" className="inline-block">60 XP · 3/d</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Airy Course Ledger Preview */}
                  <div className="px-6 py-5">
                    <div className="text-xs font-semibold text-[#475569] mb-3">
                      {isAr ? 'مقررات الفصل الحالي في الخطة' : 'Active Semester Course Ledger'}
                    </div>
                    <div className="divide-y divide-[#F1F5F9]">
                      {sampleTermCourses.map((c) => (
                        <div key={c.code} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-code text-[#1D4ED8] font-semibold shrink-0">{c.code}</span>
                            <span className="font-medium text-[#152033] truncate">{c.name}</span>
                          </div>
                          <div className="flex items-center gap-4 font-tabular text-[#475569] shrink-0">
                            <span>{c.hrs}h</span>
                            <span className="font-semibold text-[#152033] min-w-[36px] text-end">{c.grade}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Calm Academic Footer Strip */}
                  <div className="px-6 py-3 bg-[#F8FBFF] border-t border-[#EBF1F7] flex items-center justify-between text-xs text-[#475569]">
                    <span>{isAr ? 'الموعد القادم: مراجعة امتحان نصفي' : 'Next Event: Midterm Exam Review'}</span>
                    <span className="font-tabular font-semibold text-[#0F766E]">2026-12-05</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Serene 2x2 Educational Capabilities Cards */}
            <section aria-labelledby="capabilities-heading" className="space-y-8">
              <div className="max-w-2xl">
                <h2 id="capabilities-heading" className="scroll-mt-20 text-2xl lg:text-[1.75rem] font-bold text-[#152033] leading-snug">
                  {isAr ? 'أدوات مترابطة لرحلتك الجامعية دون تعقيد' : 'Connected academic tools built for student clarity'}
                </h2>
                <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                  {isAr
                    ? 'تعمل كمفكرة ومرجع شخصي هادئ للطالب — وتمنحك صورة واضحة دون استبدال الأنظمة الجامعية الرسمية.'
                    : 'Designed as your calm personal academic ledger without replacing official university systems.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
                {capabilityRows.map((row, idx) => (
                  <article
                    key={row.idx}
                    className="bg-white border border-[#DCE6F2] rounded-2xl p-6 lg:p-7 flex flex-col justify-between gap-4 shadow-[0_6px_24px_-18px_rgba(29,78,216,0.08)]"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-3.5">
                        <span className={`w-10 h-10 rounded-xl ${capabilityIconBgs[idx]} flex items-center justify-center shrink-0`}>
                          {capabilityIcons[idx]}
                        </span>
                        <h3 className="text-base lg:text-lg font-bold text-[#152033] leading-snug">{row.title}</h3>
                      </div>
                      <p className="text-sm text-[#475569] leading-[1.75]">{row.body}</p>
                    </div>
                    <div className="pt-3 border-t border-[#F1F5F9] text-xs font-medium text-[#475569]">
                      {row.meta}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Clean Academic Launch CTA (No Payment/Pricing) */}
            <section className="bg-[#EEF4FB] border border-[#D4E2F4] rounded-2xl p-7 lg:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
              <div className="max-w-xl">
                <div className="text-xs font-semibold text-[#1D4ED8] mb-2">
                  {isAr ? 'ابدأ رحلتك الدراسية المنظمة' : 'Start Your Organized Academic Journey'}
                </div>
                <h2 className="text-xl lg:text-2xl font-bold text-[#152033] leading-snug">
                  {isAr ? 'أنشئ مساحتك الدراسية ورتّب مقرراتك ومعدلك في دقائق' : 'Set up your study workspace, courses, and GPA in minutes'}
                </h2>
                <p className="text-sm text-[#475569] mt-2.5 leading-[1.75]">
                  {isAr
                    ? 'اختر تخصصك أو أضف مقرراتك بحرية، وتابع تقدمك ومكتبتك التعليمية وجدولك الأسبوعي من مكان واحد.'
                    : 'Choose your program or customize courses freely, and track your progress, library, and schedule from one place.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setScreen('register');
                    setErrorMsg(null);
                  }}
                  className="px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] shadow-[0_8px_22px_-10px_rgba(29,78,216,0.45)] whitespace-nowrap min-h-[44px]"
                >
                  {strings.register}
                </button>
              </div>
            </section>
          </div>
        ) : (
          <div className="max-w-md mx-auto bg-white border border-[#DCE6F2] rounded-2xl p-6 lg:p-8 shadow-[0_14px_40px_-24px_rgba(29,78,216,0.14)]">
            <div className="flex items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-3 min-w-0">
                <MasarBrandMark size={34} />
                <div className="min-w-0">
                  <h1 className="text-xl font-bold text-[#152033]">
                    {screen === 'login' && strings.login}
                    {screen === 'register' && strings.register}
                    {screen === 'forgot' && strings.forgotPassword}
                    {screen === 'reset' && strings.resetPassword}
                    {screen === 'verify' && strings.verifyEmail}
                    {screen === 'setupAdmin' && (isAr ? 'إعداد المشرف العام الأول' : 'Initial Super Admin Setup')}
                  </h1>
                  <p className="text-xs text-[#475569]">{strings.brandFull}</p>
                </div>
              </div>
              <MasarCompanion
                mood={authCompanionMood}
                size={48}
                animate={false}
                label={isAr ? 'رفيق مسار' : 'Rafiq MASAR'}
              />
            </div>

            {errorMsg && <div className="mb-4"><SubtleBanner tone="error">{errorMsg}</SubtleBanner></div>}
            {infoMsg && <div className="mb-4"><SubtleBanner tone="success">{infoMsg}</SubtleBanner></div>}

            {screen === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-semibold mb-1.5 text-[#152033]">
                    {strings.email}
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@university.edu"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-sm font-semibold mb-1.5 text-[#152033]">
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full ps-3.5 pe-11 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm min-h-[44px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? (isAr ? 'إخفاء كلمة المرور' : 'Hide password') : isAr ? 'إظهار كلمة المرور' : 'Show password'}
                      className="absolute inset-y-0 end-0 text-[#475569] hover:text-[#152033] min-w-[44px] min-h-[44px] flex items-center justify-center"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-600 inline-flex items-center justify-center gap-2"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{busy ? strings.loading : strings.login}</span>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
                  <button type="button" onClick={() => setScreen('forgot')} className="text-[#1D4ED8] hover:underline min-h-[40px]">
                    {strings.forgotPassword}
                  </button>
                  <button type="button" onClick={() => setScreen('register')} className="text-[#152033] font-semibold hover:underline min-h-[40px]">
                    {strings.register}
                  </button>
                </div>

                {needsAdminSetup && (
                  <div className="pt-3 border-t border-[#E2E8F0] text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setInfoMsg(null);
                        setScreen('setupAdmin');
                      }}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline min-h-[40px]"
                    >
                      {isAr ? 'أول تشغيل: إعداد حساب المشرف العام' : 'First run: Set up initial Super Admin'}
                    </button>
                  </div>
                )}
              </form>
            )}

            {screen === 'register' && (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label htmlFor="reg-name" className="block text-sm font-semibold mb-1.5 text-[#152033]">
                    {strings.fullName}
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="reg-email" className="text-sm font-semibold text-[#152033]">
                      {strings.email}{' '}
                      <span className="text-xs font-normal text-[#64748B]">
                        ({isAr ? 'اختياري' : 'Optional'})
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !skipEmail;
                        setSkipEmail(next);
                        if (next) setEmail('');
                      }}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      {skipEmail
                        ? isAr
                          ? 'إدخال بريد إلكتروني'
                          : 'Enter email instead'
                        : isAr
                        ? 'تخطي البريد الإلكتروني'
                        : 'Skip email step'}
                    </button>
                  </div>
                  {skipEmail ? (
                    <SubtleBanner tone="info">
                      {isAr
                        ? 'تم تخطي خطوة البريد الإلكتروني — سيتم إنشاء معرّف دخول تلقائي لحسابك فور التسجيل.'
                        : 'Email step skipped — a login ID will be generated automatically for your account.'}
                    </SubtleBanner>
                  ) : (
                    <>
                      <input
                        id="reg-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={isAr ? 'اختياري — اتركه فارغًا للتخطي' : 'Optional — leave blank to skip'}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm"
                      />
                    </>
                  )}
                </div>
                <PasswordInputWithToggle
                  id="reg-password"
                  label={strings.password}
                  value={password}
                  onChange={setPassword}
                  locale={locale}
                  minLength={8}
                  autoComplete="new-password"
                />
                <PasswordStrengthMeter password={password} locale={locale} />
                <PasswordInputWithToggle
                  id="reg-confirm"
                  label={strings.confirmPassword}
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  locale={locale}
                  minLength={8}
                  autoComplete="new-password"
                />

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-600 inline-flex items-center justify-center gap-2"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{busy ? strings.loading : strings.register}</span>
                </button>
                <div className="text-center text-xs">
                  <button type="button" onClick={() => setScreen('login')} className="text-[#1D4ED8] hover:underline min-h-[40px]">
                    {strings.backToLogin}
                  </button>
                </div>
              </form>
            )}

            {screen === 'forgot' && (
              <form onSubmit={handleForgot} className="space-y-4">
                <div>
                  <label htmlFor="forgot-email" className="block text-sm font-semibold mb-1.5 text-[#152033]">
                    {strings.email}
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-600 inline-flex items-center justify-center gap-2"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{isAr ? 'إرسال رابط الاستعادة' : 'Send Reset Instructions'}</span>
                </button>
                <button type="button" onClick={() => setScreen('login')} className="w-full text-xs text-[#1D4ED8] hover:underline min-h-[40px]">
                  {strings.backToLogin}
                </button>
              </form>
            )}

            {screen === 'reset' && (
              <form onSubmit={handleReset} className="space-y-4">
                <div>
                  <label htmlFor="reset-token" className="block text-sm font-semibold mb-1.5 text-[#152033]">
                    {isAr ? 'رمز إعادة التعيين' : 'Reset Token'}
                  </label>
                  <input
                    id="reset-token"
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm font-code"
                  />
                </div>
                <PasswordInputWithToggle
                  id="reset-pw"
                  label={strings.password}
                  value={password}
                  onChange={setPassword}
                  locale={locale}
                  minLength={8}
                  autoComplete="new-password"
                />
                <PasswordStrengthMeter password={password} locale={locale} />
                <PasswordInputWithToggle
                  id="reset-pw2"
                  label={strings.confirmPassword}
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  locale={locale}
                  minLength={8}
                  autoComplete="new-password"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-600 inline-flex items-center justify-center gap-2"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{strings.resetPassword}</span>
                </button>
                <button type="button" onClick={() => setScreen('login')} className="w-full text-xs text-[#1D4ED8] hover:underline min-h-[40px]">
                  {strings.backToLogin}
                </button>
              </form>
            )}

            {screen === 'verify' && (
              <form onSubmit={handleVerifyEmail} className="space-y-4">
                <div>
                  <label htmlFor="verify-token" className="block text-sm font-semibold mb-1.5 text-[#152033]">
                    {isAr ? 'رمز تأكيد البريد' : 'Email Verification Token'}
                  </label>
                  <input
                    id="verify-token"
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm font-code"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 min-h-[44px] rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D5D57] disabled:bg-slate-300 disabled:text-slate-600 inline-flex items-center justify-center gap-2"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{strings.verifyEmail}</span>
                </button>
                <button type="button" onClick={() => setScreen('login')} className="w-full text-xs text-[#1D4ED8] hover:underline min-h-[40px]">
                  {strings.backToLogin}
                </button>
              </form>
            )}

            {screen === 'setupAdmin' && (
              <form onSubmit={handleBootstrapAdmin} className="space-y-4">
                <SubtleBanner tone="info">
                  {isAr
                    ? 'يظهر هذا الإعداد لمرة واحدة فقط عند التشغيل الأول لإنشاء حساب المشرف العام الأول.'
                    : 'This one-time setup appears only on first run to create the initial Super Admin account.'}
                </SubtleBanner>
                <div>
                  <label htmlFor="admin-init-name" className="block text-sm font-semibold mb-1.5 text-[#152033]">
                    {strings.fullName}
                  </label>
                  <input
                    id="admin-init-name"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="admin-init-email" className="block text-sm font-semibold mb-1.5 text-[#152033]">
                    {strings.email}
                  </label>
                  <input
                    id="admin-init-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm"
                  />
                </div>
                <PasswordInputWithToggle
                  id="admin-init-pw"
                  label={strings.password}
                  value={password}
                  onChange={setPassword}
                  locale={locale}
                  minLength={8}
                  autoComplete="new-password"
                />
                <PasswordStrengthMeter password={password} locale={locale} />
                <PasswordInputWithToggle
                  id="admin-init-pw2"
                  label={strings.confirmPassword}
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  locale={locale}
                  minLength={8}
                  autoComplete="new-password"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-600 inline-flex items-center justify-center gap-2"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{busy ? strings.loading : isAr ? 'إنشاء حساب المشرف العام' : 'Create Super Admin'}</span>
                </button>
                <button type="button" onClick={() => setScreen('login')} className="w-full text-xs text-[#1D4ED8] hover:underline min-h-[40px]">
                  {strings.backToLogin}
                </button>
              </form>
            )}
          </div>
        )}
      </main>

      {/* Quiet Educational Footer */}
      <footer className="border-t border-[#DCE6F2] bg-white py-5 px-4 lg:px-8">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[#475569]">
          <div className="flex items-center gap-2 font-semibold text-[#152033]">
            <MasarBrandMark size={20} />
            <span>{strings.brandFull}</span>
          </div>
          <div>
            <span>{isAr ? 'أداة شخصية مساعدة وليست بديلًا عن النظام الجامعي الرسمي' : 'Personal academic companion tool'}</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
