import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Download, Flag, Heart, Search, X } from 'lucide-react';
import type { Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateEnum, translateError } from '../i18n/translations';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader, SubtleBanner, Surface } from './ui/DesignSystem';

interface LibraryResponse {
  courses: Array<{ id: number; code: string | null; title_ar: string; title_en: string; description_ar: string; description_en: string }>;
  topics: Array<{ id: number; course_id: number; title_ar: string; title_en: string; completed: number }>;
  resources: Array<{
    id: number;
    topic_id: number;
    title_ar: string;
    title_en: string;
    resource_type: string;
    language: string;
    external_url: string | null;
    content_text: string | null;
    author: string;
    license: string;
    is_favorite: number;
    hasFile: boolean;
  }>;
}

export const LibraryView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [data, setData] = useState<LibraryResponse | null>(null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [activeResource, setActiveResource] = useState<LibraryResponse['resources'][0] | null>(null);
  const [reportText, setReportText] = useState('');
  const [reportResId, setReportResId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadLibrary = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (typeFilter) params.set('type', typeFilter);
      if (favoritesOnly) params.set('favorites', '1');
      if (selectedCourseId) params.set('courseId', String(selectedCourseId));
      const res = await apiFetch<LibraryResponse>(`/api/library?${params.toString()}`);
      setData(res);
    } catch (err) {
      setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => void loadLibrary(), 180);
    return () => clearTimeout(timer);
  }, [query, typeFilter, favoritesOnly, selectedCourseId]);

  useEffect(() => {
    if (!activeResource && !reportResId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveResource(null);
        setReportResId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeResource, reportResId]);

  const toggleFavorite = async (resId: number, isFav: boolean) => {
    await apiFetch(`/api/library/favorites/${resId}`, { method: isFav ? 'DELETE' : 'POST' });
    await loadLibrary();
  };

  const completeTopic = async (topicId: number) => {
    const res = await apiFetch<{ awarded: boolean; xpAwarded: number }>(`/api/library/topics/${topicId}/complete`, {
      method: 'POST',
    });
    setNotice(
      res.awarded
        ? isAr
          ? `تم تسجيل إكمال الموضوع (+${res.xpAwarded} XP في مساري اليومي).`
          : `Topic marked complete (+${res.xpAwarded} XP in Daily MASAR).`
        : isAr
        ? 'تم إكمال هذا الموضوع مسبقًا.'
        : 'Topic already completed.'
    );
    await loadLibrary();
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportResId || !reportText.trim()) return;
    try {
      await apiFetch('/api/requests', {
        method: 'POST',
        body: {
          requestType: 'broken_resource',
          subject: `Resource #${reportResId} Report`,
          description: reportText,
        },
      });
      setReportResId(null);
      setReportText('');
      setNotice(isAr ? 'تم إرسال البلاغ بنجاح للمراجعة الإدارية.' : 'Report submitted for admin review.');
    } catch (err) {
      setNotice(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'المكتبة التعليمية المنظمة' : 'Structured Learning Library'}
        subtitle={
          isAr
            ? 'مقررات وموضوعات ومصادر مرجعية منشورة. تصفح المقررات ومتابعة الموضوعات لا يمنح ساعات أكاديمية رسمية.'
            : 'Published courses, topics, and learning resources. Topic completion awards Daily XP without changing official credit hours.'
        }
        action={
          selectedCourseId ? (
            <button
              type="button"
              onClick={() => setSelectedCourseId(null)}
              className="px-3.5 py-2 min-h-[44px] sm:min-h-[38px] rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold hover:bg-[#F8FAFC]"
            >
              {isAr ? 'عرض جميع المقررات' : 'Show All Courses'}
            </button>
          ) : undefined
        }
      />

      {/* Search & Filters Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3.5" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isAr ? 'ابحث عن مقرر أو موضوع أو مصدر...' : 'Search courses, topics, or resources...'}
            aria-label={isAr ? 'البحث في المكتبة' : 'Search library'}
            className="w-full ps-10 pe-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm min-h-[44px]"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label={isAr ? 'تصفية حسب النوع' : 'Filter by type'}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white min-h-[42px]"
          >
            <option value="">{isAr ? 'كل أنواع المصادر' : 'All Resource Types'}</option>
            <option value="summary">{isAr ? 'ملخص' : 'Summary'}</option>
            <option value="lecture">{isAr ? 'محاضرة' : 'Lecture'}</option>
            <option value="book">{isAr ? 'كتاب / مرجع' : 'Book'}</option>
            <option value="exercise">{isAr ? 'تمارين' : 'Exercises'}</option>
            <option value="article">{isAr ? 'مقال' : 'Article'}</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 min-h-[42px] ${
              favoritesOnly ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]' : 'bg-white text-[#0F172A] border-[#CBD5E1] hover:bg-[#F8FAFC]'
            }`}
          >
            <Heart className="w-4 h-4" />
            <span>{isAr ? 'المفضلة فقط' : 'Favorites Only'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <SubtleBanner
          tone="success"
          action={
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="p-1">
              <X className="w-4 h-4" />
            </button>
          }
        >
          {notice}
        </SubtleBanner>
      )}

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : loadError ? (
        <ErrorState locale={locale} message={loadError} onRetry={() => void loadLibrary()} />
      ) : !data || data.courses.length === 0 ? (
        <Surface>
          <EmptyState
            companionMood="studying"
            title={isAr ? 'لا توجد نتائج مطابقة لبحثك في المكتبة.' : 'No matching library items found.'}
          />
        </Surface>
      ) : (
        <div className="space-y-5">
          {data.courses.map((course) => {
            const cTopics = data.topics.filter((t) => t.course_id === course.id);
            return (
              <Surface key={course.id} padding="md">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] mb-2">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="text-xs font-code text-[#1E3A5F] font-semibold">{course.code}</span>
                    <h2 className="text-base font-bold text-[#0F172A]">{isAr ? course.title_ar : course.title_en}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCourseId(selectedCourseId === course.id ? null : course.id)}
                    className="text-xs font-semibold text-[#1E3A5F] hover:underline"
                  >
                    {selectedCourseId === course.id ? (isAr ? 'عرض الكل' : 'All Courses') : isAr ? 'التركيز على المقرر' : 'Focus Course'}
                  </button>
                </div>

                {/* Flat hairline-divided topics and rows (zero boxes-inside-boxes) */}
                <div className="divide-y divide-[#E2E8F0]">
                  {cTopics.map((topic) => {
                    const tRes = data.resources.filter((r) => r.topic_id === topic.id);
                    if (tRes.length === 0 && (typeFilter || favoritesOnly || query)) return null;
                    return (
                      <div key={topic.id} className="py-4 first:pt-2 last:pb-1 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-bold text-[#0F172A]">
                            {isAr ? topic.title_ar : topic.title_en}
                          </div>
                          <button
                            type="button"
                            onClick={() => void completeTopic(topic.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] rounded-xl text-xs font-semibold ${
                              topic.completed
                                ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]'
                                : 'bg-white border border-[#CBD5E1] text-[#0F172A] hover:border-[#0F766E]'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {topic.completed
                                ? isAr
                                  ? 'موضوع مكتمل'
                                  : 'Completed'
                                : isAr
                                ? 'تحديد كمكتمل (+10 XP)'
                                : 'Mark Complete (+10 XP)'}
                            </span>
                          </button>
                        </div>

                        <ul className="divide-y divide-[#F1F5F9] ps-2">
                          {tRes.map((res) => (
                            <li
                              key={res.id}
                              className="py-2 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] px-2 rounded-lg"
                            >
                              <button
                                type="button"
                                onClick={() => setActiveResource(res)}
                                className="text-start min-w-0 flex-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-h-[40px] py-1"
                              >
                                <span className="text-xs font-semibold text-[#0F172A] hover:text-[#1E3A5F] truncate">
                                  {isAr ? res.title_ar : res.title_en}
                                </span>
                                <span className="text-[11px] text-[#475569] shrink-0">
                                  {translateEnum('resourceType', res.resource_type, locale)}
                                  {res.author ? ` · ${res.author}` : ''}
                                  {' · '}
                                  {translateEnum('resourceLang', res.language, locale)}
                                </span>
                              </button>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void toggleFavorite(res.id, Boolean(res.is_favorite))}
                                  aria-label={isAr ? 'تبديل المفضلة' : 'Toggle favorite'}
                                  className={`p-2 rounded-lg hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center ${
                                    res.is_favorite ? 'text-[#B91C1C]' : 'text-[#475569]'
                                  }`}
                                >
                                  <Heart className="w-4 h-4" fill={res.is_favorite ? 'currentColor' : 'none'} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReportResId(res.id)}
                                  aria-label={isAr ? 'إبلاغ عن مصدر' : 'Report resource'}
                                  className="p-2 rounded-lg text-[#475569] hover:text-[#D97706] hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center"
                                >
                                  <Flag className="w-4 h-4" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </Surface>
            );
          })}
        </div>
      )}

      {/* Resource Reader Modal */}
      {activeResource && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-xl w-full p-6 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  {isAr ? activeResource.title_ar : activeResource.title_en}
                </h2>
                <div className="text-xs text-[#475569] mt-0.5">
                  {activeResource.author} · {activeResource.license}
                </div>
              </div>
              <button type="button" onClick={() => setActiveResource(null)} aria-label={isAr ? 'إغلاق' : 'Close'} className="p-2 rounded-lg hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm whitespace-pre-wrap leading-relaxed">
              {activeResource.content_text ||
                (isAr ? 'مصدر خارجي أو ملف مرفق متاح للتحميل.' : 'External link or downloadable file attached.')}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {activeResource.external_url && /^https?:\/\//i.test(activeResource.external_url) && (
                <a
                  href={activeResource.external_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC]"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{isAr ? 'فتح الرابط الخارجي' : 'Open External Link'}</span>
                </a>
              )}
              <a
                href={`/api/library/resources/${activeResource.id}/download`}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-[40px] rounded-xl bg-[#1E3A5F] text-white text-xs font-semibold hover:bg-[#152A45]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isAr ? 'تنزيل المصدر' : 'Download Resource'}</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Report Resource Modal */}
      {reportResId && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={submitReport} className="bg-white border border-[#E2E8F0] rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F172A]">{isAr ? 'الإبلاغ عن مصدر معطل أو غير دقيق' : 'Report Resource Issue'}</h2>
              <button type="button" onClick={() => setReportResId(null)} aria-label={isAr ? 'إغلاق' : 'Close'} className="p-2 rounded-lg hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              required
              rows={3}
              value={reportText}
              onChange={(e) => setReportText(e.target.value)}
              placeholder={isAr ? 'صف المشكلة باختصار...' : 'Describe the issue briefly...'}
              className="w-full p-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
            <button type="submit" className="w-full py-2.5 min-h-[42px] rounded-xl bg-[#1E3A5F] text-white text-xs font-semibold hover:bg-[#152A45]">
              {isAr ? 'إرسال البلاغ' : 'Submit Report'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
