import React, { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import type { AcademicProfile, Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateError } from '../i18n/translations';
import { ErrorState, LoadingSkeleton, PageHeader, SegmentedControl, SubtleBanner, Surface } from './ui/DesignSystem';
import { CompanionBanner } from './ui/MasarCompanion';

interface CatalogData {
  countries: Array<{ id: number; code: string; name_ar: string; name_en: string }>;
  universities: Array<{ id: number; country_id: number; name_ar: string; name_en: string }>;
  colleges: Array<{ id: number; university_id: number; name_ar: string; name_en: string }>;
  degrees: Array<{ id: number; code: string; name_ar: string; name_en: string }>;
  programs: Array<{ id: number; college_id: number; degree_id: number; name_ar: string; name_en: string }>;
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
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [useCustom, setUseCustom] = useState(false);

  const [countryId, setCountryId] = useState<string>('');
  const [universityId, setUniversityId] = useState<string>('');
  const [collegeId, setCollegeId] = useState<string>('');
  const [degreeId, setDegreeId] = useState<string>(existingProfile?.degreeId ? String(existingProfile.degreeId) : '');
  const [programId, setProgramId] = useState<string>(existingProfile?.programId ? String(existingProfile.programId) : '');

  const [universityCustom, setUniversityCustom] = useState(existingProfile?.universityCustom ?? '');
  const [collegeCustom, setCollegeCustom] = useState(existingProfile?.collegeCustom ?? '');
  const [majorCustom, setMajorCustom] = useState(existingProfile?.majorCustom ?? '');

  const [admissionYear, setAdmissionYear] = useState<string>(String(existingProfile?.admissionYear ?? 2026));
  const [currentLevel, setCurrentLevel] = useState<string>(String(existingProfile?.currentLevel ?? 1));
  const [currentTerm, setCurrentTerm] = useState<string>(String(existingProfile?.currentTerm ?? 1));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = async () => {
    setLoadingCatalog(true);
    setLoadError(null);
    try {
      const data = await apiFetch<CatalogData>('/api/directory/catalog');
      setCatalog(data);
      if (data.countries.length > 0 && !countryId) {
        setCountryId(String(data.countries[0].id));
      }
      if (existingProfile?.majorCustom && !existingProfile.programId) {
        setUseCustom(true);
      }
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, []);

  const filteredUnis = catalog?.universities.filter((u) => !countryId || String(u.country_id) === countryId) ?? [];
  const filteredColleges = catalog?.colleges.filter((c) => !universityId || String(c.university_id) === universityId) ?? [];
  const filteredPrograms =
    catalog?.programs.filter(
      (p) => (!collegeId || String(p.college_id) === collegeId) && (!degreeId || String(p.degree_id) === degreeId)
    ) ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/onboarding/profile', {
        method: 'POST',
        body: {
          programId: useCustom ? null : programId ? Number(programId) : null,
          degreeId: degreeId ? Number(degreeId) : null,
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

  if (loadingCatalog) return <LoadingSkeleton rows={2} />;
  if (loadError) return <ErrorState locale={locale} message={loadError} onRetry={() => void loadCatalog()} />;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeader
        eyebrow={isAr ? 'إعداد الرحلة الجامعية' : 'Academic Setup'}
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
            ? 'اختر جامعتك وتخصصك من الدليل المرجعي أو أدخل سياقك الشخصي بحرية. يمكنك تعديل أو تجاوز الخطوة مؤقتًا.'
            : 'Select your university and program from the reference catalog or enter your personal context freely.'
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
            ? 'دعنا نهيئ مساحتك حسب درجتك وتخصصك'
            : 'Let’s tailor your workspace to your degree and program'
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
              { id: 'catalog', label: isAr ? 'الاختيار من الدليل المرجعي' : 'Select from Catalog' },
              { id: 'custom', label: isAr ? 'جامعتي / تخصصي غير موجود' : 'Enter Manually' },
            ]}
          />
          <div className="flex items-center gap-2 text-xs text-[#475569]">
            <GraduationCap className="w-4 h-4 text-[#1E3A5F]" />
            <span>{isAr ? 'دبلوم · بكالوريوس · ماجستير' : 'Diploma · Bachelor · Master'}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {!useCustom ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="onb-country" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'الدولة' : 'Country'}
                </label>
                <select
                  id="onb-country"
                  value={countryId}
                  onChange={(e) => {
                    setCountryId(e.target.value);
                    setUniversityId('');
                    setCollegeId('');
                    setProgramId('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                >
                  <option value="">{isAr ? 'الكل' : 'All'}</option>
                  {catalog?.countries.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isAr ? c.name_ar : c.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="onb-degree" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'الدرجة الأكاديمية' : 'Academic Degree'}
                </label>
                <select
                  id="onb-degree"
                  value={degreeId}
                  onChange={(e) => {
                    setDegreeId(e.target.value);
                    setProgramId('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                >
                  <option value="">{isAr ? 'اختر الدرجة' : 'Select Degree'}</option>
                  {catalog?.degrees.map((d) => (
                    <option key={d.id} value={d.id}>
                      {isAr ? d.name_ar : d.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="onb-uni" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'الجامعة' : 'University'}
                </label>
                <select
                  id="onb-uni"
                  value={universityId}
                  onChange={(e) => {
                    setUniversityId(e.target.value);
                    setCollegeId('');
                    setProgramId('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                >
                  <option value="">{isAr ? 'اختر الجامعة' : 'Select University'}</option>
                  {filteredUnis.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isAr ? u.name_ar : u.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="onb-college" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'الكلية' : 'College'}
                </label>
                <select
                  id="onb-college"
                  value={collegeId}
                  onChange={(e) => {
                    setCollegeId(e.target.value);
                    setProgramId('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                >
                  <option value="">{isAr ? 'اختر الكلية' : 'Select College'}</option>
                  {filteredColleges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isAr ? c.name_ar : c.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="onb-program" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'التخصص / البرنامج' : 'Program / Major'}
                </label>
                <select
                  id="onb-program"
                  required
                  value={programId}
                  onChange={(e) => setProgramId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                >
                  <option value="">{isAr ? 'اختر التخصص' : 'Select Program'}</option>
                  {filteredPrograms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {isAr ? p.name_ar : p.name_en}
                    </option>
                  ))}
                </select>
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
                  {catalog?.degrees.map((d) => (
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
                  {isAr ? 'اسم الكلية (اختياري)' : 'College Name (Optional)'}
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
              disabled={busy}
              className="px-6 py-2.5 min-h-[44px] rounded-xl bg-[#1E3A5F] text-white text-sm font-semibold hover:bg-[#152A45] disabled:opacity-50 ms-auto"
            >
              {busy ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ السياق الأكاديمي' : 'Save Academic Context'}
            </button>
          </div>
        </form>
      </Surface>
    </div>
  );
};
