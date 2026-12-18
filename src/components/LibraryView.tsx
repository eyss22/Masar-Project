import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FilterX,
  Flag,
  GraduationCap,
  Heart,
  Layers,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { AcademicProfile, LibraryCategory, Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateEnum, translateError } from '../i18n/translations';
import { summarizeCourseLibraryProgress, type LibrarySortOption } from '../shared/academicMath';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  SegmentedControl,
  SubtleBanner,
  Surface,
} from './ui/DesignSystem';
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

interface LibraryCourseItem {
  id: number;
  code: string | null;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  isInMyPlan?: boolean;
  isProgramCourse?: boolean;
}

interface LibraryTopicItem {
  id: number;
  course_id: number;
  title_ar: string;
  title_en: string;
  description_ar?: string;
  description_en?: string;
  completed: number;
}

interface LibraryStats {
  totalEligibleBooks: number;
  relevantBooksCount: number;
  favoritesCount: number;
  completedTopicsCount: number;
  totalTopicsCount: number;
  totalCoursesCount: number;
  myPlanCoursesCount: number;
}

interface LibraryResponse {
  studentProfile?: AcademicProfile | null;
  categories?: LibraryCategory[];
  courses: LibraryCourseItem[];
  topics: LibraryTopicItem[];
  resources: LibraryResourceItem[];
  books?: LibraryResourceItem[];
  stats?: LibraryStats;
}

type LibraryTab = 'books' | 'courses' | 'favorites';

const BOOKS_PAGE_STEP = 12;
const COURSES_PAGE_STEP = 10;

export const LibraryView: React.FC<{ locale: Locale }> = ({ locale }) => {
  const isAr = locale === 'ar';
  const [data, setData] = useState<LibraryResponse | null>(null);
  const [activeTab, setActiveTab] = useState<LibraryTab>('books');

  const [query, setQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [sortBy, setSortBy] = useState<LibrarySortOption>('relevant');
  const [relevantOnly, setRelevantOnly] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);

  const [booksLimit, setBooksLimit] = useState(BOOKS_PAGE_STEP);
  const [coursesLimit, setCoursesLimit] = useState(COURSES_PAGE_STEP);
  const [expandedCourseIds, setExpandedCourseIds] = useState<Record<number, boolean>>({});

  const [activeResource, setActiveResource] = useState<LibraryResourceItem | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [reportText, setReportText] = useState('');
  const [reportResId, setReportResId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submittingReport, setSubmittingReport] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [brokenCovers, setBrokenCovers] = useState<Record<number, boolean>>({});
  const [favoriteBusyId, setFavoriteBusyId] = useState<number | null>(null);
  const [completingTopicId, setCompletingTopicId] = useState<number | null>(null);

  const loadLibrary = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setLoadError(null);
      try {
        const params = new URLSearchParams();
        params.set('locale', locale);
        params.set('sort', sortBy);
        if (query.trim()) params.set('q', query.trim());
        if (selectedCategoryId) params.set('categoryId', selectedCategoryId);
        if (typeFilter) params.set('type', typeFilter);
        if (languageFilter) params.set('language', languageFilter);
        if (relevantOnly) params.set('relevantOnly', '1');
        if (activeTab === 'favorites') params.set('favorites', '1');
        if (selectedCourseId) params.set('courseId', String(selectedCourseId));
        const res = await apiFetch<LibraryResponse>(`/api/library?${params.toString()}`);
        setData(res);

        // Expand top 3 courses automatically if user hasn't manually toggled them yet
        setExpandedCourseIds((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          const initial: Record<number, boolean> = {};
          for (const course of res.courses.slice(0, 3)) {
            initial[course.id] = true;
          }
          return initial;
        });
      } catch (err) {
        setLoadError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [locale, sortBy, query, selectedCategoryId, typeFilter, languageFilter, relevantOnly, activeTab, selectedCourseId]
  );

  useEffect(() => {
    const timer = setTimeout(() => void loadLibrary(false), 180);
    return () => clearTimeout(timer);
  }, [loadLibrary]);

  useEffect(() => {
    setBooksLimit(BOOKS_PAGE_STEP);
    setCoursesLimit(COURSES_PAGE_STEP);
  }, [query, selectedCategoryId, typeFilter, languageFilter, sortBy, relevantOnly, activeTab, selectedCourseId]);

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

  const openResourceReader = (item: LibraryResourceItem) => {
    setActiveResource({ ...item, view_count: (item.view_count ?? 0) + 1 });
    // Reflect immediate local view count increment
    setData((prev) => {
      if (!prev) return prev;
      const bump = (list?: LibraryResourceItem[]) =>
        list?.map((entry) =>
          entry.id === item.id ? { ...entry, view_count: (entry.view_count ?? 0) + 1 } : entry
        );
      return {
        ...prev,
        books: bump(prev.books),
        resources: bump(prev.resources) ?? prev.resources,
      };
    });
  };

  useEffect(() => {
    if (!activeResource || activeResource.hasFile) {
      setPreviewText(null);
      setPreviewLoading(false);
      return;
    }
    let active = true;
    setPreviewLoading(true);
    apiFetch<{ descriptionAr?: string; descriptionEn?: string; contentText?: string }>(
      `/api/library/resources/${activeResource.id}/view`
    )
      .then((res) => {
        if (!active) return;
        const txt =
          res.contentText ||
          (isAr ? res.descriptionAr : res.descriptionEn) ||
          activeResource.content_text ||
          (isAr ? 'مصدر خارجي أو مرجع نصي متاح للقراءة.' : 'Text or external reference.');
        setPreviewText(txt);
      })
      .catch(() => {
        if (active) setPreviewText(activeResource.content_text || '');
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeResource, isAr]);

  const toggleFavorite = async (resId: number, isFav: boolean) => {
    setFavoriteBusyId(resId);
    const nextVal = isFav ? 0 : 1;

    // Optimistic update without full-page skeleton flash
    setData((prev) => {
      if (!prev) return prev;
      const updateList = (list?: LibraryResourceItem[]) =>
        list?.map((entry) => (entry.id === resId ? { ...entry, is_favorite: nextVal } : entry));
      const updatedBooks = updateList(prev.books);
      const updatedResources = updateList(prev.resources) ?? prev.resources;
      const nextStats = prev.stats
        ? {
            ...prev.stats,
            favoritesCount: Math.max(0, prev.stats.favoritesCount + (nextVal ? 1 : -1)),
          }
        : prev.stats;
      return {
        ...prev,
        books: activeTab === 'favorites' && nextVal === 0 ? updatedBooks?.filter((b) => b.id !== resId) : updatedBooks,
        resources:
          activeTab === 'favorites' && nextVal === 0
            ? updatedResources.filter((r) => r.id !== resId)
            : updatedResources,
        stats: nextStats,
      };
    });

    setActiveResource((prev) => (prev && prev.id === resId ? { ...prev, is_favorite: nextVal } : prev));

    try {
      await apiFetch(`/api/library/favorites/${resId}`, { method: isFav ? 'DELETE' : 'POST' });
    } catch (err) {
      setNotice(err instanceof ApiError ? translateError(locale, err.code) : String(err));
      await loadLibrary(true);
    } finally {
      setFavoriteBusyId(null);
    }
  };

  const completeTopic = async (topicId: number) => {
    setCompletingTopicId(topicId);
    try {
      const res = await apiFetch<{ awarded: boolean; xpAwarded: number }>(`/api/library/topics/${topicId}/complete`, {
        method: 'POST',
      });
      setData((prev) => {
        if (!prev) return prev;
        const alreadyDone = prev.topics.some((t) => t.id === topicId && Number(t.completed) === 1);
        return {
          ...prev,
          topics: prev.topics.map((t) => (t.id === topicId ? { ...t, completed: 1 } : t)),
          stats:
            prev.stats && !alreadyDone
              ? { ...prev.stats, completedTopicsCount: prev.stats.completedTopicsCount + 1 }
              : prev.stats,
        };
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
    } catch (err) {
      setNotice(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setCompletingTopicId(null);
    }
  };

  const trackDownloadCount = (resId: number) => {
    setData((prev) => {
      if (!prev) return prev;
      const bump = (list?: LibraryResourceItem[]) =>
        list?.map((entry) =>
          entry.id === resId ? { ...entry, download_count: (entry.download_count ?? 0) + 1 } : entry
        );
      return {
        ...prev,
        books: bump(prev.books),
        resources: bump(prev.resources) ?? prev.resources,
      };
    });
    setActiveResource((prev) =>
      prev && prev.id === resId ? { ...prev, download_count: (prev.download_count ?? 0) + 1 } : prev
    );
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

  const resetAllFilters = () => {
    setQuery('');
    setSelectedCategoryId('');
    setTypeFilter('');
    setLanguageFilter('');
    setRelevantOnly(false);
    setSelectedCourseId(null);
    setSortBy('relevant');
  };

  const hasActiveFilters = Boolean(
    query.trim() || selectedCategoryId || typeFilter || languageFilter || relevantOnly || selectedCourseId || sortBy !== 'relevant'
  );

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
  const coursesList = data?.courses ?? [];
  const topicsList = data?.topics ?? [];
  const resourcesList = data?.resources ?? [];

  const relevantBooks = useMemo(
    () => booksList.filter((b) => Number(b.is_relevant) === 1),
    [booksList]
  );
  const generalBooks = useMemo(
    () => (relevantBooks.length > 0 && !relevantOnly ? booksList.filter((b) => Number(b.is_relevant) !== 1) : booksList),
    [booksList, relevantBooks.length, relevantOnly]
  );

  const courseProgress = useMemo(
    () =>
      summarizeCourseLibraryProgress(
        coursesList.map((c) => c.id),
        topicsList
      ),
    [coursesList, topicsList]
  );

  // Deduplicated favorites list for the Favorites shelf (books + course study resources)
  const favoriteItems = useMemo(() => {
    const map = new Map<number, LibraryResourceItem>();
    for (const b of booksList) {
      if (b.is_favorite) map.set(b.id, b);
    }
    for (const r of resourcesList) {
      if (r.is_favorite && !map.has(r.id)) map.set(r.id, r);
    }
    return Array.from(map.values());
  }, [booksList, resourcesList]);

  const activeTopicForReader = useMemo(() => {
    if (!activeResource?.topic_id) return null;
    return topicsList.find((t) => t.id === activeResource.topic_id) ?? null;
  }, [activeResource, topicsList]);

  const stats: LibraryStats = data?.stats ?? {
    totalEligibleBooks: booksList.length,
    relevantBooksCount: relevantBooks.length,
    favoritesCount: favoriteItems.length,
    completedTopicsCount: courseProgress.completedTopics,
    totalTopicsCount: courseProgress.totalTopics,
    totalCoursesCount: coursesList.length,
    myPlanCoursesCount: coursesList.filter((c) => c.isInMyPlan || c.isProgramCourse).length,
  };

  const renderEditorialCover = (book: LibraryResourceItem) => {
    if (book.hasCover && !brokenCovers[book.id]) {
      return (
        <img
          src={`/api/library/resources/${book.id}/cover`}
          alt={isAr ? book.title_ar : book.title_en}
          loading="lazy"
          decoding="async"
          onError={() => setBrokenCovers((prev) => ({ ...prev, [book.id]: true }))}
          className="w-full h-full object-cover"
        />
      );
    }
    const isRel = Number(book.is_relevant) === 1;
    const langTag =
      book.language === 'ar' ? 'AR' : book.language === 'en' ? 'EN' : 'AR·EN';
    return (
      <div
        className={`w-full h-full flex flex-col justify-between p-1.5 relative ${
          isRel ? 'bg-[#F0FDFA] text-[#0F766E]' : 'bg-[#EFF6FF] text-[#1E40AF]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute inset-y-0 start-0 w-1 ${isRel ? 'bg-[#0F766E]' : 'bg-[#1D4ED8]'}`}
        />
        <span className="text-[10px] font-bold tracking-wider uppercase ps-1 font-tabular opacity-85">
          {langTag}
        </span>
        <div className="flex justify-center">
          <BookOpen className="w-5 h-5" aria-hidden="true" />
        </div>
        <span className="text-[10px] font-semibold ps-1 opacity-85">
          {book.hasFile
            ? 'PDF'
            : book.resource_type === 'book'
            ? isAr
              ? 'مرجع'
              : 'BOOK'
            : book.resource_type === 'summary'
            ? isAr
              ? 'ملخص'
              : 'SUM'
            : book.resource_type === 'lecture'
            ? isAr
              ? 'شرح'
              : 'LEC'
            : book.resource_type === 'exercise'
            ? isAr
              ? 'تمارين'
              : 'EXER'
            : book.resource_type === 'article'
            ? isAr
              ? 'مقال'
              : 'ART'
            : 'REF'}
        </span>
      </div>
    );
  };

  const renderBookCard = (book: LibraryResourceItem) => {
    const isRel = Number(book.is_relevant) === 1;
    return (
      <article
        key={book.id}
        className="bg-white border border-[#DCE6F2] rounded-xl p-4 flex flex-col justify-between gap-3.5 hover:border-[#94A3B8] transition-colors"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-15 h-22 rounded-lg border border-[#DCE6F2] overflow-hidden shrink-0">
            {renderEditorialCover(book)}
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            {isRel && (
              <div className="flex items-center gap-1 text-[11px] font-semibold text-[#0F766E]">
                <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{isAr ? 'مرتبط بتخصصك' : 'Major match'}</span>
              </div>
            )}
            <h3 className="text-sm font-bold text-[#0F172A] leading-snug line-clamp-2">
              {isAr ? book.title_ar : book.title_en}
            </h3>
            {(book.description_ar || book.description_en || book.content_text) && (
              <p className="text-xs text-[#475569] leading-relaxed line-clamp-2">
                {(isAr ? book.description_ar : book.description_en) || book.content_text}
              </p>
            )}
            <div className="text-xs text-[#475569] leading-relaxed">{formatBookMeta(book)}</div>
          </div>
        </div>

        <div className="space-y-2.5 pt-2.5 border-t border-[#F1F5F9]">
          <div className="flex items-center justify-between text-[11px] text-[#64748B] font-tabular">
            <span>
              {isAr
                ? `${book.view_count ?? 0} معاينة · ${book.download_count ?? 0} تحميل`
                : `${book.view_count ?? 0} views · ${book.download_count ?? 0} downloads`}
            </span>
            {book.hasFile && <span className="font-code text-[#334155]">PDF</span>}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openResourceReader(book)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px] sm:min-h-[38px]"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isAr ? 'معاينة وقراءة' : 'Read & Preview'}</span>
              </button>
              <a
                href={`/api/library/resources/${book.id}/download`}
                onClick={() => trackDownloadCount(book.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC] min-h-[44px] sm:min-h-[38px]"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isAr ? 'تحميل' : 'Download'}</span>
              </a>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={favoriteBusyId === book.id}
                onClick={() => void toggleFavorite(book.id, Boolean(book.is_favorite))}
                aria-label={isAr ? `تبديل مفضلة ${book.title_ar}` : `Toggle favorite ${book.title_en}`}
                aria-pressed={Boolean(book.is_favorite)}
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
        </div>
      </article>
    );
  };

  const toggleCourseAccordion = (courseId: number) => {
    setExpandedCourseIds((prev) => ({ ...prev, [courseId]: !prev[courseId] }));
  };

  const tabBooksCount = activeTab === 'favorites' ? stats.totalEligibleBooks : booksList.length;
  const tabCoursesCount = activeTab === 'favorites' ? stats.totalCoursesCount : coursesList.length;

  const tabOptions = [
    {
      id: 'books',
      label: isAr ? `الكتب (${tabBooksCount})` : `Books (${tabBooksCount})`,
      icon: <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    {
      id: 'courses',
      label: isAr ? `المقررات (${tabCoursesCount})` : `Courses (${tabCoursesCount})`,
      icon: <Layers className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    {
      id: 'favorites',
      label: isAr ? `المفضلة (${stats.favoritesCount})` : `Favorites (${stats.favoritesCount})`,
      icon: <Heart className="w-3.5 h-3.5" aria-hidden="true" />,
    },
  ];

  const topicCompletionPct =
    stats.totalTopicsCount > 0
      ? Math.round((stats.completedTopicsCount / stats.totalTopicsCount) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title={isAr ? 'المكتبة التعليمية' : 'Learning Library'}
        subtitle={
          profileSummary
            ? isAr
              ? `مكتبة منظمة ومصادر مخصصة لمسارك: ${profileSummary}`
              : `Structured library and references tailored to your path: ${profileSummary}`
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

      {/* Library Overview Strip */}
      {!loading && data && (
        <section
          aria-label={isAr ? 'ملخص المكتبة' : 'Library Summary'}
          className="grid grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <div className="bg-white border border-[#DCE6F2] rounded-xl p-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs text-[#475569]">{isAr ? 'الكتب والمراجع' : 'Available Books'}</div>
              <div className="text-lg font-bold text-[#0F172A] font-tabular mt-0.5">
                {stats.totalEligibleBooks}
              </div>
            </div>
            <BookOpen className="w-5 h-5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab('books');
              setRelevantOnly((prev) => !prev);
            }}
            aria-pressed={relevantOnly}
            className={`text-start border rounded-xl p-3.5 flex items-center justify-between gap-2 transition-colors ${
              relevantOnly
                ? 'bg-[#F0FDFA] border-[#0F766E]'
                : 'bg-white border-[#DCE6F2] hover:border-[#94A3B8]'
            }`}
          >
            <div className="min-w-0">
              <div className="text-xs text-[#475569]">{isAr ? 'ذات صلة بتخصصك' : 'Major Relevant'}</div>
              <div className="text-lg font-bold text-[#0F766E] font-tabular mt-0.5">
                {stats.relevantBooksCount}
              </div>
            </div>
            <Sparkles className="w-5 h-5 text-[#0F766E] shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('courses')}
            className="text-start bg-white border border-[#DCE6F2] hover:border-[#94A3B8] rounded-xl p-3.5 flex items-center justify-between gap-2 transition-colors"
          >
            <div className="min-w-0">
              <div className="text-xs text-[#475569]">{isAr ? 'إنجاز الموضوعات' : 'Topic Progress'}</div>
              <div className="text-lg font-bold text-[#0F172A] font-tabular mt-0.5">
                {stats.completedTopicsCount}/{stats.totalTopicsCount}{' '}
                <span className="text-xs font-semibold text-[#0F766E]">({topicCompletionPct}%)</span>
              </div>
            </div>
            <GraduationCap className="w-5 h-5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab((prev) => (prev === 'favorites' ? 'books' : 'favorites'))}
            className={`text-start border rounded-xl p-3.5 flex items-center justify-between gap-2 transition-colors ${
              activeTab === 'favorites'
                ? 'bg-[#FEF2F2] border-[#FCA5A5]'
                : 'bg-white border-[#DCE6F2] hover:border-[#94A3B8]'
            }`}
          >
            <div className="min-w-0">
              <div className="text-xs text-[#475569]">{isAr ? 'المحفوظة بالمفضلة' : 'Saved Favorites'}</div>
              <div className="text-lg font-bold text-[#B91C1C] font-tabular mt-0.5">
                {stats.favoritesCount}
              </div>
            </div>
            <Heart
              className="w-5 h-5 text-[#B91C1C] shrink-0"
              fill={stats.favoritesCount > 0 ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>
        </section>
      )}

      {/* Companion guidance banner when student has no academic profile yet */}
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
                  ? 'يمكنك تصفح وقراءة جميع الكتب العامة مباشرة. وإذا أضفت تخصصك أو جامعتك في ملفك الشخصي فستظهر لك الكتب والمقررات ذات الصلة بتخصصك تلقائيًا.'
                  : 'You can browse and download all open books directly. Optionally add your university or major in your profile to surface major-specific references.'}
              </p>
            </div>
          </div>
        </Surface>
      )}

      {/* Navigation Tabs + Unified Search & Filters */}
      <Surface padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            options={tabOptions}
            value={activeTab}
            onChange={(id) => {
              const nextTab = id as LibraryTab;
              setActiveTab(nextTab);
              if (nextTab !== 'courses') setSelectedCourseId(null);
            }}
            ariaLabel={isAr ? 'أقسام المكتبة' : 'Library sections'}
          />

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] min-h-[40px]"
            >
              <FilterX className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isAr ? 'مسح التصفية' : 'Clear Filters'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-2 border-t border-[#F1F5F9]">
          <div className={`${activeTab === 'courses' ? 'lg:col-span-6' : 'lg:col-span-5'} relative`}>
            <label htmlFor="library-search" className="sr-only">
              {isAr ? 'البحث في المكتبة' : 'Search library'}
            </label>
            <Search className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
            <input
              id="library-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isAr
                  ? 'ابحث بعنوان الكتاب أو المقرر أو الرمز أو المؤلف...'
                  : 'Search books, courses, codes, or authors...'
              }
              className="w-full ps-9 pe-9 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs sm:text-sm min-h-[44px]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={isAr ? 'مسح البحث' : 'Clear search'}
                className="absolute top-1/2 -translate-y-1/2 end-2 p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {activeTab === 'courses' ? (
            <div className="lg:col-span-3">
              <label htmlFor="library-type-filter" className="sr-only">
                {isAr ? 'تصفية حسب نوع المصدر' : 'Filter by resource type'}
              </label>
              <select
                id="library-type-filter"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm bg-white min-h-[44px]"
              >
                <option value="">{isAr ? 'كل أنواع المصادر' : 'All Resource Types'}</option>
                <option value="summary">{translateEnum('resourceType', 'summary', locale)}</option>
                <option value="lecture">{translateEnum('resourceType', 'lecture', locale)}</option>
                <option value="book">{translateEnum('resourceType', 'book', locale)}</option>
                <option value="exercise">{translateEnum('resourceType', 'exercise', locale)}</option>
                <option value="article">{translateEnum('resourceType', 'article', locale)}</option>
              </select>
            </div>
          ) : (
            <>
              <div className="lg:col-span-3">
                <label htmlFor="library-category-filter" className="sr-only">
                  {isAr ? 'تصفية حسب التصنيف' : 'Filter by category'}
                </label>
                <select
                  id="library-category-filter"
                  value={selectedCategoryId}
                  onChange={(e) => setSelectedCategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm bg-white min-h-[44px]"
                >
                  <option value="">
                    {isAr
                      ? `كل تصنيفات الكتب (${stats.totalEligibleBooks})`
                      : `All Categories (${stats.totalEligibleBooks})`}
                  </option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={String(cat.id)}>
                      {isAr ? cat.name_ar : cat.name_en} ({cat.book_count ?? 0})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label htmlFor="library-sort" className="sr-only">
                  {isAr ? 'ترتيب الكتب' : 'Sort books'}
                </label>
                <div className="relative">
                  <ArrowUpDown
                    className="w-3.5 h-3.5 text-[#64748B] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <select
                    id="library-sort"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as LibrarySortOption)}
                    className="w-full ps-8 pe-3 py-2 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm bg-white min-h-[44px]"
                  >
                    <option value="relevant">{isAr ? 'الأكثر صلة بتخصصك' : 'Most Relevant'}</option>
                    <option value="popular">{isAr ? 'الأكثر قراءة وتحميلًا' : 'Most Popular'}</option>
                    <option value="newest">{isAr ? 'الأحدث إضافة' : 'Newest First'}</option>
                    <option value="title_asc">{isAr ? 'الترتيب الأبجدي' : 'Alphabetical'}</option>
                  </select>
                </div>
              </div>
            </>
          )}

          <div className={activeTab === 'courses' ? 'lg:col-span-3' : 'lg:col-span-2'}>
            <label htmlFor="library-language-filter" className="sr-only">
              {isAr ? 'تصفية حسب اللغة' : 'Filter by language'}
            </label>
            <select
              id="library-language-filter"
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm bg-white min-h-[44px]"
            >
              <option value="">{isAr ? 'كل اللغات' : 'All Languages'}</option>
              <option value="ar">{translateEnum('resourceLang', 'ar', locale)}</option>
              <option value="en">{translateEnum('resourceLang', 'en', locale)}</option>
              <option value="bilingual">{translateEnum('resourceLang', 'bilingual', locale)}</option>
            </select>
          </div>
        </div>
      </Surface>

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
      ) : activeTab === 'favorites' ? (
        favoriteItems.length === 0 ? (
          <Surface>
            <EmptyState
              companionMood="studying"
              title={isAr ? 'قائمة المفضلة فارغة حاليًا' : 'No saved favorites yet'}
              description={
                isAr
                  ? 'اضغط على أيقونة القلب بجانب أي كتاب أو ملخص أو محاضرة لحفظه هنا للرجوع السريع أثناء المذاكرة.'
                  : 'Click the heart icon on any book, summary, or lecture to save it here for quick study access.'
              }
              action={
                <button
                  type="button"
                  onClick={() => setActiveTab('books')}
                  className="px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px]"
                >
                  {isAr ? 'استكشف الكتب والمراجع' : 'Browse Books & References'}
                </button>
              }
            />
          </Surface>
        ) : (
          <section className="space-y-4" aria-labelledby="favorites-heading">
            <h2 id="favorites-heading" className="text-base font-bold text-[#0F172A]">
              {isAr
                ? `المصادر المحفوظة في المفضلة (${favoriteItems.length})`
                : `Saved Library Favorites (${favoriteItems.length})`}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {favoriteItems.map(renderBookCard)}
            </div>
          </section>
        )
      ) : activeTab === 'books' ? (
        booksList.length === 0 ? (
          <Surface>
            <EmptyState
              companionMood="studying"
              title={isAr ? 'لا توجد كتب مطابقة لخيارات البحث الحالية.' : 'No books match the current filters.'}
              action={
                hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px]"
                  >
                    {isAr ? 'إعادة ضبط البحث والتصفية' : 'Reset Search & Filters'}
                  </button>
                ) : undefined
              }
            />
          </Surface>
        ) : (
          <div className="space-y-6">
            {relevantBooks.length > 0 && (
              <section className="space-y-3.5" aria-labelledby="relevant-books-heading">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                    <h2 id="relevant-books-heading" className="text-base font-bold text-[#0F172A]">
                      {isAr
                        ? `مقترحة لمقرراتك وتخصصك (${relevantBooks.length})`
                        : `Tailored to Your Courses & Major (${relevantBooks.length})`}
                    </h2>
                  </div>
                  {!relevantOnly && relevantBooks.length < booksList.length && (
                    <button
                      type="button"
                      onClick={() => setRelevantOnly(true)}
                      className="text-xs font-semibold text-[#0F766E] hover:underline min-h-[36px]"
                    >
                      {isAr ? 'عرض كتب تخصصي فقط' : 'Show major matches only'}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {relevantBooks.slice(0, booksLimit).map(renderBookCard)}
                </div>
              </section>
            )}

            {generalBooks.length > 0 && !relevantOnly && (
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
                  {generalBooks.slice(0, booksLimit).map(renderBookCard)}
                </div>
                {generalBooks.length > booksLimit && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setBooksLimit((prev) => prev + BOOKS_PAGE_STEP)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px]"
                    >
                      <span>
                        {isAr
                          ? `عرض المزيد من الكتب (${generalBooks.length - booksLimit} متبقية)`
                          : `Show more books (${generalBooks.length - booksLimit} remaining)`}
                      </span>
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        )
      ) : coursesList.length === 0 ? (
        <Surface>
          <EmptyState
            companionMood="studying"
            title={isAr ? 'لا توجد مقررات أو وحدات مطابقة لبحثك.' : 'No matching courses or study units found.'}
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px]"
                >
                  {isAr ? 'عرض جميع المقررات' : 'Show All Courses'}
                </button>
              ) : undefined
            }
          />
        </Surface>
      ) : (
        <div className="space-y-4">
          {coursesList.slice(0, coursesLimit).map((course) => {
            const cTopics = topicsList.filter((t) => t.course_id === course.id);
            const prog = courseProgress.byCourse[course.id] ?? {
              courseId: course.id,
              totalTopics: cTopics.length,
              completedTopics: cTopics.filter((t) => Number(t.completed) === 1).length,
              progressPercent: 0,
            };
            const isExpanded = Boolean(expandedCourseIds[course.id]) || selectedCourseId === course.id || Boolean(query.trim());

            return (
              <Surface key={course.id} padding="md">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleCourseAccordion(course.id)}
                    aria-expanded={isExpanded}
                    className="flex-1 min-w-0 text-start flex flex-wrap items-center gap-x-3 gap-y-1.5 min-h-[44px]"
                  >
                    {course.code && (
                      <span className="text-xs font-code text-[#1D4ED8] font-bold shrink-0">
                        {course.code}
                      </span>
                    )}
                    <h2 className="text-base font-bold text-[#0F172A]">
                      {isAr ? course.title_ar : course.title_en}
                    </h2>
                    {course.isInMyPlan ? (
                      <span className="text-xs font-semibold text-[#0F766E]">
                        · {isAr ? 'ضمن خطتك الدراسية' : 'In Your Study Plan'}
                      </span>
                    ) : course.isProgramCourse ? (
                      <span className="text-xs font-semibold text-[#1D4ED8]">
                        · {isAr ? 'مقرر تخصصك' : 'Major Curriculum'}
                      </span>
                    ) : null}
                  </button>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-20 h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden"
                        aria-hidden="true"
                      >
                        <div
                          className="h-full bg-[#0F766E] transition-all"
                          style={{ width: `${prog.progressPercent}%` }}
                        />
                      </div>
                      <span className="text-xs text-[#475569] font-tabular">
                        {prog.completedTopics}/{prog.totalTopics}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedCourseId(selectedCourseId === course.id ? null : course.id)}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline min-h-[40px] px-1"
                    >
                      {selectedCourseId === course.id
                        ? isAr
                          ? 'عرض الكل'
                          : 'All Courses'
                        : isAr
                        ? 'تركيز'
                        : 'Focus'}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleCourseAccordion(course.id)}
                      aria-label={
                        isExpanded
                          ? isAr
                            ? `طي وحدات ${course.title_ar}`
                            : `Collapse ${course.title_en}`
                          : isAr
                          ? `توسيع وحدات ${course.title_ar}`
                          : `Expand ${course.title_en}`
                      }
                      className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] min-h-[40px] min-w-[40px] flex items-center justify-center"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="divide-y divide-[#E2E8F0] mt-3 pt-3 border-t border-[#E2E8F0]">
                    {cTopics.map((topic) => {
                      const tRes = resourcesList.filter((r) => r.topic_id === topic.id);
                      if (tRes.length === 0 && (typeFilter || languageFilter || query)) return null;
                      return (
                        <div key={topic.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-bold text-[#0F172A]">
                              {isAr ? topic.title_ar : topic.title_en}
                            </div>
                            <button
                              type="button"
                              disabled={completingTopicId === topic.id}
                              onClick={() => void completeTopic(topic.id)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] rounded-xl text-xs font-semibold ${
                                topic.completed
                                  ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]'
                                  : 'bg-white border border-[#CBD5E1] text-[#0F172A] hover:border-[#0F766E]'
                              }`}
                            >
                              {completingTopicId === topic.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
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
                                  onClick={() => openResourceReader(res)}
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
                                    disabled={favoriteBusyId === res.id}
                                    onClick={() => void toggleFavorite(res.id, Boolean(res.is_favorite))}
                                    aria-label={isAr ? 'تبديل المفضلة' : 'Toggle favorite'}
                                    aria-pressed={Boolean(res.is_favorite)}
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
                )}
              </Surface>
            );
          })}

          {coursesList.length > coursesLimit && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setCoursesLimit((prev) => prev + COURSES_PAGE_STEP)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px]"
              >
                <span>
                  {isAr
                    ? `عرض المزيد من المقررات (${coursesList.length - coursesLimit} متبقية)`
                    : `Show more courses (${coursesList.length - coursesLimit} remaining)`}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Upgraded In-App Reader / Preview Modal */}
      {activeResource && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="library-reader-title"
        >
          <div className="bg-white border border-[#DCE6F2] rounded-2xl max-w-3xl w-full p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#E2E8F0]">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-14 h-20 rounded-lg border border-[#DCE6F2] overflow-hidden shrink-0">
                  {renderEditorialCover(activeResource)}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-semibold text-[#1D4ED8]">
                    {translateEnum('resourceType', activeResource.resource_type, locale)}
                    {activeResource.license ? ` · ${activeResource.license}` : ''}
                  </div>
                  <h2 id="library-reader-title" className="text-lg font-bold text-[#0F172A] leading-snug">
                    {isAr ? activeResource.title_ar : activeResource.title_en}
                  </h2>
                  <div className="text-xs text-[#475569] leading-relaxed">
                    {formatBookMeta(activeResource)}
                  </div>
                  <div className="text-[11px] text-[#64748B] font-tabular">
                    {isAr
                      ? `${activeResource.view_count ?? 0} معاينة · ${activeResource.download_count ?? 0} تحميل`
                      : `${activeResource.view_count ?? 0} views · ${activeResource.download_count ?? 0} downloads`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveResource(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-2 rounded-lg hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeResource.hasFile ? (
              <iframe
                title={isAr ? activeResource.title_ar : activeResource.title_en}
                src={`/api/library/resources/${activeResource.id}/view`}
                className="w-full h-[56vh] rounded-xl border border-[#DCE6F2] bg-[#F8FAFC]"
              />
            ) : previewLoading ? (
              <div className="p-8 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] flex items-center justify-center gap-2 text-xs text-[#475569]">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{isAr ? 'جاري تجهيز محتوى القراءة...' : 'Loading study content...'}</span>
              </div>
            ) : (
              <div className="p-5 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#475569]">
                  <FileText className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  <span>{isAr ? 'نص المرجع والمحتوى الدراسي' : 'Reference Study Content'}</span>
                </div>
                <div dir="auto" className="text-sm whitespace-pre-wrap leading-7 text-[#0F172A]">
                  {previewText ??
                    activeResource.content_text ??
                    (isAr ? 'مصدر خارجي أو مرجع متاح للتحميل.' : 'External link or downloadable reference.')}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#F1F5F9]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={favoriteBusyId === activeResource.id}
                  onClick={() => void toggleFavorite(activeResource.id, Boolean(activeResource.is_favorite))}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold min-h-[44px] sm:min-h-[40px] ${
                    activeResource.is_favorite
                      ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C]'
                      : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Heart
                    className="w-3.5 h-3.5"
                    fill={activeResource.is_favorite ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                  <span>
                    {activeResource.is_favorite
                      ? isAr
                        ? 'في المفضلة'
                        : 'Saved'
                      : isAr
                      ? 'إضافة للمفضلة'
                      : 'Add to Favorites'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setReportResId(activeResource.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#475569] hover:text-[#B45309] hover:bg-[#F8FAFC] min-h-[44px] sm:min-h-[40px]"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isAr ? 'إبلاغ' : 'Report'}</span>
                </button>

                {activeTopicForReader && (
                  <button
                    type="button"
                    disabled={completingTopicId === activeTopicForReader.id}
                    onClick={() => void completeTopic(activeTopicForReader.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[44px] sm:min-h-[40px] ${
                      activeTopicForReader.completed
                        ? 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]'
                        : 'bg-white border border-[#0F766E] text-[#0F766E] hover:bg-[#F0FDFA]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {activeTopicForReader.completed
                        ? isAr
                          ? 'تم إكمال الوحدة'
                          : 'Unit Completed'
                        : isAr
                        ? 'إكمال الوحدة (+10 XP)'
                        : 'Complete Unit (+10 XP)'}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeResource.external_url && /^https?:\/\//i.test(activeResource.external_url) && (
                  <a
                    href={activeResource.external_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isAr ? 'فتح الرابط الخارجي' : 'Open External Link'}</span>
                  </a>
                )}
                <a
                  href={`/api/library/resources/${activeResource.id}/download`}
                  onClick={() => trackDownloadCount(activeResource.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-[40px] rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isAr ? 'تنزيل الكتاب / المصدر' : 'Download Resource'}</span>
                </a>
              </div>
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
