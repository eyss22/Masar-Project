import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import type { Locale } from '../types/masar';
import { translateEnum, translateError } from '../i18n/translations';
import { apiFetch, ApiError } from '../utils/api';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  SegmentedControl,
  SubtleBanner,
  Surface,
} from './ui/DesignSystem';

interface ExploreData {
  fields: Array<{ id: number; title_ar: string; title_en: string; description_ar: string; description_en: string }>;
  paths: Array<{ id: number; field_id: number; title_ar: string; title_en: string; description_ar: string; description_en: string; enrolled: number }>;
  levels: Array<{ id: number; path_id: number; title_ar: string; title_en: string }>;
  stages: Array<{ id: number; level_id: number; title_ar: string; title_en: string }>;
  lessons: Array<{
    id: number;
    stage_id: number;
    path_id: number;
    title_ar: string;
    title_en: string;
    content_ar: string;
    content_en: string;
    required: number;
    completed: number;
  }>;
  opportunities: Array<{
    id: number;
    field_id: number;
    type: 'training_course' | 'professional_certificate';
    title_ar: string;
    title_en: string;
    provider_name: string;
    description_ar: string;
    description_en: string;
    external_url: string;
    language: string;
    level: string;
    cost_type: string;
    price: number | null;
    currency: string | null;
    last_verified_at: string;
  }>;
  progressByPath: Record<number, { completedRequired: number; totalRequired: number; percent: number }>;
}

export const ExploreView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [data, setData] = useState<ExploreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tab, setTab] = useState<'paths' | 'my_paths' | 'courses' | 'certificates'>('paths');
  const [selectedFieldId, setSelectedFieldId] = useState<number | null>(null);
  const [selectedPathId, setSelectedPathId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadExplore = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<ExploreData>('/api/explore');
      setData(res);
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExplore();
  }, []);

  const handleEnroll = async (pathId: number) => {
    setActionError(null);
    try {
      await apiFetch(`/api/explore/paths/${pathId}/enroll`, { method: 'POST' });
      setSelectedPathId(pathId);
      setNotice(isAr ? 'تم الالتحاق بالمسار بنجاح.' : 'Enrolled in skill path.');
      await loadExplore();
    } catch (err) {
      setActionError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  const handleCompleteLesson = async (lessonId: number) => {
    setActionError(null);
    try {
      const res = await apiFetch<{ awarded: boolean; xpAwarded: number }>(`/api/explore/lessons/${lessonId}/complete`, {
        method: 'POST',
      });
      setNotice(
        res.awarded
          ? isAr
            ? `تم إكمال الدرس (+${res.xpAwarded} XP في مساري اليومي).`
            : `Lesson completed (+${res.xpAwarded} XP).`
          : isAr
          ? 'تم إكمال الدرس مسبقًا.'
          : 'Lesson already completed.'
      );
      await loadExplore();
    } catch (err) {
      setActionError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  if (loading) return <LoadingSkeleton rows={3} />;
  if (loadError || !data) {
    return (
      <ErrorState
        locale={locale}
        message={loadError ?? (isAr ? 'تعذر تحميل قسم اكتشف مسارك.' : 'Unable to load Explore Your Path.')}
        onRetry={() => void loadExplore()}
      />
    );
  }

  const visiblePaths = data.paths.filter((p) => {
    if (tab === 'my_paths' && !p.enrolled) return false;
    if (selectedFieldId && p.field_id !== selectedFieldId) return false;
    return true;
  });

  const filteredOpps = data.opportunities.filter((o) => {
    if (tab === 'courses' && o.type !== 'training_course') return false;
    if (tab === 'certificates' && o.type !== 'professional_certificate') return false;
    if (selectedFieldId && o.field_id !== selectedFieldId) return false;
    return true;
  });

  const activePath = selectedPathId ? data.paths.find((p) => p.id === selectedPathId) : null;

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow={isAr ? 'التعلم الذاتي والتطوير المهني' : 'Skill Paths · Courses · Certificates'}
        title={isAr ? 'اكتشف مسارك المهني والمهاري' : 'Explore Your Career & Skill Path'}
        subtitle={
          isAr
            ? 'التحق بأكثر من مسار مهاري حتى خارج تخصصك الأكاديمي. مسار لا تصدر شهادات؛ الدورات والشهادات المهنية تعرض هنا مع روابط جهاتها الرسمية فقط.'
            : 'Enroll in multiple skill paths beyond your major. MASAR never issues certificates; external courses and certificates link strictly to official providers.'
        }
      />

      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
        <SegmentedControl
          ariaLabel={isAr ? 'أقسام اكتشف مسارك' : 'Explore tabs'}
          value={tab}
          onChange={(next) => {
            setTab(next as typeof tab);
            setSelectedPathId(null);
          }}
          options={[
            { id: 'paths', label: isAr ? 'المسارات' : 'Skill Paths' },
            { id: 'my_paths', label: isAr ? 'مساراتي' : 'My Paths' },
            { id: 'courses', label: isAr ? 'الدورات التدريبية' : 'Training Courses' },
            { id: 'certificates', label: isAr ? 'الشهادات المهنية' : 'Certificates' },
          ]}
        />

        <div style={{ minWidth: '220px' }}>
          <select
            aria-label={isAr ? 'تصفية حسب المجال' : 'Filter by field'}
            value={selectedFieldId ?? ''}
            onChange={(e) => setSelectedFieldId(e.target.value ? Number(e.target.value) : null)}
            className="masar-select small fw-semibold"
            style={{ minHeight: '40px' }}
          >
            <option value="">{isAr ? 'كل المجالات المهنية' : 'All Career Fields'}</option>
            {data.fields.map((f) => (
              <option key={f.id} value={f.id}>
                {isAr ? f.title_ar : f.title_en}
              </option>
            ))}
          </select>
        </div>
      </div>

      {notice && <SubtleBanner tone="success">{notice}</SubtleBanner>}
      {actionError && <SubtleBanner tone="error">{actionError}</SubtleBanner>}

      {(tab === 'paths' || tab === 'my_paths') && !activePath && (
        visiblePaths.length === 0 ? (
          <Surface>
            <EmptyState
              companionMood="motivating"
              title={
                tab === 'my_paths'
                  ? isAr
                    ? 'لم تلتحق بأي مسار مهاري بعد'
                    : 'You have not enrolled in a path yet'
                  : isAr
                  ? 'لا توجد مسارات مطابقة للتصفية'
                  : 'No paths match this field filter'
              }
              description={
                tab === 'my_paths'
                  ? isAr
                    ? 'انتقل إلى تبويب المسارات واختر المسار المناسب لاهتماماتك.'
                    : 'Switch to Skill Paths to explore and enroll in a track.'
                  : undefined
              }
              action={
                tab === 'my_paths' ? (
                  <button
                    type="button"
                    onClick={() => setTab('paths')}
                    className="btn-masar-primary masar-touch-btn"
                  >
                    {isAr ? 'استعراض كل المسارات' : 'Browse All Paths'}
                  </button>
                ) : undefined
              }
            />
          </Surface>
        ) : (
          <div className="row g-3">
            {visiblePaths.map((p) => {
              const prog = data.progressByPath[p.id] ?? { completedRequired: 0, totalRequired: 0, percent: 0 };
              return (
                <div key={p.id} className="col-12 col-md-6">
                  <Surface className="h-100 d-flex flex-column justify-content-between gap-3">
                    <div>
                      <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                        {isAr ? p.title_ar : p.title_en}
                      </h2>
                      <p className="small mt-2 mb-0" style={{ color: '#475569', lineHeight: 1.65 }}>
                        {isAr ? p.description_ar : p.description_en}
                      </p>
                      {Boolean(p.enrolled) && (
                        <div className="mt-3">
                          <div className="d-flex justify-content-between small font-tabular mb-1" style={{ color: '#475569', fontSize: '0.75rem' }}>
                            <span>{isAr ? 'التقدم في المسار' : 'Path Progress'}</span>
                            <span className="fw-semibold" style={{ color: '#0F172A' }}>
                              {prog.completedRequired} / {prog.totalRequired} ({prog.percent}%)
                            </span>
                          </div>
                          <div className="progress" style={{ height: '6px', backgroundColor: '#E2E8F0' }}>
                            <div
                              className="progress-bar"
                              role="progressbar"
                              aria-valuenow={prog.percent}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              style={{ width: `${prog.percent}%`, backgroundColor: '#0F766E' }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="d-flex align-items-center justify-content-between gap-2 pt-3 border-top">
                      <button
                        type="button"
                        onClick={() => setSelectedPathId(p.id)}
                        className="btn-masar-outline masar-touch-btn"
                      >
                        {isAr ? 'استعراض الدروس' : 'View Curriculum'}
                      </button>
                      {!p.enrolled ? (
                        <button
                          type="button"
                          onClick={() => void handleEnroll(p.id)}
                          className="btn-masar-primary masar-touch-btn"
                        >
                          {isAr ? 'الالتحاق بالمسار' : 'Enroll in Path'}
                        </button>
                      ) : (
                        <span className="small fw-semibold" style={{ color: '#0F766E', fontSize: '0.75rem' }}>
                          {isAr ? 'ملتحق بالمسار' : 'Enrolled'}
                        </span>
                      )}
                    </div>
                  </Surface>
                </div>
              );
            })}
          </div>
        )
      )}

      {activePath && (
        <Surface className="d-flex flex-column gap-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 border-bottom pb-3">
            <div className="min-w-0">
              <h2 className="fs-5 fw-bold mb-0" style={{ color: '#0F172A' }}>
                {isAr ? activePath.title_ar : activePath.title_en}
              </h2>
              <p className="small mt-1 mb-0" style={{ color: '#475569' }}>
                {isAr ? activePath.description_ar : activePath.description_en}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPathId(null)}
              className="btn-masar-outline masar-touch-btn"
            >
              {isAr ? 'عودة للمسارات' : 'Back to Paths'}
            </button>
          </div>

          {!activePath.enrolled && (
            <SubtleBanner
              tone="warning"
              action={
                <button
                  type="button"
                  onClick={() => void handleEnroll(activePath.id)}
                  className="btn-masar-primary masar-touch-btn"
                >
                  {isAr ? 'الالتحاق الآن' : 'Enroll Now'}
                </button>
              }
            >
              {isAr ? 'التحق بالمسار لتسجيل تقدمك وحفظ نقاط XP.' : 'Enroll in this path to track progress and earn XP.'}
            </SubtleBanner>
          )}

          <div className="d-flex flex-column gap-4">
            {data.levels
              .filter((lv) => lv.path_id === activePath.id)
              .map((lv) => (
                <div key={lv.id} className="d-flex flex-column gap-3">
                  <h3 className="small fw-bold mb-0" style={{ color: '#1D4ED8', fontSize: '0.875rem' }}>
                    {isAr ? lv.title_ar : lv.title_en}
                  </h3>
                  <div className="d-flex flex-column gap-3 ps-2 ps-sm-3">
                    {data.stages
                      .filter((st) => st.level_id === lv.id)
                      .map((st) => (
                        <div key={st.id} className="d-flex flex-column gap-2">
                          <div className="fw-bold" style={{ color: '#475569', fontSize: '0.75rem' }}>
                            {isAr ? st.title_ar : st.title_en}
                          </div>
                          <ul className="list-group rounded-3 bg-white">
                            {data.lessons
                              .filter((ls) => ls.stage_id === st.id)
                              .map((ls) => (
                                <li
                                  key={ls.id}
                                  className="list-group-item p-3 d-flex flex-wrap align-items-center justify-content-between gap-3"
                                >
                                  <div className="min-w-0 flex-grow-1">
                                    <div className="small fw-semibold" style={{ color: '#0F172A' }}>
                                      {isAr ? ls.title_ar : ls.title_en}
                                    </div>
                                    <div className="mt-1" style={{ color: '#475569', fontSize: '0.75rem', lineHeight: 1.6 }}>
                                      {isAr ? ls.content_ar : ls.content_en}
                                    </div>
                                  </div>
                                  {Boolean(activePath.enrolled) && (
                                    <button
                                      type="button"
                                      onClick={() => void handleCompleteLesson(ls.id)}
                                      className={`masar-touch-btn flex-shrink-0 ${
                                        ls.completed ? 'btn-masar-outline' : 'btn-masar-teal'
                                      }`}
                                      style={
                                        ls.completed
                                          ? {
                                              backgroundColor: '#F0FDFA',
                                              color: '#0F766E',
                                              borderColor: '#99F6E4',
                                            }
                                          : undefined
                                      }
                                    >
                                      <CheckCircle2 size={14} aria-hidden="true" />
                                      <span>
                                        {ls.completed
                                          ? isAr
                                            ? 'مكتمل'
                                            : 'Completed'
                                          : isAr
                                          ? 'إكمال الدرس (+15 XP)'
                                          : 'Complete (+15 XP)'}
                                      </span>
                                    </button>
                                  )}
                                </li>
                              ))}
                          </ul>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
          </div>
        </Surface>
      )}

      {(tab === 'courses' || tab === 'certificates') && (
        filteredOpps.length === 0 ? (
          <Surface>
            <EmptyState
              companionMood="resting"
              title={isAr ? 'لا توجد نتائج في هذا التخصص' : 'No opportunities in this filter'}
            />
          </Surface>
        ) : (
          <div className="row g-3">
            {filteredOpps.map((o) => (
              <div key={o.id} className="col-12 col-md-6 col-lg-4">
                <Surface className="h-100 d-flex flex-column justify-content-between gap-3">
                  <div>
                    <div className="d-flex align-items-center gap-1 mb-1" style={{ fontSize: '0.75rem', color: '#475569' }}>
                      <span className="fw-semibold" style={{ color: '#0F172A' }}>{o.provider_name}</span>
                      <span>·</span>
                      <span>{translateEnum('level', o.level, locale)}</span>
                    </div>
                    <h3 className="small fw-bold mb-0" style={{ color: '#0F172A' }}>{isAr ? o.title_ar : o.title_en}</h3>
                    <p className="mt-2 mb-0" style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.65 }}>
                      {isAr ? o.description_ar : o.description_en}
                    </p>
                  </div>

                  <div className="pt-3 border-top d-flex align-items-center justify-content-between gap-2" style={{ fontSize: '0.75rem' }}>
                    <span className="font-tabular fw-semibold" style={{ color: '#0F172A' }}>
                      {o.cost_type === 'free'
                        ? isAr
                          ? 'مجاني'
                          : 'Free'
                        : o.price
                        ? `${o.price} ${o.currency ?? 'USD'}`
                        : isAr
                        ? 'مدفوع / غير محدد'
                        : 'Paid / Unspecified'}
                    </span>
                    {/^https?:\/\//i.test(o.external_url) ? (
                      <a
                        href={o.external_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="d-inline-flex align-items-center gap-1 fw-semibold text-decoration-none"
                        style={{ color: '#1D4ED8' }}
                      >
                        <span>{isAr ? 'الرابط الرسمي' : 'Official Link'}</span>
                        <ExternalLink size={14} aria-hidden="true" />
                      </a>
                    ) : (
                      <span style={{ color: '#475569' }}>{isAr ? 'رابط غير متاح' : 'Link unavailable'}</span>
                    )}
                  </div>
                </Surface>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
};
