import React, { useEffect, useState } from 'react';
import { HelpCircle, Search, Stethoscope } from 'lucide-react';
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

interface GuidanceItem {
  id: number;
  title_ar: string;
  title_en: string;
  content_ar: string;
  content_en: string;
  guidance_type: string;
}

interface GuidanceResponse {
  isMedicalEligible: boolean;
  items: GuidanceItem[];
  medicalDictionary: GuidanceItem[];
}

export const GuidanceView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [data, setData] = useState<GuidanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<'guides' | 'dictionary'>('guides');
  const [search, setSearch] = useState('');

  const loadGuidance = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<GuidanceResponse>('/api/guidance');
      setData(res);
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGuidance();
  }, []);

  if (loading) return <LoadingSkeleton rows={3} />;
  if (loadError || !data) {
    return (
      <ErrorState
        locale={locale}
        message={loadError ?? (isAr ? 'تعذر تحميل إرشادات الطالب.' : 'Unable to load Student Guidance.')}
        onRetry={() => void loadGuidance()}
      />
    );
  }

  const q = search.trim().toLowerCase();
  const filteredGuides = data.items.filter(
    (g) =>
      !q ||
      g.title_ar.toLowerCase().includes(q) ||
      g.title_en.toLowerCase().includes(q) ||
      g.content_ar.toLowerCase().includes(q) ||
      g.content_en.toLowerCase().includes(q)
  );
  const filteredMed = data.medicalDictionary.filter(
    (g) =>
      !q ||
      g.title_ar.toLowerCase().includes(q) ||
      g.title_en.toLowerCase().includes(q) ||
      g.content_ar.toLowerCase().includes(q) ||
      g.content_en.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAr ? 'النصائح والمراجع الدراسية' : 'Study Guides & References'}
        title={isAr ? 'إرشادات الطالب والمراجع الدراسية' : 'Student Guidance & Study References'}
        subtitle={
          isAr
            ? 'نصائح دراسية ومراجع وقنوات تعليمية موثوقة. الدورات والشهادات المهنية متاحة في قسم اكتشف مسارك فقط.'
            : 'Study guides, reference books, and learning channels. Training courses and certificates belong strictly in Explore Your Path.'
        }
        action={
          data.isMedicalEligible ? (
            <SegmentedControl
              ariaLabel={isAr ? 'تبويبات الإرشادات' : 'Guidance tabs'}
              value={tab}
              onChange={(next) => setTab(next as typeof tab)}
              options={[
                { id: 'guides', label: isAr ? 'الإرشادات' : 'Guidance', icon: <HelpCircle className="w-3.5 h-3.5" /> },
                {
                  id: 'dictionary',
                  label: isAr ? 'القاموس الطبي' : 'Medical Dictionary',
                  icon: <Stethoscope className="w-3.5 h-3.5" />,
                },
              ]}
            />
          ) : undefined
        }
      />

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3.5" aria-hidden="true" />
        <label htmlFor="guidance-search" className="sr-only">
          {isAr ? 'بحث في الإرشادات' : 'Search guidance'}
        </label>
        <input
          id="guidance-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isAr ? 'ابحث في الإرشادات أو المصطلحات...' : 'Search guidance or medical terms...'}
          className="w-full ps-10 pe-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm min-h-[44px] sm:min-h-[42px]"
        />
      </div>

      {tab === 'guides' ? (
        filteredGuides.length === 0 ? (
          <Surface>
            <EmptyState
              companionMood="studying"
              title={isAr ? 'لا توجد إرشادات مطابقة لبحثك' : 'No matching guidance items'}
            />
          </Surface>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredGuides.map((g) => (
              <Surface key={g.id}>
                <div className="text-xs font-semibold text-[#1E3A5F] mb-1.5">
                  {translateEnum('guidanceType', g.guidance_type, locale)}
                </div>
                <h2 className="text-base font-bold text-[#0F172A]">{isAr ? g.title_ar : g.title_en}</h2>
                <p className="text-sm text-[#475569] mt-2 leading-relaxed">{isAr ? g.content_ar : g.content_en}</p>
              </Surface>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <SubtleBanner tone="warning">
            {isAr
              ? 'تنبيه مهم: هذا القاموس الطبي مخصص للمراجعة الدراسية لطلبة الطب والتمريض فقط، ولا يقدم تشخيصًا أو علاجًا طبيًا ولا يغني عن المختص.'
              : 'Disclaimer: This medical dictionary is strictly for academic study reference (Medicine & Nursing) and never replaces clinical medical advice.'}
          </SubtleBanner>

          {filteredMed.length === 0 ? (
            <Surface>
              <EmptyState
                companionMood="studying"
                title={isAr ? 'لا توجد مصطلحات مطابقة لبحثك' : 'No matching medical terms'}
              />
            </Surface>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMed.map((m) => (
                <Surface key={m.id}>
                  <div className="text-xs font-semibold text-[#0F766E] mb-1">
                    {translateEnum('guidanceType', m.guidance_type, locale)}
                  </div>
                  <h2 className="text-base font-bold text-[#0F172A]">{isAr ? m.title_ar : m.title_en}</h2>
                  <p className="text-sm text-[#475569] mt-2 leading-relaxed">{isAr ? m.content_ar : m.content_en}</p>
                </Surface>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
