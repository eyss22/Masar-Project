import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Layers,
  Plus,
  Power,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateError } from '../i18n/translations';
import { SegmentedControl, SubtleBanner, Surface } from './ui/DesignSystem';

interface OverviewCounts {
  universities: number;
  faculties: number;
  departments: number;
  majors: number;
  academicDegrees: number;
  academicPrograms: number;
  activeAcademicPrograms: number;
  sources: number;
  verifiedSources: number;
}

interface V1University {
  id: number;
  name_ar: string;
  name_en: string;
  region: 'gaza' | 'west_bank' | 'national';
  city: string;
  official_website: string | null;
  is_active: number;
  faculties_count: number;
  programs_count: number;
}

interface V1Faculty {
  id: number;
  university_id: number;
  name_ar: string;
  name_en: string;
  departments_count: number;
  majors_count: number;
}

interface V1Department {
  id: number;
  faculty_id: number;
  name_ar: string;
  name_en: string;
  majors_count: number;
}

interface V1Major {
  id: number;
  department_id: number;
  name_ar: string;
  name_en: string;
}

interface V1Degree {
  id: number;
  code: string;
  name_ar: string;
  name_en: string;
}

interface V1SourceRow {
  id: number;
  academic_program_id: number;
  source_name: string;
  source_url: string;
  source_type: string;
  verification_status: 'verified' | 'pending_review' | 'needs_update';
  verified_at: string | null;
  university_name_ar?: string;
  university_name_en?: string;
  major_name_ar?: string;
  major_name_en?: string;
  degree_code?: string;
}

interface V1AcademicProgram {
  id: number;
  university_id: number;
  major_id: number;
  academic_degree_id: number;
  total_credits: number | null;
  study_years: number | null;
  is_active: number;
  major_name_ar: string;
  major_name_en: string;
  department_name_ar: string;
  department_name_en: string;
  faculty_name_ar: string;
  faculty_name_en: string;
  university_name_ar: string;
  university_name_en: string;
  region: string;
  degree_code: string;
  degree_name_ar: string;
  degree_name_en: string;
  sources: V1SourceRow[];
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
  const [subTab, setSubTab] = useState<'hierarchy' | 'sources' | 'duplicates' | 'import'>('hierarchy');
  const [overview, setOverview] = useState<OverviewCounts | null>(null);
  const [universities, setUniversities] = useState<V1University[]>([]);
  const [degrees, setDegrees] = useState<V1Degree[]>([]);
  const [programs, setPrograms] = useState<V1AcademicProgram[]>([]);
  const [sources, setSources] = useState<V1SourceRow[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicatesResponse | null>(null);

  const [regionFilter, setRegionFilter] = useState<string>('');
  const [progSearch, setProgSearch] = useState('');
  const [sourceStatusFilter, setSourceStatusFilter] = useState('');

  // Cascading admin workspace selectors
  const [selUniId, setSelUniId] = useState('');
  const [faculties, setFaculties] = useState<V1Faculty[]>([]);
  const [selFacultyId, setSelFacultyId] = useState('');
  const [departments, setDepartments] = useState<V1Department[]>([]);
  const [selDeptId, setSelDeptId] = useState('');
  const [majors, setMajors] = useState<V1Major[]>([]);
  const [selMajorId, setSelMajorId] = useState('');
  const [selDegreeId, setSelDegreeId] = useState('');

  // Quick creation fields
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

  // Source attach
  const [srcProgId, setSrcProgId] = useState('');
  const [srcName, setSrcName] = useState('');
  const [srcUrl, setSrcUrl] = useState('');

  // Import state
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

  const loadCore = async (searchQ = progSearch, region = regionFilter) => {
    try {
      const qs = new URLSearchParams({ activeOnly: 'false', perPage: '60' });
      if (searchQ.trim()) qs.set('q', searchQ.trim());
      if (region) qs.set('region', region);
      if (selUniId) qs.set('universityId', selUniId);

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
    void loadCore('', '');
  }, []);

  useEffect(() => {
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
    if (!nextId) {
      void loadCore(progSearch, regionFilter);
      return;
    }
    const res = await apiFetch<{ data: V1Faculty[] }>(`/api/v1/universities/${nextId}/faculties?includeInactive=true`);
    setFaculties(res.data);
    void loadCore(progSearch, regionFilter);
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

  return (
    <Surface className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
        <div>
          <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <span>
              {isAr
                ? 'حوكمة النظام الأكاديمي الفلسطيني الموحد (/api/v1)'
                : 'Palestinian Academic Hierarchy Governance (/api/v1)'}
            </span>
          </h3>
          <p className="text-xs text-[#475569] mt-0.5">
            {isAr
              ? 'إدارة الجامعات (غزة والضفة)، الكليات، الأقسام، التخصصات، البرامج، المصادر الرسمية، كشف التكرارات، واستيراد CSV/JSON.'
              : 'Manage Gaza & West Bank universities, faculties, departments, majors, programs, verified sources, duplicate checks, and CSV/JSON import.'}
          </p>
        </div>

        <SegmentedControl
          value={subTab}
          onChange={(v) => setSubTab(v as typeof subTab)}
          options={[
            { id: 'hierarchy', label: isAr ? 'الهيكل والبرامج' : 'Hierarchy & Programs' },
            { id: 'sources', label: isAr ? 'المصادر الرسمية' : 'Sources' },
            { id: 'duplicates', label: isAr ? 'كشف التكرار' : 'Duplicates' },
            { id: 'import', label: isAr ? 'استيراد CSV/JSON' : 'CSV/JSON Import' },
          ]}
        />
      </div>

      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
          {(
            [
              [overview.universities, isAr ? 'الجامعات' : 'Universities'],
              [overview.faculties, isAr ? 'الكليات' : 'Faculties'],
              [overview.departments, isAr ? 'الأقسام' : 'Departments'],
              [overview.majors, isAr ? 'التخصصات' : 'Majors'],
              [overview.academicDegrees, isAr ? 'الدرجات' : 'Degrees'],
              [`${overview.activeAcademicPrograms}/${overview.academicPrograms}`, isAr ? 'برامج مفعّلة' : 'Active Programs'],
              [`${overview.verifiedSources}/${overview.sources}`, isAr ? 'مصادر موثقة' : 'Verified Sources'],
            ] as const
          ).map(([val, lbl]) => (
            <div key={lbl} className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[11px] text-[#475569] truncate">{lbl}</div>
              <div className="text-base font-bold font-tabular text-[#0F172A] mt-0.5">{val}</div>
            </div>
          ))}
        </div>
      )}

      {feedback && <SubtleBanner tone={feedback.tone}>{feedback.message}</SubtleBanner>}

      {subTab === 'hierarchy' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
            {/* Step 1: University + Add Faculty */}
            <div className="p-3.5 rounded-xl border border-[#DCE6F2] bg-[#F8FAFC] space-y-2.5">
              <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                <span>{isAr ? '1. الجامعة والكلية' : '1. University & Faculty'}</span>
              </div>
              <select
                aria-label={isAr ? 'تصفية المنطقة' : 'Filter region'}
                value={regionFilter}
                onChange={(e) => {
                  setRegionFilter(e.target.value);
                  void loadCore(progSearch, e.target.value);
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-[#CBD5E1] bg-white"
              >
                <option value="">{isAr ? 'كل المناطق (غزة والضفة)' : 'All Regions (Gaza & West Bank)'}</option>
                <option value="gaza">{isAr ? 'قطاع غزة' : 'Gaza Strip'}</option>
                <option value="west_bank">{isAr ? 'الضفة الغربية' : 'West Bank'}</option>
                <option value="national">{isAr ? 'وطنية / مفتوحة' : 'National / Open'}</option>
              </select>
              <select
                aria-label={isAr ? 'اختر الجامعة' : 'Select University'}
                value={selUniId}
                onChange={(e) => void onSelectUni(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#CBD5E1] bg-white"
              >
                <option value="">{isAr ? 'اختر الجامعة...' : 'Select University...'}</option>
                {universities.map((u) => (
                  <option key={u.id} value={u.id}>
                    {isAr ? u.name_ar : u.name_en} ({u.region === 'gaza' ? (isAr ? 'غزة' : 'Gaza') : u.region === 'west_bank' ? (isAr ? 'الضفة' : 'WB') : (isAr ? 'وطنية' : 'Nat')})
                  </option>
                ))}
              </select>
              <form onSubmit={handleCreateFaculty} className="space-y-1.5 pt-1 border-t border-[#E2E8F0]">
                <input
                  type="text"
                  required
                  disabled={!selUniId}
                  value={newFacultyAr}
                  onChange={(e) => setNewFacultyAr(e.target.value)}
                  placeholder={isAr ? 'كلية جديدة (عربي)' : 'New Faculty (AR)'}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white"
                />
                <input
                  type="text"
                  required
                  disabled={!selUniId}
                  value={newFacultyEn}
                  onChange={(e) => setNewFacultyEn(e.target.value)}
                  placeholder={isAr ? 'كلية جديدة (EN)' : 'New Faculty (EN)'}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white"
                />
                <button
                  type="submit"
                  disabled={!selUniId || busy}
                  className="w-full py-1.5 rounded-lg bg-[#1D4ED8] text-white font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إضافة كلية' : 'Add Faculty'}</span>
                </button>
              </form>
            </div>

            {/* Step 2: Faculty + Add Department */}
            <div className="p-3.5 rounded-xl border border-[#DCE6F2] bg-[#F8FAFC] space-y-2.5">
              <div className="font-bold text-[#0F172A]">{isAr ? '2. الكلية والقسم العلمي' : '2. Faculty & Department'}</div>
              <select
                aria-label={isAr ? 'اختر الكلية' : 'Select Faculty'}
                disabled={!selUniId}
                value={selFacultyId}
                onChange={(e) => void onSelectFaculty(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#CBD5E1] bg-white disabled:opacity-60"
              >
                <option value="">{isAr ? 'اختر الكلية...' : 'Select Faculty...'}</option>
                {faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {isAr ? f.name_ar : f.name_en} ({f.departments_count})
                  </option>
                ))}
              </select>
              <form onSubmit={handleCreateDepartment} className="space-y-1.5 pt-1 border-t border-[#E2E8F0]">
                <input
                  type="text"
                  required
                  disabled={!selFacultyId}
                  value={newDeptAr}
                  onChange={(e) => setNewDeptAr(e.target.value)}
                  placeholder={isAr ? 'قسم جديد (عربي)' : 'New Department (AR)'}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white"
                />
                <input
                  type="text"
                  required
                  disabled={!selFacultyId}
                  value={newDeptEn}
                  onChange={(e) => setNewDeptEn(e.target.value)}
                  placeholder={isAr ? 'قسم جديد (EN)' : 'New Department (EN)'}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white"
                />
                <button
                  type="submit"
                  disabled={!selFacultyId || busy}
                  className="w-full py-1.5 rounded-lg bg-[#1D4ED8] text-white font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إضافة قسم علمي' : 'Add Department'}</span>
                </button>
              </form>
            </div>

            {/* Step 3: Department + Add Major */}
            <div className="p-3.5 rounded-xl border border-[#DCE6F2] bg-[#F8FAFC] space-y-2.5">
              <div className="font-bold text-[#0F172A]">{isAr ? '3. القسم والتخصص' : '3. Department & Major'}</div>
              <select
                aria-label={isAr ? 'اختر القسم' : 'Select Department'}
                disabled={!selFacultyId}
                value={selDeptId}
                onChange={(e) => void onSelectDept(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#CBD5E1] bg-white disabled:opacity-60"
              >
                <option value="">{isAr ? 'اختر القسم...' : 'Select Department...'}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {isAr ? d.name_ar : d.name_en} ({d.majors_count})
                  </option>
                ))}
              </select>
              <form onSubmit={handleCreateMajor} className="space-y-1.5 pt-1 border-t border-[#E2E8F0]">
                <input
                  type="text"
                  required
                  disabled={!selDeptId}
                  value={newMajorAr}
                  onChange={(e) => setNewMajorAr(e.target.value)}
                  placeholder={isAr ? 'تخصص جديد (عربي)' : 'New Major (AR)'}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white"
                />
                <input
                  type="text"
                  required
                  disabled={!selDeptId}
                  value={newMajorEn}
                  onChange={(e) => setNewMajorEn(e.target.value)}
                  placeholder={isAr ? 'تخصص جديد (EN)' : 'New Major (EN)'}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white"
                />
                <button
                  type="submit"
                  disabled={!selDeptId || busy}
                  className="w-full py-1.5 rounded-lg bg-[#0F766E] text-white font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إضافة تخصص' : 'Add Major'}</span>
                </button>
              </form>
            </div>

            {/* Step 4: Link Major -> AcademicProgram + Degree + Official Source */}
            <form onSubmit={handleCreateProgram} className="p-3.5 rounded-xl border border-[#DCE6F2] bg-[#F8FAFC] space-y-2">
              <div className="font-bold text-[#0F172A]">{isAr ? '4. ربط برنامج أكاديمي' : '4. Link Academic Program'}</div>
              <select
                aria-label={isAr ? 'اختر التخصص' : 'Select Major'}
                disabled={!selDeptId}
                value={selMajorId}
                onChange={(e) => setSelMajorId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white"
              >
                <option value="">{isAr ? 'اختر التخصص...' : 'Select Major...'}</option>
                {majors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {isAr ? m.name_ar : m.name_en}
                  </option>
                ))}
              </select>
              <select
                aria-label={isAr ? 'الدرجة' : 'Degree'}
                value={selDegreeId}
                onChange={(e) => setSelDegreeId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#CBD5E1] bg-white"
              >
                {degrees.map((d) => (
                  <option key={d.id} value={d.id}>
                    {isAr ? d.name_ar : d.name_en}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  aria-label={isAr ? 'الساعات المعتمدة' : 'Credit hours'}
                  value={progCredits}
                  onChange={(e) => setProgCredits(e.target.value)}
                  placeholder={isAr ? 'الساعات' : 'Credits'}
                  className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white font-tabular"
                />
                <input
                  type="number"
                  aria-label={isAr ? 'سنوات الدراسة' : 'Study years'}
                  value={progYears}
                  onChange={(e) => setProgYears(e.target.value)}
                  placeholder={isAr ? 'السنوات' : 'Years'}
                  className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white font-tabular"
                />
              </div>
              <input
                type="text"
                value={progSourceName}
                onChange={(e) => setProgSourceName(e.target.value)}
                placeholder={isAr ? 'اسم المصدر الرسمي (اختياري)' : 'Official Source Name (optional)'}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white"
              />
              <input
                type="url"
                value={progSourceUrl}
                onChange={(e) => setProgSourceUrl(e.target.value)}
                placeholder="https://..."
                dir="ltr"
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white"
              />
              <button
                type="submit"
                disabled={!selUniId || !selMajorId || !selDegreeId || busy}
                className="w-full py-1.5 rounded-lg bg-[#0F766E] text-white font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? 'اعتماد البرنامج' : 'Publish Program'}</span>
              </button>
            </form>
          </div>

          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadCore(progSearch, regionFilter);
              }}
              className="flex flex-wrap gap-2 text-xs"
            >
              <input
                type="search"
                value={progSearch}
                onChange={(e) => setProgSearch(e.target.value)}
                placeholder={isAr ? 'ابحث في البرامج (الاسم، الجامعة، الكلية)...' : 'Search programs (major, university, faculty)...'}
                className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#1D4ED8] text-white font-semibold">
                {isAr ? 'بحث' : 'Search'}
              </button>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#475569]">
                    <th className="py-2 pe-3 text-start">{isAr ? 'التخصص والدرجة' : 'Major & Degree'}</th>
                    <th className="py-2 pe-3 text-start">{isAr ? 'الجامعة · الكلية · القسم' : 'University · Faculty · Dept'}</th>
                    <th className="py-2 pe-3 text-start">{isAr ? 'الساعات / السنوات' : 'Credits / Years'}</th>
                    <th className="py-2 pe-3 text-start">{isAr ? 'المصدر' : 'Source'}</th>
                    <th className="py-2 text-start">{isAr ? 'الحالة والإجراء' : 'Status & Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {programs.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pe-3">
                        <div className="font-semibold text-[#0F172A]">{isAr ? p.major_name_ar : p.major_name_en}</div>
                        <div className="text-[11px] text-[#1D4ED8] font-medium">{isAr ? p.degree_name_ar : p.degree_name_en}</div>
                      </td>
                      <td className="py-2.5 pe-3 text-[#475569]">
                        <div className="font-medium text-[#0F172A]">{isAr ? p.university_name_ar : p.university_name_en}</div>
                        <div className="text-[11px]">
                          {isAr ? `${p.faculty_name_ar} · ${p.department_name_ar}` : `${p.faculty_name_en} · ${p.department_name_en}`}
                        </div>
                      </td>
                      <td className="py-2.5 pe-3 font-tabular whitespace-nowrap">
                        {p.total_credits ?? '—'} {isAr ? 'س' : 'cr'} · {p.study_years ?? '—'} {isAr ? 'سنوات' : 'y'}
                      </td>
                      <td className="py-2.5 pe-3">
                        {p.sources?.[0] ? (
                          <a
                            href={p.sources[0].source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#0F766E] hover:underline"
                          >
                            <span className="truncate max-w-[140px]">{p.sources[0].source_name}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-2.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleProgram(p.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border ${
                              p.is_active
                                ? 'border-[#0F766E]/30 bg-[#ECFDF5] text-[#0F766E]'
                                : 'border-slate-300 bg-slate-100 text-[#475569]'
                            }`}
                          >
                            <Power className="w-3 h-3" />
                            <span>{p.is_active ? (isAr ? 'مفعّل' : 'Active') : isAr ? 'معطّل' : 'Disabled'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProgram(p.id)}
                            aria-label={isAr ? `حذف برنامج ${p.major_name_ar}` : `Delete program ${p.major_name_en}`}
                            className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

      {subTab === 'sources' && (
        <div className="space-y-4 text-xs">
          <form onSubmit={handleAddSource} className="grid grid-cols-1 md:grid-cols-4 gap-2.5 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2]">
            <select
              required
              value={srcProgId}
              onChange={(e) => setSrcProgId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white"
            >
              <option value="">{isAr ? 'اختر البرنامج الأكاديمي...' : 'Select Academic Program...'}</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {isAr ? `${p.major_name_ar} — ${p.university_name_ar}` : `${p.major_name_en} — ${p.university_name_en}`}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={srcName}
              onChange={(e) => setSrcName(e.target.value)}
              placeholder={isAr ? 'اسم المصدر (مثلاً: دليل الجامعة الرسمي)' : 'Source Name'}
              className="px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white"
            />
            <input
              type="url"
              required
              dir="ltr"
              value={srcUrl}
              onChange={(e) => setSrcUrl(e.target.value)}
              placeholder="https://university.edu.ps/..."
              className="px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white"
            />
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#0F766E] text-white font-semibold">
              {isAr ? 'إضافة وتوثيق المصدر' : 'Verify & Attach Source'}
            </button>
          </form>

          <div className="flex items-center gap-2">
            <select
              aria-label={isAr ? 'تصفية حالة التحقق' : 'Filter verification status'}
              value={sourceStatusFilter}
              onChange={(e) => {
                setSourceStatusFilter(e.target.value);
                void loadSources(e.target.value);
              }}
              className="px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white"
            >
              <option value="">{isAr ? 'كل المصادر' : 'All Sources'}</option>
              <option value="verified">{isAr ? 'موثق' : 'Verified'}</option>
              <option value="pending_review">{isAr ? 'قيد المراجعة' : 'Pending Review'}</option>
              <option value="needs_update">{isAr ? 'يحتاج تحديثًا' : 'Needs Update'}</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#475569]">
                  <th className="py-2 pe-3 text-start">{isAr ? 'الجامعة والتخصص' : 'University & Major'}</th>
                  <th className="py-2 pe-3 text-start">{isAr ? 'المصدر الرسمي' : 'Official Source'}</th>
                  <th className="py-2 pe-3 text-start">{isAr ? 'حالة التوثيق' : 'Verification'}</th>
                  <th className="py-2 text-start">{isAr ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {sources.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pe-3">
                      <div className="font-semibold text-[#0F172A]">{isAr ? s.major_name_ar : s.major_name_en}</div>
                      <div className="text-[11px] text-[#475569]">{isAr ? s.university_name_ar : s.university_name_en}</div>
                    </td>
                    <td className="py-2.5 pe-3">
                      <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="text-[#1D4ED8] hover:underline inline-flex items-center gap-1">
                        <span>{s.source_name}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                    <td className="py-2.5 pe-3 font-semibold">
                      {s.verification_status === 'verified' ? (
                        <span className="text-[#0F766E]">{isAr ? 'موثق' : 'Verified'}</span>
                      ) : s.verification_status === 'needs_update' ? (
                        <span className="text-[#B45309]">{isAr ? 'يحتاج تحديث' : 'Needs Update'}</span>
                      ) : (
                        <span className="text-[#475569]">{isAr ? 'قيد المراجعة' : 'Pending Review'}</span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleUpdateSourceStatus(s.id, 'verified')}
                          className="px-2.5 py-1 rounded border border-[#CBD5E1] hover:bg-[#ECFDF5] text-[#0F766E] font-semibold"
                        >
                          {isAr ? 'توثيق' : 'Verify'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdateSourceStatus(s.id, 'needs_update')}
                          className="px-2.5 py-1 rounded border border-[#CBD5E1] hover:bg-amber-50 text-[#B45309] font-semibold"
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
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[#475569]">
              {isAr
                ? `تم فحص ${duplicates?.totalMajorsScanned ?? 0} تخصصًا لاكتشاف التكرارات داخل نفس الجامعة أو التشابه بين الجامعات.`
                : `Scanned ${duplicates?.totalMajorsScanned ?? 0} majors for within-university conflicts and cross-university overlaps.`}
            </span>
            <button
              type="button"
              onClick={() => void loadDuplicates()}
              className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] font-semibold inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isAr ? 'إعادة الفحص' : 'Rescan'}</span>
            </button>
          </div>

          {duplicates && duplicates.withinUniversityDuplicates.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? 'ممتاز! لا توجد أي تخصصات مكررة داخل نفس الجامعة.'
                  : 'Clean hierarchy: zero duplicate majors detected within the same university.'}
              </span>
            </div>
          ) : (
            duplicates?.withinUniversityDuplicates.map((dup) => (
              <div key={`${dup.universityId}-${dup.normalizedName}`} className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                <div className="font-bold text-[#92400E] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {isAr ? dup.universityNameAr : dup.universityNameEn} · {dup.normalizedName} ({dup.count})
                  </span>
                </div>
                <ul className="space-y-1 text-[#78350F]">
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
            <div className="space-y-2">
              <div className="font-bold text-[#0F172A]">
                {isAr ? 'تخصصات قياسية مشتركة بين الجامعات الفلسطينية' : 'Standard Majors Offered Across Multiple Universities'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {duplicates.sharedAcrossUniversities.slice(0, 9).map((s) => (
                  <div key={s.normalizedName} className="p-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
                    <span className="font-medium text-[#0F172A] truncate">{isAr ? s.sampleNameAr : s.sampleNameEn}</span>
                    <span className="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] font-bold font-tabular shrink-0">
                      {s.universityCount} {isAr ? 'جامعات' : 'unis'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'import' && (
        <form onSubmit={handleImportSubmit} className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label className="font-semibold text-[#0F172A]">{isAr ? 'الصيغة:' : 'Format:'}</label>
              <select
                value={importFormat}
                onChange={(e) => setImportFormat(e.target.value as 'csv' | 'json')}
                className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white"
              >
                <option value="csv">CSV (UTF-8)</option>
                <option value="json">JSON Array</option>
              </select>
              <label className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] cursor-pointer inline-flex items-center gap-1.5 font-semibold">
                <Upload className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>{isAr ? 'اختيار ملف CSV/JSON' : 'Upload File'}</span>
                <input type="file" accept=".csv,.json,text/csv,application/json" onChange={(e) => void handleImportFile(e)} className="hidden" />
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                setImportFormat('csv');
                setImportPayload(SAMPLE_CSV);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] font-semibold"
            >
              {isAr ? 'تعبئة نموذج CSV استرشادي' : 'Load Sample CSV'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={importSourceName}
              onChange={(e) => setImportSourceName(e.target.value)}
              placeholder={isAr ? 'اسم المصدر الافتراضي' : 'Default Source Name'}
              className="px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white"
            />
            <input
              type="url"
              dir="ltr"
              value={importSourceUrl}
              onChange={(e) => setImportSourceUrl(e.target.value)}
              placeholder="https://..."
              className="px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white"
            />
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
            className="w-full p-3 rounded-xl border border-[#CBD5E1] font-code text-xs bg-white"
          />

          <div className="flex items-center justify-between gap-3">
            <button
              type="submit"
              disabled={busy || !importPayload.trim()}
              className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white font-semibold hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {busy ? (isAr ? 'جاري الاستيراد...' : 'Importing...') : isAr ? 'استيراد وتوثيق البيانات' : 'Run Catalog Import'}
            </button>
            {importResult && (
              <span className="font-semibold text-[#0F766E]">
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
