import React, { useEffect, useState } from 'react';
import {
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
    <div className="d-flex flex-column gap-4">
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
              className="btn-masar-outline masar-touch-btn"
            >
              <CheckCheck size={16} style={{ color: '#0F766E' }} aria-hidden="true" />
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
        <div className="d-flex flex-column gap-3">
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
            <ul className="list-group list-group-flush rounded-3 overflow-hidden">
              {items.map((n) => (
                <li
                  key={n.id}
                  className="list-group-item p-3 p-sm-4 d-flex flex-wrap align-items-start justify-content-between gap-3"
                  style={{
                    backgroundColor: n.read_at ? '#FFFFFF' : '#F8FAFC',
                    opacity: n.read_at ? 0.85 : 1,
                  }}
                >
                  <div className="min-w-0 flex-grow-1">
                    <div className="d-flex flex-wrap align-items-center gap-2 mb-1" style={{ fontSize: '0.75rem', color: '#475569' }}>
                      <span className="fw-semibold" style={{ color: '#1D4ED8' }}>
                        {translateEnum('notificationType', n.notification_type, locale)}
                      </span>
                      <span>·</span>
                      <span className="font-tabular">{n.created_at.slice(0, 16).replace('T', ' ')}</span>
                      {!n.read_at && (
                        <span className="fw-semibold" style={{ color: '#0F766E' }}>· {isAr ? 'جديد' : 'Unread'}</span>
                      )}
                    </div>
                    <h2 className="small fw-bold mb-0" style={{ color: '#0F172A' }}>{isAr ? n.title_ar : n.title_en}</h2>
                    <p className="mt-1 mb-0" style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.65 }}>
                      {isAr ? n.message_ar : n.message_en}
                    </p>
                  </div>
                  {!n.read_at && (
                    <button
                      type="button"
                      onClick={() => void markRead(n.id)}
                      className="btn-masar-outline masar-touch-btn flex-shrink-0"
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
    <div className="d-flex flex-column gap-4">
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
              className="btn-masar-teal masar-touch-btn"
            >
              <Download size={16} aria-hidden="true" />
              <span>{isAr ? 'تصدير بياناتي (JSON)' : 'Export My Data (JSON)'}</span>
            </button>
          ) : undefined
        }
      />

      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}
      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      <div className="row g-4">
        <div className="col-12 col-lg-7">
          <Surface>
            <form onSubmit={handleSaveProfile} className="d-flex flex-column gap-3">
              <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                {isAr ? 'البيانات الشخصية والتفضيلات' : 'Personal Info & Preferences'}
              </h2>
              <div className="row g-3">
                <div className="col-12 col-sm-6">
                  <label htmlFor="prof-fullname" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                    {isAr ? 'الاسم الكامل' : 'Full Name'}
                  </label>
                  <input
                    id="prof-fullname"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="masar-input"
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label htmlFor="prof-email" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                    {isAr ? 'البريد الإلكتروني' : 'Email'}
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    disabled
                    value={user.email}
                    className="masar-input"
                    style={{ backgroundColor: '#F8FAFC', color: '#475569' }}
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label htmlFor="prof-locale" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                    {isAr ? 'اللغة المفضلة' : 'Preferred Language'}
                  </label>
                  <select
                    id="prof-locale"
                    value={prefLocale}
                    onChange={(e) => setPrefLocale(e.target.value as Locale)}
                    className="masar-select"
                  >
                    <option value="ar">العربية (RTL)</option>
                    <option value="en">English (LTR)</option>
                  </select>
                </div>
                <div className="col-12 col-sm-6">
                  <label htmlFor="prof-tz" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                    {isAr ? 'المنطقة الزمنية' : 'Timezone'}
                  </label>
                  <input
                    id="prof-tz"
                    type="text"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    placeholder="Asia/Riyadh"
                    className="masar-input font-tabular"
                  />
                </div>
              </div>

              {isStudent && (
                <>
                  <div>
                    <label htmlFor="prof-interests" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                      {isAr ? 'اهتماماتك المهارية (مفصولة بفاصلة)' : 'Skill Interests (comma-separated)'}
                    </label>
                    <input
                      id="prof-interests"
                      type="text"
                      value={interestsText}
                      onChange={(e) => setInterestsText(e.target.value)}
                      placeholder="Data Analytics, Cloud, Leadership"
                      className="masar-input"
                    />
                  </div>

                  <div className="d-flex flex-column gap-2 pt-3 border-top" style={{ fontSize: '0.75rem', color: '#152033' }}>
                    <label className="d-flex align-items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notifyReminders}
                        onChange={(e) => setNotifyReminders(e.target.checked)}
                        className="form-check-input m-0"
                      />
                      <span>{isAr ? 'تفعيل تذكيرات المواعيد والاختبارات' : 'Enable calendar & exam reminders'}</span>
                    </label>
                    <label className="d-flex align-items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notifyDailyGoal}
                        onChange={(e) => setNotifyDailyGoal(e.target.checked)}
                        className="form-check-input m-0"
                      />
                      <span>{isAr ? 'إشعارات الهدف اليومي' : 'Daily goal notifications'}</span>
                    </label>
                  </div>
                </>
              )}

              <div>
                <button type="submit" className="btn-masar-primary masar-touch-btn">
                  {isAr ? 'حفظ التغييرات' : 'Save Changes'}
                </button>
              </div>
            </form>
          </Surface>
        </div>

        <div className="col-12 col-lg-5 d-flex flex-column gap-4">
          {isStudent && (
            <Surface className="d-flex flex-column gap-3">
              <div className="d-flex align-items-center gap-2 small fw-bold" style={{ color: '#152033' }}>
                <GraduationCap size={16} style={{ color: '#1D4ED8' }} aria-hidden="true" />
                <span>{isAr ? 'السياق الأكاديمي الحالي' : 'Current Academic Context'}</span>
              </div>
              <p className="mb-0" style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.65 }}>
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
              <div className="d-flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenOnboarding(false)}
                  className="btn-masar-outline masar-touch-btn"
                >
                  {isAr ? 'تعديل السياق الحالي' : 'Edit Current Context'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenOnboarding(true)}
                  className="btn-masar-outline masar-touch-btn"
                  style={{
                    backgroundColor: 'rgba(29, 78, 216, 0.08)',
                    borderColor: 'rgba(29, 78, 216, 0.25)',
                    color: '#1D4ED8',
                  }}
                >
                  {isAr ? 'بدء تخصص / سياق جديد' : 'Switch / Archive Context'}
                </button>
              </div>
            </Surface>
          )}

          <Surface>
            <form onSubmit={handleChangePassword} className="d-flex flex-column gap-3">
              <h2 className="small fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
                <KeyRound size={16} style={{ color: '#0F766E' }} aria-hidden="true" />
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
              <div>
                <button
                  type="submit"
                  className="btn-masar-primary masar-touch-btn"
                  style={{ backgroundColor: '#0F172A', borderColor: '#0F172A' }}
                >
                  {isAr ? 'تحديث كلمة المرور' : 'Update Password'}
                </button>
              </div>
            </form>
          </Surface>
        </div>
      </div>

      {isStudent && (
        <div className="row g-4">
          <div className="col-12 col-lg-5">
            <Surface>
              <form onSubmit={handleSubmitRequest} className="d-flex flex-column gap-3">
                <h2 className="fs-6 fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
                  <Send size={16} style={{ color: '#1D4ED8' }} aria-hidden="true" />
                  <span>{isAr ? 'طلب دعم أو إضافة محتوى أو حذف حساب' : 'Support, Content or Deletion Request'}</span>
                </h2>
                <div>
                  <label htmlFor="req-type" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                    {isAr ? 'نوع الطلب' : 'Request Type'}
                  </label>
                  <select
                    id="req-type"
                    value={reqType}
                    onChange={(e) => setReqType(e.target.value as typeof reqType)}
                    className="masar-select"
                  >
                    <option value="support">{isAr ? 'دعم فني / استفسار' : 'General Support'}</option>
                    <option value="missing_content">{isAr ? 'طلب جامعة أو تخصص أو مقرر مفقود' : 'Request Missing University / Course'}</option>
                    <option value="data_export">{isAr ? 'طلب نسخة بيانات' : 'Data Export Assistance'}</option>
                    <option value="account_deletion">{isAr ? 'طلب حذف الحساب نهائيًا' : 'Account Deletion Request'}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="req-subject" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                    {isAr ? 'العنوان' : 'Subject'}
                  </label>
                  <input
                    id="req-subject"
                    type="text"
                    required
                    value={reqSubject}
                    onChange={(e) => setReqSubject(e.target.value)}
                    className="masar-input"
                  />
                </div>
                <div>
                  <label htmlFor="req-desc" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                    {isAr ? 'التفاصيل' : 'Details'}
                  </label>
                  <textarea
                    id="req-desc"
                    rows={3}
                    required
                    value={reqDesc}
                    onChange={(e) => setReqDesc(e.target.value)}
                    className="masar-textarea"
                  />
                </div>
                <div>
                  <button type="submit" className="btn-masar-primary masar-touch-btn">
                    {isAr ? 'إرسال الطلب' : 'Submit Request'}
                  </button>
                </div>
              </form>
            </Surface>
          </div>

          <div className="col-12 col-lg-7">
            <Surface>
              <h2 className="fs-6 fw-bold mb-3" style={{ color: '#0F172A' }}>
                {isAr ? 'سجل طلباتي' : 'My Requests History'}
              </h2>
              {requests.length === 0 ? (
                <EmptyState
                  companionMood="resting"
                  title={isAr ? 'لم ترسل أي طلبات بعد' : 'No requests submitted yet'}
                  description={isAr ? 'يمكنك طلب إضافة جامعة أو مقرر مفقود أو رفع تذكرة دعم فني في أي وقت.' : 'Submit a request if your university, course, or support needs attention.'}
                />
              ) : (
                <ul className="list-group list-group-flush">
                  {requests.map((r) => (
                    <li key={r.id} className="list-group-item px-0 py-3">
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                        <span className="small fw-semibold" style={{ color: '#0F172A' }}>{r.subject}</span>
                        <span className="fw-semibold" style={{ fontSize: '0.75rem', color: '#1D4ED8' }}>
                          {translateEnum('requestType', r.request_type, locale)} · {translateEnum('status', r.status, locale)}
                        </span>
                      </div>
                      <div className="mt-1" style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.6 }}>
                        {r.description}
                      </div>
                      {r.resolution_note && (
                        <div className="mt-1 fw-medium" style={{ fontSize: '0.75rem', color: '#0F766E' }}>
                          {isAr ? 'الرد:' : 'Resolution:'} {r.resolution_note}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Surface>
          </div>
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
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow={isAr ? 'نموذج التسعير الواضح' : 'Transparent Trial & Pricing'}
        title={isAr ? 'الاشتراك والتجربة المجانية' : 'Subscription & 21-Day Trial'}
        subtitle={strings.pricingSummary}
        action={
          <div className="text-end font-tabular">
            <div className="fs-4 fw-bold" style={{ color: '#1D4ED8' }}>${data.monthlyPriceUsd} USD</div>
            <div style={{ fontSize: '0.75rem', color: '#475569' }}>
              {isAr ? 'شهريًا بعد التجربة' : 'per month after trial'}
            </div>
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
        <div className="row g-3">
          <div className="col-12 col-md-4">
            <Surface className="h-100">
              <div className="fw-medium" style={{ fontSize: '0.75rem', color: '#475569' }}>
                {isAr ? 'الحالة الحالية' : 'Current Status'}
              </div>
              <div className="fs-5 fw-bold mt-1" style={{ color: '#0F172A' }}>
                {sub.accessState === 'active_trial' && strings.trialActiveLabel}
                {sub.accessState === 'active_paid' && strings.paidActiveLabel}
                {sub.accessState === 'expired' && strings.expiredLabel}
              </div>
            </Surface>
          </div>
          <div className="col-12 col-md-4">
            <Surface className="h-100">
              <div className="fw-medium" style={{ fontSize: '0.75rem', color: '#475569' }}>
                {isAr ? 'الوقت المتبقي' : 'Remaining Time'}
              </div>
              <div className="fs-5 fw-bold font-tabular mt-1" style={{ color: '#0F766E' }}>
                {sub.remainingDays} {isAr ? 'يوم' : 'days'} ({sub.remainingHours} {isAr ? 'ساعة' : 'hrs'})
              </div>
            </Surface>
          </div>
          <div className="col-12 col-md-4">
            <Surface className="h-100">
              <div className="fw-medium" style={{ fontSize: '0.75rem', color: '#475569' }}>
                {isAr ? 'سارية حتى (UTC)' : 'Active Until (UTC)'}
              </div>
              <div className="small fw-bold font-tabular mt-2" style={{ color: '#0F172A' }}>
                {sub.activeUntil.slice(0, 19).replace('T', ' ')}
              </div>
            </Surface>
          </div>
        </div>
      )}

      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}
      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      <div className="row g-4">
        <div className="col-12 col-lg-5">
          <Surface className="d-flex flex-column gap-3">
            <div className="d-flex align-items-center gap-2 small fw-bold" style={{ color: '#0F172A' }}>
              <ShieldAlert size={16} style={{ color: '#B45309' }} aria-hidden="true" />
              <span>
                {isAr ? 'محاكاة الدفع الاختبارية (بيئة تطوير فقط)' : 'Simulated Test Checkout (Dev / Test Only)'}
              </span>
            </div>
            <p className="mb-0" style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.65 }}>
              {isAr
                ? 'هذا النموذج لا يجري أي خصم مالي حقيقي ولا يتطلب بطاقة بنكية. يُستخدم فقط لاختبار بوابة الاشتراكات في البيئة المحلية بقيمة 6 USD شهريًا.'
                : 'No real card or money is charged. This local-only test tool exercises idempotent $6 USD/month subscription renewal and failure paths.'}
            </p>

            {data.simulatedCheckoutAvailable ? (
              <form onSubmit={handleSimulatedCheckout} className="d-flex flex-column gap-3">
                <div>
                  <label htmlFor="sim-outcome" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                    {isAr ? 'نتيجة المحاكاة' : 'Simulation Outcome'}
                  </label>
                  <select
                    id="sim-outcome"
                    value={simulateOutcome}
                    onChange={(e) => setSimulateOutcome(e.target.value as 'succeed' | 'fail')}
                    className="masar-select"
                  >
                    <option value="succeed">
                      {isAr ? 'نجاح الدفع التجريبي (+30 يومًا)' : 'Simulate Successful Charge (+30 days)'}
                    </option>
                    <option value="fail">
                      {isAr ? 'فشل الدفع التجريبي (اختبار HTTP 402)' : 'Simulate Failed Charge (Test HTTP 402)'}
                    </option>
                  </select>
                </div>

                <label className="d-flex align-items-start gap-2 cursor-pointer" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                  <input
                    type="checkbox"
                    checked={explicitConsent}
                    onChange={(e) => setExplicitConsent(e.target.checked)}
                    className="form-check-input mt-1 flex-shrink-0"
                  />
                  <span style={{ lineHeight: 1.6 }}>
                    {isAr
                      ? 'أوافق صراحةً على تنفيذ معاملة اختبارية بقيمة 6 USD/شهر (محاكاة بدون رسوم حقيقية).'
                      : 'I explicitly confirm this simulated $6 USD/month test transaction (no real charge).'}
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy || !explicitConsent}
                  className="btn-masar-primary masar-touch-btn w-100"
                >
                  {busy
                    ? strings.loading
                    : isAr
                    ? 'تنفيذ الدفع التجريبي المحاكى ($6 USD)'
                    : 'Run Simulated Test Checkout ($6 USD)'}
                </button>
              </form>
            ) : (
              <div className="d-flex flex-column gap-3">
                <SubtleBanner tone="info">
                  {isAr
                    ? 'المحاكاة الاختبارية معطلة في بيئة الإنتاج. يتم تفعيل وتمديد الاشتراكات حاليًا من خلال الإدارة.'
                    : 'Simulated test checkout is disabled in production. Active renewals are processed by MASAR support.'}
                </SubtleBanner>
                {sub && (
                  <div className="p-3 rounded-3 border d-flex flex-column gap-1" style={{ backgroundColor: '#F8FAFC', fontSize: '0.75rem' }}>
                    <div className="fw-semibold" style={{ color: '#0F172A' }}>
                      {isAr ? 'رقم مرجع الاشتراك للمراجعة مع الدعم:' : 'Subscription Reference ID for Support:'}{' '}
                      <span dir="ltr" className="font-code" style={{ color: '#1D4ED8' }}>SUB-{sub.subscriptionId}</span>
                    </div>
                    <p className="mb-0" style={{ color: '#475569', lineHeight: 1.6 }}>
                      {isAr
                        ? 'لطلب التمديد أو التفعيل الفعلي، أرسل طلب دعم من صفحة الملف الشخصي واذكر رقم المرجع أعلاه.'
                        : 'To request activation or extension, open Profile & Settings -> Support Requests and reference the ID above.'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </Surface>
        </div>

        <div className="col-12 col-lg-7">
          <Surface>
            <h2 className="fs-6 fw-bold mb-3 d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
              <CreditCard size={16} style={{ color: '#1D4ED8' }} aria-hidden="true" />
              <span>{isAr ? 'سجل المعاملات الاختبارية' : 'Subscription Transactions'}</span>
            </h2>
            {data.transactions.length === 0 ? (
              <EmptyState
                companionMood="resting"
                title={isAr ? 'لا توجد معاملات مسجلة بعد' : 'No transactions recorded yet'}
                description={isAr ? 'ستظهر هنا سجلات تجديد الاشتراك عند إتمام معاملة اختبارية أو مدفوعة.' : 'Subscription renewals will appear in this ledger.'}
              />
            ) : (
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0" style={{ fontSize: '0.75rem' }}>
                  <thead>
                    <tr style={{ color: '#475569' }}>
                      <th className="py-2 text-start fw-semibold">{isAr ? 'المعرف' : 'Ref'}</th>
                      <th className="py-2 text-start fw-semibold">{isAr ? 'المبلغ' : 'Amount'}</th>
                      <th className="py-2 text-start fw-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                      <th className="py-2 text-start fw-semibold">{isAr ? 'الوضع' : 'Mode'}</th>
                      <th className="py-2 text-start fw-semibold">{isAr ? 'التاريخ' : 'Date'}</th>
                    </tr>
                  </thead>
                  <tbody className="font-tabular">
                    {data.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2">{tx.provider_transaction_id ?? tx.id}</td>
                        <td className="py-2">
                          {tx.amount} {tx.currency}
                        </td>
                        <td className="py-2 fw-semibold" style={{ color: tx.status === 'succeeded' ? '#0F766E' : '#B91C1C' }}>
                          {translateEnum('status', tx.status, locale)}
                        </td>
                        <td className="py-2">{tx.is_simulated ? (isAr ? 'محاكاة' : 'Simulated') : isAr ? 'فعلي' : 'Live'}</td>
                        <td className="py-2">{tx.created_at.slice(0, 10)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Surface>
        </div>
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
      className="min-vh-100 d-flex align-items-center justify-content-center p-3 p-sm-4"
      style={{ backgroundColor: '#F6F9FC' }}
    >
      <div className="masar-surface w-100 p-4 p-sm-5 d-flex flex-column gap-3" style={{ maxWidth: '28rem', borderRadius: '1rem' }}>
        <div className="d-flex align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-2">
            <MasarBrandMark size={32} />
            <span className="small fw-bold" style={{ color: '#152033' }}>MASAR | مسار</span>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="btn-masar-outline masar-touch-btn"
          >
            <LogOut size={14} aria-hidden="true" />
            <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
          </button>
        </div>

        <div className="d-flex align-items-start gap-3 p-3 rounded-3 border" style={{ backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }}>
          <MasarCompanion mood="alert" size={52} animate={false} />
          <div className="min-w-0 d-flex flex-column gap-1">
            <h1 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
              {isAr ? 'تعيين كلمة مرور جديدة مطلوب' : 'Set a New Password to Continue'}
            </h1>
            <p className="mb-0" style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.6 }}>
              {isAr
                ? `مرحبًا ${user.fullName}، تمت إعادة تعيين كلمة مرورك أو تفعيل تغييرها الإلزامي. يرجى إدخال كلمة المرور المؤقتة ثم اختيار كلمة مرور جديدة خاصة بك.`
                : `Hello ${user.fullName}, your password was reset. Enter your current temporary password and choose a strong personal password to unlock your workspace.`}
            </p>
          </div>
        </div>

        {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

        <form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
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
            className="btn-masar-primary masar-touch-btn w-100"
            style={{ fontSize: '0.875rem' }}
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
