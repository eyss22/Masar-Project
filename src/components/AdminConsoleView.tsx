import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  Compass,
  CreditCard,
  Flag,
  GraduationCap,
  KeyRound,
  MessageSquare,
  Plus,
  ScrollText,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { LibraryCategory, Locale } from '../types/masar';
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
import { AdminBooksManager, type AdminBookRow } from './AdminBooksManager';
import { AdminPasswordModal, type AdminUserSummary } from './AdminPasswordModal';
import { AdminAcademicHierarchyV1 } from './AdminAcademicHierarchyV1';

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

interface AdminUserRow extends AdminUserSummary {
  created_at: string;
  trial_ends_at: string | null;
  paid_until: string | null;
}

interface AdminCatalogData {
  countries: Array<{ id: number; name_ar: string; name_en: string }>;
  universities: Array<{ id: number; country_id: number; name_ar: string; name_en: string; status: string }>;
  colleges: Array<{
    id: number;
    university_id: number;
    name_ar: string;
    name_en: string;
    status: string;
    university_name_ar?: string;
    university_name_en?: string;
    program_count?: number;
  }>;
  degrees: Array<{ id: number; code: string; name_ar: string; name_en: string }>;
  programs: Array<{ id: number; college_id: number; degree_id: number; name_ar: string; name_en: string; status: string }>;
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
  libraryCategories?: LibraryCategory[];
  books: AdminBookRow[];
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
    Array<{ id: number; actor_email: string | null; action: string; entity_type: string; entity_id: string | null; created_at: string }>
  >([]);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [userQ, setUserQ] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('');
  const [userSubFilter, setUserSubFilter] = useState('');

  const [uniQ, setUniQ] = useState('');
  const [collegeQ, setCollegeQ] = useState('');
  const [collegeFilterUniId, setCollegeFilterUniId] = useState('');
  const [courseQ, setCourseQ] = useState('');
  const [confirmDeleteUniId, setConfirmDeleteUniId] = useState<number | null>(null);
  const [confirmDeleteCollegeId, setConfirmDeleteCollegeId] = useState<number | null>(null);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<number | null>(null);
  const [catalogFeedback, setCatalogFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [addingUni, setAddingUni] = useState(false);
  const [addingCollege, setAddingCollege] = useState(false);
  const [addingCourse, setAddingCourse] = useState(false);
  const [syncingPalestine, setSyncingPalestine] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const [exploreQ, setExploreQ] = useState('');
  const [exploreTypeFilter, setExploreTypeFilter] = useState('');
  const [confirmDeleteOppId, setConfirmDeleteOppId] = useState<number | null>(null);

  const [reqQ, setReqQ] = useState('');
  const [reqStatusFilter, setReqStatusFilter] = useState('');
  const [reqTypeFilter, setReqTypeFilter] = useState('');
  const [confirmDeleteUserReqId, setConfirmDeleteUserReqId] = useState<number | null>(null);

  const [auditQ, setAuditQ] = useState('');
  const [auditEntityFilter, setAuditEntityFilter] = useState('');

  const [uniNameAr, setUniNameAr] = useState('');
  const [uniNameEn, setUniNameEn] = useState('');
  const [collegeUniId, setCollegeUniId] = useState('');
  const [collegeNameAr, setCollegeNameAr] = useState('');
  const [collegeNameEn, setCollegeNameEn] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseAr, setCourseAr] = useState('');
  const [courseEn, setCourseEn] = useState('');

  const [passwordTargetUser, setPasswordTargetUser] = useState<AdminUserRow | null>(null);
  const [subTargetUser, setSubTargetUser] = useState<AdminUserRow | null>(null);
  const [subAction, setSubAction] = useState<'extend' | 'expire'>('extend');
  const [subDays, setSubDays] = useState('30');
  const [subNote, setSubNote] = useState('');
  const [subBusy, setSubBusy] = useState(false);

  const [deleteTargetUser, setDeleteTargetUser] = useState<AdminUserRow | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [confirmDeleteReqId, setConfirmDeleteReqId] = useState<number | null>(null);

  const [oppFieldId, setOppFieldId] = useState('');
  const [oppType, setOppType] = useState<'training_course' | 'professional_certificate'>('training_course');
  const [oppTitleAr, setOppTitleAr] = useState('');
  const [oppTitleEn, setOppTitleEn] = useState('');
  const [oppProvider, setOppProvider] = useState('');
  const [oppUrl, setOppUrl] = useState('');

  const buildUsersUrl = (q = userQ, status = userStatusFilter, sub = userSubFilter) => {
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (status) p.set('status', status);
    if (sub) p.set('subscription', sub);
    const qs = p.toString();
    return `/api/admin/users${qs ? `?${qs}` : ''}`;
  };

  const buildExploreUrl = (q = exploreQ, type = exploreTypeFilter) => {
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (type) p.set('type', type);
    const qs = p.toString();
    return `/api/admin/explore-and-guidance${qs ? `?${qs}` : ''}`;
  };

  const buildRequestsUrl = (q = reqQ, status = reqStatusFilter, type = reqTypeFilter) => {
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (status) p.set('status', status);
    if (type) p.set('type', type);
    const qs = p.toString();
    return `/api/admin/requests${qs ? `?${qs}` : ''}`;
  };

  const buildAuditUrl = (q = auditQ, entityType = auditEntityFilter) => {
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (entityType) p.set('entityType', entityType);
    const qs = p.toString();
    return `/api/admin/audit-logs${qs ? `?${qs}` : ''}`;
  };

  const loadAll = async (initial = false) => {
    if (initial) setLoading(true);
    setLoadError(null);
    try {
      const [rep, usr, cat, exp, reqs, flg, aud] = await Promise.all([
        apiFetch<ReportsResponse>('/api/admin/reports'),
        apiFetch<{ users: AdminUserRow[] }>(buildUsersUrl()),
        apiFetch<AdminCatalogData>('/api/admin/catalog'),
        apiFetch<NonNullable<typeof exploreData>>(buildExploreUrl()),
        apiFetch<{ requests: typeof requests }>(buildRequestsUrl()),
        apiFetch<{ flags: typeof flags }>('/api/admin/feature-flags'),
        apiFetch<{ logs: typeof logs }>(buildAuditUrl()),
      ]);
      setReports(rep);
      setUsers(usr.users);
      setCatalog(cat);
      if (cat.universities.length > 0 && !collegeUniId) {
        setCollegeUniId(String(cat.universities[0].id));
      }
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

  const queryUsers = async (q = userQ, status = userStatusFilter, sub = userSubFilter) => {
    setError(null);
    try {
      const res = await apiFetch<{ users: AdminUserRow[] }>(buildUsersUrl(q, status, sub));
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const queryUniversities = async (q = uniQ) => {
    setError(null);
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      const res = await apiFetch<{ universities: AdminCatalogData['universities'] }>(`/api/admin/universities${qs}`);
      setCatalog((prev) => (prev ? { ...prev, universities: res.universities } : prev));
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const queryColleges = async (q = collegeQ, uniId = collegeFilterUniId) => {
    setError(null);
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set('q', q.trim());
      if (uniId) p.set('universityId', uniId);
      const qs = p.toString();
      const res = await apiFetch<{ colleges: AdminCatalogData['colleges'] }>(`/api/admin/colleges${qs ? `?${qs}` : ''}`);
      setCatalog((prev) => (prev ? { ...prev, colleges: res.colleges } : prev));
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const queryCourses = async (q = courseQ) => {
    setError(null);
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      const res = await apiFetch<{ courses: AdminCatalogData['courses'] }>(`/api/admin/courses${qs}`);
      setCatalog((prev) => (prev ? { ...prev, courses: res.courses } : prev));
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const queryExplore = async (q = exploreQ, type = exploreTypeFilter) => {
    setError(null);
    try {
      const res = await apiFetch<NonNullable<typeof exploreData>>(buildExploreUrl(q, type));
      setExploreData(res);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const queryRequests = async (q = reqQ, status = reqStatusFilter, type = reqTypeFilter) => {
    setError(null);
    try {
      const res = await apiFetch<{ requests: typeof requests }>(buildRequestsUrl(q, status, type));
      setRequests(res.requests);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const queryAuditLogs = async (q = auditQ, entityType = auditEntityFilter) => {
    setError(null);
    try {
      const res = await apiFetch<{ logs: typeof logs }>(buildAuditUrl(q, entityType));
      setLogs(res.logs);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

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
    if (addingUni) return;
    setError(null);
    setNotice(null);
    setCatalogFeedback(null);
    const cleanAr = uniNameAr.trim();
    const cleanEn = uniNameEn.trim();
    if (!cleanAr || !cleanEn) {
      const msg = translateError(locale, 'missing_required_fields');
      setError(msg);
      setCatalogFeedback({ tone: 'error', message: msg });
      return;
    }
    setAddingUni(true);
    try {
      await apiFetch('/api/admin/universities', {
        method: 'POST',
        body: {
          countryId: catalog?.countries[0]?.id,
          nameAr: cleanAr,
          nameEn: cleanEn,
          status: 'published',
        },
      });
      setUniNameAr('');
      setUniNameEn('');
      setUniQ('');
      await loadAll();
      const msg = isAr ? 'تمت إضافة الجامعة ونشرها في الدليل.' : 'University added and published.';
      setNotice(msg);
      setCatalogFeedback({ tone: 'success', message: msg });
    } catch (err) {
      const msg = err instanceof ApiError ? translateError(locale, err.code) : String(err);
      setError(msg);
      setCatalogFeedback({ tone: 'error', message: msg });
    } finally {
      setAddingUni(false);
    }
  };

  const handleDeleteUniversity = async (uniId: number) => {
    if (deletingKey) return;
    setError(null);
    setNotice(null);
    setCatalogFeedback(null);
    setDeletingKey(`uni-${uniId}`);
    try {
      await apiFetch(`/api/admin/universities/${uniId}`, { method: 'DELETE' });
      setConfirmDeleteUniId(null);
      await loadAll();
      if (uniQ.trim()) await queryUniversities(uniQ);
      const msg = isAr ? 'تم حذف الجامعة وتسجيل العملية في سجل التدقيق.' : 'University deleted and audit-logged.';
      setNotice(msg);
      setCatalogFeedback({ tone: 'success', message: msg });
    } catch (err) {
      setConfirmDeleteUniId(null);
      const msg = err instanceof ApiError ? translateError(locale, err.code) : String(err);
      setError(msg);
      setCatalogFeedback({ tone: 'error', message: msg });
    } finally {
      setDeletingKey(null);
    }
  };

  const handleAddCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingCollege) return;
    setError(null);
    setNotice(null);
    setCatalogFeedback(null);
    const uniIdNum = Number(collegeUniId);
    const cleanAr = collegeNameAr.trim();
    const cleanEn = collegeNameEn.trim();
    if (!uniIdNum || !cleanAr || !cleanEn) {
      const msg = translateError(locale, 'missing_required_fields');
      setError(msg);
      setCatalogFeedback({ tone: 'error', message: msg });
      return;
    }
    setAddingCollege(true);
    try {
      await apiFetch('/api/admin/colleges', {
        method: 'POST',
        body: {
          universityId: uniIdNum,
          nameAr: cleanAr,
          nameEn: cleanEn,
          status: 'published',
        },
      });
      setCollegeNameAr('');
      setCollegeNameEn('');
      setCollegeQ('');
      await loadAll();
      if (collegeFilterUniId) await queryColleges('', collegeFilterUniId);
      const msg = isAr ? 'تمت إضافة الكلية ونشرها في الدليل.' : 'College added and published.';
      setNotice(msg);
      setCatalogFeedback({ tone: 'success', message: msg });
    } catch (err) {
      const msg = err instanceof ApiError ? translateError(locale, err.code) : String(err);
      setError(msg);
      setCatalogFeedback({ tone: 'error', message: msg });
    } finally {
      setAddingCollege(false);
    }
  };

  const handleDeleteCollege = async (colId: number) => {
    if (deletingKey) return;
    setError(null);
    setNotice(null);
    setCatalogFeedback(null);
    setDeletingKey(`col-${colId}`);
    try {
      await apiFetch(`/api/admin/colleges/${colId}`, { method: 'DELETE' });
      setConfirmDeleteCollegeId(null);
      await loadAll();
      if (collegeQ.trim() || collegeFilterUniId) await queryColleges(collegeQ, collegeFilterUniId);
      const msg = isAr ? 'تم حذف الكلية وتسجيل العملية في سجل التدقيق.' : 'College deleted and audit-logged.';
      setNotice(msg);
      setCatalogFeedback({ tone: 'success', message: msg });
    } catch (err) {
      setConfirmDeleteCollegeId(null);
      const msg = err instanceof ApiError ? translateError(locale, err.code) : String(err);
      setError(msg);
      setCatalogFeedback({ tone: 'error', message: msg });
    } finally {
      setDeletingKey(null);
    }
  };

  const handleSyncPalestineCatalog = async () => {
    if (syncingPalestine) return;
    setError(null);
    setNotice(null);
    setCatalogFeedback(null);
    setSyncingPalestine(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        universitiesInserted: number;
        collegesInserted: number;
        programsInserted: number;
      }>('/api/admin/catalog/seed-palestine', { method: 'POST' });
      await loadAll();
      const msg = isAr
        ? `تمت مزامنة دليل الجامعات والكليات الفلسطينية (+${res.universitiesInserted} جامعات، +${res.collegesInserted} كليات، +${res.programsInserted} تخصصات).`
        : `Palestine university & college catalog synced (+${res.universitiesInserted} universities, +${res.collegesInserted} colleges, +${res.programsInserted} programs).`;
      setNotice(msg);
      setCatalogFeedback({ tone: 'success', message: msg });
    } catch (err) {
      const msg = err instanceof ApiError ? translateError(locale, err.code) : String(err);
      setError(msg);
      setCatalogFeedback({ tone: 'error', message: msg });
    } finally {
      setSyncingPalestine(false);
    }
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingCourse) return;
    setError(null);
    setNotice(null);
    setCatalogFeedback(null);
    const cleanAr = courseAr.trim();
    const cleanEn = courseEn.trim();
    if (!cleanAr || !cleanEn) {
      const msg = translateError(locale, 'missing_required_fields');
      setError(msg);
      setCatalogFeedback({ tone: 'error', message: msg });
      return;
    }
    setAddingCourse(true);
    try {
      await apiFetch('/api/admin/courses', {
        method: 'POST',
        body: { code: courseCode.trim(), titleAr: cleanAr, titleEn: cleanEn, status: 'published' },
      });
      setCourseCode('');
      setCourseAr('');
      setCourseEn('');
      setCourseQ('');
      await loadAll();
      const msg = isAr ? 'تمت إضافة المقرر للمكتبة.' : 'Course added to catalog.';
      setNotice(msg);
      setCatalogFeedback({ tone: 'success', message: msg });
    } catch (err) {
      const msg = err instanceof ApiError ? translateError(locale, err.code) : String(err);
      setError(msg);
      setCatalogFeedback({ tone: 'error', message: msg });
    } finally {
      setAddingCourse(false);
    }
  };

  const handleDeleteCourse = async (courseId: number) => {
    if (deletingKey) return;
    setError(null);
    setNotice(null);
    setCatalogFeedback(null);
    setDeletingKey(`course-${courseId}`);
    try {
      await apiFetch(`/api/admin/courses/${courseId}`, { method: 'DELETE' });
      setConfirmDeleteCourseId(null);
      await loadAll();
      if (courseQ.trim()) await queryCourses(courseQ);
      const msg = isAr ? 'تم حذف المقرر من الدليل.' : 'Course deleted from catalog.';
      setNotice(msg);
      setCatalogFeedback({ tone: 'success', message: msg });
    } catch (err) {
      setConfirmDeleteCourseId(null);
      const msg = err instanceof ApiError ? translateError(locale, err.code) : String(err);
      setError(msg);
      setCatalogFeedback({ tone: 'error', message: msg });
    } finally {
      setDeletingKey(null);
    }
  };

  const handleDeleteOpportunity = async (oppId: number) => {
    if (deletingKey) return;
    setError(null);
    setNotice(null);
    setDeletingKey(`opp-${oppId}`);
    try {
      await apiFetch(`/api/admin/opportunities/${oppId}`, { method: 'DELETE' });
      setConfirmDeleteOppId(null);
      await loadAll();
      setNotice(isAr ? 'تم حذف الفرصة المهنية.' : 'Opportunity deleted.');
    } catch (err) {
      setConfirmDeleteOppId(null);
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setDeletingKey(null);
    }
  };

  const handleDeleteUserRequest = async (reqId: number) => {
    if (deletingKey) return;
    setError(null);
    setNotice(null);
    setDeletingKey(`req-${reqId}`);
    try {
      await apiFetch(`/api/admin/requests/${reqId}`, { method: 'DELETE' });
      setConfirmDeleteUserReqId(null);
      await loadAll();
      setNotice(isAr ? 'تم حذف الطلب من السجل.' : 'Request deleted.');
    } catch (err) {
      setConfirmDeleteUserReqId(null);
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setDeletingKey(null);
    }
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

  const handleUpdateRequest = async (id: number, status: 'resolved' | 'rejected', executeAccountDeletion = false) => {
    setError(null);
    setNotice(null);
    setConfirmDeleteReqId(null);
    try {
      const res = await apiFetch<{ ok: boolean; accountDeleted?: boolean }>(`/api/admin/requests/${id}`, {
        method: 'PATCH',
        body: {
          status,
          resolutionNote: executeAccountDeletion
            ? 'Account deletion verified and executed by MASAR Admin.'
            : status === 'resolved'
            ? 'Reviewed and handled by MASAR Admin.'
            : 'Declined after review.',
          executeAccountDeletion,
        },
      });
      await loadAll();
      setNotice(
        res.accountDeleted
          ? isAr
            ? 'تم تنفيذ حذف الحساب وتسجيل العملية بشكل منقح.'
            : 'Account deletion executed and audit-logged without PII.'
          : isAr
          ? 'تم تحديث حالة الطلب بنجاح.'
          : 'Request status updated.'
      );
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subTargetUser) return;
    setError(null);
    setNotice(null);
    setSubBusy(true);
    try {
      await apiFetch(`/api/admin/users/${subTargetUser.id}/subscription`, {
        method: 'POST',
        body: {
          action: subAction,
          days: subAction === 'extend' ? Number(subDays) : undefined,
          note: subNote || undefined,
        },
      });
      setSubTargetUser(null);
      setSubNote('');
      await loadAll();
      setNotice(
        subAction === 'extend'
          ? isAr
            ? `تم تمديد اشتراك ${subTargetUser.full_name} لمدة ${subDays} يومًا.`
            : `Extended subscription for ${subTargetUser.full_name} by ${subDays} days.`
          : isAr
          ? `تم إنهاء صلاحية اشتراك ${subTargetUser.full_name}.`
          : `Expired subscription for ${subTargetUser.full_name}.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setSubBusy(false);
    }
  };

  const handleConfirmDeleteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTargetUser) return;
    setError(null);
    setNotice(null);
    setDeleteBusy(true);
    try {
      await apiFetch(`/api/admin/users/${deleteTargetUser.id}`, { method: 'DELETE' });
      const deletedName = deleteTargetUser.full_name;
      setDeleteTargetUser(null);
      setDeleteConfirmText('');
      await loadAll();
      setNotice(
        isAr
          ? `تم حذف حساب ${deletedName} وجميع بياناته نهائيًا.`
          : `Account ${deletedName} and associated records were permanently deleted.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setDeleteBusy(false);
    }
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
    <div className="d-flex flex-column gap-4">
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
          { id: 'reports', label: isAr ? 'التقارير' : 'Reports', icon: <BarChart3 size={14} /> },
          { id: 'users', label: isAr ? 'الحسابات' : 'Users', icon: <Users size={14} /> },
          { id: 'books', label: isAr ? 'الكتب والمكتبة' : 'Books & Library', icon: <BookMarked size={14} /> },
          { id: 'catalog', label: isAr ? 'الجامعات والمقررات' : 'Universities & Courses', icon: <GraduationCap size={14} /> },
          { id: 'explore', label: isAr ? 'اكتشف والإرشادات' : 'Explore & Guides', icon: <Compass size={14} /> },
          { id: 'requests', label: isAr ? 'طلبات المستخدمين' : 'Requests', icon: <MessageSquare size={14} /> },
          { id: 'flags', label: isAr ? 'مفاتيح AI' : 'Feature Flags', icon: <Flag size={14} /> },
          { id: 'audit', label: isAr ? 'سجل التدقيق' : 'Audit Logs', icon: <ScrollText size={14} /> },
        ]}
      />

      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}
      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      {tab === 'reports' && reports && (
        <div className="d-flex flex-column gap-4">
          <div className="row g-3">
            <div className="col-6 col-lg-3">
              <Surface className="h-100">
                <div className="small fw-medium text-secondary">{isAr ? 'إجمالي الطلبة' : 'Total Students'}</div>
                <div className="fs-4 fw-bold font-tabular mt-1" style={{ color: '#0F172A' }}>
                  {reports.students.total}
                </div>
              </Surface>
            </div>
            <div className="col-6 col-lg-3">
              <Surface className="h-100">
                <div className="small fw-medium text-secondary">
                  {isAr ? 'التجارب النشطة / المدفوعة' : 'Active Trials / Sim Paid'}
                </div>
                <div className="fs-4 fw-bold font-tabular mt-1" style={{ color: '#0F766E' }}>
                  {reports.students.activeTrial} / {reports.students.activeSimulatedPaid}
                </div>
              </Surface>
            </div>
            <div className="col-6 col-lg-3">
              <Surface className="h-100">
                <div className="small fw-medium text-secondary">{isAr ? 'النشطون شهريًا (MAU 30d)' : 'MAU (Last 30d)'}</div>
                <div className="fs-4 fw-bold font-tabular mt-1" style={{ color: '#1D4ED8' }}>
                  {reports.students.mauLast30Days}
                </div>
              </Surface>
            </div>
            <div className="col-6 col-lg-3">
              <Surface className="h-100">
                <div className="small fw-medium text-secondary">
                  {isAr ? 'طلبات مفتوحة / موقوفون' : 'Open Requests / Suspended'}
                </div>
                <div className="fs-4 fw-bold font-tabular mt-1" style={{ color: '#B91C1C' }}>
                  {reports.catalog.openRequests ?? 0} / {reports.students.suspended}
                </div>
              </Surface>
            </div>
          </div>

          <Surface>
            <h2 className="small fw-bold mb-3 d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
              <ShieldCheck size={16} style={{ color: '#1D4ED8' }} aria-hidden="true" />
              <span>{isAr ? 'إحصائيات المحتوى المرجعي الفعلية (SQL)' : 'Real Catalog & Content Totals (SQL)'}</span>
            </h2>
            <div className="row g-3 small">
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
                <div key={key} className="col-6 col-sm-4 col-lg-2">
                  <div className="pt-2 border-top">
                    <div className="text-secondary text-truncate">{label}</div>
                    <div className="fs-5 fw-bold font-tabular mt-1" style={{ color: '#0F172A' }}>
                      {reports.catalog[key] ?? 0}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Surface>
        </div>
      )}

      {tab === 'users' && (
        <Surface className="d-flex flex-column gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void queryUsers();
            }}
            className="row g-2 pb-3 border-bottom"
          >
            <div className="col-12 col-lg-5 position-relative">
              <label htmlFor="admin-users-search" className="visually-hidden">
                {isAr ? 'استعلام عن حساب بالاسم أو البريد أو الرقم' : 'Query users by name, email, or ID'}
              </label>
              <Search
                size={16}
                className="position-absolute top-50 translate-middle-y text-secondary"
                style={{ insetInlineStart: '1.15rem', pointerEvents: 'none' }}
                aria-hidden="true"
              />
              <input
                id="admin-users-search"
                type="search"
                value={userQ}
                onChange={(e) => setUserQ(e.target.value)}
                placeholder={isAr ? 'ابحث بالاسم أو البريد الإلكتروني أو المعرّف...' : 'Search by name, email, or ID...'}
                className="masar-input"
                style={{ paddingInlineStart: '2.25rem', fontSize: '0.8125rem' }}
              />
            </div>
            <div className="col-12 col-sm-6 col-lg-2">
              <label htmlFor="admin-users-status" className="visually-hidden">
                {isAr ? 'تصفية حسب الحالة' : 'Filter by status'}
              </label>
              <select
                id="admin-users-status"
                value={userStatusFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setUserStatusFilter(next);
                  void queryUsers(userQ, next, userSubFilter);
                }}
                className="masar-select"
                style={{ fontSize: '0.8125rem' }}
              >
                <option value="">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
                <option value="active">{isAr ? 'نشط' : 'Active'}</option>
                <option value="suspended">{isAr ? 'موقوف' : 'Suspended'}</option>
              </select>
            </div>
            <div className="col-12 col-sm-6 col-lg-2">
              <label htmlFor="admin-users-sub" className="visually-hidden">
                {isAr ? 'تصفية حسب الاشتراك' : 'Filter by subscription'}
              </label>
              <select
                id="admin-users-sub"
                value={userSubFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setUserSubFilter(next);
                  void queryUsers(userQ, userStatusFilter, next);
                }}
                className="masar-select"
                style={{ fontSize: '0.8125rem' }}
              >
                <option value="">{isAr ? 'كل الاشتراكات' : 'All Subscriptions'}</option>
                <option value="paid">{isAr ? 'مدفوع / ممتد' : 'Paid / Active'}</option>
                <option value="trial">{isAr ? 'فترة تجريبية' : 'Trial'}</option>
                <option value="expired">{isAr ? 'منتهي' : 'Expired'}</option>
              </select>
            </div>
            <div className="col-12 col-lg-3 d-flex align-items-center gap-2">
              <button type="submit" className="btn-masar-primary flex-grow-1">
                {isAr ? 'استعلام' : 'Query'}
              </button>
              {(userQ || userStatusFilter || userSubFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setUserQ('');
                    setUserStatusFilter('');
                    setUserSubFilter('');
                    void queryUsers('', '', '');
                  }}
                  className="btn-masar-outline"
                >
                  {isAr ? 'إعادة ضبط' : 'Reset'}
                </button>
              )}
              <span className="small font-tabular text-secondary flex-shrink-0">({users.length})</span>
            </div>
          </form>

          {users.length === 0 ? (
            <EmptyState
              companionMood="studying"
              title={isAr ? 'لا توجد حسابات مطابقة للاستعلام الحالي' : 'No accounts match your query'}
            />
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0" style={{ fontSize: '0.8125rem' }}>
                <thead>
                  <tr className="text-secondary">
                    <th className="py-2">ID</th>
                    <th className="py-2">{isAr ? 'الاسم' : 'Name'}</th>
                    <th className="py-2">{isAr ? 'البريد' : 'Email'}</th>
                    <th className="py-2">{isAr ? 'الدور' : 'Role'}</th>
                    <th className="py-2">{isAr ? 'الاشتراك' : 'Subscription'}</th>
                    <th className="py-2">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="py-2">{isAr ? 'إجراءات' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const nowMs = Date.now();
                    const paidMs = u.paid_until ? Date.parse(u.paid_until) : 0;
                    const trialMs = u.trial_ends_at ? Date.parse(u.trial_ends_at) : 0;
                    const subLabel =
                      u.role === 'super_admin'
                        ? '—'
                        : paidMs > nowMs
                        ? `${isAr ? 'نشط حتى' : 'Active until'} ${u.paid_until!.slice(0, 10)}`
                        : trialMs > nowMs
                        ? `${isAr ? 'تجربة حتى' : 'Trial until'} ${u.trial_ends_at!.slice(0, 10)}`
                        : isAr
                        ? 'منتهي'
                        : 'Expired';
                    return (
                      <tr key={u.id}>
                        <td className="py-3 font-tabular">{u.id}</td>
                        <td className="py-3 fw-semibold" style={{ color: '#0F172A' }}>
                          <div>{u.full_name}</div>
                          {u.must_change_password === 1 && (
                            <div className="fw-medium mt-1" style={{ fontSize: '0.75rem', color: '#B45309' }}>
                              {isAr ? 'تغيير كلمة المرور مطلوب عند الدخول' : 'Password change pending'}
                            </div>
                          )}
                        </td>
                        <td className="py-3 font-tabular text-secondary">{u.email}</td>
                        <td className="py-3 text-nowrap">
                          {u.role === 'super_admin'
                            ? isAr
                              ? 'مشرف عام'
                              : 'Super Admin'
                            : isAr
                            ? 'طالب'
                            : 'Student'}
                        </td>
                        <td className="py-3 font-tabular text-nowrap text-secondary">{subLabel}</td>
                        <td
                          className="py-3 fw-semibold text-nowrap"
                          style={{ color: u.status === 'active' ? '#0F766E' : '#B91C1C' }}
                        >
                          {translateEnum('status', u.status, locale)}
                        </td>
                        <td className="py-3 text-nowrap">
                          {u.role !== 'super_admin' && (
                            <div className="d-inline-flex flex-wrap align-items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setSubTargetUser(u);
                                  setSubAction('extend');
                                  setSubDays('30');
                                  setSubNote('');
                                }}
                                className="btn-masar-outline"
                                style={{ minHeight: '34px', padding: '0.25rem 0.6rem', color: '#0F766E' }}
                              >
                                <CreditCard size={14} aria-hidden="true" />
                                <span>{isAr ? 'الاشتراك' : 'Sub'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPasswordTargetUser(u)}
                                className="btn-masar-outline"
                                style={{ minHeight: '34px', padding: '0.25rem 0.6rem', color: '#1D4ED8' }}
                              >
                                <KeyRound size={14} aria-hidden="true" />
                                <span>{isAr ? 'كلمة المرور' : 'Password'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void toggleUserStatus(u)}
                                className="btn-masar-outline"
                                style={{ minHeight: '34px', padding: '0.25rem 0.6rem' }}
                              >
                                {u.status === 'active' ? (isAr ? 'إيقاف' : 'Suspend') : isAr ? 'تفعيل' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteTargetUser(u);
                                  setDeleteConfirmText('');
                                }}
                                aria-label={`${isAr ? 'حذف حساب' : 'Delete user'} ${u.email}`}
                                className="btn-masar-danger-outline"
                                style={{ minWidth: '34px', minHeight: '34px', padding: '0.25rem' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Surface>
      )}

      {passwordTargetUser && (
        <AdminPasswordModal
          locale={locale}
          user={passwordTargetUser}
          onClose={() => setPasswordTargetUser(null)}
          onSuccess={(msg) => {
            setNotice(msg);
            void loadAll();
          }}
        />
      )}

      {subTargetUser && (
        <div
          className="masar-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-sub-modal-title"
        >
          <div className="masar-modal-card p-4 d-flex flex-column gap-3" style={{ maxWidth: '28rem' }}>
            <div className="d-flex align-items-start justify-content-between gap-3 pb-3 border-bottom">
              <div className="min-w-0">
                <h2 id="admin-sub-modal-title" className="fs-6 fw-bold mb-1 d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
                  <CreditCard size={16} className="flex-shrink-0" style={{ color: '#0F766E' }} aria-hidden="true" />
                  <span>{isAr ? 'إدارة اشتراك الطالب' : 'Manage Student Subscription'}</span>
                </h2>
                <p className="small text-secondary text-truncate mb-0">
                  {subTargetUser.full_name} · <span className="font-tabular">{subTargetUser.email}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTargetUser(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="btn-masar-outline"
                style={{ minWidth: '38px', minHeight: '38px', padding: '0.25rem' }}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveSubscription} className="d-flex flex-column gap-3">
              <div>
                <label htmlFor="admin-sub-action" className="form-label small fw-semibold mb-1">
                  {isAr ? 'الإجراء' : 'Action'}
                </label>
                <select
                  id="admin-sub-action"
                  value={subAction}
                  onChange={(e) => setSubAction(e.target.value as 'extend' | 'expire')}
                  className="masar-select"
                  style={{ minHeight: '40px', fontSize: '0.8125rem' }}
                >
                  <option value="extend">{isAr ? 'تفعيل / تمديد الاشتراك يدويًا' : 'Extend / Activate Subscription'}</option>
                  <option value="expire">{isAr ? 'إنهاء صلاحية الاشتراك فورًا' : 'Expire Subscription Immediately'}</option>
                </select>
              </div>
              {subAction === 'extend' && (
                <div>
                  <label htmlFor="admin-sub-days" className="form-label small fw-semibold mb-1">
                    {isAr ? 'عدد الأيام (1 إلى 3650)' : 'Duration in Days (1–3650)'}
                  </label>
                  <div className="d-flex gap-2 mb-2">
                    {['30', '90', '365'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSubDays(preset)}
                        className={subDays === preset ? 'btn-masar-teal' : 'btn-masar-outline'}
                        style={{ minHeight: '34px', fontSize: '0.75rem' }}
                      >
                        +{preset}d
                      </button>
                    ))}
                  </div>
                  <input
                    id="admin-sub-days"
                    type="number"
                    min={1}
                    max={3650}
                    required
                    value={subDays}
                    onChange={(e) => setSubDays(e.target.value)}
                    className="masar-input font-tabular"
                    style={{ minHeight: '40px', fontSize: '0.8125rem' }}
                  />
                </div>
              )}
              <div>
                <label htmlFor="admin-sub-note" className="form-label small fw-semibold mb-1">
                  {isAr ? 'ملاحظة تدقيقية (اختياري)' : 'Audit Note (Optional)'}
                </label>
                <input
                  id="admin-sub-note"
                  type="text"
                  maxLength={200}
                  value={subNote}
                  onChange={(e) => setSubNote(e.target.value)}
                  placeholder={isAr ? 'مثال: تفعيل تحويل بنكي / منحة جامعية' : 'e.g. Manual invoice #1024'}
                  className="masar-input"
                  style={{ minHeight: '40px', fontSize: '0.8125rem' }}
                />
              </div>
              <div className="d-flex justify-content-end gap-2 pt-3 border-top">
                <button
                  type="button"
                  onClick={() => setSubTargetUser(null)}
                  className="btn-masar-outline"
                  style={{ minHeight: '40px' }}
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={subBusy}
                  className={
                    subAction === 'expire'
                      ? 'btn btn-danger fw-semibold'
                      : 'btn-masar-teal'
                  }
                  style={{ minHeight: '40px', fontSize: '0.75rem' }}
                >
                  {subBusy ? (isAr ? 'جاري التنفيذ...' : 'Applying...') : isAr ? 'حفظ وتطبيق' : 'Apply'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTargetUser && (
        <div
          className="masar-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-del-modal-title"
        >
          <div
            className="masar-modal-card p-4 d-flex flex-column gap-3"
            style={{ maxWidth: '28rem', borderColor: '#FECACA' }}
          >
            <div className="d-flex align-items-start justify-content-between gap-3 pb-3 border-bottom">
              <h2 id="admin-del-modal-title" className="fs-6 fw-bold mb-0 d-flex align-items-center gap-2" style={{ color: '#991B1B' }}>
                <Trash2 size={16} className="flex-shrink-0" aria-hidden="true" />
                <span>{isAr ? 'حذف حساب المستخدم نهائيًا' : 'Permanently Delete User Account'}</span>
              </h2>
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="btn-masar-outline"
                style={{ minWidth: '38px', minHeight: '38px', padding: '0.25rem' }}
              >
                <X size={16} />
              </button>
            </div>
            <p className="small text-secondary mb-0">
              {isAr
                ? `سيتم مسح حساب ${deleteTargetUser.full_name} (${deleteTargetUser.email}) وجميع خططه وبياناته نهائيًا مع الاحتفاظ بسجل تدقيق منقح بدون بيانات شخصية. اكتب DELETE للتأكيد.`
                : `This permanently erases ${deleteTargetUser.full_name} (${deleteTargetUser.email}) and all personal data while preserving an anonymized audit event. Type DELETE to confirm.`}
            </p>
            <form onSubmit={handleConfirmDeleteUser} className="d-flex flex-column gap-3">
              <input
                type="text"
                dir="ltr"
                required
                aria-label={isAr ? 'اكتب DELETE للتأكيد' : 'Type DELETE to confirm'}
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="masar-input font-code"
                style={{ minHeight: '40px', fontSize: '0.8125rem' }}
              />
              <div className="d-flex justify-content-end gap-2 pt-3 border-top">
                <button
                  type="button"
                  onClick={() => setDeleteTargetUser(null)}
                  className="btn-masar-outline"
                  style={{ minHeight: '40px' }}
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={deleteBusy || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                  className="btn btn-danger fw-semibold"
                  style={{ minHeight: '40px', fontSize: '0.75rem' }}
                >
                  {deleteBusy ? (isAr ? 'جاري الحذف...' : 'Deleting...') : isAr ? 'حذف نهائي' : 'Delete Permanently'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === 'books' && catalog && (
        <AdminBooksManager
          locale={locale}
          books={catalog.books ?? []}
          categories={catalog.libraryCategories ?? []}
          directory={{
            universities: catalog.universities,
            colleges: catalog.colleges ?? [],
            programs: catalog.programs ?? [],
          }}
          onRefresh={() => loadAll()}
          onNotice={(msg) => {
            setError(null);
            setNotice(msg);
          }}
          onError={(msg) => {
            setNotice(null);
            setError(msg);
          }}
        />
      )}

      {tab === 'catalog' && catalog && (
        <div className="d-flex flex-column gap-4">
          <div className="row g-3">
            <div className="col-12 col-lg-4">
              <Surface padding="md" className="h-100">
                <form onSubmit={handleAddUni} className="d-flex flex-column gap-2 h-100">
                  <h2 className="small fw-bold d-flex align-items-center gap-1 mb-1" style={{ color: '#0F172A' }}>
                    <Plus size={16} style={{ color: '#1D4ED8' }} aria-hidden="true" />
                    <span>{isAr ? 'إضافة جامعة' : 'Add University'}</span>
                  </h2>
                  <div>
                    <label htmlFor="admin-uni-ar" className="visually-hidden">
                      {isAr ? 'اسم الجامعة بالعربية' : 'University (AR)'}
                    </label>
                    <input
                      id="admin-uni-ar"
                      type="text"
                      required
                      placeholder={isAr ? 'اسم الجامعة بالعربية' : 'University (AR)'}
                      value={uniNameAr}
                      onChange={(e) => setUniNameAr(e.target.value)}
                      className="masar-input"
                      style={{ fontSize: '0.8125rem' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-uni-en" className="visually-hidden">
                      {isAr ? 'اسم الجامعة بالإنجليزية' : 'University (EN)'}
                    </label>
                    <input
                      id="admin-uni-en"
                      type="text"
                      required
                      placeholder={isAr ? 'اسم الجامعة بالإنجليزية' : 'University (EN)'}
                      value={uniNameEn}
                      onChange={(e) => setUniNameEn(e.target.value)}
                      className="masar-input"
                      style={{ fontSize: '0.8125rem' }}
                    />
                  </div>
                  <div className="mt-auto pt-1">
                    <button type="submit" disabled={addingUni} className="btn-masar-primary masar-touch-btn">
                      {addingUni ? (isAr ? 'جاري الإضافة...' : 'Adding...') : isAr ? 'إضافة ونشر' : 'Create & Publish'}
                    </button>
                  </div>
                </form>
              </Surface>
            </div>

            <div className="col-12 col-lg-4">
              <Surface padding="md" className="h-100">
                <form onSubmit={handleAddCollege} className="d-flex flex-column gap-2 h-100">
                  <h2 className="small fw-bold d-flex align-items-center gap-1 mb-1" style={{ color: '#0F172A' }}>
                    <Plus size={16} style={{ color: '#1D4ED8' }} aria-hidden="true" />
                    <span>{isAr ? 'إضافة كلية' : 'Add College'}</span>
                  </h2>
                  <div>
                    <label htmlFor="admin-college-uni" className="visually-hidden">
                      {isAr ? 'الجامعة' : 'University'}
                    </label>
                    <select
                      id="admin-college-uni"
                      required
                      value={collegeUniId}
                      onChange={(e) => setCollegeUniId(e.target.value)}
                      className="masar-select"
                      style={{ fontSize: '0.8125rem' }}
                    >
                      <option value="">{isAr ? 'اختر الجامعة...' : 'Select University...'}</option>
                      {catalog.universities.map((u) => (
                        <option key={u.id} value={u.id}>
                          {isAr ? u.name_ar : u.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="admin-college-ar" className="visually-hidden">
                      {isAr ? 'اسم الكلية بالعربية' : 'College (AR)'}
                    </label>
                    <input
                      id="admin-college-ar"
                      type="text"
                      required
                      placeholder={isAr ? 'اسم الكلية بالعربية' : 'College (AR)'}
                      value={collegeNameAr}
                      onChange={(e) => setCollegeNameAr(e.target.value)}
                      className="masar-input"
                      style={{ fontSize: '0.8125rem' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-college-en" className="visually-hidden">
                      {isAr ? 'اسم الكلية بالإنجليزية' : 'College (EN)'}
                    </label>
                    <input
                      id="admin-college-en"
                      type="text"
                      required
                      placeholder={isAr ? 'اسم الكلية بالإنجليزية' : 'College (EN)'}
                      value={collegeNameEn}
                      onChange={(e) => setCollegeNameEn(e.target.value)}
                      className="masar-input"
                      style={{ fontSize: '0.8125rem' }}
                    />
                  </div>
                  <div className="mt-auto pt-1">
                    <button
                      type="submit"
                      disabled={addingCollege || catalog.universities.length === 0}
                      className="btn-masar-primary masar-touch-btn"
                    >
                      {addingCollege ? (isAr ? 'جاري الإضافة...' : 'Adding...') : isAr ? 'إضافة ونشر الكلية' : 'Create & Publish College'}
                    </button>
                  </div>
                </form>
              </Surface>
            </div>

            <div className="col-12 col-lg-4">
              <Surface padding="md" className="h-100">
                <form onSubmit={handleAddCourse} className="d-flex flex-column gap-2 h-100">
                  <h2 className="small fw-bold d-flex align-items-center gap-1 mb-1" style={{ color: '#0F172A' }}>
                    <Plus size={16} style={{ color: '#0F766E' }} aria-hidden="true" />
                    <span>{isAr ? 'إضافة مقرر للمكتبة' : 'Add Library Course'}</span>
                  </h2>
                  <div>
                    <label htmlFor="admin-course-code" className="visually-hidden">
                      {isAr ? 'رمز المقرر' : 'Course code'}
                    </label>
                    <input
                      id="admin-course-code"
                      type="text"
                      placeholder="CS205"
                      value={courseCode}
                      onChange={(e) => setCourseCode(e.target.value)}
                      className="masar-input font-tabular"
                      style={{ fontSize: '0.8125rem' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-course-ar" className="visually-hidden">
                      {isAr ? 'اسم المقرر بالعربية' : 'Title (AR)'}
                    </label>
                    <input
                      id="admin-course-ar"
                      type="text"
                      required
                      placeholder={isAr ? 'اسم المقرر بالعربية' : 'Title (AR)'}
                      value={courseAr}
                      onChange={(e) => setCourseAr(e.target.value)}
                      className="masar-input"
                      style={{ fontSize: '0.8125rem' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-course-en" className="visually-hidden">
                      {isAr ? 'اسم المقرر بالإنجليزية' : 'Title (EN)'}
                    </label>
                    <input
                      id="admin-course-en"
                      type="text"
                      required
                      placeholder={isAr ? 'اسم المقرر بالإنجليزية' : 'Title (EN)'}
                      value={courseEn}
                      onChange={(e) => setCourseEn(e.target.value)}
                      className="masar-input"
                      style={{ fontSize: '0.8125rem' }}
                    />
                  </div>
                  <div className="d-flex flex-wrap align-items-center gap-2 mt-auto pt-1">
                    <button type="submit" disabled={addingCourse} className="btn-masar-teal masar-touch-btn">
                      {addingCourse ? (isAr ? 'جاري الإضافة...' : 'Adding...') : isAr ? 'إضافة المقرر' : 'Create Course'}
                    </button>
                    <button type="button" onClick={() => setTab('books')} className="btn-masar-outline masar-touch-btn">
                      {isAr ? 'إضافة كتاب للمكتبة' : 'Go to Add Book'}
                    </button>
                  </div>
                </form>
              </Surface>
            </div>
          </div>

          <Surface className="d-flex flex-column gap-4">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
              <h3 className="small fw-bold mb-0" style={{ color: '#0F172A' }}>
                {isAr ? 'الجامعات والكليات والمقررات المسجلة' : 'Registered Universities, Colleges & Courses'}
              </h3>
              <button
                type="button"
                disabled={syncingPalestine}
                onClick={() => void handleSyncPalestineCatalog()}
                className="btn-masar-outline"
                style={{
                  minHeight: '38px',
                  borderColor: '#BFDBFE',
                  backgroundColor: '#EFF6FF',
                  color: '#1D4ED8',
                }}
              >
                {syncingPalestine
                  ? isAr
                    ? 'جاري المزامنة...'
                    : 'Syncing...'
                  : isAr
                  ? 'مزامنة دليل الجامعات والكليات الفلسطينية'
                  : 'Sync Palestinian Universities & Colleges'}
              </button>
            </div>

            {catalogFeedback && <SubtleBanner tone={catalogFeedback.tone}>{catalogFeedback.message}</SubtleBanner>}

            <div className="row g-4 small">
              <div className="col-12 col-md-6 d-flex flex-column gap-3">
                <div className="fw-semibold text-secondary">
                  {isAr ? `الجامعات (${catalog.universities.length})` : `Universities (${catalog.universities.length})`}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void queryUniversities();
                  }}
                  className="d-flex gap-2"
                >
                  <label htmlFor="admin-uni-search" className="visually-hidden">
                    {isAr ? 'بحث في الجامعات' : 'Search universities'}
                  </label>
                  <input
                    id="admin-uni-search"
                    type="search"
                    value={uniQ}
                    onChange={(e) => setUniQ(e.target.value)}
                    placeholder={isAr ? 'استعلام عن جامعة...' : 'Query universities...'}
                    className="masar-input flex-grow-1"
                    style={{ minHeight: '38px', fontSize: '0.8125rem' }}
                  />
                  <button type="submit" className="btn-masar-primary" style={{ minHeight: '38px' }}>
                    {isAr ? 'بحث' : 'Search'}
                  </button>
                  {uniQ && (
                    <button
                      type="button"
                      onClick={() => {
                        setUniQ('');
                        void queryUniversities('');
                      }}
                      className="btn-masar-outline"
                      style={{ minHeight: '38px' }}
                    >
                      {isAr ? 'مسح' : 'Clear'}
                    </button>
                  )}
                </form>
                {catalog.universities.length === 0 ? (
                  <p className="py-3 text-center small text-secondary mb-0">
                    {isAr ? 'لا توجد جامعات مطابقة للاستعلام.' : 'No matching universities found.'}
                  </p>
                ) : (
                  <ul className="list-group list-group-flush overflow-y-auto" style={{ maxHeight: '18rem' }}>
                    {catalog.universities.map((u) => (
                      <li key={u.id} className="list-group-item px-0 py-2 d-flex flex-column gap-2">
                        <div className="d-flex align-items-center justify-content-between gap-2">
                          <span className="fw-medium text-truncate min-w-0" style={{ color: '#0F172A' }}>
                            {isAr ? u.name_ar : u.name_en}
                          </span>
                          <div className="d-flex align-items-center gap-2 flex-shrink-0">
                            <span className="fw-semibold" style={{ color: '#0F766E' }}>
                              {translateEnum('status', u.status, locale)}
                            </span>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUniId(confirmDeleteUniId === u.id ? null : u.id)}
                              aria-label={isAr ? `حذف جامعة ${u.name_ar}` : `Delete university ${u.name_en}`}
                              className="btn-masar-danger-outline"
                              style={{ minWidth: '34px', minHeight: '34px', padding: '0.25rem' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        {confirmDeleteUniId === u.id && (
                          <div className="masar-banner masar-banner-error d-flex flex-wrap align-items-center justify-content-between gap-2 py-2">
                            <span className="fw-medium">{isAr ? 'تأكيد حذف الجامعة؟' : 'Confirm delete university?'}</span>
                            <div className="d-flex align-items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingKey === `uni-${u.id}`}
                                onClick={() => void handleDeleteUniversity(u.id)}
                                className="btn btn-danger btn-sm fw-semibold"
                              >
                                {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUniId(null)}
                                className="btn-masar-outline"
                                style={{ minHeight: '31px', padding: '0.2rem 0.6rem' }}
                              >
                                {isAr ? 'إلغاء' : 'Cancel'}
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="col-12 col-md-6 d-flex flex-column gap-3">
                <div className="fw-semibold text-secondary">
                  {isAr ? `المقررات (${catalog.courses.length})` : `Courses (${catalog.courses.length})`}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void queryCourses();
                  }}
                  className="d-flex gap-2"
                >
                  <label htmlFor="admin-course-search" className="visually-hidden">
                    {isAr ? 'بحث في المقررات' : 'Search courses'}
                  </label>
                  <input
                    id="admin-course-search"
                    type="search"
                    value={courseQ}
                    onChange={(e) => setCourseQ(e.target.value)}
                    placeholder={isAr ? 'استعلام برمز المقرر أو اسمه...' : 'Query course code or title...'}
                    className="masar-input flex-grow-1"
                    style={{ minHeight: '38px', fontSize: '0.8125rem' }}
                  />
                  <button type="submit" className="btn-masar-teal" style={{ minHeight: '38px' }}>
                    {isAr ? 'بحث' : 'Search'}
                  </button>
                  {courseQ && (
                    <button
                      type="button"
                      onClick={() => {
                        setCourseQ('');
                        void queryCourses('');
                      }}
                      className="btn-masar-outline"
                      style={{ minHeight: '38px' }}
                    >
                      {isAr ? 'مسح' : 'Clear'}
                    </button>
                  )}
                </form>
                {catalog.courses.length === 0 ? (
                  <p className="py-3 text-center small text-secondary mb-0">
                    {isAr ? 'لا توجد مقررات مطابقة للاستعلام.' : 'No matching courses found.'}
                  </p>
                ) : (
                  <ul className="list-group list-group-flush overflow-y-auto" style={{ maxHeight: '18rem' }}>
                    {catalog.courses.map((c) => (
                      <li key={c.id} className="list-group-item px-0 py-2 d-flex flex-column gap-2">
                        <div className="d-flex align-items-center justify-content-between gap-2">
                          <span className="fw-medium text-truncate min-w-0" style={{ color: '#0F172A' }}>
                            {c.code ? (
                              <span className="font-code me-1" style={{ color: '#1D4ED8' }}>
                                {c.code}
                              </span>
                            ) : null}
                            {isAr ? c.title_ar : c.title_en}
                          </span>
                          <div className="d-flex align-items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => setTab('books')}
                              className="btn-masar-outline"
                              style={{ minHeight: '32px', padding: '0.2rem 0.6rem' }}
                            >
                              {isAr ? '+ كتاب' : '+ Book'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCourseId(confirmDeleteCourseId === c.id ? null : c.id)}
                              aria-label={isAr ? `حذف مقرر ${c.title_ar}` : `Delete course ${c.title_en}`}
                              className="btn-masar-danger-outline"
                              style={{ minWidth: '34px', minHeight: '34px', padding: '0.25rem' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        {confirmDeleteCourseId === c.id && (
                          <div className="masar-banner masar-banner-error d-flex flex-wrap align-items-center justify-content-between gap-2 py-2">
                            <span className="fw-medium">{isAr ? 'تأكيد حذف المقرر؟' : 'Confirm delete course?'}</span>
                            <div className="d-flex align-items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingKey === `course-${c.id}`}
                                onClick={() => void handleDeleteCourse(c.id)}
                                className="btn btn-danger btn-sm fw-semibold"
                              >
                                {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCourseId(null)}
                                className="btn-masar-outline"
                                style={{ minHeight: '31px', padding: '0.2rem 0.6rem' }}
                              >
                                {isAr ? 'إلغاء' : 'Cancel'}
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="pt-3 border-top d-flex flex-column gap-3 small">
              <div className="fw-semibold text-secondary">
                {isAr ? `الكليات المسجلة (${catalog.colleges.length})` : `Registered Colleges (${catalog.colleges.length})`}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void queryColleges();
                }}
                className="d-flex flex-wrap gap-2"
              >
                <label htmlFor="admin-college-uni-filter" className="visually-hidden">
                  {isAr ? 'تصفية حسب الجامعة' : 'Filter by university'}
                </label>
                <select
                  id="admin-college-uni-filter"
                  value={collegeFilterUniId}
                  onChange={(e) => {
                    const nextUni = e.target.value;
                    setCollegeFilterUniId(nextUni);
                    void queryColleges(collegeQ, nextUni);
                  }}
                  className="masar-select"
                  style={{ width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
                >
                  <option value="">{isAr ? 'جميع الجامعات' : 'All Universities'}</option>
                  {catalog.universities.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isAr ? u.name_ar : u.name_en}
                    </option>
                  ))}
                </select>
                <label htmlFor="admin-college-search" className="visually-hidden">
                  {isAr ? 'بحث في الكليات' : 'Search colleges'}
                </label>
                <input
                  id="admin-college-search"
                  type="search"
                  value={collegeQ}
                  onChange={(e) => setCollegeQ(e.target.value)}
                  placeholder={isAr ? 'استعلام باسم الكلية أو الجامعة...' : 'Query college or university name...'}
                  className="masar-input flex-grow-1"
                  style={{ minWidth: '200px', width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
                />
                <button type="submit" className="btn-masar-primary" style={{ minHeight: '38px' }}>
                  {isAr ? 'بحث' : 'Search'}
                </button>
                {(collegeQ || collegeFilterUniId) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCollegeQ('');
                      setCollegeFilterUniId('');
                      void queryColleges('', '');
                    }}
                    className="btn-masar-outline"
                    style={{ minHeight: '38px' }}
                  >
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                )}
              </form>
              {catalog.colleges.length === 0 ? (
                <p className="py-3 text-center small text-secondary mb-0">
                  {isAr ? 'لا توجد كليات مطابقة للاستعلام.' : 'No matching colleges found.'}
                </p>
              ) : (
                <div className="row g-2 overflow-y-auto" style={{ maxHeight: '20rem' }}>
                  {catalog.colleges.map((col) => {
                    const uniMatch = catalog.universities.find((u) => u.id === col.university_id);
                    const uniLabel = isAr
                      ? col.university_name_ar || uniMatch?.name_ar || ''
                      : col.university_name_en || uniMatch?.name_en || '';
                    return (
                      <div key={col.id} className="col-12 col-md-6">
                        <div className="py-2 border-bottom d-flex flex-column gap-2">
                          <div className="d-flex align-items-center justify-content-between gap-2">
                            <div className="min-w-0">
                              <div className="fw-medium text-truncate" style={{ color: '#0F172A' }}>
                                {isAr ? col.name_ar : col.name_en}
                              </div>
                              <div className="text-secondary text-truncate" style={{ fontSize: '0.75rem' }}>
                                {uniLabel}
                                {col.program_count !== undefined && (
                                  <span className="ms-2 fw-medium" style={{ color: '#1D4ED8' }}>
                                    · {isAr ? `${col.program_count} تخصصات` : `${col.program_count} programs`}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="d-flex align-items-center gap-2 flex-shrink-0">
                              <span className="fw-semibold" style={{ color: '#0F766E' }}>
                                {translateEnum('status', col.status, locale)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteCollegeId(confirmDeleteCollegeId === col.id ? null : col.id)
                                }
                                aria-label={isAr ? `حذف كلية ${col.name_ar}` : `Delete college ${col.name_en}`}
                                className="btn-masar-danger-outline"
                                style={{ minWidth: '34px', minHeight: '34px', padding: '0.25rem' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                          {confirmDeleteCollegeId === col.id && (
                            <div className="masar-banner masar-banner-error d-flex flex-wrap align-items-center justify-content-between gap-2 py-2">
                              <span className="fw-medium">{isAr ? 'تأكيد حذف الكلية؟' : 'Confirm delete college?'}</span>
                              <div className="d-flex align-items-center gap-1">
                                <button
                                  type="button"
                                  disabled={deletingKey === `col-${col.id}`}
                                  onClick={() => void handleDeleteCollege(col.id)}
                                  className="btn btn-danger btn-sm fw-semibold"
                                >
                                  {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCollegeId(null)}
                                  className="btn-masar-outline"
                                  style={{ minHeight: '31px', padding: '0.2rem 0.6rem' }}
                                >
                                  {isAr ? 'إلغاء' : 'Cancel'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Surface>

          <AdminAcademicHierarchyV1 locale={locale} onRefreshParent={() => loadAll()} />
        </div>
      )}

      {tab === 'explore' && exploreData && (
        <div className="row g-4">
          <div className="col-12 col-lg-5">
            <Surface>
              <form onSubmit={handleAddOpp} className="d-flex flex-column gap-3">
                <h2 className="small fw-bold mb-0" style={{ color: '#0F172A' }}>
                  {isAr ? 'إضافة دورة أو شهادة مهنية خارجية' : 'Publish External Training / Certificate'}
                </h2>
                <div>
                  <label htmlFor="admin-opp-field" className="visually-hidden">
                    {isAr ? 'المجال المهني' : 'Field'}
                  </label>
                  <select
                    id="admin-opp-field"
                    value={oppFieldId}
                    onChange={(e) => setOppFieldId(e.target.value)}
                    className="masar-select"
                    style={{ fontSize: '0.8125rem' }}
                  >
                    {exploreData.fields.map((f) => (
                      <option key={f.id} value={f.id}>
                        {isAr ? f.title_ar : f.title_en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="admin-opp-type" className="visually-hidden">
                    {isAr ? 'النوع' : 'Type'}
                  </label>
                  <select
                    id="admin-opp-type"
                    value={oppType}
                    onChange={(e) => setOppType(e.target.value as typeof oppType)}
                    className="masar-select"
                    style={{ fontSize: '0.8125rem' }}
                  >
                    <option value="training_course">{isAr ? 'دورة تدريبية' : 'Training Course'}</option>
                    <option value="professional_certificate">{isAr ? 'شهادة مهنية' : 'Professional Certificate'}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="admin-opp-title-ar" className="visually-hidden">
                    {isAr ? 'العنوان بالعربية' : 'Title (AR)'}
                  </label>
                  <input
                    id="admin-opp-title-ar"
                    type="text"
                    required
                    placeholder={isAr ? 'العنوان بالعربية' : 'Title (AR)'}
                    value={oppTitleAr}
                    onChange={(e) => setOppTitleAr(e.target.value)}
                    className="masar-input"
                    style={{ fontSize: '0.8125rem' }}
                  />
                </div>
                <div>
                  <label htmlFor="admin-opp-title-en" className="visually-hidden">
                    {isAr ? 'العنوان بالإنجليزية' : 'Title (EN)'}
                  </label>
                  <input
                    id="admin-opp-title-en"
                    type="text"
                    required
                    placeholder={isAr ? 'العنوان بالإنجليزية' : 'Title (EN)'}
                    value={oppTitleEn}
                    onChange={(e) => setOppTitleEn(e.target.value)}
                    className="masar-input"
                    style={{ fontSize: '0.8125rem' }}
                  />
                </div>
                <div>
                  <label htmlFor="admin-opp-provider" className="visually-hidden">
                    {isAr ? 'اسم الجهة المقدمة' : 'Provider Name'}
                  </label>
                  <input
                    id="admin-opp-provider"
                    type="text"
                    required
                    placeholder={isAr ? 'اسم الجهة المقدمة' : 'Provider Name'}
                    value={oppProvider}
                    onChange={(e) => setOppProvider(e.target.value)}
                    className="masar-input"
                    style={{ fontSize: '0.8125rem' }}
                  />
                </div>
                <div>
                  <label htmlFor="admin-opp-url" className="visually-hidden">
                    {isAr ? 'رابط الجهة الرسمية' : 'Official URL'}
                  </label>
                  <input
                    id="admin-opp-url"
                    type="url"
                    required
                    placeholder="https://example.org/course"
                    value={oppUrl}
                    onChange={(e) => setOppUrl(e.target.value)}
                    className="masar-input"
                    style={{ fontSize: '0.8125rem' }}
                  />
                </div>
                <div>
                  <button type="submit" className="btn-masar-primary masar-touch-btn">
                    {isAr ? 'نشر الفرصة' : 'Publish Opportunity'}
                  </button>
                </div>
              </form>
            </Surface>
          </div>

          <div className="col-12 col-lg-7">
            <Surface className="d-flex flex-column gap-3">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <h2 className="small fw-bold mb-0" style={{ color: '#0F172A' }}>
                  {isAr ? `الفرص المهنية (${exploreData.opportunities.length})` : `Published Opportunities (${exploreData.opportunities.length})`}
                </h2>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void queryExplore();
                }}
                className="d-flex flex-wrap gap-2 pb-2 border-bottom"
              >
                <label htmlFor="admin-explore-search" className="visually-hidden">
                  {isAr ? 'استعلام عن دورة أو شهادة' : 'Search opportunities'}
                </label>
                <input
                  id="admin-explore-search"
                  type="search"
                  value={exploreQ}
                  onChange={(e) => setExploreQ(e.target.value)}
                  placeholder={isAr ? 'استعلام باسم الدورة أو الجهة...' : 'Query course or provider...'}
                  className="masar-input flex-grow-1"
                  style={{ minWidth: '160px', width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
                />
                <select
                  aria-label={isAr ? 'نوع الفرصة' : 'Opportunity type'}
                  value={exploreTypeFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setExploreTypeFilter(next);
                    void queryExplore(exploreQ, next);
                  }}
                  className="masar-select"
                  style={{ width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
                >
                  <option value="">{isAr ? 'كل الأنواع' : 'All Types'}</option>
                  <option value="training_course">{isAr ? 'دورة تدريبية' : 'Training Course'}</option>
                  <option value="professional_certificate">{isAr ? 'شهادة مهنية' : 'Professional Certificate'}</option>
                </select>
                <button type="submit" className="btn-masar-primary" style={{ minHeight: '38px' }}>
                  {isAr ? 'بحث' : 'Search'}
                </button>
                {(exploreQ || exploreTypeFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setExploreQ('');
                      setExploreTypeFilter('');
                      void queryExplore('', '');
                    }}
                    className="btn-masar-outline"
                    style={{ minHeight: '38px' }}
                  >
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                )}
              </form>
              <ul className="list-group list-group-flush small overflow-y-auto" style={{ maxHeight: '24rem' }}>
                {exploreData.opportunities.slice(0, 50).map((o) => (
                  <li key={o.id} className="list-group-item px-0 py-2 d-flex flex-column gap-2">
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <span className="fw-medium text-truncate" style={{ color: '#0F172A' }}>
                        [{translateEnum('opportunityType', o.type, locale)}] {isAr ? o.title_ar : o.title_en}
                      </span>
                      <div className="d-flex align-items-center gap-2 flex-shrink-0">
                        <span className="text-secondary">{o.provider_name}</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOppId(confirmDeleteOppId === o.id ? null : o.id)}
                          aria-label={isAr ? `حذف ${o.title_ar}` : `Delete ${o.title_en}`}
                          className="btn-masar-danger-outline"
                          style={{ minWidth: '34px', minHeight: '34px', padding: '0.25rem' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    {confirmDeleteOppId === o.id && (
                      <div className="masar-banner masar-banner-error d-flex flex-wrap align-items-center justify-content-between gap-2 py-2">
                        <span className="fw-medium">{isAr ? 'تأكيد حذف هذه الفرصة المهنية؟' : 'Confirm delete opportunity?'}</span>
                        <div className="d-flex align-items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteOpportunity(o.id)}
                            className="btn btn-danger btn-sm fw-semibold"
                          >
                            {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOppId(null)}
                            className="btn-masar-outline"
                            style={{ minHeight: '31px', padding: '0.2rem 0.6rem' }}
                          >
                            {isAr ? 'إلغاء' : 'Cancel'}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Surface>
          </div>
        </div>
      )}

      {tab === 'requests' && (
        <Surface className="d-flex flex-column gap-3">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
              {isAr ? `طلبات الدعم والمحتوى المفقود (${requests.length})` : `User Support & Content Requests (${requests.length})`}
            </h2>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void queryRequests();
            }}
            className="row g-2 pb-3 border-bottom"
          >
            <div className="col-12 col-lg-5 position-relative">
              <label htmlFor="admin-requests-search" className="visually-hidden">
                {isAr ? 'بحث في طلبات المستخدمين' : 'Search requests'}
              </label>
              <Search
                size={16}
                className="position-absolute top-50 translate-middle-y text-secondary"
                style={{ insetInlineStart: '1.15rem', pointerEvents: 'none' }}
                aria-hidden="true"
              />
              <input
                id="admin-requests-search"
                type="search"
                value={reqQ}
                onChange={(e) => setReqQ(e.target.value)}
                placeholder={isAr ? 'ابحث في الموضوع أو الوصف أو بريد الطالب...' : 'Search subject, description, or student...'}
                className="masar-input"
                style={{ paddingInlineStart: '2.25rem', fontSize: '0.8125rem' }}
              />
            </div>
            <div className="col-12 col-sm-6 col-lg-2">
              <select
                aria-label={isAr ? 'حالة الطلب' : 'Request status'}
                value={reqStatusFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setReqStatusFilter(next);
                  void queryRequests(reqQ, next, reqTypeFilter);
                }}
                className="masar-select"
                style={{ fontSize: '0.8125rem' }}
              >
                <option value="">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
                <option value="open">{isAr ? 'قيد الانتظار' : 'Open'}</option>
                <option value="in_review">{isAr ? 'قيد المراجعة' : 'In Review'}</option>
                <option value="resolved">{isAr ? 'تمت المعالجة' : 'Resolved'}</option>
                <option value="rejected">{isAr ? 'مرفوض' : 'Rejected'}</option>
              </select>
            </div>
            <div className="col-12 col-sm-6 col-lg-2">
              <select
                aria-label={isAr ? 'نوع الطلب' : 'Request type'}
                value={reqTypeFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setReqTypeFilter(next);
                  void queryRequests(reqQ, reqStatusFilter, next);
                }}
                className="masar-select"
                style={{ fontSize: '0.8125rem' }}
              >
                <option value="">{isAr ? 'كل الأنواع' : 'All Types'}</option>
                <option value="support">{isAr ? 'دعم فني' : 'Support'}</option>
                <option value="missing_content">{isAr ? 'محتوى مفقود' : 'Missing Content'}</option>
                <option value="broken_resource">{isAr ? 'إبلاغ عن مصدر' : 'Broken Resource'}</option>
                <option value="data_export">{isAr ? 'تصدير بيانات' : 'Data Export'}</option>
                <option value="account_deletion">{isAr ? 'حذف حساب' : 'Account Deletion'}</option>
              </select>
            </div>
            <div className="col-12 col-lg-3 d-flex align-items-center gap-2">
              <button type="submit" className="btn-masar-primary flex-grow-1">
                {isAr ? 'استعلام' : 'Query'}
              </button>
              {(reqQ || reqStatusFilter || reqTypeFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setReqQ('');
                    setReqStatusFilter('');
                    setReqTypeFilter('');
                    void queryRequests('', '', '');
                  }}
                  className="btn-masar-outline"
                >
                  {isAr ? 'إعادة ضبط' : 'Reset'}
                </button>
              )}
            </div>
          </form>

          {requests.length === 0 ? (
            <EmptyState
              companionMood="resting"
              title={isAr ? 'لا توجد طلبات مطابقة حاليًا' : 'No matching user requests'}
            />
          ) : (
            <ul className="list-group list-group-flush">
              {requests.map((r) => (
                <li key={r.id} className="list-group-item px-0 py-3 d-flex flex-column gap-2">
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
                    <div>
                      <div className="small fw-bold" style={{ color: '#0F172A' }}>
                        {r.subject}
                      </div>
                      <div className="text-secondary mt-1" style={{ fontSize: '0.75rem' }}>
                        {r.full_name} ({r.email}) · {translateEnum('requestType', r.request_type, locale)} ·{' '}
                        <span className="fw-semibold" style={{ color: '#0F172A' }}>
                          {translateEnum('status', r.status, locale)}
                        </span>
                      </div>
                      <p className="mb-0 mt-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                        {r.description}
                      </p>
                    </div>
                    <div className="d-flex flex-wrap gap-2 align-items-center">
                      {r.request_type === 'account_deletion' && r.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReqId(confirmDeleteReqId === r.id ? null : r.id)}
                          className="btn btn-danger btn-sm fw-semibold"
                        >
                          {isAr ? 'حذف الحساب وتنفيذ الطلب' : 'Resolve & Delete Account'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleUpdateRequest(r.id, 'resolved')}
                        className="btn-masar-teal"
                        style={{ minHeight: '34px' }}
                      >
                        {isAr ? 'اعتماد / معالجة' : 'Resolve'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUpdateRequest(r.id, 'rejected')}
                        className="btn-masar-outline"
                        style={{ minHeight: '34px' }}
                      >
                        {isAr ? 'رفض' : 'Reject'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUserReqId(confirmDeleteUserReqId === r.id ? null : r.id)}
                        aria-label={isAr ? `حذف الطلب ${r.subject}` : `Delete request ${r.subject}`}
                        className="btn-masar-danger-outline"
                        style={{ minWidth: '36px', minHeight: '36px', padding: '0.25rem' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  {confirmDeleteReqId === r.id && (
                    <div className="masar-banner masar-banner-error d-flex flex-wrap align-items-center justify-content-between gap-2 small">
                      <span className="fw-medium">
                        {isAr
                          ? `تأكيد حذف حساب ${r.email} نهائيًا وإغلاق الطلب؟`
                          : `Confirm permanent deletion of ${r.email} and mark request resolved?`}
                      </span>
                      <div className="d-flex align-items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleUpdateRequest(r.id, 'resolved', true)}
                          className="btn btn-danger btn-sm fw-semibold"
                        >
                          {isAr ? 'تأكيد الحذف النهائي' : 'Confirm Erase Account'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReqId(null)}
                          className="btn-masar-outline"
                          style={{ minHeight: '32px' }}
                        >
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  )}
                  {confirmDeleteUserReqId === r.id && (
                    <div className="masar-banner masar-banner-error d-flex flex-wrap align-items-center justify-content-between gap-2 small">
                      <span className="fw-medium">{isAr ? 'تأكيد حذف سجل هذا الطلب؟' : 'Confirm delete this request record?'}</span>
                      <div className="d-flex align-items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDeleteUserRequest(r.id)}
                          className="btn btn-danger btn-sm fw-semibold"
                        >
                          {isAr ? 'تأكيد حذف الطلب' : 'Confirm Delete Request'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUserReqId(null)}
                          className="btn-masar-outline"
                          style={{ minHeight: '32px' }}
                        >
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Surface>
      )}

      {tab === 'flags' && (
        <Surface className="d-flex flex-column gap-3">
          <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
            {isAr ? 'مفاتيح الميزات والذكاء الاصطناعي' : 'Feature Flags & AI Provider Lock'}
          </h2>
          <SubtleBanner tone="info">
            {isAr
              ? 'ميزات الذكاء التوليدي مقفلة افتراضيًا في الإصدار الأول ولا يمكن تفعيلها دون تهيئة مزود AI معتمد (HTTP 409).'
              : 'Generative AI flags remain disabled by default in v1 and server-enforced locked without a configured AI provider (HTTP 409).'}
          </SubtleBanner>
          <ul className="list-group">
            {flags.map((f) => (
              <li key={f.feature_key} className="list-group-item p-3 d-flex align-items-center justify-content-between gap-3">
                <div>
                  <div className="small fw-bold font-code" style={{ color: '#0F172A' }}>
                    {f.feature_key}
                  </div>
                  <div className="text-secondary mt-1" style={{ fontSize: '0.75rem' }}>
                    {f.description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleFlag(f.feature_key, f.enabled)}
                  className={f.enabled ? 'btn-masar-teal' : 'btn-masar-outline'}
                  style={{ minHeight: '36px' }}
                >
                  {f.enabled ? (isAr ? 'مفعّل' : 'Enabled') : isAr ? 'معطّل' : 'Disabled'}
                </button>
              </li>
            ))}
          </ul>
        </Surface>
      )}

      {tab === 'audit' && (
        <Surface className="d-flex flex-column gap-3">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
              {isAr ? `سجل التدقيق الأمني (منقّح) (${logs.length})` : `Sanitized Security Audit Logs (${logs.length})`}
            </h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void queryAuditLogs();
            }}
            className="row g-2 pb-3 border-bottom"
          >
            <div className="col-12 col-sm-6 position-relative">
              <label htmlFor="admin-audit-search" className="visually-hidden">
                {isAr ? 'استعلام في سجل التدقيق' : 'Search audit logs'}
              </label>
              <Search
                size={16}
                className="position-absolute top-50 translate-middle-y text-secondary"
                style={{ insetInlineStart: '1.15rem', pointerEvents: 'none' }}
                aria-hidden="true"
              />
              <input
                id="admin-audit-search"
                type="search"
                value={auditQ}
                onChange={(e) => setAuditQ(e.target.value)}
                placeholder={isAr ? 'ابحث باسم العملية أو البريد أو معرّف الهدف...' : 'Query action, actor email, or entity ID...'}
                className="masar-input"
                style={{ paddingInlineStart: '2.25rem', fontSize: '0.8125rem' }}
              />
            </div>
            <div className="col-12 col-sm-3">
              <select
                aria-label={isAr ? 'نوع الكيان' : 'Entity type'}
                value={auditEntityFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setAuditEntityFilter(next);
                  void queryAuditLogs(auditQ, next);
                }}
                className="masar-select"
                style={{ fontSize: '0.8125rem' }}
              >
                <option value="">{isAr ? 'كل الكيانات' : 'All Entities'}</option>
                <option value="user">user</option>
                <option value="subscription">subscription</option>
                <option value="resource">resource</option>
                <option value="university">university</option>
                <option value="course">course</option>
                <option value="professional_opportunity">professional_opportunity</option>
                <option value="user_request">user_request</option>
                <option value="library_category">library_category</option>
              </select>
            </div>
            <div className="col-12 col-sm-3 d-flex align-items-center gap-2">
              <button type="submit" className="btn-masar-primary flex-grow-1">
                {isAr ? 'استعلام' : 'Query'}
              </button>
              {(auditQ || auditEntityFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setAuditQ('');
                    setAuditEntityFilter('');
                    void queryAuditLogs('', '');
                  }}
                  className="btn-masar-outline"
                >
                  {isAr ? 'إعادة ضبط' : 'Reset'}
                </button>
              )}
            </div>
          </form>
          {logs.length === 0 ? (
            <EmptyState
              companionMood="studying"
              title={isAr ? 'لا توجد سجلات مطابقة للاستعلام' : 'No audit logs match your query'}
            />
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0" style={{ fontSize: '0.8125rem' }}>
                <thead>
                  <tr className="text-secondary">
                    <th className="py-2">ID</th>
                    <th className="py-2">{isAr ? 'الفاعل' : 'Actor'}</th>
                    <th className="py-2">{isAr ? 'العملية' : 'Action'}</th>
                    <th className="py-2">{isAr ? 'الهدف' : 'Target'}</th>
                    <th className="py-2">{isAr ? 'الوقت' : 'Timestamp'}</th>
                  </tr>
                </thead>
                <tbody className="font-tabular">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2">{l.id}</td>
                      <td className="py-2">{l.actor_email ?? 'system'}</td>
                      <td className="py-2 fw-semibold font-code" style={{ color: '#0F172A' }}>
                        {l.action}
                      </td>
                      <td className="py-2 text-secondary">
                        {l.entity_type}#{l.entity_id ?? '-'}
                      </td>
                      <td className="py-2">{l.created_at.slice(0, 19).replace('T', ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Surface>
      )}
    </div>
  );
};
