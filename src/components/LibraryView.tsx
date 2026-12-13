import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Download, Eye, Flag, Heart, Loader2, Search, Sparkles, X } from 'lucide-react';
import type { AcademicProfile, LibraryCategory, Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateEnum, translateError } from '../i18n/translations';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader, SubtleBanner, Surface } from './ui/DesignSystem';
import { MasarCompanion } from './ui/MasarCompanion';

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
  category_id?: number | null;
  category_name_ar?: string | null;
  category_name_en?: string | null;
  is_favorite: number;
  is_relevant?: number;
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
  categories?: LibraryCategory[];
  courses: Array<{
    id: number;
    code: string | null;
    title_ar: string;
    title_en: string;
    description_ar: string;
    description_en: string;
  }>;
  topics: Array<{ id: number; course_id: number; title_ar: string; title_en: string; completed: number }>;
  resources: LibraryResourceItem[];
  books?: LibraryResourceItem[];
}

export const LibraryView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [data, setData] = useState<LibraryResponse | null>(null);
  const [query, setQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [activeResource, setActiveResource] = useState<LibraryResourceItem | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [reportText, setReportText] = useState('');
  const [reportResId, setReportResId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submittingReport, setSubmittingReport] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [brokenCovers, setBrokenCovers] = useState<Record<number, boolean>>({});

  const loadLibrary = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (selectedCategoryId) params.set('categoryId', selectedCategoryId);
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
  }, [query, selectedCategoryId, typeFilter, favoritesOnly, selectedCourseId]);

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
    setSubmittingReport(true);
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
    } finally {
      setSubmittingReport(false);
    }
  };

  const formatBookMeta = (b: LibraryResourceItem): string => {
    const parts: string[] = [];
    if (b.category_name_ar || b.category_name_en) {
      parts.push((isAr ? b.category_name_ar : b.category_name_en) ?? '');
    }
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
        (isAr ? data.studentProfile.universityNameAr : data.studentProfile.universityNameEn) ||
          data.studentProfile.universityCustom,
        (isAr ? data.studentProfile.collegeNameAr : data.studentProfile.collegeNameEn) ||
          data.studentProfile.collegeCustom,
        (isAr ? data.studentProfile.programNameAr : data.studentProfile.programNameEn) ||
          data.studentProfile.majorCustom,
        data.studentProfile.currentLevel
          ? isAr
            ? `المستوى ${data.studentProfile.currentLevel}`
            : `Level ${data.studentProfile.currentLevel}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const categories = data?.categories ?? [];
  const booksList = data?.books ?? [];
  const relevantBooks = booksList.filter((b) => Number(b.is_relevant) === 1);
  const generalBooks = relevantBooks.length > 0 ? booksList.filter((b) => Number(b.is_relevant) !== 1) : booksList;
  const showBooksSection = booksList.length > 0 && !selectedCourseId;

  const renderBookCard = (book: LibraryResourceItem) => (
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
            <BookOpen className="w-6 h-6 text-[#1D4ED8]" aria-hidden="true" />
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
          <div className="text-xs text-[#475569] leading-relaxed pt-0.5">{formatBookMeta(book)}</div>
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
            className="p-2 rounded-lg text-[#475569] hover:text-[#B45309] hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center"
          >
            <Flag className="w-4 h-4" />
          </button>
        </div>
      </div>
    </article>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'المكتبة التعليمية' : 'Learning Library'}
        subtitle={
          profileSummary
            ? isAr
              ? `كتب عامة مفتوحة ومصادر مخصصة لمسارك: ${profileSummary}`
              : `Open library resources and books tailored to your path: ${profileSummary}`
            : isAr
            ? 'استكشف الكتب العامة والملخصات والمراجع التعليمية مباشرة دون اشتراط التسجيل في جامعة.'
            : 'Explore open books, summaries, and educational references directly without university registration.'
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

      {/* Companion guidance banner when student has no academic profile yet (general library always unlocked) */}
      {!loading && data && !profileSummary && (
        <Surface padding="sm" className="bg-[#F8FAFC]">
          <div className="flex items-center gap-3">
            <MasarCompanion mood="welcome" size={48} />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0F172A]">
                {isAr ? 'المكتبة العامة مفتوحة لك بالكامل' : 'The General Library is fully open to you'}
              </div>
              <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                {isAr
                  ? 'يمكنك تصفح وقراءة جميع الكتب العامة مباشرة. وإذا أضفت تخصصك أو جامعتك في ملفك الشخصي فستظهر لك الكتب ذات الصلة بتخصصك تلقائيًا.'
                  : 'You can browse and download all open books directly. Optionally add your university or major in your profile to surface major-specific references.'}
              </p>
            </div>
          </div>
        </Surface>
      )}

      {/* Search & Categories Bar */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <label htmlFor="library-search" className="sr-only">
              {isAr ? 'البحث في المكتبة' : 'Search library'}
            </label>
            <Search className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3.5" aria-hidden="true" />
            <input
              id="library-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAr ? 'ابحث باسم الكتاب أو المؤلف أو التصنيف أو المقرر...' : 'Search books, authors, categories, or courses...'}
              className="w-full ps-10 pe-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm min-h-[44px]"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="library-category-filter" className="sr-only">
              {isAr ? 'تصفية حسب تصنيف المكتبة' : 'Filter by library category'}
            </label>
            <select
              id="library-category-filter"
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white min-h-[44px]"
            >
              <option value="">{isAr ? 'كل تصنيفات الكتب' : 'All Book Categories'}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {isAr ? cat.name_ar : cat.name_en}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <button
              type="button"
              onClick={() => setFavoritesOnly((v) => !v)}
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 min-h-[44px] ${
                favoritesOnly
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : 'bg-white text-[#0F172A] border-[#CBD5E1] hover:bg-[#F8FAFC]'
              }`}
            >
              <Heart className="w-4 h-4" aria-hidden="true" />
              <span>{isAr ? 'المفضلة فقط' : 'Favorites Only'}</span>
            </button>
          </div>
        </div>

        {/* Independent Library Category Filter Tabs */}
        {categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('');
                setTypeFilter('');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[44px] sm:min-h-[38px] border ${
                !selectedCategoryId && !typeFilter
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : 'bg-white text-[#334155] border-[#DCE6F2] hover:bg-[#F8FAFC]'
              }`}
            >
              {isAr ? 'الكل' : 'All'}
            </button>
            {categories.map((cat) => {
              const active = selectedCategoryId === String(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter('');
                    setSelectedCategoryId(active ? '' : String(cat.id));
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[44px] sm:min-h-[38px] border ${
                    active
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-white text-[#334155] border-[#DCE6F2] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {isAr ? cat.name_ar : cat.name_en}
                </button>
              );
            })}
          </div>
        )}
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
          {/* Books Relevant to Student's Academic Profile (shown when academic data matches) */}
          {showBooksSection && relevantBooks.length > 0 && (
            <section className="space-y-3.5" aria-labelledby="relevant-books-heading">
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <h2 id="relevant-books-heading" className="text-base font-bold text-[#0F172A]">
                  {isAr
                    ? `كتب ذات صلة بتخصصك وبياناتك الأكاديمية (${relevantBooks.length})`
                    : `Relevant to Your Major & Academic Profile (${relevantBooks.length})`}
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {relevantBooks.map(renderBookCard)}
              </div>
            </section>
          )}

          {/* Open / General Library Books Section */}
          {showBooksSection && generalBooks.length > 0 && (
            <section className="space-y-3.5" aria-labelledby="student-books-heading">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="student-books-heading" className="text-base font-bold text-[#0F172A]">
                  {relevantBooks.length > 0
                    ? isAr
                      ? `المكتبة العامة لجميع الطلاب (${generalBooks.length})`
                      : `General Open Library (${generalBooks.length})`
                    : isAr
                    ? `الكتب والمراجع المتاحة (${generalBooks.length})`
                    : `Available Books & References (${generalBooks.length})`}
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {generalBooks.map(renderBookCard)}
              </div>
            </section>
          )}

          {/* Structured Courses & Topics Section (when courses exist and not narrowed solely to non-course category) */}
          {data.courses.length > 0 && !selectedCategoryId && (
            <div className="space-y-5">
              {data.courses.map((course) => {
                const cTopics = data.topics.filter((t) => t.course_id === course.id);
                return (
                  <Surface key={course.id} padding="md">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] mb-2">
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className="text-xs font-code text-[#1D4ED8] font-semibold">{course.code}</span>
                        <h2 className="text-base font-bold text-[#0F172A]">
                          {isAr ? course.title_ar : course.title_en}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedCourseId(selectedCourseId === course.id ? null : course.id)}
                        className="text-xs font-semibold text-[#1D4ED8] hover:underline min-h-[44px] sm:min-h-[36px] px-1"
                      >
                        {selectedCourseId === course.id
                          ? isAr
                            ? 'عرض الكل'
                            : 'All Courses'
                          : isAr
                          ? 'التركيز على المقرر'
                          : 'Focus Course'}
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
                                    <span className="text-xs font-semibold text-[#0F172A] hover:text-[#1D4ED8] truncate">
                                      {isAr ? res.title_ar : res.title_en}
                                    </span>
                                    <span className="text-xs text-[#475569] shrink-0">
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
                                      className="p-2 rounded-lg text-[#475569] hover:text-[#B45309] hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center"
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
                  <div className="text-xs text-[#475569] mt-0.5">{formatBookMeta(activeResource)}</div>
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
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-[40px] rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF]"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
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
              <h2 className="text-base font-bold text-[#0F172A]">
                {isAr ? 'الإبلاغ عن مصدر معطل أو غير دقيق' : 'Report Resource Issue'}
              </h2>
              <button
                type="button"
                onClick={() => setReportResId(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-2 rounded-lg hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label htmlFor="library-report-notes" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                {isAr ? 'تفاصيل البلاغ' : 'Issue Details'}
              </label>
              <textarea
                id="library-report-notes"
                required
                rows={3}
                value={reportText}
                onChange={(e) => setReportText(e.target.value)}
                placeholder={isAr ? 'صف المشكلة باختصار...' : 'Describe the issue briefly...'}
                className="w-full p-3 rounded-xl border border-[#CBD5E1] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submittingReport}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-600"
            >
              {submittingReport && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>{isAr ? 'إرسال البلاغ' : 'Submit Report'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
