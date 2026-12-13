import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Compass, ExternalLink } from 'lucide-react';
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
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAr ? 'التعلم الذاتي والتطوير المهني' : 'Skill Paths · Courses · Certificates'}
        title={isAr ? 'اكتشف مسارك المهني والمهاري' : 'Explore Your Career & Skill Path'}
        subtitle={
          isAr
            ? 'التحق بأكثر من مسار مهاري حتى خارج تخصصك الأكاديمي. مسار لا تصدر شهادات؛ الدورات والشهادات المهنية تعرض هنا مع روابط جهاتها الرسمية فقط.'
            : 'Enroll in multiple skill paths beyond your major. MASAR never issues certificates; external courses and certificates link strictly to official providers.'
        }
      />

      {/* Minimalist Workspace Toolbar (Replaces cartoon banner & 11-pill grid) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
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

        <div className="min-w-[220px]">
          <select
            aria-label={isAr ? 'تصفية حسب المجال' : 'Filter by field'}
            value={selectedFieldId ?? ''}
            onChange={(e) => setSelectedFieldId(e.target.value ? Number(e.target.value) : null)}
            className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] min-h-[40px]"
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

      {/* Paths / My Paths */}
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
                    className="px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold"
                  >
                    {isAr ? 'استعراض كل المسارات' : 'Browse All Paths'}
                  </button>
                ) : undefined
              }
            />
          </Surface>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visiblePaths.map((p) => {
              const prog = data.progressByPath[p.id] ?? { completedRequired: 0, totalRequired: 0, percent: 0 };
              return (
                <Surface key={p.id} className="flex flex-col justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-[#0F172A]">{isAr ? p.title_ar : p.title_en}</h2>
                    <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
                      {isAr ? p.description_ar : p.description_en}
                    </p>
                    {Boolean(p.enrolled) && (
                      <div className="mt-4">
                        <div className="flex justify-between text-xs font-tabular text-[#475569] mb-1.5">
                          <span>{isAr ? 'التقدم في المسار' : 'Path Progress'}</span>
                          <span className="font-semibold text-[#0F172A]">
                            {prog.completedRequired} / {prog.totalRequired} ({prog.percent}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                          <div className="h-full bg-[#0F766E]" style={{ width: `${prog.percent}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#F1F5F9]">
                    <button
                      type="button"
                      onClick={() => setSelectedPathId(p.id)}
                      className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px] sm:min-h-[38px]"
                    >
                      {isAr ? 'استعراض الدروس' : 'View Curriculum'}
                    </button>
                    {!p.enrolled ? (
                      <button
                        type="button"
                        onClick={() => void handleEnroll(p.id)}
                        className="px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px] sm:min-h-[38px]"
                      >
                        {isAr ? 'الالتحاق بالمسار' : 'Enroll in Path'}
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[#0F766E]">
                        {isAr ? 'ملتحق بالمسار' : 'Enrolled'}
                      </span>
                    )}
                  </div>
                </Surface>
              );
            })}
          </div>
        )
      )}

      {/* Path Curriculum Drilldown */}
      {activePath && (
        <Surface className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-[#0F172A]">{isAr ? activePath.title_ar : activePath.title_en}</h2>
              <p className="text-xs text-[#475569] mt-1">{isAr ? activePath.description_ar : activePath.description_en}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPathId(null)}
              className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold hover:bg-[#F8FAFC] min-h-[44px] sm:min-h-[38px]"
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
                  className="px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold min-h-[44px] sm:min-h-[38px]"
                >
                  {isAr ? 'الالتحاق الآن' : 'Enroll Now'}
                </button>
              }
            >
              {isAr ? 'التحق بالمسار لتسجيل تقدمك وحفظ نقاط XP.' : 'Enroll in this path to track progress and earn XP.'}
            </SubtleBanner>
          )}

          <div className="space-y-6">
            {data.levels
              .filter((lv) => lv.path_id === activePath.id)
              .map((lv) => (
                <div key={lv.id} className="space-y-4">
                  <h3 className="text-sm font-bold text-[#1D4ED8]">{isAr ? lv.title_ar : lv.title_en}</h3>
                  <div className="space-y-4 ps-3 sm:ps-4">
                    {data.stages
                      .filter((st) => st.level_id === lv.id)
                      .map((st) => (
                        <div key={st.id} className="space-y-2">
                          <div className="text-xs font-bold text-[#475569]">
                            {isAr ? st.title_ar : st.title_en}
                          </div>
                          <ul className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-xl bg-white">
                            {data.lessons
                              .filter((ls) => ls.stage_id === st.id)
                              .map((ls) => (
                                <li
                                  key={ls.id}
                                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="text-sm font-semibold text-[#0F172A]">
                                      {isAr ? ls.title_ar : ls.title_en}
                                    </div>
                                    <div className="text-xs text-[#475569] mt-1 leading-relaxed">
                                      {isAr ? ls.content_ar : ls.content_en}
                                    </div>
                                  </div>
                                  {Boolean(activePath.enrolled) && (
                                    <button
                                      type="button"
                                      onClick={() => void handleCompleteLesson(ls.id)}
                                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 min-h-[44px] sm:min-h-[38px] ${
                                        ls.completed
                                          ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]'
                                          : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                                      }`}
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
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

      {/* Courses & Professional Certificates */}
      {(tab === 'courses' || tab === 'certificates') && (
        filteredOpps.length === 0 ? (
          <Surface>
            <EmptyState
              companionMood="resting"
              title={isAr ? 'لا توجد نتائج في هذا التخصص' : 'No opportunities in this filter'}
            />
          </Surface>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredOpps.map((o) => (
              <Surface key={o.id} className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-[#475569] mb-1.5">
                    <span className="font-semibold text-[#0F172A]">{o.provider_name}</span>
                    <span>·</span>
                    <span>{translateEnum('level', o.level, locale)}</span>
                  </div>
                  <h3 className="text-sm font-bold text-[#0F172A]">{isAr ? o.title_ar : o.title_en}</h3>
                  <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
                    {isAr ? o.description_ar : o.description_en}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-xs gap-2">
                  <span className="font-tabular font-semibold text-[#0F172A]">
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
                      className="inline-flex items-center gap-1 text-[#1D4ED8] font-semibold hover:underline"
                    >
                      <span>{isAr ? 'الرابط الرسمي' : 'Official Link'}</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="text-[#475569]">{isAr ? 'رابط غير متاح' : 'Link unavailable'}</span>
                  )}
                </div>
              </Surface>
            ))}
          </div>
        )
      )}
    </div>
  );
};
