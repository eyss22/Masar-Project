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
    <GraduationCap key="plan" size={20} style={{ color: '#1D4ED8' }} aria-hidden="true" />,
    <Calculator key="gpa" size={20} style={{ color: '#0F766E' }} aria-hidden="true" />,
    <Calendar key="cal" size={20} style={{ color: '#1D4ED8' }} aria-hidden="true" />,
    <Flame key="daily" size={20} style={{ color: '#B45309' }} aria-hidden="true" />,
  ];

  const capabilityIconBgs = ['#EFF6FF', '#ECFDF5', '#EFF6FF', '#FFFBEB'];

  const authCompanionMood = errorMsg
    ? 'alert'
    : screen === 'verify' || screen === 'reset'
    ? 'studying'
    : 'welcome';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-vh-100 d-flex flex-column"
      style={{
        backgroundColor: '#F6F9FC',
        color: '#152033',
        backgroundImage: 'radial-gradient(ellipse 85% 44% at 50% -6%, rgba(29, 78, 216, 0.055), transparent 72%)',
      }}
    >
      <a href="#welcome-main" className="masar-skip-link">
        {isAr ? 'تخطي إلى المحتوى الرئيسي' : 'Skip to main content'}
      </a>

      {/* Clean 3-Zone Educational Top Bar */}
      <header className="masar-topbar sticky-top" style={{ height: '4rem' }}>
        <div className="container-xl h-100 px-3 px-lg-4 d-flex align-items-center justify-content-between gap-4">
          <button
            type="button"
            onClick={() => {
              setScreen('welcome');
              setErrorMsg(null);
            }}
            className="btn btn-link text-decoration-none p-0 d-flex align-items-center gap-2 fw-bold fs-6 text-nowrap flex-shrink-0"
            style={{ color: '#152033', minHeight: 44 }}
          >
            <MasarBrandMark size={28} />
            <span>{strings.brandFull}</span>
          </button>

          <nav className="d-none d-md-flex align-items-center gap-4 small fw-medium" style={{ color: '#475569' }}>
            <button
              type="button"
              onClick={() => setScreen('welcome')}
              className="btn btn-link text-decoration-none p-0 small fw-medium text-nowrap"
              style={{ color: '#475569', minHeight: 44 }}
            >
              {isAr ? 'نظرة عامة' : 'Overview'}
            </button>
            <a
              href="#capabilities-heading"
              onClick={() => setScreen('welcome')}
              className="text-decoration-none small fw-medium text-nowrap d-flex align-items-center"
              style={{ color: '#475569', minHeight: 44 }}
            >
              {isAr ? 'الأدوات التعليمية' : 'Learning Tools'}
            </a>
            <button
              type="button"
              onClick={onToggleLocale}
              className="btn btn-link text-decoration-none p-0 d-flex align-items-center gap-1 small fw-medium text-nowrap"
              style={{ color: '#475569', minHeight: 44 }}
            >
              <Languages size={16} className="flex-shrink-0" />
              <span>{strings.switchLang}</span>
            </button>
          </nav>

          <div className="d-flex align-items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={onToggleLocale}
              className="btn-masar-outline d-md-none masar-touch-btn"
            >
              {strings.switchLang}
            </button>
            <button
              type="button"
              onClick={() => {
                setScreen('login');
                setErrorMsg(null);
              }}
              className="btn-masar-primary masar-touch-btn text-nowrap"
            >
              {strings.login}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="welcome-main" tabIndex={-1} className="flex-grow-1 container-xl py-5 px-3 px-lg-4">
        {screen === 'welcome' ? (
          <div className="d-flex flex-column gap-5 py-lg-4">
            {/* Educational Hero + Unified «رفيق مسار» Preview Card */}
            <section className="row g-4 g-lg-5 align-items-center">
              <div className="col-12 col-lg-6 d-flex flex-column gap-3">
                <div className="small fw-semibold" style={{ color: '#0F766E' }}>
                  {isAr ? 'دبلوم · بكالوريوس · ماجستير · مساحة تعليمية ذكية' : 'Diploma · Bachelor · Master · Personal Study Hub'}
                </div>

                <h1 className="fw-bold mb-0" style={{ fontSize: 'clamp(2.05rem, 3.4vw, 2.95rem)', color: '#152033', lineHeight: 1.3 }}>
                  {strings.tagline}
                </h1>

                <p className="fs-6 mb-0" style={{ color: '#475569', lineHeight: 1.8, maxWidth: '32rem' }}>
                  {strings.heroSubtitle}
                </p>

                <div className="d-flex flex-wrap align-items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('register');
                      setErrorMsg(null);
                    }}
                    className="btn-masar-primary px-4 py-2 fs-6"
                    style={{ minHeight: 46, boxShadow: '0 8px 22px -10px rgba(29,78,216,0.5)' }}
                  >
                    <span>{strings.register}</span>
                    <ArrowNext size={16} className="flex-shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('login');
                      setErrorMsg(null);
                    }}
                    className="btn-masar-outline px-4 py-2 fs-6"
                    style={{ minHeight: 46 }}
                  >
                    {strings.login}
                  </button>
                </div>

                <div className="pt-3 border-top d-flex flex-wrap align-items-center gap-3 small" style={{ color: '#475569', borderColor: '#DCE6F2' }}>
                  <span className="fw-semibold" style={{ color: '#152033' }}>
                    {isAr ? 'خطط دراسية مرنة' : 'Flexible study plans'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{isAr ? 'حاسبة معدل مرجّحة' : 'Credit-weighted GPA'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{isAr ? 'عربي RTL وإنجليزي LTR' : 'Arabic RTL & English LTR'}</span>
                </div>
              </div>

              {/* Unified Educational Companion & Study Snapshot Card */}
              <div className="col-12 col-lg-6">
                <div
                  aria-label={isAr ? 'نموذج حي من مساحة الطالب في مسار' : 'Preview of MASAR student ledger'}
                  className="bg-white border rounded-4 overflow-hidden"
                  style={{ borderColor: '#DCE6F2', boxShadow: '0 18px 45px -28px rgba(29,78,216,0.14)' }}
                >
                  {/* Integrated Rafiq Header Strip */}
                  <div
                    className="px-4 py-3 border-bottom d-flex flex-wrap align-items-center justify-content-between gap-3"
                    style={{ backgroundColor: 'rgba(238, 244, 251, 0.85)', borderColor: '#DCE6F2' }}
                  >
                    <div className="d-flex align-items-center gap-3 min-w-0">
                      <div
                        className="flex-shrink-0 rounded-3 bg-white border d-flex align-items-center justify-content-center"
                        style={{ width: 48, height: 48, borderColor: '#DCE6F2' }}
                      >
                        <MasarCompanion
                          mood="welcome"
                          size={42}
                          label={isAr ? 'شخصية رفيق مسار الترحيبية' : 'Rafiq MASAR Companion'}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="small fw-semibold" style={{ color: '#1D4ED8' }}>
                          {isAr ? 'رفيق مسار · مساحتك التعليمية' : 'Rafiq MASAR · Learning Hub'}
                        </div>
                        <div className="small fw-bold" style={{ color: '#152033' }}>
                          {isAr ? 'نظم المعلومات الإدارية · الفصل الأول 2026' : 'Management Information Systems · Fall 2026'}
                        </div>
                      </div>
                    </div>
                    <span className="small fw-semibold font-tabular flex-shrink-0" style={{ color: '#475569' }}>
                      {isAr ? '65 / 130 ساعة' : '65 / 130 hrs'}
                    </span>
                  </div>

                  {/* Balanced Progress Ring + Educational Metrics */}
                  <div className="p-4 border-bottom row g-3 align-items-center m-0" style={{ borderColor: '#EBF1F7' }}>
                    <div className="col-12 col-sm-8">
                      <CreditProgressDonut
                        locale={locale}
                        actualCredits={65}
                        projectedCredits={80}
                        targetCredits={130}
                      />
                    </div>
                    <div className="col-12 col-sm-4 d-flex flex-column gap-3">
                      <div>
                        <div className="small mb-1" style={{ color: '#475569' }}>{isAr ? 'المعدل التراكمي' : 'Weighted GPA'}</div>
                        <div className="fs-4 fw-bold font-tabular" style={{ color: '#0F766E' }}>83.04%</div>
                      </div>
                      <div className="pt-2 border-top" style={{ borderColor: '#F1F5F9' }}>
                        <div className="small mb-1" style={{ color: '#475569' }}>{isAr ? 'الاستمرارية' : 'Study Streak'}</div>
                        <div className="fs-6 fw-bold font-tabular" style={{ color: '#152033' }}>
                          <span dir="ltr" className="d-inline-block">60 XP · 3/d</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Airy Course Ledger Preview */}
                  <div className="px-4 py-3">
                    <div className="small fw-semibold mb-2" style={{ color: '#475569' }}>
                      {isAr ? 'مقررات الفصل الحالي في الخطة' : 'Active Semester Course Ledger'}
                    </div>
                    <div className="d-flex flex-column">
                      {sampleTermCourses.map((c, idx) => (
                        <div
                          key={c.code}
                          className={`py-2 d-flex align-items-center justify-content-between gap-3 small ${
                            idx > 0 ? 'border-top' : ''
                          }`}
                          style={{ borderColor: '#F1F5F9' }}
                        >
                          <div className="d-flex align-items-center gap-3 min-w-0">
                            <span className="font-code fw-semibold flex-shrink-0" style={{ color: '#1D4ED8' }}>{c.code}</span>
                            <span className="fw-medium text-truncate" style={{ color: '#152033' }}>{c.name}</span>
                          </div>
                          <div className="d-flex align-items-center gap-3 font-tabular flex-shrink-0" style={{ color: '#475569' }}>
                            <span>{c.hrs}h</span>
                            <span className="fw-semibold text-end" style={{ color: '#152033', minWidth: 36 }}>{c.grade}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Calm Academic Footer Strip */}
                  <div
                    className="px-4 py-2 border-top d-flex align-items-center justify-content-between small"
                    style={{ backgroundColor: '#F8FBFF', borderColor: '#EBF1F7', color: '#475569' }}
                  >
                    <span>{isAr ? 'الموعد القادم: مراجعة امتحان نصفي' : 'Next Event: Midterm Exam Review'}</span>
                    <span className="font-tabular fw-semibold" style={{ color: '#0F766E' }}>2026-12-05</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Serene 2x2 Educational Capabilities Cards */}
            <section aria-labelledby="capabilities-heading" className="d-flex flex-column gap-4 pt-3">
              <div style={{ maxWidth: '42rem' }}>
                <h2 id="capabilities-heading" className="h3 fw-bold mb-2" style={{ color: '#152033' }}>
                  {isAr ? 'أدوات مترابطة لرحلتك الجامعية دون تعقيد' : 'Connected academic tools built for student clarity'}
                </h2>
                <p className="small mb-0" style={{ color: '#475569', lineHeight: 1.7 }}>
                  {isAr
                    ? 'تعمل كمفكرة ومرجع شخصي هادئ للطالب — وتمنحك صورة واضحة دون استبدال الأنظمة الجامعية الرسمية.'
                    : 'Designed as your calm personal academic ledger without replacing official university systems.'}
                </p>
              </div>

              <div className="row g-4">
                {capabilityRows.map((row, idx) => (
                  <div key={row.idx} className="col-12 col-md-6 d-flex">
                    <article
                      className="bg-white border rounded-4 p-4 d-flex flex-column justify-content-between gap-3 w-100"
                      style={{ borderColor: '#DCE6F2', boxShadow: '0 6px 24px -18px rgba(29,78,216,0.08)' }}
                    >
                      <div className="d-flex flex-column gap-2">
                        <div className="d-flex align-items-center gap-3">
                          <span
                            className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                            style={{ width: 40, height: 40, backgroundColor: capabilityIconBgs[idx] }}
                          >
                            {capabilityIcons[idx]}
                          </span>
                          <h3 className="h6 fw-bold mb-0" style={{ color: '#152033' }}>{row.title}</h3>
                        </div>
                        <p className="small mb-0" style={{ color: '#475569', lineHeight: 1.75 }}>{row.body}</p>
                      </div>
                      <div className="pt-3 border-top small fw-medium" style={{ borderColor: '#F1F5F9', color: '#475569' }}>
                        {row.meta}
                      </div>
                    </article>
                  </div>
                ))}
              </div>
            </section>

            {/* Clean Academic Launch CTA */}
            <section
              className="border rounded-4 p-4 p-lg-5 d-flex flex-column flex-lg-row align-items-start align-items-lg-center justify-content-between gap-4"
              style={{ backgroundColor: '#EEF4FB', borderColor: '#D4E2F4' }}
            >
              <div style={{ maxWidth: '36rem' }}>
                <div className="small fw-semibold mb-2" style={{ color: '#1D4ED8' }}>
                  {isAr ? 'ابدأ رحلتك الدراسية المنظمة' : 'Start Your Organized Academic Journey'}
                </div>
                <h2 className="h4 fw-bold mb-2" style={{ color: '#152033' }}>
                  {isAr ? 'أنشئ مساحتك الدراسية ورتّب مقرراتك ومعدلك في دقائق' : 'Set up your study workspace, courses, and GPA in minutes'}
                </h2>
                <p className="small mb-0" style={{ color: '#475569', lineHeight: 1.75 }}>
                  {isAr
                    ? 'اختر تخصصك أو أضف مقرراتك بحرية، وتابع تقدمك ومكتبتك التعليمية وجدولك الأسبوعي من مكان واحد.'
                    : 'Choose your program or customize courses freely, and track your progress, library, and schedule from one place.'}
                </p>
              </div>
              <div className="d-flex flex-wrap align-items-center gap-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setScreen('register');
                    setErrorMsg(null);
                  }}
                  className="btn-masar-primary px-4 py-2 fs-6"
                  style={{ minHeight: 46, boxShadow: '0 8px 22px -10px rgba(29,78,216,0.45)' }}
                >
                  {strings.register}
                </button>
              </div>
            </section>
          </div>
        ) : (
          <div
            className="mx-auto bg-white border rounded-4 p-4 p-lg-4"
            style={{ maxWidth: 440, borderColor: '#DCE6F2', boxShadow: '0 14px 40px -24px rgba(29,78,216,0.14)' }}
          >
            <div className="d-flex align-items-center justify-content-between gap-3 mb-4">
              <div className="d-flex align-items-center gap-3 min-w-0">
                <MasarBrandMark size={34} />
                <div className="min-w-0">
                  <h1 className="h5 fw-bold mb-0" style={{ color: '#152033' }}>
                    {screen === 'login' && strings.login}
                    {screen === 'register' && strings.register}
                    {screen === 'forgot' && strings.forgotPassword}
                    {screen === 'reset' && strings.resetPassword}
                    {screen === 'verify' && strings.verifyEmail}
                    {screen === 'setupAdmin' && (isAr ? 'إعداد المشرف العام الأول' : 'Initial Super Admin Setup')}
                  </h1>
                  <p className="small mb-0" style={{ color: '#475569' }}>{strings.brandFull}</p>
                </div>
              </div>
              <MasarCompanion
                mood={authCompanionMood}
                size={48}
                animate={false}
                label={isAr ? 'رفيق مسار' : 'Rafiq MASAR'}
              />
            </div>

            {errorMsg && <div className="mb-3"><SubtleBanner tone="error">{errorMsg}</SubtleBanner></div>}
            {infoMsg && <div className="mb-3"><SubtleBanner tone="success">{infoMsg}</SubtleBanner></div>}

            {screen === 'login' && (
              <form onSubmit={handleLogin} className="d-flex flex-column gap-3">
                <div>
                  <label htmlFor="login-email" className="form-label small fw-semibold" style={{ color: '#152033' }}>
                    {strings.email}
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@university.edu"
                    className="masar-input"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="form-label small fw-semibold" style={{ color: '#152033' }}>
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </label>
                  <div className="position-relative">
                    <input
                      id="login-password"
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="masar-input pe-5"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? (isAr ? 'إخفاء كلمة المرور' : 'Hide password') : isAr ? 'إظهار كلمة المرور' : 'Show password'}
                      className="btn btn-link position-absolute top-0 bottom-0 end-0 d-flex align-items-center justify-content-center p-0"
                      style={{ minWidth: 44, minHeight: 44, color: '#475569' }}
                    >
                      {showPass ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={busy} className="btn-masar-primary w-100 fs-6" style={{ minHeight: 44 }}>
                  {busy && <Loader2 size={16} aria-hidden="true" />}
                  <span>{busy ? strings.loading : strings.login}</span>
                </button>

                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-1 small">
                  <button
                    type="button"
                    onClick={() => setScreen('forgot')}
                    className="btn btn-link p-0 small text-decoration-none"
                    style={{ color: '#1D4ED8', minHeight: 40 }}
                  >
                    {strings.forgotPassword}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScreen('register')}
                    className="btn btn-link p-0 small fw-semibold text-decoration-none"
                    style={{ color: '#152033', minHeight: 40 }}
                  >
                    {strings.register}
                  </button>
                </div>

                {needsAdminSetup && (
                  <div className="pt-3 border-top text-center" style={{ borderColor: '#E2E8F0' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setInfoMsg(null);
                        setScreen('setupAdmin');
                      }}
                      className="btn btn-link p-0 small fw-semibold text-decoration-none"
                      style={{ color: '#1D4ED8', minHeight: 40 }}
                    >
                      {isAr ? 'أول تشغيل: إعداد حساب المشرف العام' : 'First run: Set up initial Super Admin'}
                    </button>
                  </div>
                )}
              </form>
            )}

            {screen === 'register' && (
              <form onSubmit={handleRegister} className="d-flex flex-column gap-3">
                <div>
                  <label htmlFor="reg-name" className="form-label small fw-semibold" style={{ color: '#152033' }}>
                    {strings.fullName}
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="masar-input"
                  />
                </div>
                <div>
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                    <label htmlFor="reg-email" className="form-label small fw-semibold mb-0" style={{ color: '#152033' }}>
                      {strings.email}{' '}
                      <span className="fw-normal" style={{ color: '#64748B', fontSize: '0.75rem' }}>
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
                      className="btn btn-link p-0 small fw-semibold text-decoration-none"
                      style={{ color: '#1D4ED8' }}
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
                    <input
                      id="reg-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={isAr ? 'اختياري — اتركه فارغًا للتخطي' : 'Optional — leave blank to skip'}
                      className="masar-input"
                    />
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

                <button type="submit" disabled={busy} className="btn-masar-primary w-100 fs-6" style={{ minHeight: 44 }}>
                  {busy && <Loader2 size={16} aria-hidden="true" />}
                  <span>{busy ? strings.loading : strings.register}</span>
                </button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setScreen('login')}
                    className="btn btn-link p-0 small text-decoration-none"
                    style={{ color: '#1D4ED8', minHeight: 40 }}
                  >
                    {strings.backToLogin}
                  </button>
                </div>
              </form>
            )}

            {screen === 'forgot' && (
              <form onSubmit={handleForgot} className="d-flex flex-column gap-3">
                <div>
                  <label htmlFor="forgot-email" className="form-label small fw-semibold" style={{ color: '#152033' }}>
                    {strings.email}
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="masar-input"
                  />
                </div>
                <button type="submit" disabled={busy} className="btn-masar-primary w-100 fs-6" style={{ minHeight: 44 }}>
                  {busy && <Loader2 size={16} aria-hidden="true" />}
                  <span>{isAr ? 'إرسال رابط الاستعادة' : 'Send Reset Instructions'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('login')}
                  className="btn btn-link p-0 small text-decoration-none"
                  style={{ color: '#1D4ED8', minHeight: 40 }}
                >
                  {strings.backToLogin}
                </button>
              </form>
            )}

            {screen === 'reset' && (
              <form onSubmit={handleReset} className="d-flex flex-column gap-3">
                <div>
                  <label htmlFor="reset-token" className="form-label small fw-semibold" style={{ color: '#152033' }}>
                    {isAr ? 'رمز إعادة التعيين' : 'Reset Token'}
                  </label>
                  <input
                    id="reset-token"
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    className="masar-input font-code"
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
                <button type="submit" disabled={busy} className="btn-masar-primary w-100 fs-6" style={{ minHeight: 44 }}>
                  {busy && <Loader2 size={16} aria-hidden="true" />}
                  <span>{strings.resetPassword}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('login')}
                  className="btn btn-link p-0 small text-decoration-none"
                  style={{ color: '#1D4ED8', minHeight: 40 }}
                >
                  {strings.backToLogin}
                </button>
              </form>
            )}

            {screen === 'verify' && (
              <form onSubmit={handleVerifyEmail} className="d-flex flex-column gap-3">
                <div>
                  <label htmlFor="verify-token" className="form-label small fw-semibold" style={{ color: '#152033' }}>
                    {isAr ? 'رمز تأكيد البريد' : 'Email Verification Token'}
                  </label>
                  <input
                    id="verify-token"
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    className="masar-input font-code"
                  />
                </div>
                <button type="submit" disabled={busy} className="btn-masar-teal w-100 fs-6" style={{ minHeight: 44 }}>
                  {busy && <Loader2 size={16} aria-hidden="true" />}
                  <span>{strings.verifyEmail}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('login')}
                  className="btn btn-link p-0 small text-decoration-none"
                  style={{ color: '#1D4ED8', minHeight: 40 }}
                >
                  {strings.backToLogin}
                </button>
              </form>
            )}

            {screen === 'setupAdmin' && (
              <form onSubmit={handleBootstrapAdmin} className="d-flex flex-column gap-3">
                <SubtleBanner tone="info">
                  {isAr
                    ? 'يظهر هذا الإعداد لمرة واحدة فقط عند التشغيل الأول لإنشاء حساب المشرف العام الأول.'
                    : 'This one-time setup appears only on first run to create the initial Super Admin account.'}
                </SubtleBanner>
                <div>
                  <label htmlFor="admin-init-name" className="form-label small fw-semibold" style={{ color: '#152033' }}>
                    {strings.fullName}
                  </label>
                  <input
                    id="admin-init-name"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="masar-input"
                  />
                </div>
                <div>
                  <label htmlFor="admin-init-email" className="form-label small fw-semibold" style={{ color: '#152033' }}>
                    {strings.email}
                  </label>
                  <input
                    id="admin-init-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="masar-input"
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
                <button type="submit" disabled={busy} className="btn-masar-primary w-100 fs-6" style={{ minHeight: 44 }}>
                  {busy && <Loader2 size={16} aria-hidden="true" />}
                  <span>{busy ? strings.loading : isAr ? 'إنشاء حساب المشرف العام' : 'Create Super Admin'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('login')}
                  className="btn btn-link p-0 small text-decoration-none"
                  style={{ color: '#1D4ED8', minHeight: 40 }}
                >
                  {strings.backToLogin}
                </button>
              </form>
            )}
          </div>
        )}
      </main>

      {/* Quiet Educational Footer */}
      <footer className="border-top bg-white py-4 px-3 px-lg-4" style={{ borderColor: '#DCE6F2' }}>
        <div className="container-xl d-flex flex-wrap align-items-center justify-content-between gap-3 small" style={{ color: '#475569' }}>
          <div className="d-flex align-items-center gap-2 fw-semibold" style={{ color: '#152033' }}>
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
