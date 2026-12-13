import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  CreditCard,
  Download,
  GraduationCap,
  KeyRound,
  LogOut,
  Send,
  ShieldAlert,
} from 'lucide-react';
import type {
  AcademicProfile,
  AuthUser,
  Locale,
  SubscriptionSummary,
  UserPreferences,
} from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { t, translateEnum, translateError } from '../i18n/translations';
import { evaluatePasswordStrength } from '../shared/academicMath';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  MasarBrandMark,
  PageHeader,
  SubtleBanner,
  Surface,
} from './ui/DesignSystem';
import { CompanionBanner, MasarCompanion } from './ui/MasarCompanion';
import { PasswordInputWithToggle, PasswordStrengthMeter } from './ui/PasswordFields';

// ============================================================================
// M13 Notifications View
// ============================================================================
interface NotificationItem {
  id: number;
  notification_type: string;
  title_ar: string;
  title_en: string;
  message_ar: string;
  message_en: string;
  action_url: string | null;
  read_at: string | null;
  created_at: string;
}

export const NotificationsView: React.FC<{
  locale: Locale;
  onRefreshMe: () => Promise<void>;
}> = ({ locale, onRefreshMe }) => {
  const isAr = locale === 'ar';
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadNotifications = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setItems(res.notifications);
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, []);

  const markRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
    await Promise.all([loadNotifications(), onRefreshMe()]);
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await Promise.all([loadNotifications(), onRefreshMe()]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAr ? 'التنبيهات داخل التطبيق' : 'In-App Alerts'}
        title={isAr ? 'الإشعارات والتنبيهات' : 'Notifications & Alerts'}
        subtitle={
          isAr
            ? 'تذكيرات الجلسات والامتحانات والتنبيهات الأكاديمية المهمة.'
            : 'Session reminders, exam alerts, and academic workspace notices.'
        }
        action={
          items.some((i) => !i.read_at) ? (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold hover:bg-[#F6F9FC] inline-flex items-center gap-1.5 min-h-[40px]"
            >
              <CheckCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{isAr ? 'تحديد الكل كمقروء' : 'Mark All Read'}</span>
            </button>
          ) : undefined
        }
      />

      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : loadError ? (
        <ErrorState locale={locale} message={loadError} onRetry={() => void loadNotifications()} />
      ) : items.length === 0 ? (
        <Surface>
          <EmptyState
            companionMood="resting"
            title={isAr ? 'لا توجد إشعارات حاليًا' : 'No notifications right now'}
            description={isAr ? 'ستظهر هنا تذكيرات مواعيدك وتنبيهات المهام الأكاديمية.' : 'Your schedule reminders and academic notices will appear here.'}
          />
        </Surface>
      ) : (
        <div className="space-y-4">
          <CompanionBanner
            locale={locale}
            mood={items.some((i) => !i.read_at) ? 'alert' : 'celebrating'}
            tone={items.some((i) => !i.read_at) ? 'warning' : 'success'}
            eyebrow={isAr ? 'ملخص التنبيهات' : 'Inbox Status'}
            title={
              items.some((i) => !i.read_at)
                ? isAr
                  ? `لديك ${items.filter((i) => !i.read_at).length} تنبيه غير مقروء`
                  : `You have ${items.filter((i) => !i.read_at).length} unread alert(s)`
                : isAr
                ? 'تمت متابعة جميع التنبيهات'
                : 'All caught up on alerts'
            }
            message={
              items.some((i) => !i.read_at)
                ? isAr
                  ? 'راجع تذكيرات الجلسات والاختبارات لتبقى خطتك محدثة.'
                  : 'Review upcoming session reminders and academic notices.'
                : isAr
                ? 'جميع إشعاراتك مقروءة ومحدثة — جدولك تحت السيطرة.'
                : 'All notifications have been reviewed.'
            }
          />
          <Surface padding="none">
            <ul className="divide-y divide-[#F1F5F9]">
              {items.map((n) => (
                <li
                  key={n.id}
                  className={`p-5 flex flex-wrap items-start justify-between gap-4 ${
                    n.read_at ? 'bg-white opacity-85' : 'bg-[#F8FAFC]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] mb-1.5">
                      <span className="font-semibold text-[#1D4ED8]">
                        {translateEnum('notificationType', n.notification_type, locale)}
                      </span>
                      <span>·</span>
                      <span className="font-tabular">{n.created_at.slice(0, 16).replace('T', ' ')}</span>
                      {!n.read_at && (
                        <span className="text-[#0F766E] font-semibold">· {isAr ? 'جديد' : 'Unread'}</span>
                      )}
                    </div>
                    <h2 className="text-sm font-bold text-[#0F172A]">{isAr ? n.title_ar : n.title_en}</h2>
                    <p className="text-xs text-[#475569] mt-1 leading-relaxed">{isAr ? n.message_ar : n.message_en}</p>
                  </div>
                  {!n.read_at && (
                    <button
                      type="button"
                      onClick={() => void markRead(n.id)}
                      className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold hover:bg-[#F8FAFC] shrink-0 min-h-[44px] sm:min-h-[36px]"
                    >
                      {isAr ? 'تمت القراءة' : 'Mark Read'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </Surface>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// M14 Profile, Privacy, Data Export & Support Requests
// ============================================================================
interface UserRequestRow {
  id: number;
  request_type: string;
  subject: string;
  description: string;
  status: string;
  resolution_note: string | null;
  created_at: string;
}

export const ProfilePrivacyView: React.FC<{
  locale: Locale;
  user: AuthUser;
  preferences: UserPreferences | null;
  academicProfile: AcademicProfile | null;
  onRefreshMe: () => Promise<void>;
  onOpenOnboarding: (switchMode: boolean) => void;
}> = ({ locale, user, preferences, academicProfile, onRefreshMe, onOpenOnboarding }) => {
  const isAr = locale === 'ar';
  const isStudent = user.role === 'student';

  const [fullName, setFullName] = useState(user.fullName);
  const [prefLocale, setPrefLocale] = useState<Locale>(user.locale);
  const [timezone, setTimezone] = useState(user.timezone || 'UTC');
  const [notifyReminders, setNotifyReminders] = useState(preferences?.notifyReminders ?? true);
  const [notifyDailyGoal, setNotifyDailyGoal] = useState(preferences?.notifyDailyGoal ?? true);
  const [notifySubscription, setNotifySubscription] = useState(preferences?.notifySubscription ?? true);
  const [interestsText, setInterestsText] = useState((preferences?.interests ?? []).join(', '));

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [requests, setRequests] = useState<UserRequestRow[]>([]);
  const [reqType, setReqType] = useState<'support' | 'missing_content' | 'data_export' | 'account_deletion'>('support');
  const [reqSubject, setReqSubject] = useState('');
  const [reqDesc, setReqDesc] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user.fullName);
    setPrefLocale(user.locale);
    setTimezone(user.timezone || 'UTC');
    setNotifyReminders(preferences?.notifyReminders ?? true);
    setNotifyDailyGoal(preferences?.notifyDailyGoal ?? true);
    setNotifySubscription(preferences?.notifySubscription ?? true);
    setInterestsText((preferences?.interests ?? []).join(', '));
  }, [user.fullName, user.locale, user.timezone, preferences]);

  const loadRequests = async () => {
    if (!isStudent) return;
    try {
      const res = await apiFetch<{ requests: UserRequestRow[] }>('/api/requests');
      setRequests(res.requests);
    } catch {
      // ignore non-fatal request history fetch error
    }
  };

  useEffect(() => {
    void loadRequests();
  }, [isStudent]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/profile', {
        method: 'PUT',
        body: {
          fullName,
          locale: prefLocale,
          timezone,
          notifyReminders,
          notifyDailyGoal,
          notifySubscription,
          interests: interestsText
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
        },
      });
      await onRefreshMe();
      setNotice(isAr ? 'تم حفظ إعدادات الملف الشخصي بنجاح.' : 'Profile settings saved.');
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const check = evaluatePasswordStrength(newPassword);
    if (!check.meetsPolicy) {
      setError(
        isAr
          ? 'يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل وتجنب الكلمات الشائعة.'
          : 'New password must be at least 8 characters and avoid common passphrases.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(translateError(locale, 'password_mismatch'));
      return;
    }
    try {
      await apiFetch('/api/profile/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword, confirmPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await onRefreshMe();
      setNotice(
        isAr
          ? 'تم تحديث كلمة المرور وإلغاء جميع الجلسات الأخرى بنجاح.'
          : 'Password updated and all other active sessions were revoked.'
      );
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleExportJson = () => {
    window.location.assign('/api/profile/export');
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/requests', {
        method: 'POST',
        body: { requestType: reqType, subject: reqSubject, description: reqDesc },
      });
      setReqSubject('');
      setReqDesc('');
      await loadRequests();
      setNotice(isAr ? 'تم إرسال طلبك بنجاح.' : 'Your request has been submitted.');
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAr ? 'إعدادات الحساب والبيانات' : 'Account Settings & Data'}
        title={isAr ? 'الملف الشخصي والإعدادات' : 'Profile & Settings'}
        subtitle={
          isAr
            ? 'إدارة بياناتك الشخصية، كلمة المرور، السياق الأكاديمي، وتصدير بياناتك الكاملة بصيغة JSON.'
            : 'Manage your profile, passphrase security, academic context, and full JSON data export.'
        }
        action={
          isStudent ? (
            <button
              type="button"
              onClick={handleExportJson}
              className="px-4 py-2.5 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[40px]"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>{isAr ? 'تصدير بياناتي (JSON)' : 'Export My Data (JSON)'}</span>
            </button>
          ) : undefined
        }
      />

      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}
      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Surface className="lg:col-span-7">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">
              {isAr ? 'البيانات الشخصية والتفضيلات' : 'Personal Info & Preferences'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-fullname" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'الاسم الكامل' : 'Full Name'}
                </label>
                <input
                  id="prof-fullname"
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label htmlFor="prof-email" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'البريد الإلكتروني' : 'Email'}
                </label>
                <input
                  id="prof-email"
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#475569] min-h-[42px]"
                />
              </div>
              <div>
                <label htmlFor="prof-locale" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'اللغة المفضلة' : 'Preferred Language'}
                </label>
                <select
                  id="prof-locale"
                  value={prefLocale}
                  onChange={(e) => setPrefLocale(e.target.value as Locale)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white min-h-[42px]"
                >
                  <option value="ar">العربية (RTL)</option>
                  <option value="en">English (LTR)</option>
                </select>
              </div>
              <div>
                <label htmlFor="prof-tz" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'المنطقة الزمنية' : 'Timezone'}
                </label>
                <input
                  id="prof-tz"
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="Asia/Riyadh"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-tabular min-h-[42px]"
                />
              </div>
            </div>

            {isStudent && (
              <>
                <div>
                  <label htmlFor="prof-interests" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    {isAr ? 'اهتماماتك المهارية (مفصولة بفاصلة)' : 'Skill Interests (comma-separated)'}
                  </label>
                  <input
                    id="prof-interests"
                    type="text"
                    value={interestsText}
                    onChange={(e) => setInterestsText(e.target.value)}
                    placeholder="Data Analytics, Cloud, Leadership"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm min-h-[42px]"
                  />
                </div>

                <div className="space-y-2.5 pt-3 border-t border-[#F1F5F9] text-xs text-[#152033]">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifyReminders}
                      onChange={(e) => setNotifyReminders(e.target.checked)}
                    />
                    <span>{isAr ? 'تفعيل تذكيرات المواعيد والاختبارات' : 'Enable calendar & exam reminders'}</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifyDailyGoal}
                      onChange={(e) => setNotifyDailyGoal(e.target.checked)}
                    />
                    <span>{isAr ? 'إشعارات الهدف اليومي' : 'Daily goal notifications'}</span>
                  </label>
                </div>
              </>
            )}

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[42px]"
            >
              {isAr ? 'حفظ التغييرات' : 'Save Changes'}
            </button>
          </form>
        </Surface>

        <div className="lg:col-span-5 space-y-6">
          {isStudent && (
            <Surface className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#152033]">
                <GraduationCap className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                <span>{isAr ? 'السياق الأكاديمي الحالي' : 'Current Academic Context'}</span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                {academicProfile
                  ? [
                      isAr
                        ? academicProfile.universityNameAr ?? academicProfile.universityCustom
                        : academicProfile.universityNameEn ?? academicProfile.universityCustom,
                      isAr
                        ? academicProfile.facultyNameAr ?? academicProfile.collegeNameAr ?? academicProfile.collegeCustom
                        : academicProfile.facultyNameEn ?? academicProfile.collegeNameEn ?? academicProfile.collegeCustom,
                      isAr ? academicProfile.departmentNameAr : academicProfile.departmentNameEn,
                      isAr
                        ? academicProfile.majorNameAr ?? academicProfile.programNameAr ?? academicProfile.majorCustom
                        : academicProfile.majorNameEn ?? academicProfile.programNameEn ?? academicProfile.majorCustom,
                      isAr ? academicProfile.degreeNameAr : academicProfile.degreeNameEn,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : isAr
                  ? 'لم يتم تحديد سياق أكاديمي بعد.'
                  : 'No academic context configured yet.'}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenOnboarding(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold hover:bg-[#F6F9FC] min-h-[44px] sm:min-h-[38px]"
                >
                  {isAr ? 'تعديل السياق الحالي' : 'Edit Current Context'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenOnboarding(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] text-xs font-semibold hover:bg-[#1D4ED8]/15 min-h-[44px] sm:min-h-[38px]"
                >
                  {isAr ? 'بدء تخصص / سياق جديد' : 'Switch / Archive Context'}
                </button>
              </div>
            </Surface>
          )}

          <Surface>
            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>{isAr ? 'الأمان وتغيير كلمة المرور' : 'Security & Change Password'}</span>
              </h2>
              <PasswordInputWithToggle
                id="pw-curr"
                label={isAr ? 'كلمة المرور الحالية' : 'Current Password'}
                value={currentPassword}
                onChange={setCurrentPassword}
                locale={locale}
                autoComplete="current-password"
              />
              <PasswordInputWithToggle
                id="pw-new"
                label={isAr ? 'كلمة المرور الجديدة (8 أحرف فأكثر)' : 'New Password (min 8 chars)'}
                value={newPassword}
                onChange={setNewPassword}
                locale={locale}
                minLength={8}
                autoComplete="new-password"
              />
              <PasswordStrengthMeter password={newPassword} locale={locale} />
              <PasswordInputWithToggle
                id="pw-confirm"
                label={isAr ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'}
                value={confirmPassword}
                onChange={setConfirmPassword}
                locale={locale}
                minLength={8}
                autoComplete="new-password"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] min-h-[44px]"
              >
                {isAr ? 'تحديث كلمة المرور' : 'Update Password'}
              </button>
            </form>
          </Surface>
        </div>
      </div>

      {isStudent && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Surface className="lg:col-span-5">
            <form onSubmit={handleSubmitRequest} className="space-y-3">
              <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <Send className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                <span>{isAr ? 'طلب دعم أو إضافة محتوى أو حذف حساب' : 'Support, Content or Deletion Request'}</span>
              </h2>
              <div>
                <label htmlFor="req-type" className="block text-xs font-semibold text-[#0F172A] mb-1">
                  {isAr ? 'نوع الطلب' : 'Request Type'}
                </label>
                <select
                  id="req-type"
                  value={reqType}
                  onChange={(e) => setReqType(e.target.value as typeof reqType)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm bg-white min-h-[40px]"
                >
                  <option value="support">{isAr ? 'دعم فني / استفسار' : 'General Support'}</option>
                  <option value="missing_content">{isAr ? 'طلب جامعة أو تخصص أو مقرر مفقود' : 'Request Missing University / Course'}</option>
                  <option value="data_export">{isAr ? 'طلب نسخة بيانات' : 'Data Export Assistance'}</option>
                  <option value="account_deletion">{isAr ? 'طلب حذف الحساب نهائيًا' : 'Account Deletion Request'}</option>
                </select>
              </div>
              <div>
                <label htmlFor="req-subject" className="block text-xs font-semibold text-[#0F172A] mb-1">
                  {isAr ? 'العنوان' : 'Subject'}
                </label>
                <input
                  id="req-subject"
                  type="text"
                  required
                  value={reqSubject}
                  onChange={(e) => setReqSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm min-h-[40px]"
                />
              </div>
              <div>
                <label htmlFor="req-desc" className="block text-xs font-semibold text-[#0F172A] mb-1">
                  {isAr ? 'التفاصيل' : 'Details'}
                </label>
                <textarea
                  id="req-desc"
                  rows={3}
                  required
                  value={reqDesc}
                  onChange={(e) => setReqDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px] sm:min-h-[40px]"
              >
                {isAr ? 'إرسال الطلب' : 'Submit Request'}
              </button>
            </form>
          </Surface>

          <Surface className="lg:col-span-7">
            <h2 className="text-base font-bold text-[#0F172A] mb-3">{isAr ? 'سجل طلباتي' : 'My Requests History'}</h2>
            {requests.length === 0 ? (
              <EmptyState
                companionMood="resting"
                title={isAr ? 'لم ترسل أي طلبات بعد' : 'No requests submitted yet'}
                description={isAr ? 'يمكنك طلب إضافة جامعة أو مقرر مفقود أو رفع تذكرة دعم فني في أي وقت.' : 'Submit a request if your university, course, or support needs attention.'}
              />
            ) : (
              <ul className="divide-y divide-[#F1F5F9]">
                {requests.map((r) => (
                  <li key={r.id} className="py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0F172A]">{r.subject}</span>
                      <span className="text-xs font-semibold text-[#1D4ED8]">
                        {translateEnum('requestType', r.request_type, locale)} · {translateEnum('status', r.status, locale)}
                      </span>
                    </div>
                    <div className="text-xs text-[#475569] mt-1 leading-relaxed">{r.description}</div>
                    {r.resolution_note && (
                      <div className="text-xs text-[#0F766E] mt-1 font-medium">
                        {isAr ? 'الرد:' : 'Resolution:'} {r.resolution_note}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// M15 Subscription & Simulated Test Checkout
// ============================================================================
interface SubscriptionDetailsResponse {
  subscription: SubscriptionSummary | null;
  monthlyPriceUsd: number;
  transactions: Array<{
    id: number;
    provider: string;
    provider_transaction_id: string | null;
    amount: number;
    currency: string;
    status: string;
    is_simulated: number;
    paid_at: string | null;
    created_at: string;
  }>;
  simulatedCheckoutAvailable: boolean;
}

export const SubscriptionView: React.FC<{
  locale: Locale;
  onRefreshMe: () => Promise<void>;
}> = ({ locale, onRefreshMe }) => {
  const isAr = locale === 'ar';
  const strings = t(locale);

  const [data, setData] = useState<SubscriptionDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [explicitConsent, setExplicitConsent] = useState(false);
  const [simulateOutcome, setSimulateOutcome] = useState<'succeed' | 'fail'>('succeed');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSub = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<SubscriptionDetailsResponse>('/api/subscription');
      setData(res);
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSub();
  }, []);

  const handleSimulatedCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      const idempotencyKey = `ui-sim-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await apiFetch('/api/subscription/simulated-checkout', {
        method: 'POST',
        body: {
          idempotencyKey,
          amount: 6,
          currency: 'USD',
          simulateOutcome,
          explicitConsent,
        },
      });
      await Promise.all([loadSub(), onRefreshMe()]);
      setExplicitConsent(false);
      setNotice(
        isAr
          ? 'تم تنفيذ المحاكاة الاختبارية بنجاح وتمديد الاشتراك 30 يومًا (وضع اختباري).'
          : 'Simulated test checkout succeeded — workspace extended for 30 days (Simulated Mode).'
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) {
        setError(
          isAr
            ? 'تم تسجيل محاكاة فشل الدفع الاختبارية ولم يتم تمديد الاشتراك.'
            : 'Simulated payment failure recorded; subscription was not extended.'
        );
        await loadSub();
      } else {
        setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={3} />;
  if (loadError || !data) {
    return (
      <ErrorState
        locale={locale}
        message={loadError ?? (isAr ? 'تعذر تحميل تفاصيل الاشتراك.' : 'Unable to load subscription details.')}
        onRetry={() => void loadSub()}
      />
    );
  }

  const sub = data.subscription;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAr ? 'نموذج التسعير الواضح' : 'Transparent Trial & Pricing'}
        title={isAr ? 'الاشتراك والتجربة المجانية' : 'Subscription & 21-Day Trial'}
        subtitle={strings.pricingSummary}
        action={
          <div className="text-end font-tabular">
            <div className="text-2xl font-bold text-[#1D4ED8]">${data.monthlyPriceUsd} USD</div>
            <div className="text-xs text-[#475569]">{isAr ? 'شهريًا بعد التجربة' : 'per month after trial'}</div>
          </div>
        }
      />

      {sub?.accessState === 'expired' && (
        <CompanionBanner
          locale={locale}
          mood="resting"
          tone="warning"
          eyebrow={isAr ? 'حالة الاشتراك' : 'Subscription Paused'}
          title={
            isAr
              ? 'بياناتك وخططك الدراسية محفوظة بالكامل'
              : 'Your plans & academic records remain completely safe'
          }
          message={
            isAr
              ? 'انتهت مدة التجربة الحالية، ولا يزال بإمكانك مراجعة الإشعارات وتصدير بياناتك بصيغة JSON أو تجديد الاشتراك لمتابعة استخدام الأدوات.'
              : 'Your trial period ended, but your personal plans, logs, and JSON data export remain accessible while tools are paused.'
          }
        />
      )}

      {sub && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Surface>
            <div className="text-xs font-medium text-[#475569]">{isAr ? 'الحالة الحالية' : 'Current Status'}</div>
            <div className="text-lg font-bold text-[#0F172A] mt-1.5">
              {sub.accessState === 'active_trial' && strings.trialActiveLabel}
              {sub.accessState === 'active_paid' && strings.paidActiveLabel}
              {sub.accessState === 'expired' && strings.expiredLabel}
            </div>
          </Surface>
          <Surface>
            <div className="text-xs font-medium text-[#475569]">{isAr ? 'الوقت المتبقي' : 'Remaining Time'}</div>
            <div className="text-lg font-bold font-tabular text-[#0F766E] mt-1.5">
              {sub.remainingDays} {isAr ? 'يوم' : 'days'} ({sub.remainingHours} {isAr ? 'ساعة' : 'hrs'})
            </div>
          </Surface>
          <Surface>
            <div className="text-xs font-medium text-[#475569]">{isAr ? 'سارية حتى (UTC)' : 'Active Until (UTC)'}</div>
            <div className="text-sm font-bold font-tabular text-[#0F172A] mt-2">
              {sub.activeUntil.slice(0, 19).replace('T', ' ')}
            </div>
          </Surface>
        </div>
      )}

      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}
      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Surface className="lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
            <ShieldAlert className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
            <span>
              {isAr ? 'محاكاة الدفع الاختبارية (بيئة تطوير فقط)' : 'Simulated Test Checkout (Dev / Test Only)'}
            </span>
          </div>
          <p className="text-xs text-[#475569] leading-relaxed">
            {isAr
              ? 'هذا النموذج لا يجري أي خصم مالي حقيقي ولا يتطلب بطاقة بنكية. يُستخدم فقط لاختبار بوابة الاشتراكات في البيئة المحلية بقيمة 6 USD شهريًا.'
              : 'No real card or money is charged. This local-only test tool exercises idempotent $6 USD/month subscription renewal and failure paths.'}
          </p>

          {data.simulatedCheckoutAvailable ? (
            <form onSubmit={handleSimulatedCheckout} className="space-y-3.5">
              <div>
                <label htmlFor="sim-outcome" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'نتيجة المحاكاة' : 'Simulation Outcome'}
                </label>
                <select
                  id="sim-outcome"
                  value={simulateOutcome}
                  onChange={(e) => setSimulateOutcome(e.target.value as 'succeed' | 'fail')}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white min-h-[42px]"
                >
                  <option value="succeed">
                    {isAr ? 'نجاح الدفع التجريبي (+30 يومًا)' : 'Simulate Successful Charge (+30 days)'}
                  </option>
                  <option value="fail">
                    {isAr ? 'فشل الدفع التجريبي (اختبار HTTP 402)' : 'Simulate Failed Charge (Test HTTP 402)'}
                  </option>
                </select>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={explicitConsent}
                  onChange={(e) => setExplicitConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="leading-relaxed">
                  {isAr
                    ? 'أوافق صراحةً على تنفيذ معاملة اختبارية بقيمة 6 USD/شهر (محاكاة بدون رسوم حقيقية).'
                    : 'I explicitly confirm this simulated $6 USD/month test transaction (no real charge).'}
                </span>
              </label>

              <button
                type="submit"
                disabled={busy || !explicitConsent}
                className="w-full py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed min-h-[44px] sm:min-h-[42px]"
              >
                {busy
                  ? strings.loading
                  : isAr
                  ? 'تنفيذ الدفع التجريبي المحاكى ($6 USD)'
                  : 'Run Simulated Test Checkout ($6 USD)'}
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <SubtleBanner tone="info">
                {isAr
                  ? 'المحاكاة الاختبارية معطلة في بيئة الإنتاج. يتم تفعيل وتمديد الاشتراكات حاليًا من خلال الإدارة.'
                  : 'Simulated test checkout is disabled in production. Active renewals are processed by MASAR support.'}
              </SubtleBanner>
              {sub && (
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] text-xs space-y-1.5">
                  <div className="font-semibold text-[#0F172A]">
                    {isAr ? 'رقم مرجع الاشتراك للمراجعة مع الدعم:' : 'Subscription Reference ID for Support:'}{' '}
                    <span dir="ltr" className="font-code text-[#1D4ED8]">SUB-{sub.subscriptionId}</span>
                  </div>
                  <p className="text-[#475569] leading-relaxed">
                    {isAr
                      ? 'لطلب التمديد أو التفعيل الفعلي، أرسل طلب دعم من صفحة الملف الشخصي واذكر رقم المرجع أعلاه.'
                      : 'To request activation or extension, open Profile & Settings -> Support Requests and reference the ID above.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </Surface>

        <Surface className="lg:col-span-7">
          <h2 className="text-base font-bold text-[#0F172A] mb-4 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <span>{isAr ? 'سجل المعاملات الاختبارية' : 'Subscription Transactions'}</span>
          </h2>
          {data.transactions.length === 0 ? (
            <EmptyState
              companionMood="resting"
              title={isAr ? 'لا توجد معاملات مسجلة بعد' : 'No transactions recorded yet'}
              description={isAr ? 'ستظهر هنا سجلات تجديد الاشتراك عند إتمام معاملة اختبارية أو مدفوعة.' : 'Subscription renewals will appear in this ledger.'}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#475569]">
                    <th className="py-2.5 text-start font-semibold">{isAr ? 'المعرف' : 'Ref'}</th>
                    <th className="py-2.5 text-start font-semibold">{isAr ? 'المبلغ' : 'Amount'}</th>
                    <th className="py-2.5 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="py-2.5 text-start font-semibold">{isAr ? 'الوضع' : 'Mode'}</th>
                    <th className="py-2.5 text-start font-semibold">{isAr ? 'التاريخ' : 'Date'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] font-tabular">
                  {data.transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5">{tx.provider_transaction_id ?? tx.id}</td>
                      <td className="py-2.5">
                        {tx.amount} {tx.currency}
                      </td>
                      <td className={`py-2.5 font-semibold ${tx.status === 'succeeded' ? 'text-[#0F766E]' : 'text-[#B91C1C]'}`}>
                        {translateEnum('status', tx.status, locale)}
                      </td>
                      <td className="py-2.5">{tx.is_simulated ? (isAr ? 'محاكاة' : 'Simulated') : isAr ? 'فعلي' : 'Live'}</td>
                      <td className="py-2.5">{tx.created_at.slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Surface>
      </div>
    </div>
  );
};

// ============================================================================
// Mandatory First-Login / Post-Reset Password Update Screen
// ============================================================================
export const ForcePasswordChangeView: React.FC<{
  locale: Locale;
  user: AuthUser;
  onSuccess: () => Promise<void>;
  onLogout: () => void;
}> = ({ locale, user, onSuccess, onLogout }) => {
  const isAr = locale === 'ar';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = evaluatePasswordStrength(newPassword);
    if (!check.meetsPolicy) {
      setError(
        isAr
          ? 'يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل وتجنب الكلمات الشائعة.'
          : 'New password must be at least 8 characters and avoid common passphrases.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(translateError(locale, 'password_mismatch'));
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/profile/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword, confirmPassword },
      });
      await onSuccess();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#F6F9FC] flex items-center justify-center p-4 sm:p-6"
    >
      <div className="w-full max-w-md bg-white border border-[#DCE6F2] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MasarBrandMark size={32} />
            <span className="text-sm font-bold text-[#152033]">MASAR | مسار</span>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] min-h-[40px]"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
          </button>
        </div>

        <div className="flex items-start gap-3.5 p-4 rounded-xl bg-[#FFFBEB] border border-amber-200">
          <MasarCompanion mood="alert" size={52} animate={false} />
          <div className="min-w-0 space-y-1">
            <h1 className="text-base font-bold text-[#0F172A]">
              {isAr ? 'تعيين كلمة مرور جديدة مطلوب' : 'Set a New Password to Continue'}
            </h1>
            <p className="text-xs text-[#475569] leading-relaxed">
              {isAr
                ? `مرحبًا ${user.fullName}، تمت إعادة تعيين كلمة مرورك أو تفعيل تغييرها الإلزامي. يرجى إدخال كلمة المرور المؤقتة ثم اختيار كلمة مرور جديدة خاصة بك.`
                : `Hello ${user.fullName}, your password was reset. Enter your current temporary password and choose a strong personal password to unlock your workspace.`}
            </p>
          </div>
        </div>

        {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <PasswordInputWithToggle
            id="force-curr-pw"
            label={isAr ? 'كلمة المرور المؤقتة / الحالية' : 'Current / Temporary Password'}
            value={currentPassword}
            onChange={setCurrentPassword}
            locale={locale}
            autoComplete="current-password"
          />
          <PasswordInputWithToggle
            id="force-new-pw"
            label={isAr ? 'كلمة المرور الجديدة (8 أحرف فأكثر)' : 'New Password (min 8 chars)'}
            value={newPassword}
            onChange={setNewPassword}
            locale={locale}
            minLength={8}
            autoComplete="new-password"
          />
          <PasswordStrengthMeter password={newPassword} locale={locale} />
          <PasswordInputWithToggle
            id="force-confirm-pw"
            label={isAr ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'}
            value={confirmPassword}
            onChange={setConfirmPassword}
            locale={locale}
            minLength={8}
            autoComplete="new-password"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed min-h-[44px]"
          >
            {busy
              ? isAr
                ? 'جاري التحديث...'
                : 'Updating Password...'
              : isAr
              ? 'تحديث كلمة المرور والمتابعة'
              : 'Update Password & Continue'}
          </button>
        </form>
      </div>
    </div>
  );
};

