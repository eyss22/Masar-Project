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
    <div className="d-flex flex-column gap-4">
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
                { id: 'guides', label: isAr ? 'الإرشادات' : 'Guidance', icon: <HelpCircle size={14} /> },
                {
                  id: 'dictionary',
                  label: isAr ? 'القاموس الطبي' : 'Medical Dictionary',
                  icon: <Stethoscope size={14} />,
                },
              ]}
            />
          ) : undefined
        }
      />

      <div className="position-relative" style={{ maxWidth: '28rem' }}>
        <Search
          size={16}
          className="position-absolute top-50 translate-middle-y pointer-events-none"
          style={{ insetInlineStart: '0.875rem', color: '#475569' }}
          aria-hidden="true"
        />
        <label htmlFor="guidance-search" className="visually-hidden">
          {isAr ? 'بحث في الإرشادات' : 'Search guidance'}
        </label>
        <input
          id="guidance-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isAr ? 'ابحث في الإرشادات أو المصطلحات...' : 'Search guidance or medical terms...'}
          className="masar-input"
          style={{ paddingInlineStart: '2.5rem' }}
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
          <div className="row g-3">
            {filteredGuides.map((g) => (
              <div key={g.id} className="col-12 col-md-6">
                <Surface className="h-100">
                  <div className="fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#1D4ED8' }}>
                    {translateEnum('guidanceType', g.guidance_type, locale)}
                  </div>
                  <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                    {isAr ? g.title_ar : g.title_en}
                  </h2>
                  <p className="small mt-2 mb-0" style={{ color: '#475569', lineHeight: 1.65 }}>
                    {isAr ? g.content_ar : g.content_en}
                  </p>
                </Surface>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="d-flex flex-column gap-3">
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
            <div className="row g-3">
              {filteredMed.map((m) => (
                <div key={m.id} className="col-12 col-md-6">
                  <Surface className="h-100">
                    <div className="fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F766E' }}>
                      {translateEnum('guidanceType', m.guidance_type, locale)}
                    </div>
                    <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                      {isAr ? m.title_ar : m.title_en}
                    </h2>
                    <p className="small mt-2 mb-0" style={{ color: '#475569', lineHeight: 1.65 }}>
                      {isAr ? m.content_ar : m.content_en}
                    </p>
                  </Surface>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
