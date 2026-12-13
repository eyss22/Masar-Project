import React, { useEffect, useMemo, useState } from 'react';
import { Building2, GraduationCap } from 'lucide-react';
import type { AcademicProfile, Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateError } from '../i18n/translations';
import { ErrorState, LoadingSkeleton, PageHeader, SegmentedControl, SubtleBanner, Surface } from './ui/DesignSystem';
import { CompanionBanner } from './ui/MasarCompanion';

interface V1University {
  id: number;
  country_id: number;
  name_ar: string;
  name_en: string;
  region: 'gaza' | 'west_bank' | 'national';
  city: string;
  official_website: string | null;
  faculties_count: number;
  programs_count: number;
}

interface V1Faculty {
  id: number;
  university_id: number;
  legacy_college_id: number | null;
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

interface V1Degree {
  id: number;
  code: 'diploma' | 'bachelor' | 'master';
  name_ar: string;
  name_en: string;
}

interface V1MajorProgram {
  id: number;
  university_id: number;
  major_id: number;
  academic_degree_id: number;
  legacy_program_id: number | null;
  total_credits: number | null;
  study_years: number | null;
  language: string;
  degree_code: string;
  degree_name_ar: string;
  degree_name_en: string;
}

interface V1Major {
  id: number;
  department_id: number;
  name_ar: string;
  name_en: string;
  programs: V1MajorProgram[];
}

interface OnboardingWizardProps {
  locale: Locale;
  existingProfile: AcademicProfile | null;
  isSwitchMode?: boolean;
  onComplete: () => Promise<void>;
  onSkip?: () => Promise<void>;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  locale,
  existingProfile,
  isSwitchMode = false,
  onComplete,
  onSkip,
}) => {
  const isAr = locale === 'ar';
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [useCustom, setUseCustom] = useState(Boolean(existingProfile?.majorCustom && !existingProfile.programId && !existingProfile.academicProgramId));

  const [regionFilter, setRegionFilter] = useState<'all' | 'gaza' | 'west_bank' | 'national'>('all');
  const [universities, setUniversities] = useState<V1University[]>([]);
  const [degrees, setDegrees] = useState<V1Degree[]>([]);
  const [faculties, setFaculties] = useState<V1Faculty[]>([]);
  const [departments, setDepartments] = useState<V1Department[]>([]);
  const [majors, setMajors] = useState<V1Major[]>([]);

  const [loadingFaculties, setLoadingFaculties] = useState(false);
  const [loadingDepartments, setLoadingDepartments] = useState(false);
  const [loadingMajors, setLoadingMajors] = useState(false);

  const [universityId, setUniversityId] = useState<string>(existingProfile?.universityId ? String(existingProfile.universityId) : '');
  const [facultyId, setFacultyId] = useState<string>(existingProfile?.facultyId ? String(existingProfile.facultyId) : '');
  const [departmentId, setDepartmentId] = useState<string>(existingProfile?.departmentId ? String(existingProfile.departmentId) : '');
  const [majorId, setMajorId] = useState<string>(existingProfile?.majorId ? String(existingProfile.majorId) : '');
  const [degreeId, setDegreeId] = useState<string>(existingProfile?.degreeId ? String(existingProfile.degreeId) : '');
  const [academicProgramId, setAcademicProgramId] = useState<string>(
    existingProfile?.academicProgramId ? String(existingProfile.academicProgramId) : ''
  );

  const [universityCustom, setUniversityCustom] = useState(existingProfile?.universityCustom ?? '');
  const [collegeCustom, setCollegeCustom] = useState(existingProfile?.collegeCustom ?? '');
  const [majorCustom, setMajorCustom] = useState(existingProfile?.majorCustom ?? '');

  const [admissionYear, setAdmissionYear] = useState<string>(String(existingProfile?.admissionYear ?? 2026));
  const [currentLevel, setCurrentLevel] = useState<string>(String(existingProfile?.currentLevel ?? 1));
  const [currentTerm, setCurrentTerm] = useState<string>(String(existingProfile?.currentTerm ?? 1));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInitialCatalog = async () => {
    setLoadingInit(true);
    setLoadError(null);
    try {
      const [uniRes, degRes] = await Promise.all([
        apiFetch<{ data: V1University[] }>('/api/v1/universities?perPage=200'),
        apiFetch<{ data: V1Degree[] }>('/api/v1/academic-degrees'),
      ]);
      setUniversities(uniRes.data);
      setDegrees(degRes.data);

      // Hydrate cascade if editing an existing academic profile
      if (existingProfile?.universityId) {
        const facRes = await apiFetch<{ data: V1Faculty[] }>(`/api/v1/universities/${existingProfile.universityId}/faculties`);
        setFaculties(facRes.data);
        if (existingProfile.facultyId) {
          const deptRes = await apiFetch<{ data: V1Department[] }>(`/api/v1/faculties/${existingProfile.facultyId}/departments`);
          setDepartments(deptRes.data);
          if (existingProfile.departmentId) {
            const majRes = await apiFetch<{ data: V1Major[] }>(`/api/v1/departments/${existingProfile.departmentId}/majors`);
            setMajors(majRes.data);
          }
        }
      }
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoadingInit(false);
    }
  };

  useEffect(() => {
    void loadInitialCatalog();
  }, []);

  const visibleUniversities = useMemo(() => {
    if (regionFilter === 'all') return universities;
    return universities.filter((u) => u.region === regionFilter);
  }, [universities, regionFilter]);

  const handleUniversityChange = async (nextUniId: string) => {
    setUniversityId(nextUniId);
    setFacultyId('');
    setDepartmentId('');
    setMajorId('');
    setAcademicProgramId('');
    setFaculties([]);
    setDepartments([]);
    setMajors([]);
    setError(null);

    if (!nextUniId) return;
    setLoadingFaculties(true);
    try {
      const res = await apiFetch<{ data: V1Faculty[] }>(`/api/v1/universities/${nextUniId}/faculties`);
      setFaculties(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoadingFaculties(false);
    }
  };

  const handleFacultyChange = async (nextFacultyId: string) => {
    setFacultyId(nextFacultyId);
    setDepartmentId('');
    setMajorId('');
    setAcademicProgramId('');
    setDepartments([]);
    setMajors([]);
    setError(null);

    if (!nextFacultyId) return;
    setLoadingDepartments(true);
    try {
      const res = await apiFetch<{ data: V1Department[] }>(`/api/v1/faculties/${nextFacultyId}/departments`);
      setDepartments(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoadingDepartments(false);
    }
  };

  const handleDepartmentChange = async (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    setMajorId('');
    setAcademicProgramId('');
    setMajors([]);
    setError(null);

    if (!nextDeptId) return;
    setLoadingMajors(true);
    try {
      const res = await apiFetch<{ data: V1Major[] }>(`/api/v1/departments/${nextDeptId}/majors`);
      setMajors(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoadingMajors(false);
    }
  };

  const filteredMajors = useMemo(() => {
    if (!degreeId) return majors;
    return majors.filter((m) => m.programs.some((p) => String(p.academic_degree_id) === degreeId));
  }, [majors, degreeId]);

  const selectedMajor = useMemo(() => {
    return majors.find((m) => String(m.id) === majorId) ?? null;
  }, [majors, majorId]);

  const availableProgramsForMajor = useMemo(() => {
    if (!selectedMajor) return [];
    if (!degreeId) return selectedMajor.programs;
    const matched = selectedMajor.programs.filter((p) => String(p.academic_degree_id) === degreeId);
    return matched.length > 0 ? matched : selectedMajor.programs;
  }, [selectedMajor, degreeId]);

  const selectedProgramObj = useMemo(() => {
    if (!availableProgramsForMajor.length) return null;
    return (
      availableProgramsForMajor.find((p) => String(p.id) === academicProgramId) ??
      availableProgramsForMajor[0]
    );
  }, [availableProgramsForMajor, academicProgramId]);

  const handleMajorChange = (nextMajorId: string) => {
    setMajorId(nextMajorId);
    const maj = majors.find((m) => String(m.id) === nextMajorId);
    if (!maj || maj.programs.length === 0) {
      setAcademicProgramId('');
      return;
    }
    const matchingDeg = degreeId
      ? maj.programs.find((p) => String(p.academic_degree_id) === degreeId)
      : maj.programs[0];
    const picked = matchingDeg ?? maj.programs[0];
    setAcademicProgramId(String(picked.id));
    setDegreeId(String(picked.academic_degree_id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/onboarding/profile', {
        method: 'POST',
        body: {
          universityId: useCustom ? null : universityId ? Number(universityId) : null,
          facultyId: useCustom ? null : facultyId ? Number(facultyId) : null,
          departmentId: useCustom ? null : departmentId ? Number(departmentId) : null,
          majorId: useCustom ? null : majorId ? Number(majorId) : null,
          academicProgramId: useCustom ? null : selectedProgramObj ? selectedProgramObj.id : null,
          programId: useCustom ? null : selectedProgramObj?.legacy_program_id ?? null,
          degreeId: selectedProgramObj
            ? selectedProgramObj.academic_degree_id
            : degreeId
            ? Number(degreeId)
            : null,
          universityCustom: useCustom ? universityCustom : null,
          collegeCustom: useCustom ? collegeCustom : null,
          majorCustom: useCustom ? majorCustom : null,
          admissionYear: admissionYear ? Number(admissionYear) : null,
          currentLevel: currentLevel ? Number(currentLevel) : null,
          currentTerm: currentTerm ? Number(currentTerm) : null,
          switchContext: isSwitchMode,
        },
      });
      await onComplete();
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (loadingInit) return <LoadingSkeleton rows={2} />;
  if (loadError) return <ErrorState locale={locale} message={loadError} onRetry={() => void loadInitialCatalog()} />;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeader
        eyebrow={isAr ? 'إعداد الرحلة الجامعية · دليل الجامعات الفلسطينية' : 'Academic Setup · Palestinian Higher Education Directory'}
        title={
          isSwitchMode
            ? isAr
              ? 'تبديل أو إنشاء سياق أكاديمي جديد'
              : 'Switch / Create New Academic Context'
            : isAr
            ? 'التخصيص الأكاديمي الشخصي'
            : 'Academic Profile Setup'
        }
        subtitle={
          isAr
            ? 'اختر جامعتك ثم الكلية فالقسم العلمي والتخصص والدرجة من الدليل الأكاديمي الفلسطيني الموثق، أو أدخل بياناتك يدويًا.'
            : 'Select your university, faculty, department, major, and academic degree dynamically, or enter your academic context manually.'
        }
      />

      <CompanionBanner
        locale={locale}
        mood={isSwitchMode ? 'alert' : 'welcome'}
        tone={isSwitchMode ? 'warning' : 'neutral'}
        eyebrow={isAr ? 'رفيق مسار' : 'Rafiq MASAR'}
        title={
          isSwitchMode
            ? isAr
              ? 'تبديل التخصص بأمان مع حفظ سجلّك السابق'
              : 'Safe major switch — your previous history stays intact'
            : isAr
            ? 'تسلسل أكاديمي دقيق لجامعات غزة والضفة الغربية'
            : 'Structured Palestinian university hierarchy (Gaza & West Bank)'
        }
        message={
          isSwitchMode
            ? isAr
              ? 'سيتم أرشفة السياق الأكاديمي السابق والاحتفاظ بسجلاته دون خلط الساعات أو المعدل مع التخصص الجديد.'
              : 'Your previous academic context will be archived safely without mixing credits or GPA into the new major.'
            : isAr
            ? 'إن لم تجد جامعتك أو تخصصك في القائمة، انتقل مباشرة إلى الإدخال اليدوي أو تجاوز الخطوة مؤقتًا.'
            : 'If your university or major is not listed yet, switch to manual entry or skip this step for now.'
        }
      />

      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      <Surface padding="lg" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            value={useCustom ? 'custom' : 'catalog'}
            onChange={(val) => setUseCustom(val === 'custom')}
            options={[
              { id: 'catalog', label: isAr ? 'من الدليل الأكاديمي' : 'From Academic Directory' },
              { id: 'custom', label: isAr ? 'إدخال يدوي' : 'Enter Manually' },
            ]}
          />
          <div className="flex items-center gap-2 text-xs text-[#475569]">
            <GraduationCap className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <span>{isAr ? 'دبلوم · بكالوريوس · ماجستير' : 'Diploma · Bachelor · Master'}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {!useCustom ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
                <span className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  <span>{isAr ? 'تصفية الجامعات حسب المنطقة' : 'Filter Universities by Region'}</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', isAr ? 'الكل' : 'All'],
                      ['gaza', isAr ? 'قطاع غزة' : 'Gaza Strip'],
                      ['west_bank', isAr ? 'الضفة الغربية' : 'West Bank'],
                      ['national', isAr ? 'مفتوحة / وطنية' : 'National / Open'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setRegionFilter(val)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        regionFilter === val
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] hover:bg-[#EFF6FF]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="onb-uni" className="block text-xs font-semibold mb-1.5">
                    {isAr ? '1. الجامعة' : '1. University'}
                  </label>
                  <select
                    id="onb-uni"
                    required
                    value={universityId}
                    onChange={(e) => void handleUniversityChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                  >
                    <option value="">{isAr ? 'اختر الجامعة...' : 'Select University...'}</option>
                    {visibleUniversities.map((u) => (
                      <option key={u.id} value={u.id}>
                        {isAr ? u.name_ar : u.name_en} {u.city ? `(${u.city})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="onb-degree" className="block text-xs font-semibold mb-1.5">
                    {isAr ? 'تصفية حسب الدرجة (اختياري)' : 'Filter by Degree (Optional)'}
                  </label>
                  <select
                    id="onb-degree"
                    value={degreeId}
                    onChange={(e) => {
                      const nextDeg = e.target.value;
                      setDegreeId(nextDeg);
                      if (selectedMajor && nextDeg) {
                        const match = selectedMajor.programs.find((p) => String(p.academic_degree_id) === nextDeg);
                        setAcademicProgramId(match ? String(match.id) : '');
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                  >
                    <option value="">{isAr ? 'جميع الدرجات العلمية' : 'All Degrees'}</option>
                    {degrees.map((d) => (
                      <option key={d.id} value={d.id}>
                        {isAr ? d.name_ar : d.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="onb-faculty" className="block text-xs font-semibold mb-1.5">
                    {isAr ? '2. الكلية' : '2. Faculty'}
                  </label>
                  <select
                    id="onb-faculty"
                    required
                    disabled={!universityId || loadingFaculties}
                    value={facultyId}
                    onChange={(e) => void handleFacultyChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                  >
                    <option value="">
                      {loadingFaculties
                        ? isAr
                          ? 'جاري تحميل الكليات...'
                          : 'Loading faculties...'
                        : !universityId
                        ? isAr
                          ? 'اختر الجامعة أولًا'
                          : 'Select university first'
                        : faculties.length === 0
                        ? isAr
                          ? 'لا توجد كليات مسجلة'
                          : 'No faculties available'
                        : isAr
                        ? 'اختر الكلية...'
                        : 'Select Faculty...'}
                    </option>
                    {faculties.map((f) => (
                      <option key={f.id} value={f.id}>
                        {isAr ? f.name_ar : f.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="onb-department" className="block text-xs font-semibold mb-1.5">
                    {isAr ? '3. القسم العلمي' : '3. Department'}
                  </label>
                  <select
                    id="onb-department"
                    required
                    disabled={!facultyId || loadingDepartments}
                    value={departmentId}
                    onChange={(e) => void handleDepartmentChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                  >
                    <option value="">
                      {loadingDepartments
                        ? isAr
                          ? 'جاري تحميل الأقسام...'
                          : 'Loading departments...'
                        : !facultyId
                        ? isAr
                          ? 'اختر الكلية أولًا'
                          : 'Select faculty first'
                        : departments.length === 0
                        ? isAr
                          ? 'لا توجد أقسام مسجلة'
                          : 'No departments available'
                        : isAr
                        ? 'اختر القسم العلمي...'
                        : 'Select Department...'}
                    </option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {isAr ? d.name_ar : d.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="onb-major" className="block text-xs font-semibold mb-1.5">
                    {isAr ? '4. التخصص الأكاديمي' : '4. Academic Major'}
                  </label>
                  <select
                    id="onb-major"
                    required
                    disabled={!departmentId || loadingMajors}
                    value={majorId}
                    onChange={(e) => handleMajorChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                  >
                    <option value="">
                      {loadingMajors
                        ? isAr
                          ? 'جاري تحميل التخصصات...'
                          : 'Loading majors...'
                        : !departmentId
                        ? isAr
                          ? 'اختر القسم أولًا'
                          : 'Select department first'
                        : filteredMajors.length === 0
                        ? isAr
                          ? 'لا توجد تخصصات مطابقة للدرجة المختارة في هذا القسم'
                          : 'No majors match the selected degree in this department'
                        : isAr
                        ? 'اختر التخصص...'
                        : 'Select Major...'}
                    </option>
                    {filteredMajors.map((m) => (
                      <option key={m.id} value={m.id}>
                        {isAr ? m.name_ar : m.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedMajor && availableProgramsForMajor.length > 0 && (
                  <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-[#0F172A]">
                        {isAr ? '5. البرنامج والدرجة المعتمدة' : '5. Accredited Academic Program'}
                      </div>
                      <div className="text-xs text-[#475569]">
                        {isAr ? selectedMajor.name_ar : selectedMajor.name_en}
                        {selectedProgramObj?.total_credits
                          ? ` · ${selectedProgramObj.total_credits} ${isAr ? 'ساعة معتمدة' : 'credits'}`
                          : ''}
                        {selectedProgramObj?.study_years
                          ? ` · ${selectedProgramObj.study_years} ${isAr ? 'سنوات' : 'years'}`
                          : ''}
                      </div>
                    </div>
                    {availableProgramsForMajor.length > 1 ? (
                      <select
                        aria-label={isAr ? 'اختر البرنامج والدرجة' : 'Select academic program degree'}
                        value={selectedProgramObj?.id ?? ''}
                        onChange={(e) => {
                          const p = availableProgramsForMajor.find((x) => String(x.id) === e.target.value);
                          if (p) {
                            setAcademicProgramId(String(p.id));
                            setDegreeId(String(p.academic_degree_id));
                          }
                        }}
                        className="px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs bg-white font-semibold"
                      >
                        {availableProgramsForMajor.map((p) => (
                          <option key={p.id} value={p.id}>
                            {isAr ? p.degree_name_ar : p.degree_name_en}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="px-3 py-1 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] text-xs font-bold">
                        {isAr ? selectedProgramObj?.degree_name_ar : selectedProgramObj?.degree_name_en}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="onb-custom-degree" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'الدرجة الأكاديمية' : 'Academic Degree'}
                </label>
                <select
                  id="onb-custom-degree"
                  required
                  value={degreeId}
                  onChange={(e) => setDegreeId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                >
                  <option value="">{isAr ? 'اختر الدرجة' : 'Select Degree'}</option>
                  {degrees.map((d) => (
                    <option key={d.id} value={d.id}>
                      {isAr ? d.name_ar : d.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="onb-custom-uni" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'اسم الجامعة (اختياري)' : 'University Name (Optional)'}
                </label>
                <input
                  id="onb-custom-uni"
                  type="text"
                  value={universityCustom}
                  onChange={(e) => setUniversityCustom(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label htmlFor="onb-custom-college" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'اسم الكلية (اختياري)' : 'Faculty / College Name (Optional)'}
                </label>
                <input
                  id="onb-custom-college"
                  type="text"
                  value={collegeCustom}
                  onChange={(e) => setCollegeCustom(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label htmlFor="onb-custom-major" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'اسم التخصص الشخصي' : 'Personal Major Name'}
                </label>
                <input
                  id="onb-custom-major"
                  type="text"
                  required
                  minLength={2}
                  value={majorCustom}
                  onChange={(e) => setMajorCustom(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#E2E8F0]">
            <div>
              <label htmlFor="onb-year" className="block text-xs font-semibold mb-1.5">
                {isAr ? 'سنة الالتحاق' : 'Admission Year'}
              </label>
              <input
                id="onb-year"
                type="number"
                min={2000}
                max={2035}
                value={admissionYear}
                onChange={(e) => setAdmissionYear(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
              />
            </div>
            <div>
              <label htmlFor="onb-level" className="block text-xs font-semibold mb-1.5">
                {isAr ? 'المستوى / السنة الحالية' : 'Current Level / Year'}
              </label>
              <input
                id="onb-level"
                type="number"
                min={1}
                max={8}
                value={currentLevel}
                onChange={(e) => setCurrentLevel(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm font-tabular"
              />
            </div>
            <div>
              <label htmlFor="onb-term" className="block text-xs font-semibold mb-1.5">
                {isAr ? 'الفصل الحالي' : 'Current Term'}
              </label>
              <select
                id="onb-term"
                value={currentTerm}
                onChange={(e) => setCurrentTerm(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm bg-white"
              >
                <option value="1">{isAr ? 'الفصل الأول' : 'Term 1 (Fall)'}</option>
                <option value="2">{isAr ? 'الفصل الثاني' : 'Term 2 (Spring)'}</option>
                <option value="3">{isAr ? 'الفصل الصيفي' : 'Summer Term'}</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#F1F5F9]">
            {onSkip && (
              <button
                type="button"
                onClick={() => void onSkip()}
                className="px-4 py-2.5 min-h-[42px] rounded-xl text-sm font-medium text-[#475569] hover:bg-[#F1F5F9]"
              >
                {isAr ? 'تجاوز مؤقتًا ومتابعة للأدوات' : 'Skip for now'}
              </button>
            )}
            <button
              type="submit"
              disabled={busy || (!useCustom && !selectedProgramObj)}
              className="px-6 py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed ms-auto"
            >
              {busy ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ السياق الأكاديمي' : 'Save Academic Context'}
            </button>
          </div>
        </form>
      </Surface>
    </div>
  );
};
