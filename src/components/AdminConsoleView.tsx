import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  Compass,
  Flag,
  GraduationCap,
  MessageSquare,
  Plus,
  ScrollText,
  Search,
  ShieldCheck,
  Upload,
  Users,
  X,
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

export type AdminTab = 'reports' | 'users' | 'books' | 'catalog' | 'explore' | 'requests' | 'flags' | 'audit';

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
  topics: Array<{
    id: number;
    course_id: number;
    title_ar: string;
    title_en: string;
    course_code?: string | null;
    course_title_ar?: string;
    course_title_en?: string;
  }>;
  resources: Array<{
    id: number;
    title_ar: string;
    title_en: string;
    resource_type: string;
    language: string;
    author?: string;
    license?: string;
    status: string;
    file_path: string | null;
    external_url?: string | null;
    topic_id?: number | null;
  }>;
}

export const AdminConsoleView: React.FC<{
  locale: Locale;
  activeTab?: AdminTab;
  onTabChange?: (tab: AdminTab) => void;
}> = ({ locale, activeTab, onTabChange }) => {
  const isAr = locale === 'ar';
  const [internalTab, setInternalTab] = useState<AdminTab>(activeTab ?? 'reports');
  const tab = activeTab ?? internalTab;
  const setTab = (next: AdminTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };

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

  // Simple Book attachment form
  const [courseInput, setCourseInput] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [resFile, setResFile] = useState<File | null>(null);
  const [resSaving, setResSaving] = useState(false);
  const [bookFilter, setBookFilter] = useState<'all' | 'book'>('all');
  const [bookSearch, setBookSearch] = useState('');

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

  const readFileAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('file_read_error'));
      reader.readAsDataURL(file);
    });

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const finalTitle = bookTitle.trim() || (resFile ? resFile.name.replace(/\.[^.]+$/, '') : '');
    if (!finalTitle) {
      setError(isAr ? 'أدخل اسم الكتاب أو أرفق ملفًا أولًا.' : 'Please enter a book title or attach a file first.');
      return;
    }
    setResSaving(true);
    try {
      const cleanCourse = courseInput.trim();
      const matchedCourse = cleanCourse
        ? catalog?.courses.find((c) => {
            const label = `${c.code ? `${c.code} · ` : ''}${isAr ? c.title_ar : c.title_en}`;
            return (
              label.toLowerCase() === cleanCourse.toLowerCase() ||
              c.title_ar.toLowerCase() === cleanCourse.toLowerCase() ||
              c.title_en.toLowerCase() === cleanCourse.toLowerCase() ||
              (c.code && c.code.toLowerCase() === cleanCourse.toLowerCase())
            );
          })
        : undefined;

      const created = await apiFetch<{ id: number }>('/api/admin/resources', {
        method: 'POST',
        body: {
          titleAr: finalTitle,
          titleEn: finalTitle,
          resourceType: 'book',
          language: 'ar',
          courseId: matchedCourse ? matchedCourse.id : undefined,
          courseName: !matchedCourse && cleanCourse ? cleanCourse : undefined,
          contentText: finalTitle,
          status: 'published',
        },
      });

      if (resFile) {
        const base64Data = await readFileAsDataUrl(resFile);
        await apiFetch(`/api/admin/resources/${created.id}/upload`, {
          method: 'POST',
          body: { fileName: resFile.name, base64Data },
        });
      }

      setBookTitle('');
      setCourseInput('');
      setResFile(null);
      await loadAll();
      setNotice(isAr ? 'تم إرفاق الكتاب ونشره في المكتبة التعليمية.' : 'Book attached and published to the library.');
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setResSaving(false);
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
          { id: 'books', label: isAr ? 'الكتب والمكتبة' : 'Books & Library', icon: <BookMarked className="w-3.5 h-3.5" /> },
          { id: 'catalog', label: isAr ? 'الجامعات والمقررات' : 'Universities & Courses', icon: <GraduationCap className="w-3.5 h-3.5" /> },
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
                <div key={key} className="pt-2.5 border-t border-[#F1F5F9]">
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

      {tab === 'books' && catalog && (() => {
        const filteredResources = catalog.resources.filter((r) => {
          if (bookFilter === 'book' && r.resource_type !== 'book') return false;
          if (bookSearch.trim()) {
            const q = bookSearch.trim().toLowerCase();
            return (
              r.title_ar.toLowerCase().includes(q) ||
              r.title_en.toLowerCase().includes(q)
            );
          }
          return true;
        });

        return (
          <div className="space-y-6">
            <Surface>
              <form onSubmit={handleAddResource} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                  <div>
                    <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                      <BookMarked className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
                      <span>{isAr ? 'إرفاق كتاب للمكتبة' : 'Attach Book to Library'}</span>
                    </h2>
                    <p className="text-xs text-[#475569] mt-0.5">
                      {isAr
                        ? 'اختر المقرر وأرفق ملف الكتاب ليظهر مباشرة في مكتبة الطالب.'
                        : 'Select the course and attach the book file to publish directly to Student Library.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
                  <div className="md:col-span-4">
                    <label htmlFor="book-course-input" className="block text-[11px] font-semibold text-[#475569] mb-1">
                      {isAr ? 'المقرر الدراسي (اختياري)' : 'Course (Optional)'}
                    </label>
                    <input
                      id="book-course-input"
                      type="text"
                      list="admin-courses-datalist"
                      value={courseInput}
                      onChange={(e) => setCourseInput(e.target.value)}
                      placeholder={isAr ? 'اكتب اسم المقرر أو اختر من القائمة...' : 'Type any course or pick from list...'}
                      className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[44px] sm:min-h-[40px]"
                    />
                    <datalist id="admin-courses-datalist">
                      {catalog.courses.map((c) => (
                        <option
                          key={c.id}
                          value={`${c.code ? `${c.code} · ` : ''}${isAr ? c.title_ar : c.title_en}`}
                        />
                      ))}
                    </datalist>
                  </div>

                  <div className="md:col-span-4">
                    <label htmlFor="book-title-input" className="block text-[11px] font-semibold text-[#475569] mb-1">
                      {isAr ? 'اسم الكتاب' : 'Book Title'}
                    </label>
                    <input
                      id="book-title-input"
                      type="text"
                      placeholder={isAr ? 'مثال: مبادئ نظم المعلومات الإدارية' : 'e.g. Principles of Information Systems'}
                      value={bookTitle}
                      onChange={(e) => setBookTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[44px] sm:min-h-[40px]"
                    />
                  </div>

                  <div className="md:col-span-4">
                    <span className="block text-[11px] font-semibold text-[#475569] mb-1">
                      {isAr ? 'ملف الكتاب (PDF)' : 'Book File (PDF)'}
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="flex-1 flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed border-[#94A3B8] bg-[#F8FAFC] hover:bg-[#F1F5F9] cursor-pointer text-xs text-[#334155] min-h-[44px] sm:min-h-[40px] min-w-0">
                        <span className="truncate">
                          {resFile ? resFile.name : isAr ? 'اختيار ملف PDF أو صورة غلاف' : 'Attach PDF or cover image'}
                        </span>
                        <Upload className="w-4 h-4 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                        <input
                          type="file"
                          accept=".pdf,image/png,image/jpeg"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            e.target.value = '';
                            setResFile(f);
                            if (f && !bookTitle.trim()) {
                              setBookTitle(f.name.replace(/\.[^.]+$/, ''));
                            }
                          }}
                        />
                      </label>
                      {resFile && (
                        <button
                          type="button"
                          onClick={() => setResFile(null)}
                          aria-label={isAr ? 'إزالة الملف' : 'Remove file'}
                          className="p-2 rounded-xl border border-[#CBD5E1] text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={resSaving}
                    className="px-5 py-2.5 min-h-[44px] sm:min-h-[40px] rounded-xl bg-[#1E3A5F] text-white text-xs font-semibold hover:bg-[#152A45] disabled:opacity-60"
                  >
                    {resSaving
                      ? isAr
                        ? 'جاري الرفع والنشر...'
                        : 'Uploading...'
                      : isAr
                      ? 'إرفاق ونشر الكتاب'
                      : 'Attach & Publish Book'}
                  </button>
                </div>
              </form>
            </Surface>

            <Surface className="overflow-x-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-[#0F172A]">
                  {isAr ? 'الكتب والمصادر المنشورة في المكتبة' : 'Library Books & Published Resources'}
                </h3>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:flex-initial">
                    <Search className="w-3.5 h-3.5 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
                    <label htmlFor="admin-books-search" className="sr-only">
                      {isAr ? 'ابحث باسم الكتاب' : 'Search by book title'}
                    </label>
                    <input
                      id="admin-books-search"
                      type="search"
                      value={bookSearch}
                      onChange={(e) => setBookSearch(e.target.value)}
                      placeholder={isAr ? 'ابحث باسم الكتاب...' : 'Search by book title...'}
                      className="w-full sm:w-56 ps-8 pe-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs min-h-[44px] sm:min-h-[36px]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setBookFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[44px] sm:min-h-[36px] ${
                      bookFilter === 'all' ? 'bg-[#1E3A5F] text-white' : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    {isAr ? 'الكل' : 'All'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookFilter('book')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[44px] sm:min-h-[36px] ${
                      bookFilter === 'book' ? 'bg-[#0F766E] text-white' : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    {isAr ? 'الكتب فقط' : 'Books Only'}
                  </button>
                </div>
              </div>

              {filteredResources.length === 0 ? (
                <EmptyState
                  companionMood="studying"
                  title={isAr ? 'لا توجد كتب أو مصادر مطابقة' : 'No matching books or resources'}
                />
              ) : (
                <table className="w-full text-xs text-start">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[#475569]">
                      <th className="py-2.5 pe-3 text-start font-semibold">ID</th>
                      <th className="py-2.5 pe-3 text-start font-semibold">{isAr ? 'الكتاب / المصدر' : 'Title'}</th>
                      <th className="py-2.5 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'النوع' : 'Type'}</th>
                      <th className="py-2.5 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'الحالة' : 'Status'}</th>
                      <th className="py-2.5 text-start font-semibold whitespace-nowrap">{isAr ? 'الملف' : 'File'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredResources.slice(0, 40).map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 pe-3 font-tabular text-[#475569]">{r.id}</td>
                        <td className="py-2.5 pe-3 font-semibold text-[#0F172A]">{isAr ? r.title_ar : r.title_en}</td>
                        <td className="py-2.5 pe-3 whitespace-nowrap">{translateEnum('resourceType', r.resource_type, locale)}</td>
                        <td className="py-2.5 pe-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void handleResourceStatus(r.id, r.status)}
                            className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] font-semibold"
                          >
                            {translateEnum('status', r.status, locale)}
                          </button>
                        </td>
                        <td className="py-2.5 whitespace-nowrap">
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CBD5E1] cursor-pointer hover:bg-[#F8FAFC]">
                            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{r.file_path ? r.file_path.slice(0, 10) : isAr ? 'رفع ملف' : 'Upload'}</span>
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
              )}
            </Surface>
          </div>
        );
      })()}

      {tab === 'catalog' && catalog && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Surface padding="md">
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

            <Surface padding="md">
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
                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold">
                    {isAr ? 'إضافة المقرر' : 'Create Course'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('books')}
                    className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    {isAr ? 'إضافة كتاب للمكتبة' : 'Go to Add Book'}
                  </button>
                </div>
              </form>
            </Surface>
          </div>

          <Surface className="overflow-x-auto">
            <h3 className="text-sm font-bold text-[#0F172A] mb-3">
              {isAr ? 'الجامعات والمقررات المسجلة' : 'Registered Universities & Courses'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div>
                <div className="font-semibold text-[#475569] mb-2">{isAr ? 'الجامعات' : 'Universities'}</div>
                <ul className="divide-y divide-[#F1F5F9]">
                  {catalog.universities.map((u) => (
                    <li key={u.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-[#0F172A]">{isAr ? u.name_ar : u.name_en}</span>
                      <span className="text-[#0F766E] font-semibold">{translateEnum('status', u.status, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-[#475569] mb-2">{isAr ? 'المقررات' : 'Courses'}</div>
                <ul className="divide-y divide-[#F1F5F9] max-h-72 overflow-y-auto">
                  {catalog.courses.map((c) => (
                    <li key={c.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-[#0F172A]">
                        {c.code ? <span className="font-code text-[#1E3A5F] me-1.5">{c.code}</span> : null}
                        {isAr ? c.title_ar : c.title_en}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCourseInput(`${c.code ? `${c.code} · ` : ''}${isAr ? c.title_ar : c.title_en}`);
                          setTab('books');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] text-[11px] font-semibold hover:bg-[#F8FAFC] shrink-0"
                      >
                        {isAr ? '+ كتاب' : '+ Book'}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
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
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[44px] sm:min-h-[36px] ${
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
