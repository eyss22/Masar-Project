import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Calculator,
  Calendar,
  Compass,
  CreditCard,
  Flag,
  Flame,
  GraduationCap,
  HelpCircle,
  Home,
  Languages,
  LogOut,
  Menu,
  MessageSquare,
  ScrollText,
  TrendingUp,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type { AuthUser, Locale, NavSection, SubscriptionSummary } from '../types/masar';
import { t } from '../i18n/translations';
import { MasarBrandMark } from './ui/DesignSystem';
import { MasarCompanion, type CompanionMood } from './ui/MasarCompanion';

interface LayoutShellProps {
  locale: Locale;
  onToggleLocale: () => void;
  user: AuthUser;
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  subscription: SubscriptionSummary | null;
  unreadNotifications: number;
  onLogout: () => void;
  children: React.ReactNode;
}

export const LayoutShell: React.FC<LayoutShellProps> = ({
  locale,
  onToggleLocale,
  user,
  activeSection,
  onNavigate,
  subscription,
  unreadNotifications,
  onLogout,
  children,
}) => {
  const strings = t(locale);
  const isRtl = locale === 'ar';
  const isAr = locale === 'ar';
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));
  const hamburgerRef = useRef<HTMLButtonElement | null>(null);
  const closeMobileBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    closeMobileBtnRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        hamburgerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen]);

  const handleSelectNav = (sec: NavSection) => {
    onNavigate(sec);
    if (mobileOpen) {
      setMobileOpen(false);
      hamburgerRef.current?.focus();
    }
  };

  const isAdmin = user.role === 'super_admin';

  const drawerCompanionMood: CompanionMood = unreadNotifications > 0
    ? 'alert'
    : activeSection === 'daily'
    ? 'motivating'
    : activeSection === 'library' || activeSection === 'guidance'
    ? 'studying'
    : 'welcome';

  const studentGroups: Array<{
    groupLabel: string;
    items: Array<{ id: NavSection; label: string; icon: React.ReactNode; lockedWhenExpired?: boolean }>;
  }> = [
    {
      groupLabel: strings.navPersonal,
      items: [
        { id: 'dashboard', label: strings.navDashboard, icon: <Home size={16} className="flex-shrink-0" /> },
        { id: 'daily', label: strings.navDaily, icon: <Flame size={16} className="flex-shrink-0" />, lockedWhenExpired: true },
      ],
    },
    {
      groupLabel: strings.navAcademic,
      items: [
        { id: 'plan', label: strings.navPlan, icon: <GraduationCap size={16} className="flex-shrink-0" />, lockedWhenExpired: true },
        { id: 'progress', label: strings.navProgress, icon: <TrendingUp size={16} className="flex-shrink-0" />, lockedWhenExpired: true },
        { id: 'calendar', label: strings.navCalendar, icon: <Calendar size={16} className="flex-shrink-0" />, lockedWhenExpired: true },
        { id: 'gpa', label: strings.navGpa, icon: <Calculator size={16} className="flex-shrink-0" />, lockedWhenExpired: true },
      ],
    },
    {
      groupLabel: strings.navLearning,
      items: [
        { id: 'library', label: strings.navLibrary, icon: <BookOpen size={16} className="flex-shrink-0" />, lockedWhenExpired: true },
        { id: 'explore', label: strings.navExplore, icon: <Compass size={16} className="flex-shrink-0" />, lockedWhenExpired: true },
        { id: 'guidance', label: strings.navGuidance, icon: <HelpCircle size={16} className="flex-shrink-0" />, lockedWhenExpired: true },
        { id: 'intelligence', label: strings.navIntelligence, icon: <BarChart3 size={16} className="flex-shrink-0" />, lockedWhenExpired: true },
      ],
    },
    {
      groupLabel: strings.navAccount,
      items: [
        { id: 'notifications', label: strings.navNotifications, icon: <Bell size={16} className="flex-shrink-0" /> },
        { id: 'subscription', label: strings.navSubscription, icon: <CreditCard size={16} className="flex-shrink-0" /> },
        { id: 'profile', label: strings.navProfile, icon: <User size={16} className="flex-shrink-0" /> },
      ],
    },
  ];

  const adminGroups: typeof studentGroups = [
    {
      groupLabel: strings.navAdmin,
      items: [
        { id: 'admin', label: strings.navAdminReports, icon: <BarChart3 size={16} className="flex-shrink-0" /> },
        { id: 'admin_users', label: strings.navAdminUsers, icon: <Users size={16} className="flex-shrink-0" /> },
        { id: 'admin_requests', label: strings.navAdminRequests, icon: <MessageSquare size={16} className="flex-shrink-0" /> },
        { id: 'admin_audit', label: strings.navAdminAudit, icon: <ScrollText size={16} className="flex-shrink-0" /> },
      ],
    },
    {
      groupLabel: strings.navAdminContent,
      items: [
        { id: 'admin_books', label: strings.navAdminBooks, icon: <BookMarked size={16} className="flex-shrink-0" /> },
        { id: 'admin_catalog', label: strings.navAdminCatalog, icon: <GraduationCap size={16} className="flex-shrink-0" /> },
        { id: 'admin_explore', label: strings.navAdminExplore, icon: <Compass size={16} className="flex-shrink-0" /> },
      ],
    },
    {
      groupLabel: strings.navAdminSystem,
      items: [
        { id: 'admin_flags', label: strings.navAdminFlags, icon: <Flag size={16} className="flex-shrink-0" /> },
        { id: 'profile', label: strings.navProfile, icon: <User size={16} className="flex-shrink-0" /> },
      ],
    },
  ];

  const groups = isAdmin ? adminGroups : studentGroups;
  const activeNavItem = groups.flatMap((g) => g.items).find((item) => item.id === activeSection);

  const renderDrawerContent = (isMobile: boolean) => (
    <div className={`d-flex flex-column h-100 ${isAdmin ? 'masar-admin-panel' : 'bg-white'}`}>
      <div
        className={`px-3 border-bottom d-flex align-items-center justify-content-between ${
          isAdmin ? 'border-secondary border-opacity-25 text-white' : 'bg-white'
        }`}
        style={{ height: '3.5rem' }}
      >
        <div className="d-flex align-items-center gap-2 min-w-0">
          <MasarBrandMark size={26} />
          <span className="fw-bold small text-nowrap text-truncate">
            {isAdmin ? strings.navAdminConsole : strings.brandFull}
          </span>
        </div>
        {isMobile && (
          <button
            ref={closeMobileBtnRef}
            type="button"
            onClick={() => {
              setMobileOpen(false);
              hamburgerRef.current?.focus();
            }}
            aria-label={strings.closeMenu}
            className={`btn btn-sm rounded-2 d-flex align-items-center justify-content-center border-0 ${
              isAdmin ? 'text-light' : 'text-secondary'
            }`}
            style={{ minWidth: '44px', minHeight: '44px' }}
          >
            <X size={20} />
          </button>
        )}
      </div>

      <nav
        aria-label={strings.brand}
        className="flex-grow-1 overflow-y-auto px-3 py-3 d-flex flex-column gap-3"
      >
        {!isAdmin && (
          <div className="d-flex flex-column gap-2">
            <div className="px-2 py-2 masar-surface-subtle d-flex align-items-center gap-2">
              <MasarCompanion mood={drawerCompanionMood} size={34} animate={false} />
              <div className="min-w-0">
                <div className="fw-bold text-truncate" style={{ fontSize: '0.75rem', color: '#152033' }}>
                  {isAr ? 'رفيق مسار' : 'Rafiq MASAR'}
                </div>
                <div className="text-secondary text-truncate" style={{ fontSize: '0.72rem' }}>
                  {unreadNotifications > 0
                    ? isAr
                      ? `لديك ${unreadNotifications} تنبيه جديد`
                      : `${unreadNotifications} new alerts`
                    : isAr
                    ? 'مساحتك الأكاديمية منظمة'
                    : 'Academic ledger ready'}
                </div>
              </div>
            </div>
            {subscription?.accessState === 'expired' && (
              <button
                type="button"
                onClick={() => handleSelectNav('subscription')}
                className="w-100 px-2 py-2 rounded-2 border text-start fw-semibold"
                style={{
                  backgroundColor: '#FFFBEB',
                  borderColor: '#FDE68A',
                  color: '#92400E',
                  fontSize: '0.75rem',
                  minHeight: '40px',
                }}
              >
                {strings.expiredLabel} · {strings.renewNow}
              </button>
            )}
          </div>
        )}

        {groups.map((grp) => (
          <div key={grp.groupLabel}>
            <div
              className={`px-2 mb-1 fw-semibold ${isAdmin ? 'text-light opacity-75' : 'text-secondary'}`}
              style={{ fontSize: '0.72rem' }}
            >
              {grp.groupLabel}
            </div>
            <ul className="list-unstyled mb-0 d-flex flex-column gap-1">
              {grp.items.map((item) => {
                const active = activeSection === item.id;
                const isExpiredLocked = !isAdmin && subscription?.accessState === 'expired' && item.lockedWhenExpired;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`masar-nav-btn ${active ? 'is-active' : ''} ${isExpiredLocked ? 'is-locked' : ''}`}
                    >
                      <span className="d-flex align-items-center gap-2 min-w-0 text-truncate">
                        <span style={{ opacity: active ? 1 : 0.78 }}>{item.icon}</span>
                        <span className="text-truncate">{item.label}</span>
                      </span>
                      {item.id === 'notifications' && unreadNotifications > 0 && (
                        <span className="font-tabular fw-bold" style={{ fontSize: '0.75rem', color: '#1D4ED8' }}>
                          {unreadNotifications}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div
        className={`p-3 border-top ${isAdmin ? 'border-secondary border-opacity-25 text-light' : ''}`}
        style={!isAdmin ? { backgroundColor: '#F8FAFC' } : undefined}
      >
        <div className="px-2 py-1 mb-2">
          <div className="fw-semibold text-truncate" style={{ fontSize: '0.75rem' }}>{user.fullName}</div>
          <div className={`text-truncate ${isAdmin ? 'opacity-75' : 'text-secondary'}`} style={{ fontSize: '0.72rem' }}>
            {user.email}
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className={`w-100 d-flex align-items-center justify-content-center gap-2 rounded-2 fw-semibold masar-touch-btn ${
            isAdmin ? 'btn btn-dark border-secondary border-opacity-25 text-light' : 'btn-masar-outline'
          }`}
          style={{ fontSize: '0.75rem' }}
        >
          <LogOut size={14} className="flex-shrink-0" />
          <span>{strings.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-vh-100 d-flex masar-overflow-x-clip" style={{ backgroundColor: '#F6F9FC', color: '#152033' }}>
      <a href="#main-content" className="masar-skip-link">
        {isAr ? 'تخطي إلى المحتوى الرئيسي' : 'Skip to main content'}
      </a>

      {/* Desktop collapsible unified drawer */}
      <aside
        data-admin={isAdmin ? 'true' : undefined}
        className={`d-none d-lg-block masar-sidebar-desktop border-end ${!desktopOpen ? 'is-collapsed' : ''}`}
        aria-hidden={!desktopOpen}
      >
        <div className="masar-sidebar-inner">{renderDrawerContent(false)}</div>
      </aside>

      {/* Mobile overlay drawer (Unified Hamburger Drawer, zero bottom nav bar) */}
      {mobileOpen && (
        <div className="masar-drawer-backdrop d-lg-none">
          <div
            className="masar-drawer-scrim"
            onClick={() => {
              setMobileOpen(false);
              hamburgerRef.current?.focus();
            }}
            aria-hidden="true"
          />
          <aside
            data-admin={isAdmin ? 'true' : undefined}
            role="dialog"
            aria-modal="true"
            aria-label={strings.openMenu}
            className="masar-drawer-panel"
          >
            {renderDrawerContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-grow-1 min-w-0 d-flex flex-column">
        <header
          data-admin={isAdmin ? 'true' : undefined}
          className={`masar-topbar ${isAdmin ? 'is-admin' : ''} px-3 px-lg-4 d-flex align-items-center justify-content-between gap-3`}
        >
          <div className="d-flex align-items-center gap-2 min-w-0">
            <button
              ref={hamburgerRef}
              type="button"
              onClick={() => {
                if (window.innerWidth < 992) {
                  setMobileOpen((v) => !v);
                } else {
                  setDesktopOpen((v) => !v);
                }
              }}
              aria-label={strings.openMenu}
              aria-expanded={mobileOpen || desktopOpen}
              className={`btn btn-sm border-0 rounded-2 d-flex align-items-center justify-content-center ${
                isAdmin ? 'text-light' : 'text-dark'
              }`}
              style={{ minWidth: '44px', minHeight: '44px' }}
            >
              <Menu size={20} />
            </button>
            <div className="d-flex align-items-center gap-2 min-w-0">
              {!desktopOpen && <MasarBrandMark size={22} className="d-none d-lg-block" />}
              <span className="fw-semibold small text-nowrap text-truncate">
                {activeNavItem ? activeNavItem.label : strings.brandFull}
              </span>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2 flex-shrink-0">
            {!isAdmin && (
              <button
                type="button"
                onClick={() => handleSelectNav('notifications')}
                aria-label={strings.navNotifications}
                className="position-relative btn btn-sm border-0 rounded-2 text-dark d-flex align-items-center justify-content-center"
                style={{ minWidth: '42px', minHeight: '42px' }}
              >
                <Bell size={16} />
                {unreadNotifications > 0 && (
                  <span
                    className="position-absolute top-0 end-0 translate-middle-y rounded-pill bg-danger text-white font-tabular fw-bold d-flex align-items-center justify-content-center px-1"
                    style={{ minWidth: '16px', height: '16px', fontSize: '10px', marginTop: '8px' }}
                  >
                    {unreadNotifications}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleLocale}
              className={`btn btn-sm d-inline-flex align-items-center gap-1 fw-medium text-nowrap ${
                isAdmin ? 'btn-outline-light border-secondary border-opacity-50' : 'btn-masar-outline'
              }`}
              style={{ minHeight: '38px', fontSize: '0.75rem' }}
            >
              <Languages size={14} className="flex-shrink-0" />
              <span>{strings.switchLang}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectNav('profile')}
              className={`d-none d-sm-inline-flex btn btn-sm align-items-center gap-2 fw-semibold text-nowrap ${
                isAdmin ? 'btn-dark border-secondary border-opacity-50 text-white' : 'btn-masar-outline'
              }`}
              style={{ minHeight: '38px', fontSize: '0.75rem' }}
            >
              <User size={14} className="flex-shrink-0" style={{ color: isAdmin ? '#7DD3FC' : '#1D4ED8' }} />
              <span className="text-truncate" style={{ maxWidth: '120px' }}>{user.fullName}</span>
            </button>
          </div>
        </header>

        {isOffline && (
          <div className="bg-dark text-white px-3 px-lg-4 py-2 small d-flex align-items-center gap-2" style={{ fontSize: '0.75rem' }}>
            <WifiOff size={16} className="text-warning flex-shrink-0" />
            <span>{strings.offlineNotice}</span>
          </div>
        )}

        <main id="main-content" tabIndex={-1} className="flex-grow-1 min-w-0 px-3 py-4 px-lg-4 py-lg-4 mx-auto w-100" style={{ maxWidth: '1260px', outline: 'none' }}>
          {children}
        </main>
      </div>
    </div>
  );
};
