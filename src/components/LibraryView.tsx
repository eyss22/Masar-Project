import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Download, Eye, Flag, Heart, Search, X } from 'lucide-react';
import type { AcademicProfile, Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateEnum, translateError } from '../i18n/translations';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader, SubtleBanner, Surface } from './ui/DesignSystem';

interface LibraryResourceItem {
  id: number;
  topic_id: number | null;
  title_ar: string;
  title_en: string;
  description_ar?: string;
  description_en?: string;
  resource_type: string;
  language: string;
  external_url: string | null;
  content_text: string | null;
  author: string;
  license: string;
  is_favorite: number;
  hasFile: boolean;
  hasCover?: boolean;
  scope_type?: string;
  university_name_ar?: string | null;
  university_name_en?: string | null;
  college_name_ar?: string | null;
  college_name_en?: string | null;
  academic_level?: number | null;
  semester_number?: number | null;
  view_count?: number;
  download_count?: number;
}

interface LibraryResponse {
  studentProfile?: AcademicProfile | null;
  courses: Array<{ id: number; code: string | null; title_ar: string; title_en: string; description_ar: string; description_en: string }>;
  topics: Array<{ id: number; course_id: number; title_ar: string; title_en: string; completed: number }>;
  resources: LibraryResourceItem[];
  books?: LibraryResourceItem[];
}

export const LibraryView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [data, setData] = useState<LibraryResponse | null>(null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [activeResource, setActiveResource] = useState<LibraryResourceItem | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [reportText, setReportText] = useState('');
  const [reportResId, setReportResId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [brokenCovers, setBrokenCovers] = useState<Record<number, boolean>>({});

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

  useEffect(() => {
    if (!activeResource || activeResource.hasFile) {
      setPreviewText(null);
      return;
    }
    let active = true;
    apiFetch<{ descriptionAr?: string; descriptionEn?: string; contentText?: string }>(
      `/api/library/resources/${activeResource.id}/view`
    )
      .then((res) => {
        if (!active) return;
        const txt =
          (isAr ? res.descriptionAr : res.descriptionEn) ||
          res.contentText ||
          activeResource.content_text ||
          (isAr ? 'مصدر خارجي أو مرجع نصي متاح للقراءة.' : 'Text or external reference.');
        setPreviewText(txt);
      })
      .catch(() => {
        if (active) setPreviewText(activeResource.content_text || '');
      });
    return () => {
      active = false;
    };
  }, [activeResource, isAr]);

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

  const formatBookMeta = (b: LibraryResourceItem): string => {
    const parts: string[] = [];
    if (b.author) parts.push(b.author);
    parts.push(translateEnum('resourceLang', b.language, locale));
    if (b.college_name_ar || b.college_name_en) {
      parts.push((isAr ? b.college_name_ar : b.college_name_en) ?? '');
    } else if (b.university_name_ar || b.university_name_en) {
      parts.push((isAr ? b.university_name_ar : b.university_name_en) ?? '');
    }
    if (b.academic_level) {
      parts.push(isAr ? `المستوى ${b.academic_level}` : `Level ${b.academic_level}`);
    }
    if (b.semester_number) {
      parts.push(
        b.semester_number === 1
          ? isAr
            ? 'الفصل الأول'
            : 'Fall'
          : b.semester_number === 2
          ? isAr
            ? 'الفصل الثاني'
            : 'Spring'
          : isAr
          ? 'الصيفي'
          : 'Summer'
      );
    }
    return parts.filter(Boolean).join(' · ');
  };

  const profileSummary = data?.studentProfile
    ? [
        isAr ? data.studentProfile.universityNameAr : data.studentProfile.universityNameEn,
        isAr ? data.studentProfile.collegeNameAr : data.studentProfile.collegeNameEn,
        isAr ? data.studentProfile.programNameAr : data.studentProfile.programNameEn,
        data.studentProfile.currentLevel
          ? isAr
            ? `المستوى ${data.studentProfile.currentLevel}`
            : `Level ${data.studentProfile.currentLevel}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const booksList = data?.books ?? [];
  const showBooksSection = booksList.length > 0 && !selectedCourseId;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'المكتبة التعليمية المنظمة' : 'Structured Learning Library'}
        subtitle={
          profileSummary
            ? isAr
              ? `الكتب والمصادر المخصصة لتخصصك ومسارك: ${profileSummary}`
              : `Books and references tailored to your academic profile: ${profileSummary}`
            : isAr
            ? 'كتب ومراجع ومقررات منظمة حسب تخصصك الأكاديمي.'
            : 'Academic books, courses, and learning references tailored to your program.'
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

      {/* Search & Categories Bar */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3.5" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAr ? 'ابحث باسم الكتاب أو المقرر أو الموضوع...' : 'Search books, courses, or topics...'}
              aria-label={isAr ? 'البحث في المكتبة' : 'Search library'}
              className="w-full ps-10 pe-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm min-h-[44px]"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label={isAr ? 'تصفية حسب التصنيف' : 'Filter by category'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white min-h-[44px]"
            >
              <option value="">{isAr ? 'كل التصنيفات' : 'All Categories'}</option>
              <option value="book">{isAr ? 'الكتب والمراجع' : 'Books & References'}</option>
              <option value="summary">{isAr ? 'ملخصات' : 'Summaries'}</option>
              <option value="lecture">{isAr ? 'محاضرات' : 'Lectures'}</option>
              <option value="exercise">{isAr ? 'تمارين' : 'Exercises'}</option>
              <option value="article">{isAr ? 'مقالات' : 'Articles'}</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <button
              type="button"
              onClick={() => setFavoritesOnly((v) => !v)}
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 min-h-[44px] ${
                favoritesOnly ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]' : 'bg-white text-[#0F172A] border-[#CBD5E1] hover:bg-[#F8FAFC]'
              }`}
            >
              <Heart className="w-4 h-4" />
              <span>{isAr ? 'المفضلة فقط' : 'Favorites Only'}</span>
            </button>
          </div>
        </div>

        {/* Quick Category Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: '', label: isAr ? 'الكل' : 'All' },
            { id: 'book', label: isAr ? 'الكتب والمراجع' : 'Books & References' },
            { id: 'summary', label: isAr ? 'الملخصات' : 'Summaries' },
            { id: 'lecture', label: isAr ? 'المحاضرات' : 'Lectures' },
            { id: 'exercise', label: isAr ? 'التمارين' : 'Exercises' },
          ].map((cat) => {
            const active = typeFilter === cat.id;
            return (
              <button
                key={cat.id || 'all'}
                type="button"
                onClick={() => setTypeFilter(cat.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[40px] border ${
                  active
                    ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                    : 'bg-white text-[#334155] border-[#DCE6F2] hover:bg-[#F8FAFC]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <SubtleBanner
          tone="success"
          action={
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={isAr ? 'إغلاق الإشعار' : 'Dismiss'}
              className="p-2 rounded-lg min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center"
            >
              <X className="w-4 h-4" aria-hidden="true" />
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
      ) : !data || (booksList.length === 0 && data.courses.length === 0) ? (
        <Surface>
          <EmptyState
            companionMood="studying"
            title={isAr ? 'لا توجد كتب أو مصادر مطابقة لبحثك حاليًا.' : 'No matching books or library resources found.'}
          />
        </Surface>
      ) : (
        <div className="space-y-6">
          {/* Eligible Books & Academic References Section */}
          {showBooksSection && (
            <section className="space-y-3.5" aria-labelledby="student-books-heading">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="student-books-heading" className="text-base font-bold text-[#0F172A]">
                  {isAr ? `الكتب والمراجع المخصصة لك (${booksList.length})` : `Academic Books & References (${booksList.length})`}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {booksList.map((book) => (
                  <article
                    key={book.id}
                    className="bg-white border border-[#DCE6F2] rounded-xl p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-14 h-20 rounded-lg border border-[#DCE6F2] bg-[#F1F5F9] overflow-hidden shrink-0 flex items-center justify-center">
                        {book.hasCover && !brokenCovers[book.id] ? (
                          <img
                            src={`/api/library/resources/${book.id}/cover`}
                            alt={isAr ? book.title_ar : book.title_en}
                            loading="lazy"
                            decoding="async"
                            onError={() => setBrokenCovers((prev) => ({ ...prev, [book.id]: true }))}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <BookOpen className="w-6 h-6 text-[#1E3A5F]" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-sm font-bold text-[#0F172A] leading-snug line-clamp-2">
                          {isAr ? book.title_ar : book.title_en}
                        </h3>
                        {(book.description_ar || book.description_en || book.content_text) && (
                          <p className="text-xs text-[#475569] leading-relaxed line-clamp-2">
                            {(isAr ? book.description_ar : book.description_en) || book.content_text}
                          </p>
                        )}
                        <div className="text-[11px] text-[#475569] leading-relaxed pt-0.5">
                          {formatBookMeta(book)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F1F5F9]">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveResource(book)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px] sm:min-h-[38px]"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isAr ? 'معاينة' : 'Preview'}</span>
                        </button>
                        <a
                          href={`/api/library/resources/${book.id}/download`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC] min-h-[44px] sm:min-h-[38px]"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isAr ? 'تحميل' : 'Download'}</span>
                        </a>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void toggleFavorite(book.id, Boolean(book.is_favorite))}
                          aria-label={isAr ? `تبديل مفضلة ${book.title_ar}` : `Toggle favorite ${book.title_en}`}
                          className={`p-2 rounded-lg hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center ${
                            book.is_favorite ? 'text-[#B91C1C]' : 'text-[#475569]'
                          }`}
                        >
                          <Heart className="w-4 h-4" fill={book.is_favorite ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setReportResId(book.id)}
                          aria-label={isAr ? `إبلاغ عن ${book.title_ar}` : `Report ${book.title_en}`}
                          className="p-2 rounded-lg text-[#475569] hover:text-[#D97706] hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center"
                        >
                          <Flag className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Structured Courses & Topics Section */}
          {data.courses.length > 0 && (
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
                        className="text-xs font-semibold text-[#1E3A5F] hover:underline min-h-[44px] sm:min-h-[36px] px-1"
                      >
                        {selectedCourseId === course.id ? (isAr ? 'عرض الكل' : 'All Courses') : isAr ? 'التركيز على المقرر' : 'Focus Course'}
                      </button>
                    </div>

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
        </div>
      )}

      {/* Resource / Book Reader Modal */}
      {activeResource && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#DCE6F2] rounded-2xl max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-3 min-w-0">
                {activeResource.hasCover && !brokenCovers[activeResource.id] && (
                  <img
                    src={`/api/library/resources/${activeResource.id}/cover`}
                    alt={isAr ? activeResource.title_ar : activeResource.title_en}
                    loading="lazy"
                    decoding="async"
                    onError={() => setBrokenCovers((prev) => ({ ...prev, [activeResource.id]: true }))}
                    className="w-12 h-16 rounded-lg border border-[#DCE6F2] object-cover shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-[#0F172A]">
                    {isAr ? activeResource.title_ar : activeResource.title_en}
                  </h2>
                  <div className="text-xs text-[#475569] mt-0.5">
                    {formatBookMeta(activeResource)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveResource(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-2 rounded-lg hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeResource.hasFile ? (
              <iframe
                title={isAr ? activeResource.title_ar : activeResource.title_en}
                src={`/api/library/resources/${activeResource.id}/view`}
                className="w-full h-[58vh] rounded-xl border border-[#DCE6F2] bg-[#F8FAFC]"
              />
            ) : (
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] text-sm whitespace-pre-wrap leading-relaxed text-[#0F172A]">
                {previewText ??
                  activeResource.content_text ??
                  (isAr ? 'مصدر خارجي أو مرجع متاح للتحميل.' : 'External link or downloadable reference.')}
              </div>
            )}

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
                <span>{isAr ? 'تنزيل الكتاب / المصدر' : 'Download Resource'}</span>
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
              <button
                type="button"
                onClick={() => setReportResId(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-2 rounded-lg hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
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
