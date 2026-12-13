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

  // Admin Query & Filter Controls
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

  // Quick create forms
  const [uniNameAr, setUniNameAr] = useState('');
  const [uniNameEn, setUniNameEn] = useState('');
  const [collegeUniId, setCollegeUniId] = useState('');
  const [collegeNameAr, setCollegeNameAr] = useState('');
  const [collegeNameEn, setCollegeNameEn] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseAr, setCourseAr] = useState('');
  const [courseEn, setCourseEn] = useState('');

  // Password, subscription & delete modal targets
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
              <div className="text-2xl font-bold font-tabular text-[#1D4ED8] mt-1">{reports.students.mauLast30Days}</div>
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
              <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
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
        <Surface className="space-y-4 overflow-x-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void queryUsers();
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pb-3 border-b border-[#F1F5F9]"
          >
            <div className="lg:col-span-5 relative">
              <label htmlFor="admin-users-search" className="sr-only">
                {isAr ? 'استعلام عن حساب بالاسم أو البريد أو الرقم' : 'Query users by name, email, or ID'}
              </label>
              <Search className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
              <input
                id="admin-users-search"
                type="search"
                value={userQ}
                onChange={(e) => setUserQ(e.target.value)}
                placeholder={isAr ? 'ابحث بالاسم أو البريد الإلكتروني أو المعرّف...' : 'Search by name, email, or ID...'}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
              />
            </div>
            <div className="lg:col-span-2">
              <label htmlFor="admin-users-status" className="sr-only">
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
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
              >
                <option value="">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
                <option value="active">{isAr ? 'نشط' : 'Active'}</option>
                <option value="suspended">{isAr ? 'موقوف' : 'Suspended'}</option>
              </select>
            </div>
            <div className="lg:col-span-2">
              <label htmlFor="admin-users-sub" className="sr-only">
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
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
              >
                <option value="">{isAr ? 'كل الاشتراكات' : 'All Subscriptions'}</option>
                <option value="paid">{isAr ? 'مدفوع / ممتد' : 'Paid / Active'}</option>
                <option value="trial">{isAr ? 'فترة تجريبية' : 'Trial'}</option>
                <option value="expired">{isAr ? 'منتهي' : 'Expired'}</option>
              </select>
            </div>
            <div className="lg:col-span-3 flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 px-3.5 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[42px]"
              >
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
                  className="px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold hover:bg-[#F8FAFC] min-h-[42px]"
                >
                  {isAr ? 'إعادة ضبط' : 'Reset'}
                </button>
              )}
              <span className="text-xs font-tabular text-[#475569] shrink-0">({users.length})</span>
            </div>
          </form>

          {users.length === 0 ? (
            <EmptyState
              companionMood="studying"
              title={isAr ? 'لا توجد حسابات مطابقة للاستعلام الحالي' : 'No accounts match your query'}
            />
          ) : (
            <table className="w-full text-xs text-start">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#475569]">
                <th className="py-2.5 pe-3 text-start font-semibold">ID</th>
                <th className="py-2.5 pe-3 text-start font-semibold">{isAr ? 'الاسم' : 'Name'}</th>
                <th className="py-2.5 pe-3 text-start font-semibold">{isAr ? 'البريد' : 'Email'}</th>
                <th className="py-2.5 pe-3 text-start font-semibold">{isAr ? 'الدور' : 'Role'}</th>
                <th className="py-2.5 pe-3 text-start font-semibold">{isAr ? 'الاشتراك' : 'Subscription'}</th>
                <th className="py-2.5 pe-3 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-2.5 text-start font-semibold">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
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
                    <td className="py-3 pe-3 font-tabular">{u.id}</td>
                    <td className="py-3 pe-3 font-semibold text-[#0F172A]">
                      <div>{u.full_name}</div>
                      {u.must_change_password === 1 && (
                        <div className="text-xs font-medium text-[#B45309] mt-0.5">
                          {isAr ? 'تغيير كلمة المرور مطلوب عند الدخول' : 'Password change pending'}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pe-3 font-tabular text-[#475569]">{u.email}</td>
                    <td className="py-3 pe-3 whitespace-nowrap">
                      {u.role === 'super_admin'
                        ? isAr
                          ? 'مشرف عام'
                          : 'Super Admin'
                        : isAr
                        ? 'طالب'
                        : 'Student'}
                    </td>
                    <td className="py-3 pe-3 font-tabular whitespace-nowrap text-[#475569]">{subLabel}</td>
                    <td className={`py-3 pe-3 font-semibold whitespace-nowrap ${u.status === 'active' ? 'text-[#0F766E]' : 'text-[#B91C1C]'}`}>
                      {translateEnum('status', u.status, locale)}
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      {u.role !== 'super_admin' && (
                        <div className="inline-flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSubTargetUser(u);
                              setSubAction('extend');
                              setSubDays('30');
                              setSubNote('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-[#0F766E] hover:bg-[#F8FAFC] font-semibold min-h-[40px] sm:min-h-[34px]"
                          >
                            <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isAr ? 'الاشتراك' : 'Sub'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPasswordTargetUser(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-[#1D4ED8] hover:bg-[#F8FAFC] font-semibold min-h-[40px] sm:min-h-[34px]"
                          >
                            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isAr ? 'كلمة المرور' : 'Password'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleUserStatus(u)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] font-semibold min-h-[40px] sm:min-h-[34px]"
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
                            className="p-2 rounded-lg text-[#B91C1C] hover:bg-red-50 min-h-[40px] min-w-[40px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-sub-modal-title"
        >
          <div className="bg-white border border-[#DCE6F2] rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
              <div className="min-w-0">
                <h2 id="admin-sub-modal-title" className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
                  <span>{isAr ? 'إدارة اشتراك الطالب' : 'Manage Student Subscription'}</span>
                </h2>
                <p className="text-xs text-[#475569] mt-1 truncate">
                  {subTargetUser.full_name} · <span className="font-tabular">{subTargetUser.email}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTargetUser(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSubscription} className="space-y-3.5">
              <div>
                <label htmlFor="admin-sub-action" className="block text-xs font-semibold mb-1">
                  {isAr ? 'الإجراء' : 'Action'}
                </label>
                <select
                  id="admin-sub-action"
                  value={subAction}
                  onChange={(e) => setSubAction(e.target.value as 'extend' | 'expire')}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[40px]"
                >
                  <option value="extend">{isAr ? 'تفعيل / تمديد الاشتراك يدويًا' : 'Extend / Activate Subscription'}</option>
                  <option value="expire">{isAr ? 'إنهاء صلاحية الاشتراك فورًا' : 'Expire Subscription Immediately'}</option>
                </select>
              </div>
              {subAction === 'extend' && (
                <div>
                  <label htmlFor="admin-sub-days" className="block text-xs font-semibold mb-1">
                    {isAr ? 'عدد الأيام (1 إلى 3650)' : 'Duration in Days (1–3650)'}
                  </label>
                  <div className="flex gap-2 mb-2">
                    {['30', '90', '365'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSubDays(preset)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-tabular font-semibold ${
                          subDays === preset ? 'bg-[#0F766E] text-white border-[#0F766E]' : 'border-[#CBD5E1] hover:bg-[#F8FAFC]'
                        }`}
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
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-tabular"
                  />
                </div>
              )}
              <div>
                <label htmlFor="admin-sub-note" className="block text-xs font-semibold mb-1">
                  {isAr ? 'ملاحظة تدقيقية (اختياري)' : 'Audit Note (Optional)'}
                </label>
                <input
                  id="admin-sub-note"
                  type="text"
                  maxLength={200}
                  value={subNote}
                  onChange={(e) => setSubNote(e.target.value)}
                  placeholder={isAr ? 'مثال: تفعيل تحويل بنكي / منحة جامعية' : 'e.g. Manual invoice #1024'}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => setSubTargetUser(null)}
                  className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold min-h-[40px]"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={subBusy}
                  className={`px-4 py-2 rounded-xl text-white text-xs font-semibold min-h-[40px] ${
                    subAction === 'expire' ? 'bg-[#B91C1C] hover:bg-[#991B1B]' : 'bg-[#0F766E] hover:bg-[#115E59]'
                  }`}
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
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-del-modal-title"
        >
          <div className="bg-white border border-red-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
              <h2 id="admin-del-modal-title" className="text-base font-bold text-[#991B1B] flex items-center gap-2">
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isAr ? 'حذف حساب المستخدم نهائيًا' : 'Permanently Delete User Account'}</span>
              </h2>
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              {isAr
                ? `سيتم مسح حساب ${deleteTargetUser.full_name} (${deleteTargetUser.email}) وجميع خططه وبياناته نهائيًا مع الاحتفاظ بسجل تدقيق منقح بدون بيانات شخصية. اكتب DELETE للتأكيد.`
                : `This permanently erases ${deleteTargetUser.full_name} (${deleteTargetUser.email}) and all personal data while preserving an anonymized audit event. Type DELETE to confirm.`}
            </p>
            <form onSubmit={handleConfirmDeleteUser} className="space-y-3">
              <input
                type="text"
                dir="ltr"
                required
                aria-label={isAr ? 'اكتب DELETE للتأكيد' : 'Type DELETE to confirm'}
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-code"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => setDeleteTargetUser(null)}
                  className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold min-h-[40px]"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={deleteBusy || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                  className="px-4 py-2 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] disabled:bg-slate-200 disabled:text-slate-600 min-h-[40px]"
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
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Surface padding="md">
              <form onSubmit={handleAddUni} className="space-y-3">
                <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                  <span>{isAr ? 'إضافة جامعة' : 'Add University'}</span>
                </h2>
                <div>
                  <label htmlFor="admin-uni-ar" className="sr-only">{isAr ? 'اسم الجامعة بالعربية' : 'University (AR)'}</label>
                  <input
                    id="admin-uni-ar"
                    type="text"
                    required
                    placeholder={isAr ? 'اسم الجامعة بالعربية' : 'University (AR)'}
                    value={uniNameAr}
                    onChange={(e) => setUniNameAr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[42px]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-uni-en" className="sr-only">{isAr ? 'اسم الجامعة بالإنجليزية' : 'University (EN)'}</label>
                  <input
                    id="admin-uni-en"
                    type="text"
                    required
                    placeholder={isAr ? 'اسم الجامعة بالإنجليزية' : 'University (EN)'}
                    value={uniNameEn}
                    onChange={(e) => setUniNameEn(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[42px]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={addingUni}
                  className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-600 text-white text-xs font-semibold min-h-[44px] sm:min-h-[38px]"
                >
                  {addingUni ? (isAr ? 'جاري الإضافة...' : 'Adding...') : isAr ? 'إضافة ونشر' : 'Create & Publish'}
                </button>
              </form>
            </Surface>

            <Surface padding="md">
              <form onSubmit={handleAddCollege} className="space-y-3">
                <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                  <span>{isAr ? 'إضافة كلية' : 'Add College'}</span>
                </h2>
                <div>
                  <label htmlFor="admin-college-uni" className="sr-only">{isAr ? 'الجامعة' : 'University'}</label>
                  <select
                    id="admin-college-uni"
                    required
                    value={collegeUniId}
                    onChange={(e) => setCollegeUniId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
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
                  <label htmlFor="admin-college-ar" className="sr-only">{isAr ? 'اسم الكلية بالعربية' : 'College (AR)'}</label>
                  <input
                    id="admin-college-ar"
                    type="text"
                    required
                    placeholder={isAr ? 'اسم الكلية بالعربية' : 'College (AR)'}
                    value={collegeNameAr}
                    onChange={(e) => setCollegeNameAr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[42px]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-college-en" className="sr-only">{isAr ? 'اسم الكلية بالإنجليزية' : 'College (EN)'}</label>
                  <input
                    id="admin-college-en"
                    type="text"
                    required
                    placeholder={isAr ? 'اسم الكلية بالإنجليزية' : 'College (EN)'}
                    value={collegeNameEn}
                    onChange={(e) => setCollegeNameEn(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[42px]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={addingCollege || catalog.universities.length === 0}
                  className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-600 text-white text-xs font-semibold min-h-[44px] sm:min-h-[38px]"
                >
                  {addingCollege ? (isAr ? 'جاري الإضافة...' : 'Adding...') : isAr ? 'إضافة ونشر الكلية' : 'Create & Publish College'}
                </button>
              </form>
            </Surface>

            <Surface padding="md">
              <form onSubmit={handleAddCourse} className="space-y-3">
                <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                  <span>{isAr ? 'إضافة مقرر للمكتبة' : 'Add Library Course'}</span>
                </h2>
                <div>
                  <label htmlFor="admin-course-code" className="sr-only">{isAr ? 'رمز المقرر' : 'Course code'}</label>
                  <input
                    id="admin-course-code"
                    type="text"
                    placeholder="CS205"
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-tabular min-h-[42px]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-course-ar" className="sr-only">{isAr ? 'اسم المقرر بالعربية' : 'Title (AR)'}</label>
                  <input
                    id="admin-course-ar"
                    type="text"
                    required
                    placeholder={isAr ? 'اسم المقرر بالعربية' : 'Title (AR)'}
                    value={courseAr}
                    onChange={(e) => setCourseAr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[42px]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-course-en" className="sr-only">{isAr ? 'اسم المقرر بالإنجليزية' : 'Title (EN)'}</label>
                  <input
                    id="admin-course-en"
                    type="text"
                    required
                    placeholder={isAr ? 'اسم المقرر بالإنجليزية' : 'Title (EN)'}
                    value={courseEn}
                    onChange={(e) => setCourseEn(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[42px]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={addingCourse}
                    className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:bg-slate-200 disabled:text-slate-600 text-white text-xs font-semibold min-h-[44px] sm:min-h-[38px]"
                  >
                    {addingCourse ? (isAr ? 'جاري الإضافة...' : 'Adding...') : isAr ? 'إضافة المقرر' : 'Create Course'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('books')}
                    className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px] sm:min-h-[38px]"
                  >
                    {isAr ? 'إضافة كتاب للمكتبة' : 'Go to Add Book'}
                  </button>
                </div>
              </form>
            </Surface>
          </div>

          <Surface className="overflow-x-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {isAr ? 'الجامعات والكليات والمقررات المسجلة' : 'Registered Universities, Colleges & Courses'}
              </h3>
              <button
                type="button"
                disabled={syncingPalestine}
                onClick={() => void handleSyncPalestineCatalog()}
                className="px-3.5 py-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold min-h-[38px] disabled:opacity-60"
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
            {catalogFeedback && (
              <SubtleBanner tone={catalogFeedback.tone}>{catalogFeedback.message}</SubtleBanner>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#475569]">
                    {isAr ? `الجامعات (${catalog.universities.length})` : `Universities (${catalog.universities.length})`}
                  </span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void queryUniversities();
                  }}
                  className="flex gap-2"
                >
                  <label htmlFor="admin-uni-search" className="sr-only">
                    {isAr ? 'بحث في الجامعات' : 'Search universities'}
                  </label>
                  <input
                    id="admin-uni-search"
                    type="search"
                    value={uniQ}
                    onChange={(e) => setUniQ(e.target.value)}
                    placeholder={isAr ? 'استعلام عن جامعة...' : 'Query universities...'}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs bg-white min-h-[38px]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white font-semibold min-h-[38px]"
                  >
                    {isAr ? 'بحث' : 'Search'}
                  </button>
                  {uniQ && (
                    <button
                      type="button"
                      onClick={() => {
                        setUniQ('');
                        void queryUniversities('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] font-semibold min-h-[38px]"
                    >
                      {isAr ? 'مسح' : 'Clear'}
                    </button>
                  )}
                </form>
                {catalog.universities.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#475569]">
                    {isAr ? 'لا توجد جامعات مطابقة للاستعلام.' : 'No matching universities found.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9] max-h-72 overflow-y-auto">
                    {catalog.universities.map((u) => (
                      <li key={u.id} className="py-2 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#0F172A] min-w-0 truncate">{isAr ? u.name_ar : u.name_en}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[#0F766E] font-semibold">{translateEnum('status', u.status, locale)}</span>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUniId(confirmDeleteUniId === u.id ? null : u.id)}
                              aria-label={isAr ? `حذف جامعة ${u.name_ar}` : `Delete university ${u.name_en}`}
                              className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-red-50 min-h-[34px] min-w-[34px] inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {confirmDeleteUniId === u.id && (
                          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[#991B1B] font-medium">
                              {isAr ? 'تأكيد حذف الجامعة؟' : 'Confirm delete university?'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingKey === `uni-${u.id}`}
                                onClick={() => void handleDeleteUniversity(u.id)}
                                className="px-2.5 py-1 rounded bg-[#B91C1C] text-white font-semibold disabled:opacity-60"
                              >
                                {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUniId(null)}
                                className="px-2.5 py-1 rounded border border-[#CBD5E1] bg-white font-semibold"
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
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#475569]">
                    {isAr ? `المقررات (${catalog.courses.length})` : `Courses (${catalog.courses.length})`}
                  </span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void queryCourses();
                  }}
                  className="flex gap-2"
                >
                  <label htmlFor="admin-course-search" className="sr-only">
                    {isAr ? 'بحث في المقررات' : 'Search courses'}
                  </label>
                  <input
                    id="admin-course-search"
                    type="search"
                    value={courseQ}
                    onChange={(e) => setCourseQ(e.target.value)}
                    placeholder={isAr ? 'استعلام برمز المقرر أو اسمه...' : 'Query course code or title...'}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs bg-white min-h-[38px]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white font-semibold min-h-[38px]"
                  >
                    {isAr ? 'بحث' : 'Search'}
                  </button>
                  {courseQ && (
                    <button
                      type="button"
                      onClick={() => {
                        setCourseQ('');
                        void queryCourses('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] font-semibold min-h-[38px]"
                    >
                      {isAr ? 'مسح' : 'Clear'}
                    </button>
                  )}
                </form>
                {catalog.courses.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#475569]">
                    {isAr ? 'لا توجد مقررات مطابقة للاستعلام.' : 'No matching courses found.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9] max-h-72 overflow-y-auto">
                    {catalog.courses.map((c) => (
                      <li key={c.id} className="py-2 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#0F172A] min-w-0 truncate">
                            {c.code ? <span className="font-code text-[#1D4ED8] me-1.5">{c.code}</span> : null}
                            {isAr ? c.title_ar : c.title_en}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setTab('books')}
                              className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] text-xs font-semibold hover:bg-[#F8FAFC] min-h-[34px]"
                            >
                              {isAr ? '+ كتاب' : '+ Book'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCourseId(confirmDeleteCourseId === c.id ? null : c.id)}
                              aria-label={isAr ? `حذف مقرر ${c.title_ar}` : `Delete course ${c.title_en}`}
                              className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-red-50 min-h-[34px] min-w-[34px] inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {confirmDeleteCourseId === c.id && (
                          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[#991B1B] font-medium">
                              {isAr ? 'تأكيد حذف المقرر؟' : 'Confirm delete course?'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingKey === `course-${c.id}`}
                                onClick={() => void handleDeleteCourse(c.id)}
                                className="px-2.5 py-1 rounded bg-[#B91C1C] text-white font-semibold disabled:opacity-60"
                              >
                                {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCourseId(null)}
                                className="px-2.5 py-1 rounded border border-[#CBD5E1] bg-white font-semibold"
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

            <div className="pt-4 border-t border-[#E2E8F0] space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#475569]">
                  {isAr ? `الكليات المسجلة (${catalog.colleges.length})` : `Registered Colleges (${catalog.colleges.length})`}
                </span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void queryColleges();
                }}
                className="flex flex-wrap gap-2"
              >
                <label htmlFor="admin-college-uni-filter" className="sr-only">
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
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs bg-white min-h-[38px]"
                >
                  <option value="">{isAr ? 'جميع الجامعات' : 'All Universities'}</option>
                  {catalog.universities.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isAr ? u.name_ar : u.name_en}
                    </option>
                  ))}
                </select>
                <label htmlFor="admin-college-search" className="sr-only">
                  {isAr ? 'بحث في الكليات' : 'Search colleges'}
                </label>
                <input
                  id="admin-college-search"
                  type="search"
                  value={collegeQ}
                  onChange={(e) => setCollegeQ(e.target.value)}
                  placeholder={isAr ? 'استعلام باسم الكلية أو الجامعة...' : 'Query college or university name...'}
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs bg-white min-h-[38px]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white font-semibold min-h-[38px]"
                >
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
                    className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] font-semibold min-h-[38px]"
                  >
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                )}
              </form>
              {catalog.colleges.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#475569]">
                  {isAr ? 'لا توجد كليات مطابقة للاستعلام.' : 'No matching colleges found.'}
                </p>
              ) : (
                <ul className="divide-y divide-[#F1F5F9] max-h-80 overflow-y-auto grid grid-cols-1 md:grid-cols-2 md:gap-x-6">
                  {catalog.colleges.map((col) => {
                    const uniMatch = catalog.universities.find((u) => u.id === col.university_id);
                    const uniLabel = isAr
                      ? col.university_name_ar || uniMatch?.name_ar || ''
                      : col.university_name_en || uniMatch?.name_en || '';
                    return (
                      <li key={col.id} className="py-2 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-[#0F172A] truncate">
                              {isAr ? col.name_ar : col.name_en}
                            </div>
                            <div className="text-[11px] text-[#475569] truncate">
                              {uniLabel}
                              {col.program_count !== undefined && (
                                <span className="ms-2 text-[#1D4ED8] font-medium">
                                  · {isAr ? `${col.program_count} تخصصات` : `${col.program_count} programs`}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[#0F766E] font-semibold">
                              {translateEnum('status', col.status, locale)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteCollegeId(confirmDeleteCollegeId === col.id ? null : col.id)
                              }
                              aria-label={isAr ? `حذف كلية ${col.name_ar}` : `Delete college ${col.name_en}`}
                              className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-red-50 min-h-[34px] min-w-[34px] inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {confirmDeleteCollegeId === col.id && (
                          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[#991B1B] font-medium">
                              {isAr ? 'تأكيد حذف الكلية؟' : 'Confirm delete college?'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingKey === `col-${col.id}`}
                                onClick={() => void handleDeleteCollege(col.id)}
                                className="px-2.5 py-1 rounded bg-[#B91C1C] text-white font-semibold disabled:opacity-60"
                              >
                                {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCollegeId(null)}
                                className="px-2.5 py-1 rounded border border-[#CBD5E1] bg-white font-semibold"
                              >
                                {isAr ? 'إلغاء' : 'Cancel'}
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Surface>

          <AdminAcademicHierarchyV1 locale={locale} onRefreshParent={() => loadAll()} />
        </div>
      )}

      {tab === 'explore' && exploreData && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Surface className="lg:col-span-5">
            <form onSubmit={handleAddOpp} className="space-y-3">
              <h2 className="text-sm font-bold text-[#0F172A]">
                {isAr ? 'إضافة دورة أو شهادة مهنية خارجية' : 'Publish External Training / Certificate'}
              </h2>
              <div>
                <label htmlFor="admin-opp-field" className="sr-only">{isAr ? 'المجال المهني' : 'Field'}</label>
                <select
                  id="admin-opp-field"
                  value={oppFieldId}
                  onChange={(e) => setOppFieldId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
                >
                  {exploreData.fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {isAr ? f.title_ar : f.title_en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="admin-opp-type" className="sr-only">{isAr ? 'النوع' : 'Type'}</label>
                <select
                  id="admin-opp-type"
                  value={oppType}
                  onChange={(e) => setOppType(e.target.value as typeof oppType)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
                >
                  <option value="training_course">{isAr ? 'دورة تدريبية' : 'Training Course'}</option>
                  <option value="professional_certificate">{isAr ? 'شهادة مهنية' : 'Professional Certificate'}</option>
                </select>
              </div>
              <div>
                <label htmlFor="admin-opp-title-ar" className="sr-only">{isAr ? 'العنوان بالعربية' : 'Title (AR)'}</label>
                <input
                  id="admin-opp-title-ar"
                  type="text"
                  required
                  placeholder={isAr ? 'العنوان بالعربية' : 'Title (AR)'}
                  value={oppTitleAr}
                  onChange={(e) => setOppTitleAr(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[42px]"
                />
              </div>
              <div>
                <label htmlFor="admin-opp-title-en" className="sr-only">{isAr ? 'العنوان بالإنجليزية' : 'Title (EN)'}</label>
                <input
                  id="admin-opp-title-en"
                  type="text"
                  required
                  placeholder={isAr ? 'العنوان بالإنجليزية' : 'Title (EN)'}
                  value={oppTitleEn}
                  onChange={(e) => setOppTitleEn(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[42px]"
                />
              </div>
              <div>
                <label htmlFor="admin-opp-provider" className="sr-only">{isAr ? 'اسم الجهة المقدمة' : 'Provider Name'}</label>
                <input
                  id="admin-opp-provider"
                  type="text"
                  required
                  placeholder={isAr ? 'اسم الجهة المقدمة' : 'Provider Name'}
                  value={oppProvider}
                  onChange={(e) => setOppProvider(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[42px]"
                />
              </div>
              <div>
                <label htmlFor="admin-opp-url" className="sr-only">{isAr ? 'رابط الجهة الرسمية' : 'Official URL'}</label>
                <input
                  id="admin-opp-url"
                  type="url"
                  required
                  placeholder="https://example.org/course"
                  value={oppUrl}
                  onChange={(e) => setOppUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs min-h-[42px]"
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold min-h-[44px] sm:min-h-[38px]">
                {isAr ? 'نشر الفرصة' : 'Publish Opportunity'}
              </button>
            </form>
          </Surface>

          <Surface className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0F172A]">
                {isAr ? `الفرص المهنية (${exploreData.opportunities.length})` : `Published Opportunities (${exploreData.opportunities.length})`}
              </h2>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void queryExplore();
              }}
              className="flex flex-wrap gap-2 pb-2 border-b border-[#F1F5F9]"
            >
              <label htmlFor="admin-explore-search" className="sr-only">
                {isAr ? 'استعلام عن دورة أو شهادة' : 'Search opportunities'}
              </label>
              <input
                id="admin-explore-search"
                type="search"
                value={exploreQ}
                onChange={(e) => setExploreQ(e.target.value)}
                placeholder={isAr ? 'استعلام باسم الدورة أو الجهة...' : 'Query course or provider...'}
                className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs bg-white min-h-[38px]"
              />
              <select
                aria-label={isAr ? 'نوع الفرصة' : 'Opportunity type'}
                value={exploreTypeFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setExploreTypeFilter(next);
                  void queryExplore(exploreQ, next);
                }}
                className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs bg-white min-h-[38px]"
              >
                <option value="">{isAr ? 'كل الأنواع' : 'All Types'}</option>
                <option value="training_course">{isAr ? 'دورة تدريبية' : 'Training Course'}</option>
                <option value="professional_certificate">{isAr ? 'شهادة مهنية' : 'Professional Certificate'}</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold min-h-[38px]"
              >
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
                  className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold min-h-[38px]"
                >
                  {isAr ? 'مسح' : 'Clear'}
                </button>
              )}
            </form>
            <ul className="divide-y divide-[#F1F5F9] text-xs max-h-96 overflow-y-auto">
              {exploreData.opportunities.slice(0, 50).map((o) => (
                <li key={o.id} className="py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate text-[#0F172A]">
                      [{translateEnum('opportunityType', o.type, locale)}] {isAr ? o.title_ar : o.title_en}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[#475569]">{o.provider_name}</span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOppId(confirmDeleteOppId === o.id ? null : o.id)}
                        aria-label={isAr ? `حذف ${o.title_ar}` : `Delete ${o.title_en}`}
                        className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-red-50 min-h-[34px] min-w-[34px] inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {confirmDeleteOppId === o.id && (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[#991B1B] font-medium">
                        {isAr ? 'تأكيد حذف هذه الفرصة المهنية؟' : 'Confirm delete opportunity?'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteOpportunity(o.id)}
                          className="px-2.5 py-1 rounded bg-[#B91C1C] text-white font-semibold"
                        >
                          {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOppId(null)}
                          className="px-2.5 py-1 rounded border border-[#CBD5E1] bg-white font-semibold"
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
      )}

      {tab === 'requests' && (
        <Surface className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#0F172A]">
              {isAr ? `طلبات الدعم والمحتوى المفقود (${requests.length})` : `User Support & Content Requests (${requests.length})`}
            </h2>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void queryRequests();
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pb-3 border-b border-[#F1F5F9]"
          >
            <div className="lg:col-span-5 relative">
              <label htmlFor="admin-requests-search" className="sr-only">
                {isAr ? 'بحث في طلبات المستخدمين' : 'Search requests'}
              </label>
              <Search className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
              <input
                id="admin-requests-search"
                type="search"
                value={reqQ}
                onChange={(e) => setReqQ(e.target.value)}
                placeholder={isAr ? 'ابحث في الموضوع أو الوصف أو بريد الطالب...' : 'Search subject, description, or student...'}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
              />
            </div>
            <div className="lg:col-span-2">
              <select
                aria-label={isAr ? 'حالة الطلب' : 'Request status'}
                value={reqStatusFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setReqStatusFilter(next);
                  void queryRequests(reqQ, next, reqTypeFilter);
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
              >
                <option value="">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
                <option value="open">{isAr ? 'قيد الانتظار' : 'Open'}</option>
                <option value="in_review">{isAr ? 'قيد المراجعة' : 'In Review'}</option>
                <option value="resolved">{isAr ? 'تمت المعالجة' : 'Resolved'}</option>
                <option value="rejected">{isAr ? 'مرفوض' : 'Rejected'}</option>
              </select>
            </div>
            <div className="lg:col-span-2">
              <select
                aria-label={isAr ? 'نوع الطلب' : 'Request type'}
                value={reqTypeFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setReqTypeFilter(next);
                  void queryRequests(reqQ, reqStatusFilter, next);
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
              >
                <option value="">{isAr ? 'كل الأنواع' : 'All Types'}</option>
                <option value="support">{isAr ? 'دعم فني' : 'Support'}</option>
                <option value="missing_content">{isAr ? 'محتوى مفقود' : 'Missing Content'}</option>
                <option value="broken_resource">{isAr ? 'إبلاغ عن مصدر' : 'Broken Resource'}</option>
                <option value="data_export">{isAr ? 'تصدير بيانات' : 'Data Export'}</option>
                <option value="account_deletion">{isAr ? 'حذف حساب' : 'Account Deletion'}</option>
              </select>
            </div>
            <div className="lg:col-span-3 flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 px-3.5 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[42px]"
              >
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
                  className="px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold min-h-[42px]"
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
            <ul className="divide-y divide-[#F1F5F9]">
              {requests.map((r) => (
                <li key={r.id} className="py-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-[#0F172A]">{r.subject}</div>
                      <div className="text-xs text-[#475569] mt-0.5">
                        {r.full_name} ({r.email}) · {translateEnum('requestType', r.request_type, locale)} ·{' '}
                        <span className="font-semibold text-[#0F172A]">{translateEnum('status', r.status, locale)}</span>
                      </div>
                      <p className="text-xs text-[#0F172A] mt-1">{r.description}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 items-center">
                      {r.request_type === 'account_deletion' && r.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReqId(confirmDeleteReqId === r.id ? null : r.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B]"
                        >
                          {isAr ? 'حذف الحساب وتنفيذ الطلب' : 'Resolve & Delete Account'}
                        </button>
                      )}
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
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUserReqId(confirmDeleteUserReqId === r.id ? null : r.id)}
                        aria-label={isAr ? `حذف الطلب ${r.subject}` : `Delete request ${r.subject}`}
                        className="p-2 rounded-lg text-[#B91C1C] hover:bg-red-50 min-h-[36px] min-w-[36px] inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {confirmDeleteReqId === r.id && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#991B1B] font-medium">
                        {isAr
                          ? `تأكيد حذف حساب ${r.email} نهائيًا وإغلاق الطلب؟`
                          : `Confirm permanent deletion of ${r.email} and mark request resolved?`}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleUpdateRequest(r.id, 'resolved', true)}
                          className="px-3 py-1.5 rounded-lg bg-[#B91C1C] text-white font-semibold"
                        >
                          {isAr ? 'تأكيد الحذف النهائي' : 'Confirm Erase Account'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReqId(null)}
                          className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white font-semibold"
                        >
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  )}
                  {confirmDeleteUserReqId === r.id && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#991B1B] font-medium">
                        {isAr ? 'تأكيد حذف سجل هذا الطلب؟' : 'Confirm delete this request record?'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDeleteUserRequest(r.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#B91C1C] text-white font-semibold"
                        >
                          {isAr ? 'تأكيد حذف الطلب' : 'Confirm Delete Request'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUserReqId(null)}
                          className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white font-semibold"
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
        <Surface className="space-y-4 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#0F172A]">
              {isAr ? `سجل التدقيق الأمني (منقّح) (${logs.length})` : `Sanitized Security Audit Logs (${logs.length})`}
            </h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void queryAuditLogs();
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pb-3 border-b border-[#F1F5F9]"
          >
            <div className="sm:col-span-6 relative">
              <label htmlFor="admin-audit-search" className="sr-only">
                {isAr ? 'استعلام في سجل التدقيق' : 'Search audit logs'}
              </label>
              <Search className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
              <input
                id="admin-audit-search"
                type="search"
                value={auditQ}
                onChange={(e) => setAuditQ(e.target.value)}
                placeholder={isAr ? 'ابحث باسم العملية أو البريد أو معرّف الهدف...' : 'Query action, actor email, or entity ID...'}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label={isAr ? 'نوع الكيان' : 'Entity type'}
                value={auditEntityFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setAuditEntityFilter(next);
                  void queryAuditLogs(auditQ, next);
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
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
            <div className="sm:col-span-3 flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 px-3.5 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[42px]"
              >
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
                  className="px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold min-h-[42px]"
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
                      {l.entity_type}#{l.entity_id ?? '-'}
                    </td>
                    <td className="py-2.5">{l.created_at.slice(0, 19).replace('T', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Surface>
      )}
    </div>
  );
};
