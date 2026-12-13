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
        { id: 'dashboard', label: strings.navDashboard, icon: <Home className="w-4 h-4 shrink-0" /> },
        { id: 'daily', label: strings.navDaily, icon: <Flame className="w-4 h-4 shrink-0" />, lockedWhenExpired: true },
      ],
    },
    {
      groupLabel: strings.navAcademic,
      items: [
        { id: 'plan', label: strings.navPlan, icon: <GraduationCap className="w-4 h-4 shrink-0" />, lockedWhenExpired: true },
        { id: 'progress', label: strings.navProgress, icon: <TrendingUp className="w-4 h-4 shrink-0" />, lockedWhenExpired: true },
        { id: 'calendar', label: strings.navCalendar, icon: <Calendar className="w-4 h-4 shrink-0" />, lockedWhenExpired: true },
        { id: 'gpa', label: strings.navGpa, icon: <Calculator className="w-4 h-4 shrink-0" />, lockedWhenExpired: true },
      ],
    },
    {
      groupLabel: strings.navLearning,
      items: [
        { id: 'library', label: strings.navLibrary, icon: <BookOpen className="w-4 h-4 shrink-0" />, lockedWhenExpired: true },
        { id: 'explore', label: strings.navExplore, icon: <Compass className="w-4 h-4 shrink-0" />, lockedWhenExpired: true },
        { id: 'guidance', label: strings.navGuidance, icon: <HelpCircle className="w-4 h-4 shrink-0" />, lockedWhenExpired: true },
        { id: 'intelligence', label: strings.navIntelligence, icon: <BarChart3 className="w-4 h-4 shrink-0" />, lockedWhenExpired: true },
      ],
    },
    {
      groupLabel: strings.navAccount,
      items: [
        { id: 'notifications', label: strings.navNotifications, icon: <Bell className="w-4 h-4 shrink-0" /> },
        { id: 'subscription', label: strings.navSubscription, icon: <CreditCard className="w-4 h-4 shrink-0" /> },
        { id: 'profile', label: strings.navProfile, icon: <User className="w-4 h-4 shrink-0" /> },
      ],
    },
  ];

  const adminGroups: typeof studentGroups = [
    {
      groupLabel: strings.navAdmin,
      items: [
        { id: 'admin', label: strings.navAdminReports, icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
        { id: 'admin_users', label: strings.navAdminUsers, icon: <Users className="w-4 h-4 shrink-0" /> },
        { id: 'admin_requests', label: strings.navAdminRequests, icon: <MessageSquare className="w-4 h-4 shrink-0" /> },
        { id: 'admin_audit', label: strings.navAdminAudit, icon: <ScrollText className="w-4 h-4 shrink-0" /> },
      ],
    },
    {
      groupLabel: strings.navAdminContent,
      items: [
        { id: 'admin_books', label: strings.navAdminBooks, icon: <BookMarked className="w-4 h-4 shrink-0" /> },
        { id: 'admin_catalog', label: strings.navAdminCatalog, icon: <GraduationCap className="w-4 h-4 shrink-0" /> },
        { id: 'admin_explore', label: strings.navAdminExplore, icon: <Compass className="w-4 h-4 shrink-0" /> },
      ],
    },
    {
      groupLabel: strings.navAdminSystem,
      items: [
        { id: 'admin_flags', label: strings.navAdminFlags, icon: <Flag className="w-4 h-4 shrink-0" /> },
        { id: 'profile', label: strings.navProfile, icon: <User className="w-4 h-4 shrink-0" /> },
      ],
    },
  ];

  const groups = isAdmin ? adminGroups : studentGroups;
  const activeNavItem = groups.flatMap((g) => g.items).find((item) => item.id === activeSection);

  const renderDrawerContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full">
      <div
        className={`px-4 h-14 border-b flex items-center justify-between ${
          isAdmin ? 'border-slate-800 bg-[#0F172A] text-white' : 'border-[#E2E8F0] bg-white'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <MasarBrandMark size={26} />
          <span className="font-bold text-sm tracking-tight whitespace-nowrap truncate">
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
            className={`p-2 rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center ${
              isAdmin ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-[#F1F5F9]'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav
        aria-label={strings.brand}
        className={`flex-1 overflow-y-auto px-3 py-3 space-y-3.5 ${
          isAdmin ? 'bg-[#0F172A] text-slate-200' : 'bg-white text-[#0F172A]'
        }`}
      >
        {!isAdmin && (
          <div className="space-y-2">
            <div className="px-2.5 py-2 rounded-lg bg-[#F6F9FC] border border-[#DCE6F2] flex items-center gap-2.5">
              <MasarCompanion mood={drawerCompanionMood} size={34} animate={false} />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#152033] truncate">
                  {isAr ? 'رفيق مسار' : 'Rafiq MASAR'}
                </div>
                <div className="text-xs text-[#475569] truncate">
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
                className="w-full px-2.5 py-2 rounded-lg bg-[#FFFBEB] border border-amber-200 text-start text-xs font-semibold text-[#92400E] hover:bg-amber-50 min-h-[40px]"
              >
                {strings.expiredLabel} · {strings.renewNow}
              </button>
            )}
          </div>
        )}

        {groups.map((grp) => (
          <div key={grp.groupLabel}>
            <div
              className={`px-2.5 mb-1.5 text-xs font-semibold ${
                isAdmin ? 'text-slate-300' : 'text-[#475569]'
              }`}
            >
              {grp.groupLabel}
            </div>
            <ul className="space-y-0.5">
              {grp.items.map((item) => {
                const active = activeSection === item.id;
                const isExpiredLocked = !isAdmin && subscription?.accessState === 'expired' && item.lockedWhenExpired;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 min-h-[44px] lg:min-h-[38px] rounded-lg text-[13px] whitespace-nowrap ${
                        active
                          ? isAdmin
                            ? 'bg-[#1D4ED8] text-white font-semibold'
                            : 'bg-[#EEF4FB] text-[#1D4ED8] font-semibold'
                          : isAdmin
                          ? 'text-slate-200 hover:bg-slate-800/80 hover:text-white font-medium'
                          : isExpiredLocked
                          ? 'text-slate-400 hover:bg-[#F6F9FC] hover:text-[#334155] font-medium'
                          : 'text-[#334155] hover:bg-[#F6F9FC] hover:text-[#152033] font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 truncate">
                        <span className={active ? (isAdmin ? 'text-white' : 'text-[#1D4ED8]') : 'opacity-75'}>
                          {item.icon}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'notifications' && unreadNotifications > 0 && (
                        <span className="text-xs font-tabular font-bold text-[#1D4ED8]">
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
        className={`p-3.5 border-t ${
          isAdmin ? 'border-slate-800 bg-[#0F172A] text-slate-200' : 'border-[#E2E8F0] bg-[#F8FAFC]'
        }`}
      >
        <div className="px-2 py-1 mb-2">
          <div className="text-xs font-semibold truncate">{user.fullName}</div>
          <div className={`text-xs truncate ${isAdmin ? 'text-slate-300' : 'text-[#475569]'}`}>{user.email}</div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2 min-h-[44px] lg:min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap ${
            isAdmin
              ? 'bg-slate-800 text-slate-100 hover:bg-slate-700'
              : 'bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9]'
          }`}
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span>{strings.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen flex bg-[#F6F9FC] text-[#152033]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-lg focus:bg-[#1D4ED8] focus:text-white focus:text-xs focus:font-semibold"
      >
        {isAr ? 'تخطي إلى المحتوى الرئيسي' : 'Skip to main content'}
      </a>

      {/* Desktop collapsible unified drawer */}
      <aside
        data-admin={isAdmin ? 'true' : undefined}
        className={`hidden lg:block shrink-0 border-[#DCE6F2] transition-[width] duration-200 overflow-hidden ${
          isRtl ? 'border-l' : 'border-r'
        } ${desktopOpen ? 'w-64' : 'w-0 border-none'}`}
        aria-hidden={!desktopOpen}
      >
        <div className="w-64 h-screen sticky top-0">{renderDrawerContent(false)}</div>
      </aside>

      {/* Mobile overlay drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/45 transition-opacity"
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
            className="relative z-10 w-72 max-w-[85vw] h-full bg-white shadow-xl ms-0 me-auto"
          >
            {renderDrawerContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Educational Top Bar */}
        <header
          data-admin={isAdmin ? 'true' : undefined}
          className={`sticky top-0 z-30 h-14 px-4 lg:px-8 border-b flex items-center justify-between gap-4 ${
            isAdmin
              ? 'bg-[#0F172A] text-white border-slate-800'
              : 'bg-[#F6F9FC]/95 backdrop-blur-sm text-[#152033] border-[#DCE6F2]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              ref={hamburgerRef}
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setMobileOpen((v) => !v);
                } else {
                  setDesktopOpen((v) => !v);
                }
              }}
              aria-label={strings.openMenu}
              aria-expanded={mobileOpen || desktopOpen}
              className={`p-2 rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center ${
                isAdmin ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-[#E2E8F0]/70 text-[#0F172A]'
              }`}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              {!desktopOpen && <MasarBrandMark size={22} className="hidden lg:block" />}
              <span className="font-semibold text-sm tracking-tight whitespace-nowrap truncate">
                {activeNavItem ? activeNavItem.label : strings.brandFull}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isAdmin && (
              <button
                type="button"
                onClick={() => handleSelectNav('notifications')}
                aria-label={strings.navNotifications}
                className="relative p-2 rounded-lg hover:bg-[#E2E8F0]/70 text-[#0F172A] min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1.5 end-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-tabular font-bold flex items-center justify-center">
                    {unreadNotifications}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleLocale}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 min-h-[44px] sm:min-h-[36px] ${
                isAdmin
                  ? 'border-slate-700 text-slate-100 hover:bg-slate-800'
                  : 'bg-white border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              <Languages className={`w-3.5 h-3.5 shrink-0 ${isAdmin ? 'text-slate-300' : 'text-[#475569]'}`} />
              <span>{strings.switchLang}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectNav('profile')}
              className={`hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 min-h-[36px] ${
                isAdmin
                  ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700'
                  : 'bg-white border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              <User className={`w-3.5 h-3.5 shrink-0 ${isAdmin ? 'text-sky-300' : 'text-[#1D4ED8]'}`} />
              <span className="max-w-[120px] truncate">{user.fullName}</span>
            </button>
          </div>
        </header>

        {/* Real Browser Offline Warning (renders ONLY when offline) */}
        {isOffline && (
          <div className="bg-slate-900 text-white px-4 lg:px-8 py-2.5 text-xs flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{strings.offlineNotice}</span>
          </div>
        )}

        {/* Main Workspace Viewport (NO bottom mobile navigation bar) */}
        <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-6 lg:px-8 lg:py-8 max-w-[1260px] w-full mx-auto focus:outline-none">{children}</main>
      </div>
    </div>
  );
};
