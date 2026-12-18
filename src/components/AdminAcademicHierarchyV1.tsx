import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Locale,
  V1AcademicProgram,
  V1Degree,
  V1Department,
  V1Faculty,
  V1Major,
  V1SourceRow,
  V1University,
  V1VerificationStatus,
} from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateError } from '../i18n/translations';
import { SegmentedControl, SubtleBanner, Surface } from './ui/DesignSystem';

interface OverviewCounts {
  universities: number;
  verifiedUniversities?: number;
  unverifiedUniversities?: number;
  faculties: number;
  verifiedFaculties?: number;
  departments: number;
  majors: number;
  verifiedMajors?: number;
  academicDegrees: number;
  academicPrograms: number;
  activeAcademicPrograms: number;
  sources: number;
  verifiedSources: number;
}

interface VerificationReport {
  regionBreakdown: Array<{
    region: string;
    total: number;
    verified_count: number;
    unverified_count: number;
  }>;
  pendingUniversities: Array<{
    id: number;
    name_ar: string;
    name_en: string;
    region: string;
    city: string;
    governorate_ar?: string;
    institution_type?: string;
    official_website: string | null;
    source_url: string | null;
    source_note: string | null;
    verification_status: V1VerificationStatus;
    is_active: number;
    status: string;
  }>;
  pendingFaculties: Array<{
    id: number;
    university_id: number;
    name_ar: string;
    name_en: string;
    verification_status: V1VerificationStatus;
    source_url: string | null;
    is_active: number;
    status: string;
    university_name_ar: string;
    university_name_en: string;
  }>;
  pendingMajors: Array<{
    id: number;
    department_id: number;
    name_ar: string;
    name_en: string;
    verification_status: V1VerificationStatus;
    source_url: string | null;
    is_active: number;
    status: string;
    department_name_ar: string;
    faculty_name_ar: string;
    university_name_ar: string;
    university_name_en: string;
  }>;
}

interface DuplicatesResponse {
  withinUniversityDuplicates: Array<{
    normalizedName: string;
    universityId: number;
    universityNameAr: string;
    universityNameEn: string;
    count: number;
    items: Array<{
      id: number;
      name_ar: string;
      name_en: string;
      department_name_ar: string;
      department_name_en: string;
      faculty_name_ar: string;
      faculty_name_en: string;
    }>;
  }>;
  sharedAcrossUniversities: Array<{
    normalizedName: string;
    universityCount: number;
    count: number;
    sampleNameAr: string;
    sampleNameEn: string;
  }>;
  totalMajorsScanned: number;
}

const SAMPLE_CSV = `university_ar,university_en,region,city,faculty_ar,faculty_en,department_ar,department_en,major_ar,major_en,degree_code,credits,study_years,source_name,source_url
الجامعة الإسلامية بغزة,Islamic University of Gaza,gaza,Gaza City,كلية تكنولوجيا المعلومات,Faculty of Information Technology,قسم علم البيانات والذكاء الاصطناعي,Department of Data Science and AI,هندسة البيانات الضخمة,Big Data Engineering,bachelor,136,4,IUG Academic Catalog,https://www.iugaza.edu.ps`;

export const AdminAcademicHierarchyV1: React.FC<{
  locale: Locale;
  onRefreshParent: () => Promise<void>;
}> = ({ locale, onRefreshParent }) => {
  const isAr = locale === 'ar';
  const [subTab, setSubTab] = useState<'hierarchy' | 'verification' | 'sources' | 'duplicates' | 'import'>('hierarchy');
  const [overview, setOverview] = useState<OverviewCounts | null>(null);
  const [universities, setUniversities] = useState<V1University[]>([]);
  const [degrees, setDegrees] = useState<V1Degree[]>([]);
  const [programs, setPrograms] = useState<V1AcademicProgram[]>([]);
  const [sources, setSources] = useState<V1SourceRow[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicatesResponse | null>(null);
  const [verificationReport, setVerificationReport] = useState<VerificationReport | null>(null);

  const [regionFilter, setRegionFilter] = useState<string>('');
  const [progSearch, setProgSearch] = useState('');
  const [sourceStatusFilter, setSourceStatusFilter] = useState('');

  const [selUniId, setSelUniId] = useState('');
  const [faculties, setFaculties] = useState<V1Faculty[]>([]);
  const [selFacultyId, setSelFacultyId] = useState('');
  const [departments, setDepartments] = useState<V1Department[]>([]);
  const [selDeptId, setSelDeptId] = useState('');
  const [majors, setMajors] = useState<V1Major[]>([]);
  const [selMajorId, setSelMajorId] = useState('');
  const [selDegreeId, setSelDegreeId] = useState('');

  const [uniEditorMode, setUniEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [uniFormAr, setUniFormAr] = useState('');
  const [uniFormEn, setUniFormEn] = useState('');
  const [uniFormRegion, setUniFormRegion] = useState<'gaza' | 'west_bank' | 'jerusalem' | 'national'>('gaza');
  const [uniFormGovAr, setUniFormGovAr] = useState('');
  const [uniFormGovEn, setUniFormGovEn] = useState('');
  const [uniFormCity, setUniFormCity] = useState('');
  const [uniFormType, setUniFormType] = useState<'university' | 'university_college' | 'community_college'>('university');
  const [uniFormWebsite, setUniFormWebsite] = useState('');
  const [uniFormSourceUrl, setUniFormSourceUrl] = useState('');
  const [uniFormVerStatus, setUniFormVerStatus] = useState<V1VerificationStatus>('verified');

  const [editingFaculty, setEditingFaculty] = useState<V1Faculty | null>(null);
  const [editFacAr, setEditFacAr] = useState('');
  const [editFacEn, setEditFacEn] = useState('');
  const [editFacVer, setEditFacVer] = useState<V1VerificationStatus>('verified');

  const [editingDept, setEditingDept] = useState<V1Department | null>(null);
  const [editDeptAr, setEditDeptAr] = useState('');
  const [editDeptEn, setEditDeptEn] = useState('');

  const [editingMajor, setEditingMajor] = useState<V1Major | null>(null);
  const [editMajAr, setEditMajAr] = useState('');
  const [editMajEn, setEditMajEn] = useState('');
  const [editMajVer, setEditMajVer] = useState<V1VerificationStatus>('verified');

  const [newFacultyAr, setNewFacultyAr] = useState('');
  const [newFacultyEn, setNewFacultyEn] = useState('');
  const [newDeptAr, setNewDeptAr] = useState('');
  const [newDeptEn, setNewDeptEn] = useState('');
  const [newMajorAr, setNewMajorAr] = useState('');
  const [newMajorEn, setNewMajorEn] = useState('');
  const [progCredits, setProgCredits] = useState('132');
  const [progYears, setProgYears] = useState('4');
  const [progSourceName, setProgSourceName] = useState('');
  const [progSourceUrl, setProgSourceUrl] = useState('');

  const [srcProgId, setSrcProgId] = useState('');
  const [srcName, setSrcName] = useState('');
  const [srcUrl, setSrcUrl] = useState('');

  const [importFormat, setImportFormat] = useState<'csv' | 'json'>('csv');
  const [importPayload, setImportPayload] = useState('');
  const [importSourceName, setImportSourceName] = useState('Palestinian Ministry / Official Catalog');
  const [importSourceUrl, setImportSourceUrl] = useState('https://www.mohe.pna.ps');
  const [importResult, setImportResult] = useState<{
    processed: number;
    createdPrograms: number;
    skippedDuplicates: number;
    errors: Array<{ row: number; reason: string }>;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const selectedUniObj = universities.find((u) => String(u.id) === selUniId) ?? null;
  const selectedFacultyObj = faculties.find((f) => String(f.id) === selFacultyId) ?? null;
  const selectedDeptObj = departments.find((d) => String(d.id) === selDeptId) ?? null;
  const selectedMajorObj = majors.find((m) => String(m.id) === selMajorId) ?? null;

  const loadCore = async (searchQ = progSearch, region = regionFilter, uniIdOverride = selUniId) => {
    try {
      const qs = new URLSearchParams({ activeOnly: 'false', perPage: '60' });
      if (searchQ.trim()) qs.set('q', searchQ.trim());
      if (region) qs.set('region', region);
      if (uniIdOverride) qs.set('universityId', uniIdOverride);

      const uniQs = new URLSearchParams({ includeInactive: 'true', perPage: '200' });
      if (region) uniQs.set('region', region);

      const [ovRes, uRes, dRes, pRes] = await Promise.all([
        apiFetch<{ data: OverviewCounts }>('/api/v1/admin/overview'),
        apiFetch<{ data: V1University[] }>(`/api/v1/universities?${uniQs.toString()}`),
        apiFetch<{ data: V1Degree[] }>('/api/v1/academic-degrees?includeInactive=true'),
        apiFetch<{ data: V1AcademicProgram[] }>(`/api/v1/academic-programs?${qs.toString()}`),
      ]);
      setOverview(ovRes.data);
      setUniversities(uRes.data);
      setDegrees(dRes.data);
      setPrograms(pRes.data);
      if (!selDegreeId && dRes.data.length > 0) {
        const bach = dRes.data.find((d) => d.code === 'bachelor') ?? dRes.data[0];
        setSelDegreeId(String(bach.id));
      }
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    }
  };

  const loadVerificationReport = async () => {
    try {
      const res = await apiFetch<{ data: VerificationReport }>('/api/v1/admin/verification-report');
      setVerificationReport(res.data);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    }
  };

  const loadSources = async (status = sourceStatusFilter) => {
    try {
      const qs = new URLSearchParams({ perPage: '100' });
      if (status) qs.set('status', status);
      const res = await apiFetch<{ data: V1SourceRow[] }>(`/api/v1/admin/sources?${qs.toString()}`);
      setSources(res.data);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    }
  };

  const loadDuplicates = async () => {
    try {
      const res = await apiFetch<{ data: DuplicatesResponse }>('/api/v1/admin/majors/duplicates');
      setDuplicates(res.data);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    }
  };

  useEffect(() => {
    void loadCore('', '', '');
  }, []);

  useEffect(() => {
    if (subTab === 'verification') void loadVerificationReport();
    if (subTab === 'sources') void loadSources();
    if (subTab === 'duplicates') void loadDuplicates();
  }, [subTab]);

  const onSelectUni = async (nextId: string) => {
    setSelUniId(nextId);
    setSelFacultyId('');
    setSelDeptId('');
    setSelMajorId('');
    setFaculties([]);
    setDepartments([]);
    setMajors([]);
    setUniEditorMode('closed');
    if (!nextId) {
      void loadCore(progSearch, regionFilter, '');
      return;
    }
    const res = await apiFetch<{ data: V1Faculty[] }>(`/api/v1/universities/${nextId}/faculties?includeInactive=true`);
    setFaculties(res.data);
    void loadCore(progSearch, regionFilter, nextId);
  };

  const onSelectFaculty = async (nextId: string) => {
    setSelFacultyId(nextId);
    setSelDeptId('');
    setSelMajorId('');
    setDepartments([]);
    setMajors([]);
    if (!nextId) return;
    const res = await apiFetch<{ data: V1Department[] }>(`/api/v1/faculties/${nextId}/departments?includeInactive=true`);
    setDepartments(res.data);
  };

  const onSelectDept = async (nextId: string) => {
    setSelDeptId(nextId);
    setSelMajorId('');
    setMajors([]);
    if (!nextId) return;
    const res = await apiFetch<{ data: V1Major[] }>(`/api/v1/departments/${nextId}/majors?includeInactive=true`);
    setMajors(res.data);
  };

  const openCreateUniversity = () => {
    setUniEditorMode('create');
    setUniFormAr('');
    setUniFormEn('');
    setUniFormRegion((regionFilter as typeof uniFormRegion) || 'gaza');
    setUniFormGovAr('');
    setUniFormGovEn('');
    setUniFormCity('');
    setUniFormType('university');
    setUniFormWebsite('');
    setUniFormSourceUrl('');
    setUniFormVerStatus('verified');
  };

  const openEditUniversity = () => {
    if (!selectedUniObj) return;
    setUniEditorMode('edit');
    setUniFormAr(selectedUniObj.name_ar);
    setUniFormEn(selectedUniObj.name_en);
    setUniFormRegion(selectedUniObj.region);
    setUniFormGovAr(selectedUniObj.governorate_ar ?? '');
    setUniFormGovEn(selectedUniObj.governorate_en ?? '');
    setUniFormCity(selectedUniObj.city ?? '');
    setUniFormType(selectedUniObj.institution_type ?? 'university');
    setUniFormWebsite(selectedUniObj.official_website ?? '');
    setUniFormSourceUrl(selectedUniObj.source_url ?? '');
    setUniFormVerStatus(selectedUniObj.verification_status ?? 'verified');
  };

  const handleSaveUniversity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        nameAr: uniFormAr,
        nameEn: uniFormEn,
        region: uniFormRegion,
        governorateAr: uniFormGovAr,
        governorateEn: uniFormGovEn,
        city: uniFormCity,
        institutionType: uniFormType,
        officialWebsite: uniFormWebsite.trim() || null,
        sourceUrl: uniFormSourceUrl.trim() || null,
        verificationStatus: uniFormVerStatus,
        isActive: uniFormVerStatus === 'verified',
        status: uniFormVerStatus === 'verified' ? 'published' : 'draft',
      };
      if (uniEditorMode === 'edit' && selUniId) {
        await apiFetch(`/api/v1/admin/universities/${selUniId}`, { method: 'PATCH', body: payload });
        setFeedback({ tone: 'success', message: isAr ? 'تم تحديث بيانات الجامعة بنجاح.' : 'University updated successfully.' });
      } else {
        const res = await apiFetch<{ id: number }>('/api/v1/admin/universities', { method: 'POST', body: payload });
        setSelUniId(String(res.id));
        setFeedback({ tone: 'success', message: isAr ? 'تمت إضافة المؤسسة إلى الدليل الموحد.' : 'Institution added to directory.' });
      }
      setUniEditorMode('closed');
      await Promise.all([loadCore(), onRefreshParent()]);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleUniversityActive = async () => {
    if (!selectedUniObj || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const nextActive = !(selectedUniObj.is_active === 1);
      await apiFetch(`/api/v1/admin/universities/${selectedUniObj.id}`, {
        method: 'PATCH',
        body: {
          isActive: nextActive,
          status: nextActive ? 'published' : 'draft',
        },
      });
      await Promise.all([loadCore(), onRefreshParent()]);
      setFeedback({
        tone: 'success',
        message: nextActive ? (isAr ? 'تم تفعيل الجامعة للطلبة.' : 'University activated.') : isAr ? 'تم تعطيل الجامعة.' : 'University disabled.',
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selUniId || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ id: number }>('/api/v1/admin/faculties', {
        method: 'POST',
        body: { universityId: Number(selUniId), nameAr: newFacultyAr, nameEn: newFacultyEn },
      });
      setNewFacultyAr('');
      setNewFacultyEn('');
      const fRes = await apiFetch<{ data: V1Faculty[] }>(`/api/v1/universities/${selUniId}/faculties?includeInactive=true`);
      setFaculties(fRes.data);
      setSelFacultyId(String(res.id));
      await Promise.all([loadCore(), onRefreshParent()]);
      setFeedback({ tone: 'success', message: isAr ? 'تمت إضافة الكلية في الهيكل الموحد.' : 'Faculty added to academic hierarchy.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFaculty || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/v1/admin/faculties/${editingFaculty.id}`, {
        method: 'PATCH',
        body: {
          nameAr: editFacAr,
          nameEn: editFacEn,
          verificationStatus: editFacVer,
          isActive: editFacVer === 'verified',
          status: editFacVer === 'verified' ? 'published' : 'draft',
        },
      });
      setEditingFaculty(null);
      if (selUniId) {
        const fRes = await apiFetch<{ data: V1Faculty[] }>(`/api/v1/universities/${selUniId}/faculties?includeInactive=true`);
        setFaculties(fRes.data);
      }
      await Promise.all([loadCore(), onRefreshParent()]);
      setFeedback({ tone: 'success', message: isAr ? 'تم تعديل الكلية بنجاح.' : 'Faculty updated.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFaculty = async (fac: V1Faculty) => {
    if (busy) return;
    setBusy(true);
    try {
      const nextActive = !(fac.is_active === 1);
      await apiFetch(`/api/v1/admin/faculties/${fac.id}`, {
        method: 'PATCH',
        body: { isActive: nextActive, status: nextActive ? 'published' : 'draft' },
      });
      if (selUniId) {
        const fRes = await apiFetch<{ data: V1Faculty[] }>(`/api/v1/universities/${selUniId}/faculties?includeInactive=true`);
        setFaculties(fRes.data);
      }
      await Promise.all([loadCore(), onRefreshParent()]);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selFacultyId || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ id: number }>('/api/v1/admin/departments', {
        method: 'POST',
        body: { facultyId: Number(selFacultyId), nameAr: newDeptAr, nameEn: newDeptEn },
      });
      setNewDeptAr('');
      setNewDeptEn('');
      const dRes = await apiFetch<{ data: V1Department[] }>(`/api/v1/faculties/${selFacultyId}/departments?includeInactive=true`);
      setDepartments(dRes.data);
      setSelDeptId(String(res.id));
      await loadCore();
      setFeedback({ tone: 'success', message: isAr ? 'تمت إضافة القسم العلمي.' : 'Academic department created.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDept || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/v1/admin/departments/${editingDept.id}`, {
        method: 'PATCH',
        body: { nameAr: editDeptAr, nameEn: editDeptEn },
      });
      setEditingDept(null);
      if (selFacultyId) {
        const dRes = await apiFetch<{ data: V1Department[] }>(`/api/v1/faculties/${selFacultyId}/departments?includeInactive=true`);
        setDepartments(dRes.data);
      }
      await loadCore();
      setFeedback({ tone: 'success', message: isAr ? 'تم تعديل القسم العلمي.' : 'Department updated.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateMajor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selDeptId || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ id: number }>('/api/v1/admin/majors', {
        method: 'POST',
        body: { departmentId: Number(selDeptId), nameAr: newMajorAr, nameEn: newMajorEn },
      });
      setNewMajorAr('');
      setNewMajorEn('');
      const mRes = await apiFetch<{ data: V1Major[] }>(`/api/v1/departments/${selDeptId}/majors?includeInactive=true`);
      setMajors(mRes.data);
      setSelMajorId(String(res.id));
      await loadCore();
      setFeedback({ tone: 'success', message: isAr ? 'تمت إضافة التخصص داخل القسم.' : 'Major added to department.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditMajor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMajor || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/v1/admin/majors/${editingMajor.id}`, {
        method: 'PATCH',
        body: {
          nameAr: editMajAr,
          nameEn: editMajEn,
          verificationStatus: editMajVer,
          isActive: editMajVer === 'verified',
          status: editMajVer === 'verified' ? 'published' : 'draft',
        },
      });
      setEditingMajor(null);
      if (selDeptId) {
        const mRes = await apiFetch<{ data: V1Major[] }>(`/api/v1/departments/${selDeptId}/majors?includeInactive=true`);
        setMajors(mRes.data);
      }
      await Promise.all([loadCore(), onRefreshParent()]);
      setFeedback({ tone: 'success', message: isAr ? 'تم تحديث بيانات التخصص.' : 'Major updated.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMajor = async (maj: V1Major) => {
    if (busy) return;
    setBusy(true);
    try {
      const nextActive = !(maj.is_active === 1);
      await apiFetch(`/api/v1/admin/majors/${maj.id}`, {
        method: 'PATCH',
        body: { isActive: nextActive, status: nextActive ? 'published' : 'draft' },
      });
      if (selDeptId) {
        const mRes = await apiFetch<{ data: V1Major[] }>(`/api/v1/departments/${selDeptId}/majors?includeInactive=true`);
        setMajors(mRes.data);
      }
      await Promise.all([loadCore(), onRefreshParent()]);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selUniId || !selMajorId || !selDegreeId || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/v1/admin/academic-programs', {
        method: 'POST',
        body: {
          universityId: Number(selUniId),
          majorId: Number(selMajorId),
          academicDegreeId: Number(selDegreeId),
          totalCredits: progCredits ? Number(progCredits) : null,
          studyYears: progYears ? Number(progYears) : null,
          sourceName: progSourceName.trim() || undefined,
          sourceUrl: progSourceUrl.trim() || undefined,
        },
      });
      setProgSourceName('');
      setProgSourceUrl('');
      await Promise.all([loadCore(), onRefreshParent()]);
      setFeedback({ tone: 'success', message: isAr ? 'تم إنشاء البرنامج الأكاديمي وربطه بالدرجة.' : 'Academic program created and linked.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleProgram = async (progId: number) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/v1/admin/academic-programs/${progId}/toggle`, { method: 'PATCH' });
      await loadCore();
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    }
  };

  const handleDeleteProgram = async (progId: number) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/v1/admin/academic-programs/${progId}`, { method: 'DELETE' });
      await Promise.all([loadCore(), onRefreshParent()]);
      setFeedback({ tone: 'success', message: isAr ? 'تم حذف البرنامج الأكاديمي.' : 'Academic program deleted.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    }
  };

  const handleApproveEntity = async (entityType: 'university' | 'faculty' | 'major', entityId: number) => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/v1/admin/verification/approve', {
        method: 'POST',
        body: { entityType, entityId, verificationStatus: 'verified' },
      });
      await Promise.all([loadVerificationReport(), loadCore(), onRefreshParent()]);
      setFeedback({ tone: 'success', message: isAr ? 'تم التحقق والاعتماد وإتاحة السجل للطلبة.' : 'Record verified and published to students.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSourceStatus = async (sourceId: number, verificationStatus: 'verified' | 'needs_update') => {
    setFeedback(null);
    try {
      await apiFetch(`/api/v1/admin/sources/${sourceId}`, {
        method: 'PATCH',
        body: { verificationStatus },
      });
      await Promise.all([loadSources(), loadCore()]);
      setFeedback({ tone: 'success', message: isAr ? 'تم تحديث حالة توثيق المصدر.' : 'Source verification updated.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcProgId || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/v1/admin/sources', {
        method: 'POST',
        body: {
          academicProgramId: Number(srcProgId),
          sourceName: srcName,
          sourceUrl: srcUrl,
          verificationStatus: 'verified',
        },
      });
      setSrcName('');
      setSrcUrl('');
      await Promise.all([loadSources(), loadCore()]);
      setFeedback({ tone: 'success', message: isAr ? 'تم توثيق وإضافة المصدر الرسمي.' : 'Official source verified and linked.' });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    setImportResult(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        data: {
          processed: number;
          createdPrograms: number;
          skippedDuplicates: number;
          errors: Array<{ row: number; reason: string }>;
        };
      }>('/api/v1/admin/catalog/import', {
        method: 'POST',
        body: {
          format: importFormat,
          payload: importPayload,
          defaultSourceName: importSourceName,
          defaultSourceUrl: importSourceUrl,
        },
      });
      setImportResult(res.data);
      await Promise.all([loadCore(), onRefreshParent()]);
      setFeedback({
        tone: 'success',
        message: isAr
          ? `اكتمل الاستيراد: معالجة ${res.data.processed} صف، إضافة ${res.data.createdPrograms} برنامج، تخطي ${res.data.skippedDuplicates} مكرر.`
          : `Import completed: ${res.data.processed} processed, ${res.data.createdPrograms} created, ${res.data.skippedDuplicates} duplicates skipped.`,
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof ApiError ? translateError(locale, err.code) : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportFormat(file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv');
    setImportPayload(text);
  };

  const regionText = (r: string) => {
    if (r === 'gaza') return isAr ? 'غزة' : 'Gaza';
    if (r === 'west_bank') return isAr ? 'الضفة' : 'WB';
    if (r === 'jerusalem') return isAr ? 'القدس' : 'Jerusalem';
    return isAr ? 'وطنية' : 'Nat';
  };

  return (
    <Surface className="d-flex flex-column gap-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 pb-3 border-bottom">
        <div>
          <h3 className="fs-6 fw-bold mb-1 d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
            <Layers size={16} style={{ color: '#1D4ED8' }} aria-hidden="true" />
            <span>
              {isAr
                ? 'حوكمة النظام الأكاديمي الفلسطيني الموحد (/api/v1)'
                : 'Palestinian Academic Hierarchy Governance (/api/v1)'}
            </span>
          </h3>
          <p className="small text-secondary mb-0">
            {isAr
              ? 'إدارة الجامعات (غزة، الضفة، القدس، الوطنية)، الكليات، التخصصات، مراجعة السجلات غير المكتملة، المصادر الرسمية، وكشف التكرار.'
              : 'Manage Palestinian universities (Gaza, West Bank, Jerusalem, National), colleges, majors, verification queue, sources, duplicates & import.'}
          </p>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="btn-masar-outline"
            style={{ minHeight: '34px', color: '#1E40AF' }}
          >
            <ExternalLink size={14} aria-hidden="true" />
            <span>{isAr ? 'توثيق API التفاعلي' : 'API Explorer'}</span>
          </a>
          <a
            href="/api/v1/catalog/export?format=json"
            target="_blank"
            rel="noreferrer"
            className="btn-masar-outline"
            style={{ minHeight: '34px' }}
          >
            <span>{isAr ? 'تصدير JSON' : 'Export JSON'}</span>
          </a>
          <SegmentedControl
            value={subTab}
            onChange={(v) => setSubTab(v as typeof subTab)}
            options={[
              { id: 'hierarchy', label: isAr ? 'الهيكل والبرامج' : 'Hierarchy & Programs' },
              { id: 'verification', label: isAr ? 'المراجعة والتحقق' : 'Review & Verify' },
              { id: 'sources', label: isAr ? 'المصادر الرسمية' : 'Sources' },
              { id: 'duplicates', label: isAr ? 'كشف التكرار' : 'Duplicates' },
              { id: 'import', label: isAr ? 'استيراد CSV/JSON' : 'CSV/JSON Import' },
            ]}
          />
        </div>
      </div>

      {overview && (
        <div className="row g-2">
          {(
            [
              [`${overview.verifiedUniversities ?? overview.universities}/${overview.universities}`, isAr ? 'مؤسسات موثقة' : 'Verified Unis'],
              [overview.unverifiedUniversities ?? 0, isAr ? 'معلّقة / غير مكتملة' : 'Unverified Unis'],
              [overview.verifiedFaculties ?? overview.faculties, isAr ? 'الكليات' : 'Faculties'],
              [overview.departments, isAr ? 'الأقسام' : 'Departments'],
              [overview.verifiedMajors ?? overview.majors, isAr ? 'التخصصات' : 'Majors'],
              [overview.academicDegrees, isAr ? 'الدرجات' : 'Degrees'],
              [`${overview.activeAcademicPrograms}/${overview.academicPrograms}`, isAr ? 'برامج مفعّلة' : 'Active Programs'],
              [`${overview.verifiedSources}/${overview.sources}`, isAr ? 'مصادر موثقة' : 'Verified Sources'],
            ] as const
          ).map(([val, lbl]) => (
            <div key={lbl} className="col-6 col-sm-3 col-xl">
              <div className="masar-surface-subtle p-2 h-100">
                <div className="text-secondary text-truncate" style={{ fontSize: '0.6875rem' }}>
                  {lbl}
                </div>
                <div className="fs-6 fw-bold font-tabular mt-1" style={{ color: '#0F172A' }}>
                  {val}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {feedback && <SubtleBanner tone={feedback.tone}>{feedback.message}</SubtleBanner>}

      {subTab === 'hierarchy' && (
        <div className="d-flex flex-column gap-4">
          {uniEditorMode !== 'closed' && (
            <form
              onSubmit={handleSaveUniversity}
              className="p-3 rounded-3 border d-flex flex-column gap-3"
              style={{ borderColor: '#BFDBFE', backgroundColor: '#EFF6FF' }}
            >
              <div className="d-flex align-items-center justify-content-between gap-2">
                <div className="small fw-bold" style={{ color: '#0F172A' }}>
                  {uniEditorMode === 'edit'
                    ? isAr
                      ? `تعديل مؤسسة: ${selectedUniObj?.name_ar}`
                      : `Edit Institution: ${selectedUniObj?.name_en}`
                    : isAr
                    ? 'إضافة جامعة أو كلية فلسطينية جديدة'
                    : 'Add New Palestinian University / College'}
                </div>
                <button
                  type="button"
                  onClick={() => setUniEditorMode('closed')}
                  className="btn-masar-outline"
                  style={{ minWidth: '34px', minHeight: '34px', padding: '0.25rem' }}
                  aria-label={isAr ? 'إغلاق نموذج الجامعة' : 'Close university form'}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="row g-2">
                <div className="col-12 col-sm-6 col-lg-3">
                  <input
                    type="text"
                    required
                    value={uniFormAr}
                    onChange={(e) => setUniFormAr(e.target.value)}
                    placeholder={isAr ? 'اسم الجامعة (بالعربية)' : 'University Name (AR)'}
                    className="masar-input"
                    style={{ fontSize: '0.8125rem' }}
                  />
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={uniFormEn}
                    onChange={(e) => setUniFormEn(e.target.value)}
                    placeholder="University Name (EN)"
                    className="masar-input"
                    style={{ fontSize: '0.8125rem' }}
                  />
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                  <select
                    aria-label={isAr ? 'المنطقة' : 'Region'}
                    value={uniFormRegion}
                    onChange={(e) => setUniFormRegion(e.target.value as typeof uniFormRegion)}
                    className="masar-select"
                    style={{ fontSize: '0.8125rem' }}
                  >
                    <option value="gaza">{isAr ? 'قطاع غزة' : 'Gaza Strip'}</option>
                    <option value="west_bank">{isAr ? 'الضفة الغربية' : 'West Bank'}</option>
                    <option value="jerusalem">{isAr ? 'القدس' : 'Jerusalem'}</option>
                    <option value="national">{isAr ? 'وطنية / مفتوحة' : 'National / Open'}</option>
                  </select>
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                  <select
                    aria-label={isAr ? 'نوع المؤسسة' : 'Institution Type'}
                    value={uniFormType}
                    onChange={(e) => setUniFormType(e.target.value as typeof uniFormType)}
                    className="masar-select"
                    style={{ fontSize: '0.8125rem' }}
                  >
                    <option value="university">{isAr ? 'جامعة' : 'University'}</option>
                    <option value="university_college">{isAr ? 'كلية جامعية' : 'University College'}</option>
                    <option value="community_college">{isAr ? 'كلية متوسطة / مجتمع' : 'Community / Technical College'}</option>
                  </select>
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                  <input
                    type="text"
                    value={uniFormGovAr}
                    onChange={(e) => setUniFormGovAr(e.target.value)}
                    placeholder={isAr ? 'المحافظة (عربي)' : 'Governorate (AR)'}
                    className="masar-input"
                    style={{ fontSize: '0.8125rem' }}
                  />
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                  <input
                    type="text"
                    value={uniFormCity}
                    onChange={(e) => setUniFormCity(e.target.value)}
                    placeholder={isAr ? 'المدينة' : 'City'}
                    className="masar-input"
                    style={{ fontSize: '0.8125rem' }}
                  />
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                  <input
                    type="url"
                    dir="ltr"
                    value={uniFormWebsite}
                    onChange={(e) => setUniFormWebsite(e.target.value)}
                    placeholder={isAr ? 'الموقع الرسمي https://...' : 'Official Website https://...'}
                    className="masar-input"
                    style={{ fontSize: '0.8125rem' }}
                  />
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                  <select
                    aria-label={isAr ? 'حالة التحقق' : 'Verification Status'}
                    value={uniFormVerStatus}
                    onChange={(e) => setUniFormVerStatus(e.target.value as V1VerificationStatus)}
                    className="masar-select"
                    style={{ fontSize: '0.8125rem' }}
                  >
                    <option value="verified">{isAr ? 'موثقة ومتاحة للطلبة' : 'Verified (Visible to Students)'}</option>
                    <option value="pending_review">{isAr ? 'قيد المراجعة (مخفية)' : 'Pending Review (Hidden)'}</option>
                    <option value="incomplete">{isAr ? 'بيانات غير مكتملة (مخفية)' : 'Incomplete (Hidden)'}</option>
                  </select>
                </div>
              </div>
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <input
                  type="url"
                  dir="ltr"
                  value={uniFormSourceUrl}
                  onChange={(e) => setUniFormSourceUrl(e.target.value)}
                  placeholder={isAr ? 'رابط مصدر التوثيق (اختياري) https://...' : 'Verification Source URL (optional)'}
                  className="masar-input flex-grow-1"
                  style={{ minWidth: '240px', width: 'auto', fontSize: '0.8125rem' }}
                />
                <button type="submit" disabled={busy} className="btn-masar-primary">
                  {busy ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ بيانات المؤسسة' : 'Save Institution'}
                </button>
              </div>
            </form>
          )}

          {editingFaculty && (
            <form onSubmit={handleSaveEditFaculty} className="masar-surface-subtle p-3 d-flex flex-wrap align-items-center gap-2">
              <span className="small fw-bold" style={{ color: '#0F172A' }}>
                {isAr ? 'تعديل الكلية:' : 'Edit Faculty:'}
              </span>
              <input
                type="text"
                required
                value={editFacAr}
                onChange={(e) => setEditFacAr(e.target.value)}
                className="masar-input flex-grow-1"
                style={{ minWidth: '160px', width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
              />
              <input
                type="text"
                required
                dir="ltr"
                value={editFacEn}
                onChange={(e) => setEditFacEn(e.target.value)}
                className="masar-input flex-grow-1"
                style={{ minWidth: '160px', width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
              />
              <select
                value={editFacVer}
                onChange={(e) => setEditFacVer(e.target.value as V1VerificationStatus)}
                className="masar-select"
                style={{ width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
              >
                <option value="verified">{isAr ? 'موثقة ومتاحة' : 'Verified'}</option>
                <option value="pending_review">{isAr ? 'قيد المراجعة' : 'Pending Review'}</option>
                <option value="incomplete">{isAr ? 'غير مكتملة' : 'Incomplete'}</option>
              </select>
              <button type="submit" disabled={busy} className="btn-masar-primary" style={{ minHeight: '38px' }}>
                {isAr ? 'حفظ' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setEditingFaculty(null)}
                className="btn-masar-outline"
                style={{ minHeight: '38px' }}
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            </form>
          )}

          {editingDept && (
            <form onSubmit={handleSaveEditDepartment} className="masar-surface-subtle p-3 d-flex flex-wrap align-items-center gap-2">
              <span className="small fw-bold" style={{ color: '#0F172A' }}>
                {isAr ? 'تعديل القسم:' : 'Edit Department:'}
              </span>
              <input
                type="text"
                required
                value={editDeptAr}
                onChange={(e) => setEditDeptAr(e.target.value)}
                className="masar-input flex-grow-1"
                style={{ minWidth: '160px', width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
              />
              <input
                type="text"
                required
                dir="ltr"
                value={editDeptEn}
                onChange={(e) => setEditDeptEn(e.target.value)}
                className="masar-input flex-grow-1"
                style={{ minWidth: '160px', width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
              />
              <button type="submit" disabled={busy} className="btn-masar-primary" style={{ minHeight: '38px' }}>
                {isAr ? 'حفظ' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setEditingDept(null)}
                className="btn-masar-outline"
                style={{ minHeight: '38px' }}
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            </form>
          )}

          {editingMajor && (
            <form onSubmit={handleSaveEditMajor} className="masar-surface-subtle p-3 d-flex flex-wrap align-items-center gap-2">
              <span className="small fw-bold" style={{ color: '#0F172A' }}>
                {isAr ? 'تعديل التخصص:' : 'Edit Major:'}
              </span>
              <input
                type="text"
                required
                value={editMajAr}
                onChange={(e) => setEditMajAr(e.target.value)}
                className="masar-input flex-grow-1"
                style={{ minWidth: '160px', width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
              />
              <input
                type="text"
                required
                dir="ltr"
                value={editMajEn}
                onChange={(e) => setEditMajEn(e.target.value)}
                className="masar-input flex-grow-1"
                style={{ minWidth: '160px', width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
              />
              <select
                value={editMajVer}
                onChange={(e) => setEditMajVer(e.target.value as V1VerificationStatus)}
                className="masar-select"
                style={{ width: 'auto', minHeight: '38px', fontSize: '0.8125rem' }}
              >
                <option value="verified">{isAr ? 'موثق ومتاح' : 'Verified'}</option>
                <option value="pending_review">{isAr ? 'قيد المراجعة' : 'Pending Review'}</option>
                <option value="incomplete">{isAr ? 'غير مكتمل' : 'Incomplete'}</option>
              </select>
              <button type="submit" disabled={busy} className="btn-masar-teal" style={{ minHeight: '38px' }}>
                {isAr ? 'حفظ' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setEditingMajor(null)}
                className="btn-masar-outline"
                style={{ minHeight: '38px' }}
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            </form>
          )}

          <div className="row g-3">
            {/* Step 1: University + Add Faculty */}
            <div className="col-12 col-md-6 col-xl-3">
              <div className="masar-surface-subtle p-3 h-100 d-flex flex-column gap-2">
                <div className="d-flex align-items-center justify-content-between gap-2">
                  <div className="small fw-bold d-flex align-items-center gap-1" style={{ color: '#0F172A' }}>
                    <Building2 size={14} style={{ color: '#1D4ED8' }} aria-hidden="true" />
                    <span>{isAr ? '1. الجامعة والكلية' : '1. University & Faculty'}</span>
                  </div>
                  <div className="d-flex align-items-center gap-1">
                    <button
                      type="button"
                      onClick={openCreateUniversity}
                      className="btn-masar-outline"
                      style={{
                        minHeight: '28px',
                        padding: '0.2rem 0.5rem',
                        backgroundColor: '#EFF6FF',
                        color: '#1D4ED8',
                        borderColor: '#BFDBFE',
                      }}
                    >
                      <Plus size={12} />
                      <span>{isAr ? 'جامعة' : 'Uni'}</span>
                    </button>
                    {selectedUniObj && (
                      <>
                        <button
                          type="button"
                          onClick={openEditUniversity}
                          title={isAr ? 'تعديل الجامعة' : 'Edit University'}
                          className="btn-masar-outline"
                          style={{ minWidth: '28px', minHeight: '28px', padding: '0.25rem' }}
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleUniversityActive()}
                          title={isAr ? 'تفعيل / تعطيل الجامعة' : 'Toggle University'}
                          className="btn-masar-outline"
                          style={{
                            minWidth: '28px',
                            minHeight: '28px',
                            padding: '0.25rem',
                            backgroundColor: selectedUniObj.is_active === 1 ? '#ECFDF5' : '#F1F5F9',
                            borderColor: selectedUniObj.is_active === 1 ? '#A7F3D0' : '#CBD5E1',
                            color: selectedUniObj.is_active === 1 ? '#0F766E' : '#475569',
                          }}
                        >
                          <Power size={12} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <select
                  aria-label={isAr ? 'تصفية المنطقة' : 'Filter region'}
                  value={regionFilter}
                  onChange={(e) => {
                    setRegionFilter(e.target.value);
                    void loadCore(progSearch, e.target.value);
                  }}
                  className="masar-select"
                  style={{ minHeight: '38px', fontSize: '0.75rem' }}
                >
                  <option value="">{isAr ? 'كل المناطق (غزة، الضفة، القدس، الوطنية)' : 'All Regions'}</option>
                  <option value="gaza">{isAr ? 'قطاع غزة' : 'Gaza Strip'}</option>
                  <option value="west_bank">{isAr ? 'الضفة الغربية' : 'West Bank'}</option>
                  <option value="jerusalem">{isAr ? 'القدس' : 'Jerusalem'}</option>
                  <option value="national">{isAr ? 'وطنية / مفتوحة' : 'National / Open'}</option>
                </select>
                <select
                  aria-label={isAr ? 'اختر الجامعة' : 'Select University'}
                  value={selUniId}
                  onChange={(e) => void onSelectUni(e.target.value)}
                  className="masar-select"
                  style={{ minHeight: '38px', fontSize: '0.75rem' }}
                >
                  <option value="">{isAr ? 'اختر الجامعة...' : 'Select University...'}</option>
                  {universities.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isAr ? u.name_ar : u.name_en} ({regionText(u.region)}
                      {u.verification_status && u.verification_status !== 'verified' ? ' · غير مكتمل' : ''})
                    </option>
                  ))}
                </select>
                <form onSubmit={handleCreateFaculty} className="d-flex flex-column gap-2 pt-2 border-top mt-auto">
                  <input
                    type="text"
                    required
                    disabled={!selUniId}
                    value={newFacultyAr}
                    onChange={(e) => setNewFacultyAr(e.target.value)}
                    placeholder={isAr ? 'كلية جديدة (عربي)' : 'New Faculty (AR)'}
                    className="masar-input"
                    style={{ minHeight: '36px', fontSize: '0.75rem' }}
                  />
                  <input
                    type="text"
                    required
                    disabled={!selUniId}
                    value={newFacultyEn}
                    onChange={(e) => setNewFacultyEn(e.target.value)}
                    placeholder={isAr ? 'كلية جديدة (EN)' : 'New Faculty (EN)'}
                    className="masar-input"
                    style={{ minHeight: '36px', fontSize: '0.75rem' }}
                  />
                  <button
                    type="submit"
                    disabled={!selUniId || busy}
                    className="btn-masar-primary w-100"
                    style={{ minHeight: '36px' }}
                  >
                    <Plus size={14} />
                    <span>{isAr ? 'إضافة كلية' : 'Add Faculty'}</span>
                  </button>
                </form>
              </div>
            </div>

            {/* Step 2: Faculty + Add Department */}
            <div className="col-12 col-md-6 col-xl-3">
              <div className="masar-surface-subtle p-3 h-100 d-flex flex-column gap-2">
                <div className="d-flex align-items-center justify-content-between gap-2">
                  <div className="small fw-bold" style={{ color: '#0F172A' }}>
                    {isAr ? '2. الكلية والقسم العلمي' : '2. Faculty & Department'}
                  </div>
                  {selectedFacultyObj && (
                    <div className="d-flex align-items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFaculty(selectedFacultyObj);
                          setEditFacAr(selectedFacultyObj.name_ar);
                          setEditFacEn(selectedFacultyObj.name_en);
                          setEditFacVer(selectedFacultyObj.verification_status ?? 'verified');
                        }}
                        title={isAr ? 'تعديل الكلية' : 'Edit Faculty'}
                        className="btn-masar-outline"
                        style={{ minWidth: '28px', minHeight: '28px', padding: '0.25rem' }}
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleFaculty(selectedFacultyObj)}
                        title={isAr ? 'تفعيل / تعطيل الكلية' : 'Toggle Faculty'}
                        className="btn-masar-outline"
                        style={{
                          minWidth: '28px',
                          minHeight: '28px',
                          padding: '0.25rem',
                          backgroundColor: selectedFacultyObj.is_active === 1 ? '#ECFDF5' : '#F1F5F9',
                          borderColor: selectedFacultyObj.is_active === 1 ? '#A7F3D0' : '#CBD5E1',
                          color: selectedFacultyObj.is_active === 1 ? '#0F766E' : '#475569',
                        }}
                      >
                        <Power size={12} />
                      </button>
                    </div>
                  )}
                </div>
                <select
                  aria-label={isAr ? 'اختر الكلية' : 'Select Faculty'}
                  disabled={!selUniId}
                  value={selFacultyId}
                  onChange={(e) => void onSelectFaculty(e.target.value)}
                  className="masar-select"
                  style={{ minHeight: '38px', fontSize: '0.75rem' }}
                >
                  <option value="">{isAr ? 'اختر الكلية...' : 'Select Faculty...'}</option>
                  {faculties.map((f) => (
                    <option key={f.id} value={f.id}>
                      {isAr ? f.name_ar : f.name_en} ({f.departments_count})
                      {f.is_active === 0 ? (isAr ? ' · معطلة' : ' · Disabled') : ''}
                    </option>
                  ))}
                </select>
                <form onSubmit={handleCreateDepartment} className="d-flex flex-column gap-2 pt-2 border-top mt-auto">
                  <input
                    type="text"
                    required
                    disabled={!selFacultyId}
                    value={newDeptAr}
                    onChange={(e) => setNewDeptAr(e.target.value)}
                    placeholder={isAr ? 'قسم جديد (عربي)' : 'New Department (AR)'}
                    className="masar-input"
                    style={{ minHeight: '36px', fontSize: '0.75rem' }}
                  />
                  <input
                    type="text"
                    required
                    disabled={!selFacultyId}
                    value={newDeptEn}
                    onChange={(e) => setNewDeptEn(e.target.value)}
                    placeholder={isAr ? 'قسم جديد (EN)' : 'New Department (EN)'}
                    className="masar-input"
                    style={{ minHeight: '36px', fontSize: '0.75rem' }}
                  />
                  <button
                    type="submit"
                    disabled={!selFacultyId || busy}
                    className="btn-masar-primary w-100"
                    style={{ minHeight: '36px' }}
                  >
                    <Plus size={14} />
                    <span>{isAr ? 'إضافة قسم علمي' : 'Add Department'}</span>
                  </button>
                </form>
              </div>
            </div>

            {/* Step 3: Department + Add Major */}
            <div className="col-12 col-md-6 col-xl-3">
              <div className="masar-surface-subtle p-3 h-100 d-flex flex-column gap-2">
                <div className="d-flex align-items-center justify-content-between gap-2">
                  <div className="small fw-bold" style={{ color: '#0F172A' }}>
                    {isAr ? '3. القسم والتخصص' : '3. Department & Major'}
                  </div>
                  {selectedDeptObj && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDept(selectedDeptObj);
                        setEditDeptAr(selectedDeptObj.name_ar);
                        setEditDeptEn(selectedDeptObj.name_en);
                      }}
                      title={isAr ? 'تعديل القسم' : 'Edit Department'}
                      className="btn-masar-outline"
                      style={{ minWidth: '28px', minHeight: '28px', padding: '0.25rem' }}
                    >
                      <Pencil size={12} />
                    </button>
                  )}
                </div>
                <select
                  aria-label={isAr ? 'اختر القسم' : 'Select Department'}
                  disabled={!selFacultyId}
                  value={selDeptId}
                  onChange={(e) => void onSelectDept(e.target.value)}
                  className="masar-select"
                  style={{ minHeight: '38px', fontSize: '0.75rem' }}
                >
                  <option value="">{isAr ? 'اختر القسم...' : 'Select Department...'}</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {isAr ? d.name_ar : d.name_en} ({d.majors_count})
                    </option>
                  ))}
                </select>
                <form onSubmit={handleCreateMajor} className="d-flex flex-column gap-2 pt-2 border-top mt-auto">
                  <input
                    type="text"
                    required
                    disabled={!selDeptId}
                    value={newMajorAr}
                    onChange={(e) => setNewMajorAr(e.target.value)}
                    placeholder={isAr ? 'تخصص جديد (عربي)' : 'New Major (AR)'}
                    className="masar-input"
                    style={{ minHeight: '36px', fontSize: '0.75rem' }}
                  />
                  <input
                    type="text"
                    required
                    disabled={!selDeptId}
                    value={newMajorEn}
                    onChange={(e) => setNewMajorEn(e.target.value)}
                    placeholder={isAr ? 'تخصص جديد (EN)' : 'New Major (EN)'}
                    className="masar-input"
                    style={{ minHeight: '36px', fontSize: '0.75rem' }}
                  />
                  <button
                    type="submit"
                    disabled={!selDeptId || busy}
                    className="btn-masar-teal w-100"
                    style={{ minHeight: '36px' }}
                  >
                    <Plus size={14} />
                    <span>{isAr ? 'إضافة تخصص' : 'Add Major'}</span>
                  </button>
                </form>
              </div>
            </div>

            {/* Step 4: Link Major -> AcademicProgram + Degree + Official Source */}
            <div className="col-12 col-md-6 col-xl-3">
              <form onSubmit={handleCreateProgram} className="masar-surface-subtle p-3 h-100 d-flex flex-column gap-2">
                <div className="d-flex align-items-center justify-content-between gap-2">
                  <div className="small fw-bold" style={{ color: '#0F172A' }}>
                    {isAr ? '4. التخصص والبرنامج' : '4. Major & Program'}
                  </div>
                  {selectedMajorObj && (
                    <div className="d-flex align-items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMajor(selectedMajorObj);
                          setEditMajAr(selectedMajorObj.name_ar);
                          setEditMajEn(selectedMajorObj.name_en);
                          setEditMajVer(selectedMajorObj.verification_status ?? 'verified');
                        }}
                        title={isAr ? 'تعديل التخصص' : 'Edit Major'}
                        className="btn-masar-outline"
                        style={{ minWidth: '28px', minHeight: '28px', padding: '0.25rem' }}
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleMajor(selectedMajorObj)}
                        title={isAr ? 'تفعيل / تعطيل التخصص' : 'Toggle Major'}
                        className="btn-masar-outline"
                        style={{
                          minWidth: '28px',
                          minHeight: '28px',
                          padding: '0.25rem',
                          backgroundColor: selectedMajorObj.is_active === 1 ? '#ECFDF5' : '#F1F5F9',
                          borderColor: selectedMajorObj.is_active === 1 ? '#A7F3D0' : '#CBD5E1',
                          color: selectedMajorObj.is_active === 1 ? '#0F766E' : '#475569',
                        }}
                      >
                        <Power size={12} />
                      </button>
                    </div>
                  )}
                </div>
                <select
                  aria-label={isAr ? 'اختر التخصص' : 'Select Major'}
                  disabled={!selDeptId}
                  value={selMajorId}
                  onChange={(e) => setSelMajorId(e.target.value)}
                  className="masar-select"
                  style={{ minHeight: '36px', fontSize: '0.75rem' }}
                >
                  <option value="">{isAr ? 'اختر التخصص...' : 'Select Major...'}</option>
                  {majors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {isAr ? m.name_ar : m.name_en}
                      {m.is_active === 0 ? (isAr ? ' · معطل' : ' · Disabled') : ''}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={isAr ? 'الدرجة' : 'Degree'}
                  value={selDegreeId}
                  onChange={(e) => setSelDegreeId(e.target.value)}
                  className="masar-select"
                  style={{ minHeight: '36px', fontSize: '0.75rem' }}
                >
                  {degrees.map((d) => (
                    <option key={d.id} value={d.id}>
                      {isAr ? d.name_ar : d.name_en}
                    </option>
                  ))}
                </select>
                <div className="row g-2">
                  <div className="col-6">
                    <input
                      type="number"
                      aria-label={isAr ? 'الساعات المعتمدة' : 'Credit hours'}
                      value={progCredits}
                      onChange={(e) => setProgCredits(e.target.value)}
                      placeholder={isAr ? 'الساعات' : 'Credits'}
                      className="masar-input font-tabular"
                      style={{ minHeight: '36px', fontSize: '0.75rem' }}
                    />
                  </div>
                  <div className="col-6">
                    <input
                      type="number"
                      aria-label={isAr ? 'سنوات الدراسة' : 'Study years'}
                      value={progYears}
                      onChange={(e) => setProgYears(e.target.value)}
                      placeholder={isAr ? 'السنوات' : 'Years'}
                      className="masar-input font-tabular"
                      style={{ minHeight: '36px', fontSize: '0.75rem' }}
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={progSourceName}
                  onChange={(e) => setProgSourceName(e.target.value)}
                  placeholder={isAr ? 'اسم المصدر الرسمي (اختياري)' : 'Official Source Name (optional)'}
                  className="masar-input"
                  style={{ minHeight: '36px', fontSize: '0.75rem' }}
                />
                <input
                  type="url"
                  value={progSourceUrl}
                  onChange={(e) => setProgSourceUrl(e.target.value)}
                  placeholder="https://..."
                  dir="ltr"
                  className="masar-input"
                  style={{ minHeight: '36px', fontSize: '0.75rem' }}
                />
                <button
                  type="submit"
                  disabled={!selUniId || !selMajorId || !selDegreeId || busy}
                  className="btn-masar-teal w-100 mt-auto"
                  style={{ minHeight: '36px' }}
                >
                  <Plus size={14} />
                  <span>{isAr ? 'اعتماد البرنامج' : 'Publish Program'}</span>
                </button>
              </form>
            </div>
          </div>

          <div className="d-flex flex-column gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadCore(progSearch, regionFilter);
              }}
              className="d-flex flex-wrap gap-2"
            >
              <input
                type="search"
                value={progSearch}
                onChange={(e) => setProgSearch(e.target.value)}
                placeholder={isAr ? 'ابحث في البرامج (الاسم، الجامعة، الكلية)...' : 'Search programs (major, university, faculty)...'}
                className="masar-input flex-grow-1"
                style={{ minWidth: '220px', width: 'auto', minHeight: '40px', fontSize: '0.8125rem' }}
              />
              <button type="submit" className="btn-masar-primary" style={{ minHeight: '40px' }}>
                {isAr ? 'بحث' : 'Search'}
              </button>
            </form>

            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0" style={{ fontSize: '0.8125rem' }}>
                <thead>
                  <tr className="text-secondary">
                    <th className="py-2">{isAr ? 'التخصص والدرجة' : 'Major & Degree'}</th>
                    <th className="py-2">{isAr ? 'الجامعة · الكلية · القسم' : 'University · Faculty · Dept'}</th>
                    <th className="py-2">{isAr ? 'الساعات / السنوات' : 'Credits / Years'}</th>
                    <th className="py-2">{isAr ? 'المصدر' : 'Source'}</th>
                    <th className="py-2">{isAr ? 'الحالة والإجراء' : 'Status & Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {programs.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2">
                        <div className="fw-semibold" style={{ color: '#0F172A' }}>
                          {isAr ? p.major_name_ar : p.major_name_en}
                        </div>
                        <div className="fw-medium" style={{ fontSize: '0.75rem', color: '#1D4ED8' }}>
                          {isAr ? p.degree_name_ar : p.degree_name_en}
                        </div>
                      </td>
                      <td className="py-2 text-secondary">
                        <div className="fw-medium" style={{ color: '#0F172A' }}>
                          {isAr ? p.university_name_ar : p.university_name_en}
                        </div>
                        <div style={{ fontSize: '0.75rem' }}>
                          {isAr ? `${p.faculty_name_ar} · ${p.department_name_ar}` : `${p.faculty_name_en} · ${p.department_name_en}`}
                        </div>
                      </td>
                      <td className="py-2 font-tabular text-nowrap">
                        {p.total_credits ?? '—'} {isAr ? 'س' : 'cr'} · {p.study_years ?? '—'} {isAr ? 'سنوات' : 'y'}
                      </td>
                      <td className="py-2">
                        {p.sources?.[0] ? (
                          <a
                            href={p.sources[0].source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="d-inline-flex align-items-center gap-1 text-decoration-none"
                            style={{ color: '#0F766E' }}
                          >
                            <span className="text-truncate" style={{ maxWidth: '140px' }}>
                              {p.sources[0].source_name}
                            </span>
                            <ExternalLink size={12} className="flex-shrink-0" />
                          </a>
                        ) : (
                          <span className="text-secondary">—</span>
                        )}
                      </td>
                      <td className="py-2 text-nowrap">
                        <div className="d-inline-flex align-items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleProgram(p.id)}
                            className="btn-masar-outline"
                            style={{
                              minHeight: '30px',
                              padding: '0.2rem 0.6rem',
                              fontSize: '0.75rem',
                              backgroundColor: p.is_active ? '#ECFDF5' : '#F1F5F9',
                              borderColor: p.is_active ? '#A7F3D0' : '#CBD5E1',
                              color: p.is_active ? '#0F766E' : '#475569',
                            }}
                          >
                            <Power size={12} />
                            <span>{p.is_active ? (isAr ? 'مفعّل' : 'Active') : isAr ? 'معطّل' : 'Disabled'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProgram(p.id)}
                            aria-label={isAr ? `حذف برنامج ${p.major_name_ar}` : `Delete program ${p.major_name_en}`}
                            className="btn-masar-danger-outline"
                            style={{ minWidth: '30px', minHeight: '30px', padding: '0.25rem' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'verification' && (
        <div className="d-flex flex-column gap-3 small">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div className="text-secondary">
              {isAr
                ? 'السجلات غير المكتملة أو قيد المراجعة تبقى محجوبة تلقائيًا عن الطلبة ولا تظهر في قوائم الاختيار حتى التحقق والاعتماد الرسمي.'
                : 'Incomplete or pending records remain hidden from students until verified and approved by an admin.'}
            </div>
            <button type="button" onClick={() => void loadVerificationReport()} className="btn-masar-outline" style={{ minHeight: '36px' }}>
              <RefreshCw size={14} />
              <span>{isAr ? 'تحديث التقرير' : 'Refresh Report'}</span>
            </button>
          </div>

          {verificationReport && (
            <>
              <div className="row g-2">
                {verificationReport.regionBreakdown.map((rb) => (
                  <div key={rb.region} className="col-12 col-sm-6 col-lg-3">
                    <div className="masar-surface-subtle p-3 d-flex flex-column gap-1 h-100">
                      <div className="fw-bold" style={{ color: '#0F172A' }}>
                        {regionText(rb.region)}
                      </div>
                      <div className="d-flex align-items-center justify-content-between fw-semibold" style={{ color: '#0F766E' }}>
                        <span>{isAr ? 'موثقة ومتاحة' : 'Verified'}</span>
                        <span className="font-tabular">{rb.verified_count}</span>
                      </div>
                      <div className="d-flex align-items-center justify-content-between fw-semibold" style={{ color: '#B45309' }}>
                        <span>{isAr ? 'مخفية / غير مكتملة' : 'Incomplete / Hidden'}</span>
                        <span className="font-tabular">{rb.unverified_count}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="d-flex flex-column gap-2">
                <div className="fw-bold d-flex align-items-center gap-2" style={{ color: '#0F172A' }}>
                  <ShieldAlert size={16} style={{ color: '#B45309' }} />
                  <span>
                    {isAr
                      ? `مؤسسات تعليم عالٍ قيد المراجعة / غير مكتملة (${verificationReport.pendingUniversities.length})`
                      : `Pending / Incomplete Institutions (${verificationReport.pendingUniversities.length})`}
                  </span>
                </div>
                {verificationReport.pendingUniversities.length === 0 ? (
                  <div className="masar-banner masar-banner-success fw-semibold">
                    {isAr ? 'جميع المؤسسات المسجلة موثقة ومفعّلة حاليًا.' : 'All institutions are currently verified and active.'}
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {verificationReport.pendingUniversities.map((u) => (
                      <div
                        key={u.id}
                        className="masar-banner masar-banner-warning d-flex flex-wrap align-items-center justify-content-between gap-3"
                      >
                        <div>
                          <div className="fw-bold" style={{ color: '#0F172A' }}>
                            {isAr ? u.name_ar : u.name_en} · <span style={{ color: '#B45309' }}>{u.verification_status}</span>
                          </div>
                          <div className="text-secondary mt-1" style={{ fontSize: '0.75rem' }}>
                            {regionText(u.region)} {u.governorate_ar || u.city ? `(${u.governorate_ar || u.city})` : ''}
                            {u.source_note ? ` · ${u.source_note}` : ''}
                          </div>
                        </div>
                        <div className="d-flex align-items-center gap-2">
                          {u.source_url && (
                            <a
                              href={u.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-masar-outline"
                              style={{ minHeight: '34px', color: '#1D4ED8' }}
                            >
                              <span>{isAr ? 'المصدر' : 'Source'}</span>
                              <ExternalLink size={12} />
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleApproveEntity('university', u.id)}
                            className="btn-masar-teal"
                            style={{ minHeight: '34px' }}
                          >
                            <ShieldCheck size={14} />
                            <span>{isAr ? 'اعتماد ونشر للطلبة' : 'Verify & Publish'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {(verificationReport.pendingFaculties.length > 0 || verificationReport.pendingMajors.length > 0) && (
                <div className="d-flex flex-column gap-2">
                  <div className="fw-bold" style={{ color: '#0F172A' }}>
                    {isAr ? 'كليات وتخصصات محجوبة / قيد المراجعة' : 'Hidden / Pending Faculties & Majors'}
                  </div>
                  <div className="list-group">
                    {verificationReport.pendingFaculties.map((f) => (
                      <div
                        key={`pf-${f.id}`}
                        className="list-group-item d-flex align-items-center justify-content-between gap-2"
                      >
                        <span>
                          <strong>{isAr ? f.name_ar : f.name_en}</strong> —{' '}
                          {isAr ? f.university_name_ar : f.university_name_en} ({f.verification_status})
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApproveEntity('faculty', f.id)}
                          className="btn-masar-teal"
                          style={{ minHeight: '30px', padding: '0.2rem 0.6rem' }}
                        >
                          {isAr ? 'اعتماد' : 'Approve'}
                        </button>
                      </div>
                    ))}
                    {verificationReport.pendingMajors.map((m) => (
                      <div
                        key={`pm-${m.id}`}
                        className="list-group-item d-flex align-items-center justify-content-between gap-2"
                      >
                        <span>
                          <strong>{isAr ? m.name_ar : m.name_en}</strong> —{' '}
                          {isAr ? `${m.university_name_ar} · ${m.faculty_name_ar}` : m.university_name_en} ({m.verification_status})
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApproveEntity('major', m.id)}
                          className="btn-masar-teal"
                          style={{ minHeight: '30px', padding: '0.2rem 0.6rem' }}
                        >
                          {isAr ? 'اعتماد' : 'Approve'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {subTab === 'sources' && (
        <div className="d-flex flex-column gap-3 small">
          <form onSubmit={handleAddSource} className="masar-surface-subtle p-3 row g-2 mx-0">
            <div className="col-12 col-md-3">
              <select
                required
                value={srcProgId}
                onChange={(e) => setSrcProgId(e.target.value)}
                className="masar-select"
                style={{ fontSize: '0.8125rem' }}
              >
                <option value="">{isAr ? 'اختر البرنامج الأكاديمي...' : 'Select Academic Program...'}</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isAr ? `${p.major_name_ar} — ${p.university_name_ar}` : `${p.major_name_en} — ${p.university_name_en}`}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-12 col-md-3">
              <input
                type="text"
                required
                value={srcName}
                onChange={(e) => setSrcName(e.target.value)}
                placeholder={isAr ? 'اسم المصدر (مثلاً: دليل الجامعة الرسمي)' : 'Source Name'}
                className="masar-input"
                style={{ fontSize: '0.8125rem' }}
              />
            </div>
            <div className="col-12 col-md-3">
              <input
                type="url"
                required
                dir="ltr"
                value={srcUrl}
                onChange={(e) => setSrcUrl(e.target.value)}
                placeholder="https://university.edu.ps/..."
                className="masar-input"
                style={{ fontSize: '0.8125rem' }}
              />
            </div>
            <div className="col-12 col-md-3">
              <button type="submit" disabled={busy} className="btn-masar-teal masar-touch-btn w-100">
                {isAr ? 'إضافة وتوثيق المصدر' : 'Verify & Attach Source'}
              </button>
            </div>
          </form>

          <div className="d-flex align-items-center gap-2">
            <select
              aria-label={isAr ? 'تصفية حالة التحقق' : 'Filter verification status'}
              value={sourceStatusFilter}
              onChange={(e) => {
                setSourceStatusFilter(e.target.value);
                void loadSources(e.target.value);
              }}
              className="masar-select"
              style={{ width: 'auto', minWidth: '180px', minHeight: '38px', fontSize: '0.8125rem' }}
            >
              <option value="">{isAr ? 'كل المصادر' : 'All Sources'}</option>
              <option value="verified">{isAr ? 'موثق' : 'Verified'}</option>
              <option value="pending_review">{isAr ? 'قيد المراجعة' : 'Pending Review'}</option>
              <option value="needs_update">{isAr ? 'يحتاج تحديثًا' : 'Needs Update'}</option>
            </select>
          </div>

          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0" style={{ fontSize: '0.8125rem' }}>
              <thead>
                <tr className="text-secondary">
                  <th className="py-2">{isAr ? 'الجامعة والتخصص' : 'University & Major'}</th>
                  <th className="py-2">{isAr ? 'المصدر الرسمي' : 'Official Source'}</th>
                  <th className="py-2">{isAr ? 'حالة التوثيق' : 'Verification'}</th>
                  <th className="py-2">{isAr ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2">
                      <div className="fw-semibold" style={{ color: '#0F172A' }}>
                        {isAr ? s.major_name_ar : s.major_name_en}
                      </div>
                      <div className="text-secondary" style={{ fontSize: '0.75rem' }}>
                        {isAr ? s.university_name_ar : s.university_name_en}
                      </div>
                    </td>
                    <td className="py-2">
                      <a
                        href={s.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="d-inline-flex align-items-center gap-1 text-decoration-none"
                        style={{ color: '#1D4ED8' }}
                      >
                        <span>{s.source_name}</span>
                        <ExternalLink size={12} />
                      </a>
                    </td>
                    <td className="py-2 fw-semibold">
                      {s.verification_status === 'verified' ? (
                        <span style={{ color: '#0F766E' }}>{isAr ? 'موثق' : 'Verified'}</span>
                      ) : s.verification_status === 'needs_update' ? (
                        <span style={{ color: '#B45309' }}>{isAr ? 'يحتاج تحديث' : 'Needs Update'}</span>
                      ) : (
                        <span className="text-secondary">{isAr ? 'قيد المراجعة' : 'Pending Review'}</span>
                      )}
                    </td>
                    <td className="py-2">
                      <div className="d-inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => void handleUpdateSourceStatus(s.id, 'verified')}
                          className="btn-masar-outline"
                          style={{ minHeight: '30px', padding: '0.2rem 0.6rem', color: '#0F766E' }}
                        >
                          {isAr ? 'توثيق' : 'Verify'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdateSourceStatus(s.id, 'needs_update')}
                          className="btn-masar-outline"
                          style={{ minHeight: '30px', padding: '0.2rem 0.6rem', color: '#B45309' }}
                        >
                          {isAr ? 'طلب تحديث' : 'Flag Update'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'duplicates' && (
        <div className="d-flex flex-column gap-3 small">
          <div className="d-flex align-items-center justify-content-between gap-3">
            <span className="text-secondary">
              {isAr
                ? `تم فحص ${duplicates?.totalMajorsScanned ?? 0} تخصصًا لاكتشاف التكرارات داخل نفس الجامعة أو التشابه بين الجامعات.`
                : `Scanned ${duplicates?.totalMajorsScanned ?? 0} majors for within-university conflicts and cross-university overlaps.`}
            </span>
            <button type="button" onClick={() => void loadDuplicates()} className="btn-masar-outline" style={{ minHeight: '36px' }}>
              <RefreshCw size={14} />
              <span>{isAr ? 'إعادة الفحص' : 'Rescan'}</span>
            </button>
          </div>

          {duplicates && duplicates.withinUniversityDuplicates.length === 0 ? (
            <div className="masar-banner masar-banner-success d-flex align-items-center gap-2 fw-semibold">
              <CheckCircle2 size={16} className="flex-shrink-0" />
              <span>
                {isAr
                  ? 'ممتاز! لا توجد أي تخصصات مكررة داخل نفس الجامعة.'
                  : 'Clean hierarchy: zero duplicate majors detected within the same university.'}
              </span>
            </div>
          ) : (
            duplicates?.withinUniversityDuplicates.map((dup) => (
              <div key={`${dup.universityId}-${dup.normalizedName}`} className="masar-banner masar-banner-warning d-flex flex-column gap-2">
                <div className="fw-bold d-flex align-items-center gap-1" style={{ color: '#92400E' }}>
                  <AlertTriangle size={16} className="flex-shrink-0" />
                  <span>
                    {isAr ? dup.universityNameAr : dup.universityNameEn} · {dup.normalizedName} ({dup.count})
                  </span>
                </div>
                <ul className="list-unstyled mb-0 d-flex flex-column gap-1" style={{ color: '#78350F' }}>
                  {dup.items.map((item) => (
                    <li key={item.id}>
                      #{item.id} — {isAr ? item.name_ar : item.name_en} ({isAr ? item.department_name_ar : item.department_name_en})
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}

          {duplicates && duplicates.sharedAcrossUniversities.length > 0 && (
            <div className="d-flex flex-column gap-2">
              <div className="fw-bold" style={{ color: '#0F172A' }}>
                {isAr ? 'تخصصات قياسية مشتركة بين الجامعات الفلسطينية' : 'Standard Majors Offered Across Multiple Universities'}
              </div>
              <div className="row g-2">
                {duplicates.sharedAcrossUniversities.slice(0, 9).map((s) => (
                  <div key={s.normalizedName} className="col-12 col-sm-6 col-lg-4">
                    <div className="masar-surface-subtle p-2 d-flex align-items-center justify-content-between gap-2">
                      <span className="fw-medium text-truncate" style={{ color: '#0F172A' }}>
                        {isAr ? s.sampleNameAr : s.sampleNameEn}
                      </span>
                      <span
                        className="px-2 py-1 rounded-2 fw-bold font-tabular flex-shrink-0"
                        style={{ backgroundColor: '#EFF6FF', color: '#1D4ED8', fontSize: '0.75rem' }}
                      >
                        {s.universityCount} {isAr ? 'جامعات' : 'unis'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'import' && (
        <form onSubmit={handleImportSubmit} className="d-flex flex-column gap-3 small">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <label className="fw-semibold" style={{ color: '#0F172A' }}>
                {isAr ? 'الصيغة:' : 'Format:'}
              </label>
              <select
                value={importFormat}
                onChange={(e) => setImportFormat(e.target.value as 'csv' | 'json')}
                className="masar-select"
                style={{ width: 'auto', minHeight: '36px', fontSize: '0.8125rem' }}
              >
                <option value="csv">CSV (UTF-8)</option>
                <option value="json">JSON Array</option>
              </select>
              <label className="btn-masar-outline mb-0" style={{ minHeight: '36px', cursor: 'pointer' }}>
                <Upload size={14} style={{ color: '#1D4ED8' }} />
                <span>{isAr ? 'اختيار ملف CSV/JSON' : 'Upload File'}</span>
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  onChange={(e) => void handleImportFile(e)}
                  className="d-none"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                setImportFormat('csv');
                setImportPayload(SAMPLE_CSV);
              }}
              className="btn-masar-outline"
              style={{ minHeight: '36px', backgroundColor: '#EFF6FF', color: '#1D4ED8', borderColor: '#BFDBFE' }}
            >
              {isAr ? 'تعبئة نموذج CSV استرشادي' : 'Load Sample CSV'}
            </button>
          </div>

          <div className="row g-2">
            <div className="col-12 col-sm-6">
              <input
                type="text"
                value={importSourceName}
                onChange={(e) => setImportSourceName(e.target.value)}
                placeholder={isAr ? 'اسم المصدر الافتراضي' : 'Default Source Name'}
                className="masar-input"
                style={{ fontSize: '0.8125rem' }}
              />
            </div>
            <div className="col-12 col-sm-6">
              <input
                type="url"
                dir="ltr"
                value={importSourceUrl}
                onChange={(e) => setImportSourceUrl(e.target.value)}
                placeholder="https://..."
                className="masar-input"
                style={{ fontSize: '0.8125rem' }}
              />
            </div>
          </div>

          <textarea
            rows={6}
            required
            dir="ltr"
            value={importPayload}
            onChange={(e) => setImportPayload(e.target.value)}
            placeholder={
              importFormat === 'csv'
                ? 'university_ar,university_en,region,city,faculty_ar,faculty_en,department_ar,department_en,major_ar,major_en,degree_code,credits,study_years,source_name,source_url'
                : '[{"university_ar":"...","university_en":"...","faculty_ar":"...","faculty_en":"...","department_ar":"...","department_en":"...","major_ar":"...","major_en":"...","degree_code":"bachelor"}]'
            }
            className="masar-textarea font-code"
            style={{ fontSize: '0.75rem' }}
          />

          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <button type="submit" disabled={busy || !importPayload.trim()} className="btn-masar-primary masar-touch-btn">
              {busy ? (isAr ? 'جاري الاستيراد...' : 'Importing...') : isAr ? 'استيراد وتوثيق البيانات' : 'Run Catalog Import'}
            </button>
            {importResult && (
              <span className="fw-semibold" style={{ color: '#0F766E' }}>
                {isAr
                  ? `النتيجة: +${importResult.createdPrograms} جديد · ${importResult.skippedDuplicates} مكرر · ${importResult.errors.length} أخطاء`
                  : `Result: +${importResult.createdPrograms} created · ${importResult.skippedDuplicates} skipped · ${importResult.errors.length} errors`}
              </span>
            )}
          </div>
        </form>
      )}
    </Surface>
  );
};
