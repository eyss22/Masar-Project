import React, { useEffect, useMemo, useState } from 'react';
import { Building2, CheckCircle2, GraduationCap, MapPin } from 'lucide-react';
import type {
  AcademicProfile,
  Locale,
  V1Degree,
  V1Faculty,
  V1Major,
  V1University,
} from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateError } from '../i18n/translations';
import { ErrorState, LoadingSkeleton, PageHeader, SegmentedControl, SubtleBanner, Surface } from './ui/DesignSystem';
import { CompanionBanner } from './ui/MasarCompanion';

interface OnboardingWizardProps {
  locale: Locale;
  existingProfile: AcademicProfile | null;
  isSwitchMode?: boolean;
  onComplete: () => Promise<void>;
  onSkip?: () => Promise<void>;
}

type RegionOption = 'all' | 'gaza' | 'west_bank' | 'jerusalem' | 'national';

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
  const [useCustom, setUseCustom] = useState(
    Boolean(existingProfile?.majorCustom && !existingProfile.programId && !existingProfile.academicProgramId)
  );

  const [regionFilter, setRegionFilter] = useState<RegionOption>('all');
  const [universities, setUniversities] = useState<V1University[]>([]);
  const [degrees, setDegrees] = useState<V1Degree[]>([]);
  const [faculties, setFaculties] = useState<V1Faculty[]>([]);
  const [majors, setMajors] = useState<V1Major[]>([]);

  const [loadingFaculties, setLoadingFaculties] = useState(false);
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
        const matchedUni = uniRes.data.find((u) => u.id === existingProfile.universityId);
        if (matchedUni) {
          setRegionFilter(matchedUni.region);
        }
        const facRes = await apiFetch<{ data: V1Faculty[] }>(`/api/v1/universities/${existingProfile.universityId}/faculties`);
        setFaculties(facRes.data);
        if (existingProfile.facultyId) {
          const majRes = await apiFetch<{ data: V1Major[] }>(`/api/v1/faculties/${existingProfile.facultyId}/majors`);
          setMajors(majRes.data);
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

  const selectedUniversity = useMemo(() => {
    return universities.find((u) => String(u.id) === universityId) ?? null;
  }, [universities, universityId]);

  const handleRegionChange = (nextRegion: RegionOption) => {
    setRegionFilter(nextRegion);
    setUniversityId('');
    setFacultyId('');
    setDepartmentId('');
    setMajorId('');
    setAcademicProgramId('');
    setFaculties([]);
    setMajors([]);
    setError(null);
  };

  const handleUniversityChange = async (nextUniId: string) => {
    setUniversityId(nextUniId);
    setFacultyId('');
    setDepartmentId('');
    setMajorId('');
    setAcademicProgramId('');
    setFaculties([]);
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
    setMajors([]);
    setError(null);

    if (!nextFacultyId) return;
    setLoadingMajors(true);
    try {
      const res = await apiFetch<{ data: V1Major[] }>(`/api/v1/faculties/${nextFacultyId}/majors`);
      setMajors(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoadingMajors(false);
    }
  };

  const filteredMajors = useMemo(() => {
    if (!degreeId) return majors;
    return majors.filter((m) => (m.programs ?? []).some((p) => String(p.academic_degree_id) === degreeId));
  }, [majors, degreeId]);

  const selectedMajor = useMemo(() => {
    return majors.find((m) => String(m.id) === majorId) ?? null;
  }, [majors, majorId]);

  const availableProgramsForMajor = useMemo(() => {
    if (!selectedMajor) return [];
    const programs = selectedMajor.programs ?? [];
    if (!degreeId) return programs;
    const matched = programs.filter((p) => String(p.academic_degree_id) === degreeId);
    return matched.length > 0 ? matched : programs;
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
    if (!maj) {
      setDepartmentId('');
      setAcademicProgramId('');
      return;
    }
    setDepartmentId(String(maj.department_id));
    const programs = maj.programs ?? [];
    if (programs.length === 0) {
      setAcademicProgramId('');
      return;
    }
    const matchingDeg = degreeId
      ? programs.find((p) => String(p.academic_degree_id) === degreeId)
      : programs[0];
    const picked = matchingDeg ?? programs[0];
    setAcademicProgramId(String(picked.id));
    setDegreeId(String(picked.academic_degree_id));
  };

  const handleDegreeFilterChange = (nextDeg: string) => {
    setDegreeId(nextDeg);
    if (!selectedMajor) return;
    const programs = selectedMajor.programs ?? [];
    if (nextDeg && !programs.some((p) => String(p.academic_degree_id) === nextDeg)) {
      setMajorId('');
      setDepartmentId('');
      setAcademicProgramId('');
      return;
    }
    const match = nextDeg ? programs.find((p) => String(p.academic_degree_id) === nextDeg) : programs[0];
    setAcademicProgramId(match ? String(match.id) : '');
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

  const regionLabel = (r: string) => {
    if (r === 'gaza') return isAr ? 'قطاع غزة' : 'Gaza Strip';
    if (r === 'west_bank') return isAr ? 'الضفة الغربية' : 'West Bank';
    if (r === 'jerusalem') return isAr ? 'القدس' : 'Jerusalem';
    return isAr ? 'وطنية / مفتوحة' : 'National / Open';
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeader
        eyebrow={isAr ? 'إعداد الرحلة الجامعية · دليل مؤسسات التعليم العالي الفلسطينية' : 'Academic Setup · Palestinian Higher Education Directory'}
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
            ? 'اختر المنطقة، ثم الجامعة، ثم الكلية، ثم التخصص وفق الدليل الأكاديمي الموثق، أو انتقل للإدخال اليدوي.'
            : 'Select Region, University, College, and Specialization dynamically from the verified directory, or enter manually.'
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
            ? 'تسلسل أكاديمي موثق لجامعات غزة والضفة الغربية والقدس'
            : 'Verified hierarchy for Gaza, West Bank & Jerusalem institutions'
        }
        message={
          isSwitchMode
            ? isAr
              ? 'سيتم أرشفة السياق الأكاديمي السابق والاحتفاظ بسجلاته دون خلط الساعات أو المعدل مع التخصص الجديد.'
              : 'Your previous academic context will be archived safely without mixing credits or GPA into the new major.'
            : isAr
            ? 'لا تظهر هنا إلا المؤسسات والكليات والتخصصات الموثقة والفعّالة؛ إن لم تجد تخصصك بعد استخدم الإدخال اليدوي.'
            : 'Only verified active institutions, colleges, and specializations appear here; switch to manual entry if needed.'
        }
      />

      {error && <SubtleBanner tone="error">{error}</SubtleBanner>}

      <Surface padding="lg" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            value={useCustom ? 'custom' : 'catalog'}
            onChange={(val) => setUseCustom(val === 'custom')}
            options={[
              { id: 'catalog', label: isAr ? 'من الدليل الأكاديمي الموثق' : 'Verified Directory' },
              { id: 'custom', label: isAr ? 'إدخال يدوي' : 'Enter Manually' },
            ]}
          />
          <div className="flex items-center gap-2 text-xs text-[#475569]">
            <GraduationCap className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <span>{isAr ? 'المنطقة ← الجامعة ← الكلية ← التخصص' : 'Region → University → College → Major'}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {!useCustom ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="onb-region" className="block text-xs font-semibold mb-1.5 text-[#0F172A]">
                    {isAr ? '1. المنطقة' : '1. Region'}
                  </label>
                  <select
                    id="onb-region"
                    value={regionFilter}
                    onChange={(e) => handleRegionChange(e.target.value as RegionOption)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                  >
                    <option value="all">{isAr ? 'جميع المناطق (غزة، الضفة، القدس، الوطنية)' : 'All Regions'}</option>
                    <option value="gaza">{isAr ? 'قطاع غزة' : 'Gaza Strip'}</option>
                    <option value="west_bank">{isAr ? 'الضفة الغربية' : 'West Bank'}</option>
                    <option value="jerusalem">{isAr ? 'القدس' : 'Jerusalem'}</option>
                    <option value="national">{isAr ? 'جامعات وطنية / مفتوحة' : 'National / Open Universities'}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="onb-uni" className="block text-xs font-semibold mb-1.5 text-[#0F172A]">
                    {isAr ? '2. الجامعة أو الكلية الجامعية' : '2. University / College'}
                  </label>
                  <select
                    id="onb-uni"
                    required
                    value={universityId}
                    onChange={(e) => void handleUniversityChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                  >
                    <option value="">
                      {visibleUniversities.length === 0
                        ? isAr
                          ? 'لا توجد مؤسسات موثقة في هذه المنطقة'
                          : 'No verified institutions in this region'
                        : isAr
                        ? 'اختر الجامعة...'
                        : 'Select University...'}
                    </option>
                    {visibleUniversities.map((u) => {
                      const loc = isAr ? u.governorate_ar || u.city : u.governorate_en || u.city;
                      return (
                        <option key={u.id} value={u.id}>
                          {isAr ? u.name_ar : u.name_en}
                          {loc ? ` (${loc})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label htmlFor="onb-faculty" className="block text-xs font-semibold mb-1.5 text-[#0F172A]">
                    {isAr ? '3. الكلية' : '3. College / Faculty'}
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
                          : 'Loading colleges...'
                        : !universityId
                        ? isAr
                          ? 'اختر الجامعة أولًا'
                          : 'Select university first'
                        : faculties.length === 0
                        ? isAr
                          ? 'لا توجد كليات موثقة لهذه الجامعة'
                          : 'No verified colleges for this university'
                        : isAr
                        ? 'اختر الكلية...'
                        : 'Select College...'}
                    </option>
                    {faculties.map((f) => (
                      <option key={f.id} value={f.id}>
                        {isAr ? f.name_ar : f.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="onb-major" className="block text-xs font-semibold mb-1.5 text-[#0F172A]">
                    {isAr ? '4. التخصص' : '4. Specialization / Major'}
                  </label>
                  <select
                    id="onb-major"
                    required
                    disabled={!facultyId || loadingMajors}
                    value={majorId}
                    onChange={(e) => handleMajorChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                  >
                    <option value="">
                      {loadingMajors
                        ? isAr
                          ? 'جاري تحميل التخصصات...'
                          : 'Loading specializations...'
                        : !facultyId
                        ? isAr
                          ? 'اختر الكلية أولًا'
                          : 'Select college first'
                        : filteredMajors.length === 0
                        ? isAr
                          ? 'لا توجد تخصصات مطابقة داخل هذه الكلية'
                          : 'No verified specializations match inside this college'
                        : isAr
                        ? 'اختر التخصص...'
                        : 'Select Specialization...'}
                    </option>
                    {filteredMajors.map((m) => (
                      <option key={m.id} value={m.id}>
                        {isAr ? m.name_ar : m.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex-1 min-w-[200px]">
                    <label htmlFor="onb-degree" className="block text-xs font-semibold mb-1 text-[#475569]">
                      {isAr ? 'تصفية التخصصات حسب الدرجة العلمية (اختياري)' : 'Filter Specializations by Degree (Optional)'}
                    </label>
                    <select
                      id="onb-degree"
                      value={degreeId}
                      onChange={(e) => handleDegreeFilterChange(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white"
                    >
                      <option value="">{isAr ? 'جميع الدرجات العلمية (دبلوم · بكالوريوس · ماجستير)' : 'All Degrees'}</option>
                      {degrees.map((d) => (
                        <option key={d.id} value={d.id}>
                          {isAr ? d.name_ar : d.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedUniversity && (
                    <div className="text-xs text-[#475569] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                      <MapPin className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                      <span>
                        {regionLabel(selectedUniversity.region)}
                        {(isAr ? selectedUniversity.governorate_ar : selectedUniversity.governorate_en)
                          ? ` · ${isAr ? selectedUniversity.governorate_ar : selectedUniversity.governorate_en}`
                          : selectedUniversity.city
                          ? ` · ${selectedUniversity.city}`
                          : ''}
                      </span>
                    </div>
                  )}
                </div>

                {selectedMajor && availableProgramsForMajor.length > 0 && (
                  <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                        <span>{isAr ? 'البرنامج الأكاديمي الموثق' : 'Verified Academic Program'}</span>
                      </div>
                      <div className="text-xs text-[#475569]">
                        <span className="font-semibold text-[#0F172A]">
                          {isAr ? selectedMajor.name_ar : selectedMajor.name_en}
                        </span>
                        {(isAr ? selectedMajor.department_name_ar : selectedMajor.department_name_en) && (
                          <span> · {isAr ? selectedMajor.department_name_ar : selectedMajor.department_name_en}</span>
                        )}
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
                        aria-label={isAr ? 'اختر الدرجة العلمية للبرنامج' : 'Select program degree'}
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
              className="px-6 py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed ms-auto inline-flex items-center gap-2"
            >
              <Building2 className="w-4 h-4" aria-hidden="true" />
              <span>{busy ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ السياق الأكاديمي' : 'Save Academic Context'}</span>
            </button>
          </div>
        </form>
      </Surface>
    </div>
  );
};
