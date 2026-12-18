import { Suspense, lazy, useEffect, useState } from 'react';
import bootstrapRtlUrl from 'bootstrap/dist/css/bootstrap.rtl.min.css?url';
import bootstrapLtrUrl from 'bootstrap/dist/css/bootstrap.min.css?url';
import type { Locale, MeResponse, NavSection } from './types/masar';
import { ApiError, apiFetch } from './utils/api';
import { translateError } from './i18n/translations';
import { ErrorState, LoadingSkeleton } from './components/ui/DesignSystem';
import { WelcomeAuth } from './components/WelcomeAuth';
import { LayoutShell } from './components/LayoutShell';
import type { AdminTab } from './components/AdminConsoleView';

const OnboardingWizard = lazy(() => import('./components/OnboardingWizard').then((m) => ({ default: m.OnboardingWizard })));
const DashboardView = lazy(() => import('./components/DashboardView').then((m) => ({ default: m.DashboardView })));
const AcademicPlanView = lazy(() => import('./components/AcademicPlanView').then((m) => ({ default: m.AcademicPlanView })));
const AcademicProgressView = lazy(() => import('./components/AcademicProgressView').then((m) => ({ default: m.AcademicProgressView })));
const GpaCalculatorView = lazy(() => import('./components/GpaCalculatorView').then((m) => ({ default: m.GpaCalculatorView })));
const CalendarView = lazy(() => import('./components/CalendarView').then((m) => ({ default: m.CalendarView })));
const LibraryView = lazy(() => import('./components/LibraryView').then((m) => ({ default: m.LibraryView })));
const DailyMasarView = lazy(() => import('./components/DailyMasarView').then((m) => ({ default: m.DailyMasarView })));
const ExploreView = lazy(() => import('./components/ExploreView').then((m) => ({ default: m.ExploreView })));
const IntelligenceView = lazy(() => import('./components/IntelligenceView').then((m) => ({ default: m.IntelligenceView })));
const GuidanceView = lazy(() => import('./components/GuidanceView').then((m) => ({ default: m.GuidanceView })));
const ForcePasswordChangeView = lazy(() =>
  import('./components/AccountViews').then((m) => ({ default: m.ForcePasswordChangeView }))
);
const NotificationsView = lazy(() =>
  import('./components/AccountViews').then((m) => ({ default: m.NotificationsView }))
);
const ProfilePrivacyView = lazy(() =>
  import('./components/AccountViews').then((m) => ({ default: m.ProfilePrivacyView }))
);
const SubscriptionView = lazy(() =>
  import('./components/AccountViews').then((m) => ({ default: m.SubscriptionView }))
);
const AdminConsoleView = lazy(() =>
  import('./components/AdminConsoleView').then((m) => ({ default: m.AdminConsoleView }))
);

const ADMIN_SECTION_TO_TAB: Record<string, AdminTab> = {
  admin: 'reports',
  admin_users: 'users',
  admin_books: 'books',
  admin_catalog: 'catalog',
  admin_explore: 'explore',
  admin_requests: 'requests',
  admin_flags: 'flags',
  admin_audit: 'audit',
};

const ADMIN_TAB_TO_SECTION: Record<AdminTab, NavSection> = {
  reports: 'admin',
  users: 'admin_users',
  books: 'admin_books',
  catalog: 'admin_catalog',
  explore: 'admin_explore',
  requests: 'admin_requests',
  flags: 'admin_flags',
  audit: 'admin_audit',
};

export default function App() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [locale, setLocale] = useState<Locale>('ar');
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [onboardingModal, setOnboardingModal] = useState<{ open: boolean; switchMode: boolean }>({
    open: false,
    switchMode: false,
  });

  const refreshMe = async () => {
    setBootError(null);
    try {
      const data = await apiFetch<MeResponse>('/api/auth/me');
      setMe(data);
      if (data.authenticated && data.user) {
        setLocale(data.user.locale);
        if (data.user.role === 'super_admin') {
          setActiveSection((prev) =>
            prev === 'profile' || prev.startsWith('admin') ? prev : 'admin'
          );
        } else {
          setActiveSection((prev) => (prev.startsWith('admin') ? 'dashboard' : prev));
        }
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? translateError(locale, err.code)
          : locale === 'ar'
          ? 'تعذر الاتصال بالخادم. يرجى إعادة المحاولة.'
          : 'Unable to reach the server. Please try again.';
      setBootError(msg);
    }
  };

  useEffect(() => {
    void refreshMe();
  }, []);

  useEffect(() => {
    const dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;

    const href = locale === 'ar' ? bootstrapRtlUrl : bootstrapLtrUrl;
    let link = document.getElementById('masar-bs-theme') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.id = 'masar-bs-theme';
      link.rel = 'stylesheet';
      document.head.prepend(link);
    }
    if (link.getAttribute('href') !== href) {
      link.setAttribute('href', href);
    }
  }, [locale]);

  const handleToggleLocale = async () => {
    const next: Locale = locale === 'ar' ? 'en' : 'ar';
    setLocale(next);
    if (me?.authenticated) {
      try {
        await apiFetch('/api/profile', {
          method: 'PUT',
          body: { locale: next },
        });
      } catch {
        // ignore network hiccup on preference sync
      }
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear client state even if logout request encounters a transient hiccup
    }
    setMe({ authenticated: false, featureFlags: me?.featureFlags ?? {} });
    setOnboardingModal({ open: false, switchMode: false });
    setActiveSection('dashboard');
    await refreshMe();
  };

  if (!me) {
    if (bootError) {
      return (
        <div
          dir={locale === 'ar' ? 'rtl' : 'ltr'}
          className="min-vh-100 d-flex align-items-center justify-content-center p-4"
          style={{ backgroundColor: 'var(--masar-bg)' }}
        >
          <ErrorState locale={locale} message={bootError} onRetry={() => void refreshMe()} />
        </div>
      );
    }
    return (
      <div
        className="min-vh-100 d-flex align-items-center justify-content-center p-4 small text-secondary"
        style={{ backgroundColor: 'var(--masar-bg)' }}
      >
        {locale === 'ar' ? 'جاري تهيئة مساحة مسار...' : 'Loading MASAR workspace...'}
      </div>
    );
  }

  if (!me.authenticated || !me.user) {
    return (
      <WelcomeAuth
        locale={locale}
        onToggleLocale={() => void handleToggleLocale()}
        onAuthSuccess={refreshMe}
      />
    );
  }

  const user = me.user;

  if (user.mustChangePassword) {
    return (
      <Suspense fallback={<div className="p-4"><LoadingSkeleton rows={4} /></div>}>
        <ForcePasswordChangeView
          locale={locale}
          user={user}
          onSuccess={refreshMe}
          onLogout={() => void handleLogout()}
        />
      </Suspense>
    );
  }

  const isStudent = user.role === 'student';
  const showInitialOnboarding =
    isStudent &&
    !me.academicProfile &&
    !me.preferences?.onboardingSkipped &&
    !onboardingModal.open;

  const handleSkipOnboarding = async () => {
    await apiFetch('/api/onboarding/skip', { method: 'POST' });
    setOnboardingModal({ open: false, switchMode: false });
    await refreshMe();
  };

  const renderContent = () => {
    if (showInitialOnboarding || onboardingModal.open) {
      return (
        <OnboardingWizard
          locale={locale}
          existingProfile={me.academicProfile ?? null}
          isSwitchMode={onboardingModal.switchMode}
          onComplete={async () => {
            setOnboardingModal({ open: false, switchMode: false });
            await refreshMe();
          }}
          onSkip={
            onboardingModal.open
              ? async () => {
                  setOnboardingModal({ open: false, switchMode: false });
                }
              : handleSkipOnboarding
          }
        />
      );
    }

    if (user.role === 'super_admin') {
      if (activeSection === 'profile') {
        return (
          <ProfilePrivacyView
            locale={locale}
            user={user}
            preferences={me.preferences ?? null}
            academicProfile={null}
            onRefreshMe={refreshMe}
            onOpenOnboarding={() => {}}
          />
        );
      }
      const adminTab = ADMIN_SECTION_TO_TAB[activeSection] ?? 'reports';
      return (
        <AdminConsoleView
          locale={locale}
          activeTab={adminTab}
          onTabChange={(nextTab) => setActiveSection(ADMIN_TAB_TO_SECTION[nextTab])}
        />
      );
    }

    switch (activeSection) {
      case 'dashboard':
        return (
          <DashboardView
            locale={locale}
            user={user}
            onNavigate={setActiveSection}
            onStartOnboarding={() => setOnboardingModal({ open: true, switchMode: false })}
          />
        );
      case 'plan':
        return <AcademicPlanView locale={locale} />;
      case 'progress':
        return <AcademicProgressView locale={locale} />;
      case 'gpa':
        return <GpaCalculatorView locale={locale} />;
      case 'calendar':
        return <CalendarView locale={locale} />;
      case 'library':
        return <LibraryView locale={locale} />;
      case 'daily':
        return <DailyMasarView locale={locale} />;
      case 'explore':
        return <ExploreView locale={locale} />;
      case 'intelligence':
        return <IntelligenceView locale={locale} />;
      case 'guidance':
        return <GuidanceView locale={locale} />;
      case 'notifications':
        return <NotificationsView locale={locale} onRefreshMe={refreshMe} />;
      case 'subscription':
        return <SubscriptionView locale={locale} onRefreshMe={refreshMe} />;
      case 'profile':
        return (
          <ProfilePrivacyView
            locale={locale}
            user={user}
            preferences={me.preferences ?? null}
            academicProfile={me.academicProfile ?? null}
            onRefreshMe={refreshMe}
            onOpenOnboarding={(switchMode) => setOnboardingModal({ open: true, switchMode })}
          />
        );
      default:
        return (
          <DashboardView
            locale={locale}
            user={user}
            onNavigate={setActiveSection}
            onStartOnboarding={() => setOnboardingModal({ open: true, switchMode: false })}
          />
        );
    }
  };

  return (
    <LayoutShell
      locale={locale}
      onToggleLocale={() => void handleToggleLocale()}
      user={user}
      activeSection={activeSection}
      onNavigate={(sec) => {
        setOnboardingModal({ open: false, switchMode: false });
        setActiveSection(sec);
      }}
      subscription={me.subscription ?? null}
      unreadNotifications={me.unreadNotifications ?? 0}
      onLogout={() => void handleLogout()}
    >
      <Suspense fallback={<LoadingSkeleton rows={5} />}>
        {renderContent()}
      </Suspense>
    </LayoutShell>
  );
}
