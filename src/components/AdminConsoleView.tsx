import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Compass,
  Flag,
  MessageSquare,
  Plus,
  ScrollText,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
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

type AdminTab = 'reports' | 'users' | 'catalog' | 'explore' | 'requests' | 'flags' | 'audit';

interface ReportsResponse {
  students: {
    total: number;
    active: number;
    suspended: number;
    activeTrial: number;
    activeSimulatedPaid: number;
    expired: number;
    mauLast30Days: number;
  };
  catalog: Record<string, number>;
}

interface AdminUserRow {
  id: number;
  full_name: string;
  email: string;
  role: string;
  status: 'active' | 'suspended';
  created_at: string;
  trial_ends_at: string | null;
  paid_until: string | null;
}

interface AdminCatalogData {
  countries: Array<{ id: number; name_ar: string; name_en: string }>;
  universities: Array<{ id: number; country_id: number; name_ar: string; name_en: string; status: string }>;
  courses: Array<{ id: number; code: string | null; title_ar: string; title_en: string; status: string }>;
  topics: Array<{ id: number; course_id: number; title_ar: string; title_en: string }>;
  resources: Array<{
    id: number;
    title_ar: string;
    title_en: string;
    resource_type: string;
    status: string;
    file_path: string | null;
  }>;
}

export const AdminConsoleView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [tab, setTab] = useState<AdminTab>('reports');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportsResponse | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [catalog, setCatalog] = useState<AdminCatalogData | null>(null);
  const [exploreData, setExploreData] = useState<{
    fields: Array<{ id: number; title_ar: string; title_en: string }>;
    opportunities: Array<{ id: number; title_ar: string; title_en: string; provider_name: string; type: string; status: string }>;
    guidance: Array<{ id: number; title_ar: string; title_en: string; guidance_type: string; status: string }>;
  } | null>(null);
  const [requests, setRequests] = useState<
    Array<{ id: number; full_name: string; email: string; request_type: string; subject: string; description: string; status: string }>
  >([]);
  const [flags, setFlags] = useState<
    Array<{ feature_key: string; description: string; enabled: number; requires_provider: number }>
  >([]);
  const [logs, setLogs] = useState<
    Array<{ id: number; actor_email: string | null; action: string; target_type: string; target_id: string | null; created_at: string }>
  >([]);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Quick create forms
  const [uniNameAr, setUniNameAr] = useState('');
  const [uniNameEn, setUniNameEn] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseAr, setCourseAr] = useState('');
  const [courseEn, setCourseEn] = useState('');
  const [resTitleAr, setResTitleAr] = useState('');
  const [resTitleEn, setResTitleEn] = useState('');
  const [resTopicId, setResTopicId] = useState('');

  const [oppFieldId, setOppFieldId] = useState('');
  const [oppType, setOppType] = useState<'training_course' | 'professional_certificate'>('training_course');
  const [oppTitleAr, setOppTitleAr] = useState('');
  const [oppTitleEn, setOppTitleEn] = useState('');
  const [oppProvider, setOppProvider] = useState('');
  const [oppUrl, setOppUrl] = useState('');

  const loadAll = async (initial = false) => {
    if (initial) setLoading(true);
    setLoadError(null);
    try {
      const [rep, usr, cat, exp, reqs, flg, aud] = await Promise.all([
        apiFetch<ReportsResponse>('/api/admin/reports'),
        apiFetch<{ users: AdminUserRow[] }>('/api/admin/users'),
        apiFetch<AdminCatalogData>('/api/admin/catalog'),
        apiFetch<NonNullable<typeof exploreData>>('/api/admin/explore-and-guidance'),
        apiFetch<{ requests: typeof requests }>('/api/admin/requests'),
        apiFetch<{ flags: typeof flags }>('/api/admin/feature-flags'),
        apiFetch<{ logs: typeof logs }>('/api/admin/audit-logs'),
      ]);
      setReports(rep);
      setUsers(usr.users);
      setCatalog(cat);
      if (cat.topics.length > 0 && !resTopicId) setResTopicId(String(cat.topics[0].id));
      setExploreData(exp);
      if (exp.fields.length > 0 && !oppFieldId) setOppFieldId(String(exp.fields[0].id));
      setRequests(reqs.requests);
      setFlags(flg.flags);
      setLogs(aud.logs);
    } catch (err) {
      const msg = err instanceof ApiError ? translateError(locale, err.code) : String(err);
      if (initial) setLoadError(msg);
      else setError(msg);
    } finally {
      if (initial) setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll(true);
  }, []);

  const toggleUserStatus = async (u: AdminUserRow) => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: { status: u.status === 'active' ? 'suspended' : 'active' },
      });
      await loadAll();
      setNotice(isAr ? 'تم تحديث حالة الحساب وتسجيل الحدث في سجل التدقيق.' : 'Account status updated and logged.');
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleAddUni = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/universities', {
        method: 'POST',
        body: {
          countryId: catalog?.countries[0]?.id ?? 1,
          nameAr: uniNameAr,
          nameEn: uniNameEn,
          status: 'published',
        },
      });
      setUniNameAr('');
      setUniNameEn('');
      await loadAll();
      setNotice(isAr ? 'تمت إضافة الجامعة ونشرها في الدليل.' : 'University added and published.');
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/courses', {
        method: 'POST',
        body: { code: courseCode, titleAr: courseAr, titleEn: courseEn, status: 'published' },
      });
      setCourseCode('');
      setCourseAr('');
      setCourseEn('');
      await loadAll();
      setNotice(isAr ? 'تمت إضافة المقرر للمكتبة.' : 'Course added to catalog.');
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/resources', {
        method: 'POST',
        body: {
          titleAr: resTitleAr,
          titleEn: resTitleEn,
          resourceType: 'summary',
          language: 'bilingual',
          topicId: resTopicId ? Number(resTopicId) : undefined,
          contentText: `${resTitleEn} — Published by MASAR Admin.`,
          status: 'published',
        },
      });
      setResTitleAr('');
      setResTitleEn('');
      await loadAll();
      setNotice(isAr ? 'تمت إضافة المصدر التعليمي ونشره.' : 'Resource added and published.');
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleResourceStatus = async (id: number, current: string) => {
    const next = current === 'published' ? 'archived' : 'published';
    await apiFetch(`/api/admin/resources/${id}/status`, { method: 'PATCH', body: { status: next } });
    await loadAll();
  };

  const handleUploadSamplePdf = async (resId: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiFetch(`/api/admin/resources/${resId}/upload`, {
          method: 'POST',
          body: { fileName: file.name, base64Data: String(reader.result) },
        });
        await loadAll();
        setNotice(isAr ? 'تم فحص التوقيع الثنائي للملف وتخزينه بأمان خارج public/.' : 'File verified by magic bytes and stored safely outside public/.');
      } catch (err) {
        setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/opportunities', {
        method: 'POST',
        body: {
          fieldId: Number(oppFieldId),
          type: oppType,
          titleAr: oppTitleAr,
          titleEn: oppTitleEn,
          providerName: oppProvider,
          externalUrl: oppUrl,
          costType: 'free',
          status: 'published',
        },
      });
      setOppTitleAr('');
      setOppTitleEn('');
      setOppProvider('');
      setOppUrl('');
      await loadAll();
      setNotice(isAr ? 'تم نشر الفرصة المهنية بنجاح.' : 'Opportunity published.');
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleUpdateRequest = async (id: number, status: 'resolved' | 'rejected') => {
    await apiFetch(`/api/admin/requests/${id}`, {
      method: 'PATCH',
      body: {
        status,
        resolutionNote: status === 'resolved' ? 'Reviewed and handled by MASAR Admin.' : 'Declined after review.',
      },
    });
    await loadAll();
  };

  const handleToggleFlag = async (key: string, current: number) => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/feature-flags/${key}`, {
        method: 'PATCH',
        body: { enabled: !current },
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (loadError) {
    return <ErrorState locale={locale} message={loadError} onRetry={() => void loadAll(true)} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAr ? 'الإشراف والحوكمة · عزل كامل لبيانات الطلبة' : 'Governance & RBAC · Strict Student Data Isolation'}
        title={isAr ? 'لوحة إدارة مسار (Super Admin)' : 'MASAR Super Admin Console'}
        subtitle={
          isAr
            ? 'متابعة المؤشرات التجميعية، إدارة الكتالوج الجامعي والمكتبة، ومراجعة الطلبات وحالة الحسابات دون الوصول لخصوصيات الطالب.'
            : 'Aggregate metrics, university/library catalog governance, request handling, and security audit logs with zero access to personal student records.'
        }
      />

      <SegmentedControl
        ariaLabel={isAr ? 'أقسام لوحة الإدارة' : 'Admin sections'}
        value={tab}
        onChange={(next) => setTab(next as AdminTab)}
        options={[
          { id: 'reports', label: isAr ? 'التقارير' : 'Reports', icon: <BarChart3 className="w-3.5 h-3.5" /> },
          { id: 'users', label: isAr ? 'الحسابات' : 'Users', icon: <Users className="w-3.5 h-3.5" /> },
          { id: 'catalog', label: isAr ? 'الجامعات والمكتبة' : 'Catalog & Library', icon: <BookOpen className="w-3.5 h-3.5" /> },
          { id: 'explore', label: isAr ? 'اكتشف والإرشادات' : 'Explore & Guides', icon: <Compass className="w-3.5 h-3.5" /> },
          { id: 'requests', label: isAr ? 'طلبات المستخدمين' : 'Requests', icon: <MessageSquare className="w-3.5 h-3.5" /> },
          { id: 'flags', label: isAr ? 'مفاتيح AI' : 'Feature Flags', icon: <Flag className="w-3.5 h-3.5" /> },
          { id: 'audit', label: isAr ? 'سجل التدقيق' : 'Audit Logs', icon: <ScrollText className="w-3.5 h-3.5" /> },
        ]}
      />

      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}
      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      {tab === 'reports' && reports && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Surface>
              <div className="text-xs font-medium text-[#475569]">{isAr ? 'إجمالي الطلبة' : 'Total Students'}</div>
              <div className="text-2xl font-bold font-tabular text-[#0F172A] mt-1">{reports.students.total}</div>
            </Surface>
            <Surface>
              <div className="text-xs font-medium text-[#475569]">
                {isAr ? 'التجارب النشطة / المدفوعة' : 'Active Trials / Sim Paid'}
              </div>
              <div className="text-2xl font-bold font-tabular text-[#0F766E] mt-1">
                {reports.students.activeTrial} / {reports.students.activeSimulatedPaid}
              </div>
            </Surface>
            <Surface>
              <div className="text-xs font-medium text-[#475569]">{isAr ? 'النشطون شهريًا (MAU 30d)' : 'MAU (Last 30d)'}</div>
              <div className="text-2xl font-bold font-tabular text-[#1E3A5F] mt-1">{reports.students.mauLast30Days}</div>
            </Surface>
            <Surface>
              <div className="text-xs font-medium text-[#475569]">
                {isAr ? 'طلبات مفتوحة / موقوفون' : 'Open Requests / Suspended'}
              </div>
              <div className="text-2xl font-bold font-tabular text-[#B91C1C] mt-1">
                {reports.catalog.openRequests ?? 0} / {reports.students.suspended}
              </div>
            </Surface>
          </div>

          <Surface>
            <h2 className="text-sm font-bold text-[#0F172A] mb-4 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
              <span>{isAr ? 'إحصائيات المحتوى المرجعي الفعلية (SQL)' : 'Real Catalog & Content Totals (SQL)'}</span>
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-5 text-xs">
              {(
                [
                  ['universities', isAr ? 'الجامعات' : 'Universities'],
                  ['colleges', isAr ? 'الكليات' : 'Colleges'],
                  ['programs', isAr ? 'التخصصات' : 'Programs'],
                  ['referencePlans', isAr ? 'الخطط المرجعية' : 'Reference Plans'],
                  ['courses', isAr ? 'المقررات' : 'Courses'],
                  ['topics', isAr ? 'الموضوعات' : 'Topics'],
                  ['resources', isAr ? 'المصادر' : 'Resources'],
                  ['paths', isAr ? 'المسارات' : 'Learning Paths'],
                  ['trainingCourses', isAr ? 'الدورات التدريبية' : 'Training Courses'],
                  ['certificates', isAr ? 'الشهادات المهنية' : 'Certificates'],
                  ['questions', isAr ? 'بنك الأسئلة' : 'Question Bank'],
                  ['guidanceItems', isAr ? 'الإرشادات' : 'Guidance Items'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="border-s-2 border-[#E2E8F0] ps-3">
                  <div className="text-[#475569] truncate">{label}</div>
                  <div className="text-lg font-bold font-tabular text-[#0F172A] mt-0.5">
                    {reports.catalog[key] ?? 0}
                  </div>
                </div>
              ))}
            </div>
          </Surface>
        </div>
      )}

      {tab === 'users' && (
        <Surface className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#475569]">
                <th className="py-2.5 text-start font-semibold">ID</th>
                <th className="py-2.5 text-start font-semibold">{isAr ? 'الاسم' : 'Name'}</th>
                <th className="py-2.5 text-start font-semibold">{isAr ? 'البريد' : 'Email'}</th>
                <th className="py-2.5 text-start font-semibold">{isAr ? 'الدور' : 'Role'}</th>
                <th className="py-2.5 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-2.5 text-start font-semibold">{isAr ? 'إجراء' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 font-tabular">{u.id}</td>
                  <td className="py-3 font-semibold text-[#0F172A]">{u.full_name}</td>
                  <td className="py-3 font-tabular text-[#475569]">{u.email}</td>
                  <td className="py-3">
                    {u.role === 'super_admin'
                      ? isAr
                        ? 'مشرف عام'
                        : 'Super Admin'
                      : isAr
                      ? 'طالب'
                      : 'Student'}
                  </td>
                  <td className={`py-3 font-semibold ${u.status === 'active' ? 'text-[#0F766E]' : 'text-[#B91C1C]'}`}>
                    {translateEnum('status', u.status, locale)}
                  </td>
                  <td className="py-3">
                    {u.role !== 'super_admin' && (
                      <button
                        type="button"
                        onClick={() => void toggleUserStatus(u)}
                        className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] font-semibold"
                      >
                        {u.status === 'active' ? (isAr ? 'إيقاف الحساب' : 'Suspend') : isAr ? 'تفعيل' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      )}

      {tab === 'catalog' && catalog && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Surface padding="sm">
              <form onSubmit={handleAddUni} className="space-y-3">
                <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
                  <span>{isAr ? 'إضافة جامعة' : 'Add University'}</span>
                </h2>
                <input
                  type="text"
                  required
                  placeholder={isAr ? 'اسم الجامعة بالعربية' : 'University (AR)'}
                  value={uniNameAr}
                  onChange={(e) => setUniNameAr(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder={isAr ? 'اسم الجامعة بالإنجليزية' : 'University (EN)'}
                  value={uniNameEn}
                  onChange={(e) => setUniNameEn(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-semibold">
                  {isAr ? 'إضافة ونشر' : 'Create & Publish'}
                </button>
              </form>
            </Surface>

            <Surface padding="sm">
              <form onSubmit={handleAddCourse} className="space-y-3">
                <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                  <span>{isAr ? 'إضافة مقرر للمكتبة' : 'Add Library Course'}</span>
                </h2>
                <input
                  type="text"
                  placeholder="CS205"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-tabular"
                />
                <input
                  type="text"
                  required
                  placeholder={isAr ? 'اسم المقرر بالعربية' : 'Title (AR)'}
                  value={courseAr}
                  onChange={(e) => setCourseAr(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder={isAr ? 'اسم المقرر بالإنجليزية' : 'Title (EN)'}
                  value={courseEn}
                  onChange={(e) => setCourseEn(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold">
                  {isAr ? 'إضافة المقرر' : 'Create Course'}
                </button>
              </form>
            </Surface>

            <Surface padding="sm">
              <form onSubmit={handleAddResource} className="space-y-3">
                <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
                  <span>{isAr ? 'إضافة مصدر تعليمي' : 'Add Resource'}</span>
                </h2>
                <select
                  value={resTopicId}
                  onChange={(e) => setResTopicId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white"
                >
                  {catalog.topics.slice(0, 40).map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {isAr ? tp.title_ar : tp.title_en}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder={isAr ? 'عنوان المصدر بالعربية' : 'Resource Title (AR)'}
                  value={resTitleAr}
                  onChange={(e) => setResTitleAr(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder={isAr ? 'عنوان المصدر بالإنجليزية' : 'Resource Title (EN)'}
                  value={resTitleEn}
                  onChange={(e) => setResTitleEn(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-semibold">
                  {isAr ? 'نشر المصدر' : 'Publish Resource'}
                </button>
              </form>
            </Surface>
          </div>

          <Surface className="overflow-x-auto">
            <h3 className="text-sm font-bold text-[#0F172A] mb-3">
              {isAr ? 'أحدث المصادر والملفات الآمنة' : 'Latest Resources & Safe Uploads'}
            </h3>
            <table className="w-full text-xs text-start">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#475569]">
                  <th className="py-2.5 text-start font-semibold">ID</th>
                  <th className="py-2.5 text-start font-semibold">{isAr ? 'العنوان' : 'Title'}</th>
                  <th className="py-2.5 text-start font-semibold">{isAr ? 'النوع' : 'Type'}</th>
                  <th className="py-2.5 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                  <th className="py-2.5 text-start font-semibold">{isAr ? 'الملف' : 'File Upload (PDF/PNG/JPG)'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {catalog.resources.slice(0, 20).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 font-tabular">{r.id}</td>
                    <td className="py-2.5 font-medium text-[#0F172A]">{isAr ? r.title_ar : r.title_en}</td>
                    <td className="py-2.5">{translateEnum('resourceType', r.resource_type, locale)}</td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => void handleResourceStatus(r.id, r.status)}
                        className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] font-semibold"
                      >
                        {translateEnum('status', r.status, locale)}
                      </button>
                    </td>
                    <td className="py-2.5">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CBD5E1] cursor-pointer hover:bg-[#F8FAFC]">
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{r.file_path ? r.file_path.slice(0, 12) : isAr ? 'رفع ملف' : 'Upload'}</span>
                        <input
                          type="file"
                          accept=".pdf,image/png,image/jpeg"
                          className="hidden"
                          onChange={(e) => void handleUploadSamplePdf(r.id, e)}
                        />
                      </label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        </div>
      )}

      {tab === 'explore' && exploreData && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Surface className="lg:col-span-5">
            <form onSubmit={handleAddOpp} className="space-y-3">
              <h2 className="text-sm font-bold text-[#0F172A]">
                {isAr ? 'إضافة دورة أو شهادة مهنية خارجية' : 'Publish External Training / Certificate'}
              </h2>
              <select
                value={oppFieldId}
                onChange={(e) => setOppFieldId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white"
              >
                {exploreData.fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {isAr ? f.title_ar : f.title_en}
                  </option>
                ))}
              </select>
              <select
                value={oppType}
                onChange={(e) => setOppType(e.target.value as typeof oppType)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white"
              >
                <option value="training_course">{isAr ? 'دورة تدريبية' : 'Training Course'}</option>
                <option value="professional_certificate">{isAr ? 'شهادة مهنية' : 'Professional Certificate'}</option>
              </select>
              <input
                type="text"
                required
                placeholder={isAr ? 'العنوان بالعربية' : 'Title (AR)'}
                value={oppTitleAr}
                onChange={(e) => setOppTitleAr(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
              />
              <input
                type="text"
                required
                placeholder={isAr ? 'العنوان بالإنجليزية' : 'Title (EN)'}
                value={oppTitleEn}
                onChange={(e) => setOppTitleEn(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
              />
              <input
                type="text"
                required
                placeholder={isAr ? 'اسم الجهة المقدمة' : 'Provider Name'}
                value={oppProvider}
                onChange={(e) => setOppProvider(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
              />
              <input
                type="url"
                required
                placeholder="https://example.org/course"
                value={oppUrl}
                onChange={(e) => setOppUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-semibold">
                {isAr ? 'نشر الفرصة' : 'Publish Opportunity'}
              </button>
            </form>
          </Surface>

          <Surface className="lg:col-span-7">
            <h2 className="text-sm font-bold text-[#0F172A] mb-3">
              {isAr ? 'أحدث الفرص والإرشادات' : 'Published Opportunities & Guides'}
            </h2>
            <ul className="divide-y divide-[#F1F5F9] text-xs max-h-96 overflow-y-auto">
              {exploreData.opportunities.slice(0, 20).map((o) => (
                <li key={o.id} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-medium truncate text-[#0F172A]">
                    [{translateEnum('opportunityType', o.type, locale)}] {isAr ? o.title_ar : o.title_en}
                  </span>
                  <span className="text-[#475569] shrink-0">{o.provider_name}</span>
                </li>
              ))}
            </ul>
          </Surface>
        </div>
      )}

      {tab === 'requests' && (
        <Surface>
          <h2 className="text-base font-bold text-[#0F172A] mb-3">
            {isAr ? 'طلبات الدعم والمحتوى المفقود' : 'User Support & Content Requests'}
          </h2>
          {requests.length === 0 ? (
            <EmptyState
              companionMood="resting"
              title={isAr ? 'لا توجد طلبات واردة حاليًا' : 'No user requests right now'}
            />
          ) : (
            <ul className="divide-y divide-[#F1F5F9]">
              {requests.map((r) => (
                <li key={r.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-[#0F172A]">{r.subject}</div>
                    <div className="text-xs text-[#475569] mt-0.5">
                      {r.full_name} ({r.email}) · {translateEnum('requestType', r.request_type, locale)} ·{' '}
                      <span className="font-semibold text-[#0F172A]">{translateEnum('status', r.status, locale)}</span>
                    </div>
                    <p className="text-xs text-[#0F172A] mt-1">{r.description}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleUpdateRequest(r.id, 'resolved')}
                      className="px-3 py-1.5 rounded-xl bg-[#0F766E] text-white text-xs font-semibold"
                    >
                      {isAr ? 'اعتماد / معالجة' : 'Resolve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUpdateRequest(r.id, 'rejected')}
                      className="px-3 py-1.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold hover:bg-[#F8FAFC]"
                    >
                      {isAr ? 'رفض' : 'Reject'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Surface>
      )}

      {tab === 'flags' && (
        <Surface className="space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">
            {isAr ? 'مفاتيح الميزات والذكاء الاصطناعي' : 'Feature Flags & AI Provider Lock'}
          </h2>
          <SubtleBanner tone="info">
            {isAr
              ? 'ميزات الذكاء التوليدي مقفلة افتراضيًا في الإصدار الأول ولا يمكن تفعيلها دون تهيئة مزود AI معتمد (HTTP 409).'
              : 'Generative AI flags remain disabled by default in v1 and server-enforced locked without a configured AI provider (HTTP 409).'}
          </SubtleBanner>
          <ul className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-xl">
            {flags.map((f) => (
              <li key={f.feature_key} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold font-code text-[#0F172A]">{f.feature_key}</div>
                  <div className="text-xs text-[#475569] mt-0.5">{f.description}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleFlag(f.feature_key, f.enabled)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[36px] ${
                    f.enabled ? 'bg-[#0F766E] text-white' : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
                  }`}
                >
                  {f.enabled ? (isAr ? 'مفعّل' : 'Enabled') : isAr ? 'معطّل' : 'Disabled'}
                </button>
              </li>
            ))}
          </ul>
        </Surface>
      )}

      {tab === 'audit' && (
        <Surface className="overflow-x-auto">
          <h2 className="text-base font-bold text-[#0F172A] mb-3">
            {isAr ? 'سجل التدقيق الأمني (منقّح)' : 'Sanitized Security Audit Logs'}
          </h2>
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#475569]">
                <th className="py-2.5 text-start font-semibold">ID</th>
                <th className="py-2.5 text-start font-semibold">{isAr ? 'الفاعل' : 'Actor'}</th>
                <th className="py-2.5 text-start font-semibold">{isAr ? 'العملية' : 'Action'}</th>
                <th className="py-2.5 text-start font-semibold">{isAr ? 'الهدف' : 'Target'}</th>
                <th className="py-2.5 text-start font-semibold">{isAr ? 'الوقت' : 'Timestamp'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] font-tabular">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5">{l.id}</td>
                  <td className="py-2.5">{l.actor_email ?? 'system'}</td>
                  <td className="py-2.5 font-semibold text-[#0F172A] font-code">{l.action}</td>
                  <td className="py-2.5 text-[#475569]">
                    {l.target_type}#{l.target_id ?? '-'}
                  </td>
                  <td className="py-2.5">{l.created_at.slice(0, 19).replace('T', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      )}
    </div>
  );
};
