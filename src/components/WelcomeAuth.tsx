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
  KeyRound,
  Languages,
  Mail,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { Locale } from '../types/masar';
import { t, translateError } from '../i18n/translations';
import { ApiError, apiFetch } from '../utils/api';
import { MasarBrandMark, SubtleBanner } from './ui/DesignSystem';
import { MasarCompanion } from './ui/MasarCompanion';
import { CreditProgressDonut } from './ui/AcademicCharts';

interface WelcomeAuthProps {
  locale: Locale;
  onToggleLocale: () => void;
  onAuthSuccess: () => Promise<void>;
}

type AuthScreen = 'welcome' | 'login' | 'register' | 'forgot' | 'reset' | 'verify' | 'mfa';

const DEMO_ACCOUNTS = [
  { labelAr: 'أحمد خالد (نظم معلومات — تجربة نشطة)', labelEn: 'Ahmed Khaled (MIS — Active Trial)', email: 'student1@masar.test', role: 'student' },
  { labelAr: 'محمد سامي (هندسة برمجيات — مدفوع محاكاة)', labelEn: 'Mohammed Sami (SE — Simulated Paid)', email: 'student2@masar.test', role: 'student' },
  { labelAr: 'سارة محمود (التمريض — قاموس طبي متاح)', labelEn: 'Sara Mahmoud (Nursing — Medical Dict)', email: 'student3@masar.test', role: 'student' },
  { labelAr: 'نور إبراهيم (الطب البشري — قاموس طبي)', labelEn: 'Noor Ibrahim (Medicine — Medical Dict)', email: 'student4@masar.test', role: 'student' },
  { labelAr: 'يوسف علي (المحاسبة — تجربة منتهية)', labelEn: 'Youssef Ali (Accounting — Expired Trial)', email: 'student5@masar.test', role: 'student' },
  { labelAr: 'مريم حسن (التسويق — اشتراك منتهٍ)', labelEn: 'Mariam Hassan (Marketing — Expired Paid)', email: 'student6@masar.test', role: 'student' },
  { labelAr: 'عمر سعيد (ماجستير — تخصيص غير مكتمل)', labelEn: 'Omar Saeed (MBA — New Onboarding)', email: 'student7@masar.test', role: 'student' },
  { labelAr: 'ليان عادل (حساب موقوف للاختبار)', labelEn: 'Layan Adel (Suspended Account Test)', email: 'student8@masar.test', role: 'student' },
  { labelAr: 'مشرف منصة مسار (Super Admin + MFA)', labelEn: 'MASAR Super Admin (MFA Required)', email: 'admin@masar.test', role: 'admin' },
];

export const WelcomeAuth: React.FC<WelcomeAuthProps> = ({ locale, onToggleLocale, onAuthSuccess }) => {
  const strings = t(locale);
  const isRtl = locale === 'ar';
  const isAr = locale === 'ar';
  const ArrowNext = isRtl ? ArrowLeft : ArrowRight;

  const [screen, setScreen] = useState<AuthScreen>('welcome');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const [tokenInput, setTokenInput] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showDemoPanel, setShowDemoPanel] = useState(false);
  const [devHelpers, setDevHelpers] = useState<{
    demoMode: boolean;
    adminTotpPreview?: string;
    messages: Array<{ id: number; recipient_email: string; purpose: string; subject: string; body_text: string; action_token: string | null }>;
  } | null>(null);

  const loadDevHelpers = async () => {
    try {
      const data = await apiFetch<typeof devHelpers>('/api/auth/dev-helpers');
      setDevHelpers(data);
    } catch {
      // hidden in production
    }
  };

  useEffect(() => {
    if (showDemoPanel || screen === 'mfa' || screen === 'reset' || screen === 'verify') {
      void loadDevHelpers();
    }
  }, [showDemoPanel, screen]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ requiresMfa?: boolean }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      if (res.requiresMfa) {
        setScreen('mfa');
        void loadDevHelpers();
      } else {
        await onAuthSuccess();
      }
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
        body: { fullName, email, password, confirmPassword, acceptTerms, locale },
      });
      await onAuthSuccess();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAdminMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/admin-mfa', { method: 'POST', body: { code: mfaCode } });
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
          ? 'إذا كان البريد مسجلًا لدينا، فقد تم إنشاء رمز إعادة التعيين (صالح 30 دقيقة). يمكنك معاينة الرمز في صندوق البريد الاختباري عند استخدام حسابات .test.'
          : 'If an account matches this email, a 30-minute reset token has been generated. Inspect the local test mailbox for .test accounts.'
      );
      setScreen('reset');
      void loadDevHelpers();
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

  const fillDemoAccount = (accEmail: string, role: string) => {
    setEmail(accEmail);
    setPassword(role === 'admin' ? 'Masar@Admin#2026!Dev' : 'Masar@Student2026!');
    setScreen('login');
    setShowDemoPanel(false);
    setErrorMsg(null);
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
    <GraduationCap key="plan" className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />,
    <Calculator key="gpa" className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />,
    <Calendar key="cal" className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />,
    <Flame key="daily" className="w-4 h-4 text-[#D97706]" aria-hidden="true" />,
  ];

  const authCompanionMood = errorMsg
    ? 'alert'
    : screen === 'mfa'
    ? 'alert'
    : screen === 'verify' || screen === 'reset'
    ? 'studying'
    : 'welcome';

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* 3-Zone Top Bar Contract (Wordmark — 4 single-line links — 1 Primary Action) */}
      <header className="bg-[#F8FAFC]/95 backdrop-blur-sm border-b border-[#E2E8F0] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setScreen('welcome');
              setErrorMsg(null);
            }}
            className="flex items-center gap-2.5 text-base font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            <MasarBrandMark size={28} />
            <span>{strings.brandFull}</span>
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475569]">
            <button
              type="button"
              onClick={() => setScreen('welcome')}
              className="hover:text-[#0F172A] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {isAr ? 'نظرة عامة' : 'Overview'}
            </button>
            <button
              type="button"
              onClick={() => setShowTermsModal(true)}
              className="hover:text-[#0F172A] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {isAr ? 'الخصوصية والشروط' : 'Terms & Privacy'}
            </button>
            <button
              type="button"
              onClick={() => setShowDemoPanel(true)}
              className="hover:text-[#1E3A5F] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {isAr ? 'حسابات التجربة' : 'Demo Accounts'}
            </button>
            <button
              type="button"
              onClick={onToggleLocale}
              className="flex items-center gap-1.5 hover:text-[#0F172A] whitespace-nowrap shrink-0"
            >
              <Languages className="w-4 h-4 shrink-0" />
              <span>{strings.switchLang}</span>
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLocale}
              className="md:hidden px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold whitespace-nowrap min-h-[40px]"
            >
              {strings.switchLang}
            </button>
            <button
              type="button"
              onClick={() => {
                setScreen('login');
                setErrorMsg(null);
              }}
              className="px-4 py-2 rounded-lg bg-[#1E3A5F] text-white text-xs font-semibold hover:bg-[#152A45] whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {strings.login}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 lg:px-8 py-12 lg:py-20">
        {screen === 'welcome' ? (
          <div className="space-y-20 lg:space-y-24">
            {/* Hero Proposition + «رفيق مسار» Academic SaaS Specimen */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
              <div className="lg:col-span-6">
                <div className="text-xs font-semibold text-[#0F766E] mb-4">
                  {isAr ? 'دبلوم · بكالوريوس · ماجستير · تجربة 21 يومًا' : 'Diploma · Bachelor · Master · 21-Day Free Trial'}
                </div>

                <h1 className="text-[clamp(2.1rem,3.6vw,3.15rem)] font-bold text-[#0F172A] leading-[1.2] tracking-tight text-balance mb-5">
                  {strings.tagline}
                </h1>

                <p className="text-base text-[#475569] leading-relaxed mb-8 max-w-xl">
                  {strings.heroSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-4 mb-8">
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('register');
                      setErrorMsg(null);
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#1E3A5F] text-white text-sm font-semibold hover:bg-[#152A45] whitespace-nowrap min-h-[44px]"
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
                    className="px-5 py-3 rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-semibold hover:bg-[#F1F5F9] whitespace-nowrap min-h-[44px]"
                  >
                    {strings.login}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDemoPanel(true)}
                    className="text-sm font-semibold text-[#1E3A5F] hover:underline underline-offset-4 whitespace-nowrap min-h-[44px] px-1"
                  >
                    {isAr ? 'استعراض حسابات التجربة' : 'Explore Demo Accounts'}
                  </button>
                </div>

                <div className="pt-5 border-t border-[#E2E8F0] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#475569]">
                  <span className="font-semibold text-[#0F172A]">
                    {isAr ? '21 يومًا تجربة كاملة' : '21 days full access'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-tabular">{isAr ? '6 USD شهريًا بعد التجربة' : '$6 USD / month after trial'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{isAr ? 'عربي RTL وإنجليزي LTR' : 'Arabic RTL & English LTR'}</span>
                </div>
              </div>

              {/* «رفيق مسار» Companion + Interactive Progress Specimen (Zero Stock Photos) */}
              <div className="lg:col-span-6 space-y-4">
                <div className="bg-white border border-[#E2E8F0] rounded-xl px-5 py-4 flex items-center gap-4">
                  <div className="shrink-0 w-20 h-20 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center">
                    <MasarCompanion
                      mood="welcome"
                      size={68}
                      label={isAr ? 'شخصية رفيق مسار الترحيبية' : 'Rafiq MASAR Companion'}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F766E]">
                      {isAr ? 'رفيق مسار · مرشدك اليومي' : 'Rafiq MASAR · Daily Companion'}
                    </div>
                    <h2 className="text-sm font-bold text-[#0F172A] mt-0.5">
                      {isAr ? 'أهلًا بك في مساحتك الجامعية الهادئة' : 'Welcome to your calm academic workspace'}
                    </h2>
                    <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                      {isAr
                        ? 'أرافقك في ترتيب خطتك الفصلية، حساب معدلك بدقة، والاحتفال بإنجازاتك اليومية خطوة بخطوة.'
                        : 'I guide your study plan, track credit-weighted GPA accurately, and celebrate daily milestones.'}
                    </p>
                  </div>
                </div>

                <div
                  aria-label={isAr ? 'نموذج حي من مساحة الطالب في مسار' : 'Preview of MASAR student ledger'}
                  className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden"
                >
                  <div className="px-5 py-3 bg-[#F1F5F9]/80 border-b border-[#E2E8F0] flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F172A]">
                      {isAr ? 'نظم المعلومات الإدارية · الفصل الأول 2026' : 'Management Information Systems · Fall 2026'}
                    </span>
                    <span className="font-tabular text-[#475569]">{isAr ? '65 / 130 ساعة' : '65 / 130 hrs'}</span>
                  </div>

                  {/* Specimen Ring + Metric Summary */}
                  <div className="p-5 border-b border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                    <div className="sm:col-span-7">
                      <CreditProgressDonut
                        locale={locale}
                        actualCredits={65}
                        projectedCredits={80}
                        targetCredits={130}
                      />
                    </div>
                    <div className="sm:col-span-5 sm:border-s sm:border-[#E2E8F0] sm:ps-5 space-y-3">
                      <div>
                        <div className="text-[11px] text-[#64748B]">{isAr ? 'المعدل التراكمي' : 'Weighted GPA'}</div>
                        <div className="text-xl font-bold font-tabular text-[#0F766E]">83.04%</div>
                      </div>
                      <div className="pt-2 border-t border-[#F1F5F9]">
                        <div className="text-[11px] text-[#64748B]">{isAr ? 'الاستمرارية' : 'Study Streak'}</div>
                        <div className="text-base font-bold font-tabular text-[#0F172A]">
                          60 XP <span className="text-xs font-normal text-[#64748B]">· 3/d</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Specimen Course Ledger Table */}
                  <div className="px-5 py-4">
                    <div className="text-[11px] font-semibold text-[#64748B] mb-2">
                      {isAr ? 'مقررات الفصل الحالي في الخطة' : 'Active Semester Course Ledger'}
                    </div>
                    <div className="divide-y divide-[#F1F5F9]">
                      {sampleTermCourses.map((c) => (
                        <div key={c.code} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-code text-[#1E3A5F] font-semibold shrink-0">{c.code}</span>
                            <span className="font-medium text-[#0F172A] truncate">{c.name}</span>
                          </div>
                          <div className="flex items-center gap-4 font-tabular text-[#475569] shrink-0">
                            <span>{c.hrs}h</span>
                            <span className="font-semibold text-[#0F172A] min-w-[36px] text-end">{c.grade}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="px-5 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#475569]">
                    <span>{isAr ? 'الموعد القادم: امتحان نصفي' : 'Next Event: Midterm Exam'}</span>
                    <span className="font-tabular font-semibold text-[#B91C1C]">2026-12-05</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Editorial Index of Capabilities */}
            <section aria-labelledby="capabilities-heading" className="space-y-6">
              <div className="border-b border-[#E2E8F0] pb-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 id="capabilities-heading" className="text-2xl font-bold text-[#0F172A]">
                    {isAr ? 'أدوات مترابطة لرحلتك الجامعية دون تعقيد' : 'Connected academic tools built for student clarity'}
                  </h2>
                  <p className="text-sm text-[#475569] mt-1">
                    {isAr
                      ? 'تعمل كمفكرة ومرجع شخصي مستقل للطالب — ولا تستبدل الأنظمة الجامعية الرسمية.'
                      : 'Designed as your personal academic ledger without replacing official university systems.'}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[#E2E8F0] border-b border-[#E2E8F0]">
                {capabilityRows.map((row, idx) => (
                  <div key={row.idx} className="py-7 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-start">
                    <div className="md:col-span-5 flex items-center gap-3">
                      <span className="w-8 h-8 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center shrink-0">
                        {capabilityIcons[idx]}
                      </span>
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-code text-xs font-semibold text-[#1E3A5F] shrink-0">{row.idx}.</span>
                        <h3 className="text-base lg:text-lg font-bold text-[#0F172A]">{row.title}</h3>
                      </div>
                    </div>
                    <div className="md:col-span-7 space-y-1.5">
                      <p className="text-sm text-[#475569] leading-relaxed">{row.body}</p>
                      <div className="text-xs text-[#64748B]">{row.meta}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Clean Pricing Band */}
            <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 lg:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
              <div className="max-w-xl">
                <div className="text-xs font-semibold text-[#0F766E] mb-1.5">
                  {isAr ? 'خطة واضحة وبسيطة للطالب' : 'Transparent Student Plan'}
                </div>
                <h2 className="text-xl lg:text-2xl font-bold text-[#0F172A]">
                  {isAr ? 'ابدأ مجانًا لمدة 21 يومًا — بدون بطاقة بنكية عند التسجيل' : 'Start with a 21-day free trial — no card required'}
                </h2>
                <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                  {isAr
                    ? 'بعد انتهاء الـ 21 يومًا، الاشتراك الشهري 6 USD فقط. وإذا لم تجدد تبقى جميع خططك وساعاتك متاحة للتصدير.'
                    : 'After 21 days, continue for $6 USD/month. Even if expired, your academic records remain accessible for export anytime.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-5 shrink-0">
                <div className="text-end font-tabular pe-5 border-e border-[#E2E8F0]">
                  <div className="text-2xl font-bold text-[#1E3A5F]">$6 USD</div>
                  <div className="text-xs text-[#475569]">{isAr ? 'شهريًا بعد التجربة' : 'per month after trial'}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setScreen('register');
                    setErrorMsg(null);
                  }}
                  className="px-6 py-3 rounded-lg bg-[#1E3A5F] text-white text-sm font-semibold hover:bg-[#152A45] whitespace-nowrap min-h-[44px]"
                >
                  {strings.register}
                </button>
              </div>
            </section>
          </div>
        ) : (
          <div className="max-w-md mx-auto bg-white border border-[#E2E8F0] rounded-xl p-6 lg:p-8">
            <div className="flex items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-3 min-w-0">
                <MasarBrandMark size={34} />
                <div className="min-w-0">
                  <h1 className="text-xl font-bold text-[#0F172A]">
                    {screen === 'login' && strings.login}
                    {screen === 'register' && strings.register}
                    {screen === 'forgot' && strings.forgotPassword}
                    {screen === 'reset' && strings.resetPassword}
                    {screen === 'verify' && strings.verifyEmail}
                    {screen === 'mfa' && (isAr ? 'التحقق الثنائي للمدير (TOTP)' : 'Admin Two-Factor Auth (TOTP)')}
                  </h1>
                  <p className="text-xs text-[#475569]">{strings.brandFull}</p>
                </div>
              </div>
              <MasarCompanion mood={authCompanionMood} size={48} animate={false} />
            </div>

            {errorMsg && <div className="mb-4"><SubtleBanner tone="error">{errorMsg}</SubtleBanner></div>}
            {infoMsg && <div className="mb-4"><SubtleBanner tone="success">{infoMsg}</SubtleBanner></div>}

            {screen === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-semibold mb-1.5">
                    {strings.email}
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student1@masar.test"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-sm font-semibold mb-1.5">
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? (isAr ? 'إخفاء كلمة المرور' : 'Hide password') : isAr ? 'إظهار كلمة المرور' : 'Show password'}
                      className={`absolute top-1/2 -translate-y-1/2 text-zinc-500 p-2 ${isRtl ? 'left-1.5' : 'right-1.5'}`}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 min-h-[44px] rounded-lg bg-[#1E3A5F] text-white text-sm font-semibold hover:bg-[#152A45] disabled:opacity-50"
                >
                  {busy ? strings.loading : strings.login}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
                  <button type="button" onClick={() => setScreen('forgot')} className="text-[#1E3A5F] hover:underline">
                    {strings.forgotPassword}
                  </button>
                  <button type="button" onClick={() => setScreen('verify')} className="text-[#1B5E4B] hover:underline">
                    {strings.verifyEmail}
                  </button>
                  <button type="button" onClick={() => setScreen('register')} className="text-[#18181B] font-semibold hover:underline">
                    {strings.register}
                  </button>
                </div>

                <div className="pt-3 border-t border-[#E5E2DC]">
                  <button
                    type="button"
                    onClick={() => setShowDemoPanel(true)}
                    className="w-full py-2.5 min-h-[40px] rounded-lg border border-[#E5E2DC] text-xs font-semibold text-[#18181B] hover:bg-[#FAF9F6]"
                  >
                    {strings.demoPanelTitle}
                  </button>
                </div>
              </form>
            )}

            {screen === 'register' && (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label htmlFor="reg-name" className="block text-sm font-semibold mb-1.5">
                    {strings.fullName}
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-sm font-semibold mb-1.5">
                    {strings.email}
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-password" className="block text-sm font-semibold mb-1.5">
                    {strings.password}
                  </label>
                  <input
                    id="reg-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={15}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm"
                  />
                  <div className="mt-1 text-xs font-tabular text-[#52525B]">
                    {isAr
                      ? `الطول الحالي: ${password.length} / 15 حرفًا`
                      : `Current length: ${password.length} / 15 chars`}
                  </div>
                </div>
                <div>
                  <label htmlFor="reg-confirm" className="block text-sm font-semibold mb-1.5">
                    {strings.confirmPassword}
                  </label>
                  <input
                    id="reg-confirm"
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={15}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#18181B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="mt-0.5 rounded border-[#D4CFC7]"
                  />
                  <span>
                    {strings.acceptTermsPrefix}{' '}
                    <button
                      type="button"
                      onClick={() => setShowTermsModal(true)}
                      className="text-[#1E3A5F] font-semibold underline"
                    >
                      {strings.termsTitle}
                    </button>
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 min-h-[44px] rounded-lg bg-[#1E3A5F] text-white text-sm font-semibold hover:bg-[#152A45] disabled:opacity-50"
                >
                  {busy ? strings.loading : strings.register}
                </button>
                <div className="text-center text-xs">
                  <button type="button" onClick={() => setScreen('login')} className="text-[#1E3A5F] hover:underline">
                    {strings.backToLogin}
                  </button>
                </div>
              </form>
            )}

            {screen === 'forgot' && (
              <form onSubmit={handleForgot} className="space-y-4">
                <div>
                  <label htmlFor="forgot-email" className="block text-sm font-semibold mb-1.5">
                    {strings.email}
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 min-h-[44px] rounded-lg bg-[#1E3A5F] text-white text-sm font-semibold hover:bg-[#152A45]"
                >
                  {isAr ? 'إرسال رابط الاستعادة' : 'Send Reset Instructions'}
                </button>
                <button type="button" onClick={() => setScreen('login')} className="w-full text-xs text-[#1E3A5F] hover:underline">
                  {strings.backToLogin}
                </button>
              </form>
            )}

            {screen === 'reset' && (
              <form onSubmit={handleReset} className="space-y-4">
                <div>
                  <label htmlFor="reset-token" className="block text-sm font-semibold mb-1.5">
                    {isAr ? 'رمز إعادة التعيين' : 'Reset Token'}
                  </label>
                  <input
                    id="reset-token"
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm font-code"
                  />
                </div>
                <div>
                  <label htmlFor="reset-pw" className="block text-sm font-semibold mb-1.5">
                    {strings.password}
                  </label>
                  <input
                    id="reset-pw"
                    type="password"
                    required
                    minLength={15}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reset-pw2" className="block text-sm font-semibold mb-1.5">
                    {strings.confirmPassword}
                  </label>
                  <input
                    id="reset-pw2"
                    type="password"
                    required
                    minLength={15}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm"
                  />
                </div>
                <button type="submit" disabled={busy} className="w-full py-2.5 min-h-[44px] rounded-lg bg-[#1E3A5F] text-white text-sm font-semibold">
                  {strings.resetPassword}
                </button>
                <button type="button" onClick={() => setScreen('login')} className="w-full text-xs text-[#1E3A5F] hover:underline">
                  {strings.backToLogin}
                </button>
              </form>
            )}

            {screen === 'verify' && (
              <form onSubmit={handleVerifyEmail} className="space-y-4">
                <div>
                  <label htmlFor="verify-token" className="block text-sm font-semibold mb-1.5">
                    {isAr ? 'رمز تأكيد البريد' : 'Email Verification Token'}
                  </label>
                  <input
                    id="verify-token"
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm font-code"
                  />
                </div>
                <button type="submit" disabled={busy} className="w-full py-2.5 min-h-[44px] rounded-lg bg-[#1B5E4B] text-white text-sm font-semibold">
                  {strings.verifyEmail}
                </button>
                <button type="button" onClick={() => setScreen('login')} className="w-full text-xs text-[#1E3A5F] hover:underline">
                  {strings.backToLogin}
                </button>
              </form>
            )}

            {screen === 'mfa' && (
              <form onSubmit={handleAdminMfa} className="space-y-4">
                <p className="text-sm text-[#52525B]">
                  {isAr
                    ? 'أدخل رمز التحقق الثنائي TOTP المكون من 6 أرقام (أو رمز الاسترداد) لإكمال دخول المشرف.'
                    : 'Enter the 6-digit TOTP code (or recovery code) to complete Super Admin sign-in.'}
                </p>
                {devHelpers?.adminTotpPreview && (
                  <div className="p-3 rounded-lg bg-[#F3F1EC] border border-[#E5E2DC] text-xs flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[#52525B]">
                      <KeyRound className="w-4 h-4 text-[#1E3A5F]" />
                      {isAr ? 'رمز TOTP التجريبي الحالي:' : 'Current Dev TOTP:'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMfaCode(devHelpers.adminTotpPreview!)}
                      className="font-code font-bold text-[#1E3A5F] underline"
                    >
                      {devHelpers.adminTotpPreview}
                    </button>
                  </div>
                )}
                <div>
                  <label htmlFor="mfa-code" className="block text-sm font-semibold mb-1.5">
                    {isAr ? 'رمز التحقق (6 أرقام)' : '6-digit TOTP Code'}
                  </label>
                  <input
                    id="mfa-code"
                    type="text"
                    required
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D4CFC7] bg-white text-sm font-code"
                  />
                </div>
                <button type="submit" disabled={busy} className="w-full py-2.5 min-h-[44px] rounded-lg bg-[#1E3A5F] text-white text-sm font-semibold">
                  {isAr ? 'تأكيد الدخول' : 'Verify & Enter Admin Console'}
                </button>
              </form>
            )}
          </div>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E2E8F0] bg-white py-5 px-4 lg:px-8">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[#475569]">
          <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
            <MasarBrandMark size={20} />
            <span>{strings.brandFull}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => setShowTermsModal(true)} className="hover:text-[#0F172A]">
              {strings.termsTitle}
            </button>
            <span aria-hidden="true">·</span>
            <span>{isAr ? 'أداة شخصية مساعدة وليست بديلًا عن النظام الجامعي الرسمي' : 'Personal academic companion tool'}</span>
          </div>
        </div>
      </footer>

      {/* Terms & Privacy Modal */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-lg w-full p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[#0F172A]">{strings.termsTitle}</h2>
              <button type="button" onClick={() => setShowTermsModal(false)} aria-label="Close" className="p-2 rounded-lg hover:bg-[#F1F5F9]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-[#475569] leading-relaxed">
              <p>
                {isAr
                  ? 'منصة مسار (MASAR) أداة مساعدة شخصية للطالب وليست بديلًا عن الأنظمة الجامعية الرسمية، ولا تعتمد نتائج أكاديمية أو شهادات تخرج رسمية.'
                  : 'MASAR is a personal student companion tool. It is not an official university administration or grading authority.'}
              </p>
              <p>
                {isAr
                  ? 'نجمع الحد الأدنى من البيانات (الاسم، البريد، التفضيلات، والبيانات الأكاديمية التي تدخلها طوعًا). لا نطلب رقم هوية وطنية أو رقمًا جامعيًا رسميًا أو موقعًا جغرافيًا دقيقًا.'
                  : 'We practice data minimization (name, email, preferences, and voluntary study data). We never collect national IDs, university registration numbers, or precise geolocation.'}
              </p>
              <p>
                {isAr
                  ? 'يبدأ كل حساب بفترة تجربة كاملة لمدة 21 يومًا، وبعدها اشتراك شهري اختياري بقيمة 6 دولار أمريكي شهريًا بدون خصم تلقائي غير مصرح به.'
                  : 'Every new account includes a 21-day free trial, followed by $6 USD/month with no unauthorized automatic charges.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Demo Accounts & Local Test Mailbox Modal */}
      {showDemoPanel && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-2xl w-full p-6 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-[#1E3A5F]" />
                <h2 className="text-lg font-bold text-[#0F172A]">{strings.demoPanelTitle}</h2>
              </div>
              <button type="button" onClick={() => setShowDemoPanel(false)} aria-label="Close" className="p-2 rounded-lg hover:bg-[#F1F5F9]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#475569] mb-4">
              {isAr
                ? 'جميع الحسابات التالية بيانات تجريبية اصطناعية (.test) للبيئة المحلية فقط. كلمة مرور الطلاب: Masar@Student2026! — المدير: Masar@Admin#2026!Dev'
                : 'All accounts below are synthetic local test fixtures (.test). Student password: Masar@Student2026! — Admin: Masar@Admin#2026!Dev'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-6">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemoAccount(acc.email, acc.role)}
                  className="text-start p-3 rounded-lg border border-[#E2E8F0] hover:border-[#1E3A5F] hover:bg-[#F8FAFC]"
                >
                  <div className="text-sm font-semibold text-[#0F172A]">
                    {isAr ? acc.labelAr : acc.labelEn}
                  </div>
                  <div className="text-xs font-tabular text-[#475569] mt-0.5">{acc.email}</div>
                </button>
              ))}
            </div>

            {devHelpers && devHelpers.messages.length > 0 && (
              <div className="border-t border-[#E2E8F0] pt-4">
                <h3 className="text-sm font-bold flex items-center gap-2 mb-2">
                  <Mail className="w-4 h-4 text-[#0F766E]" />
                  <span>{strings.demoMailboxTitle}</span>
                </h3>
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {devHelpers.messages.map((m) => (
                    <div key={m.id} className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                      <div className="font-semibold text-[#0F172A]">
                        {m.recipient_email} · {m.purpose}
                      </div>
                      <div className="text-[#475569] mt-0.5 break-all">{m.body_text}</div>
                      {m.action_token && (
                        <button
                          type="button"
                          onClick={() => {
                            setTokenInput(m.action_token!);
                            setScreen(m.purpose === 'password_reset' ? 'reset' : 'verify');
                            setShowDemoPanel(false);
                          }}
                          className="mt-1 text-[#1E3A5F] font-semibold underline"
                        >
                          {isAr ? 'استخدام هذا الرمز' : 'Use this token'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
