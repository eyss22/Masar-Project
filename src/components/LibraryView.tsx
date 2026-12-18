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
          className="w-100 h-100 object-fit-cover"
        />
      );
    }
    const isRel = Number(book.is_relevant) === 1;
    const langTag =
      book.language === 'ar' ? 'AR' : book.language === 'en' ? 'EN' : 'AR·EN';
    return (
      <div
        className="w-100 h-100 d-flex flex-column justify-content-between p-1 position-relative"
        style={{
          backgroundColor: isRel ? '#F0FDFA' : '#EFF6FF',
          color: isRel ? '#0F766E' : '#1E40AF',
        }}
      >
        <span
          aria-hidden="true"
          className="position-absolute top-0 bottom-0"
          style={{
            insetInlineStart: 0,
            width: '4px',
            backgroundColor: isRel ? '#0F766E' : '#1D4ED8',
          }}
        />
        <span
          className="fw-bold text-uppercase ps-1 font-tabular"
          style={{ fontSize: '10px', letterSpacing: '0.05em', opacity: 0.85 }}
        >
          {langTag}
        </span>
        <div className="d-flex justify-content-center">
          <BookOpen size={20} aria-hidden="true" />
        </div>
        <span className="fw-semibold ps-1" style={{ fontSize: '10px', opacity: 0.85 }}>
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
      <div key={book.id} className="col-12 col-md-6 col-lg-4">
        <article className="masar-surface h-100 p-3 d-flex flex-column justify-content-between gap-3">
          <div className="d-flex align-items-start gap-3">
            <div
              className="rounded-3 border overflow-hidden flex-shrink-0"
              style={{ width: '3.75rem', height: '5.5rem' }}
            >
              {renderEditorialCover(book)}
            </div>
            <div className="min-w-0 flex-grow-1 d-flex flex-column gap-1">
              {isRel && (
                <div className="d-flex align-items-center gap-1 fw-semibold" style={{ fontSize: '11px', color: '#0F766E' }}>
                  <Sparkles size={12} className="flex-shrink-0" aria-hidden="true" />
                  <span>{isAr ? 'مرتبط بتخصصك' : 'Major match'}</span>
                </div>
              )}
              <h3 className="small fw-bold mb-0" style={{ color: '#0F172A', lineHeight: 1.4 }}>
                {isAr ? book.title_ar : book.title_en}
              </h3>
              {(book.description_ar || book.description_en || book.content_text) && (
                <p
                  className="mb-0"
                  style={{
                    fontSize: '0.75rem',
                    color: '#475569',
                    lineHeight: 1.55,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {(isAr ? book.description_ar : book.description_en) || book.content_text}
                </p>
              )}
              <div style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.5 }}>{formatBookMeta(book)}</div>
            </div>
          </div>

          <div className="d-flex flex-column gap-2 pt-2 border-top">
            <div className="d-flex align-items-center justify-content-between font-tabular" style={{ fontSize: '11px', color: '#64748B' }}>
              <span>
                {isAr
                  ? `${book.view_count ?? 0} معاينة · ${book.download_count ?? 0} تحميل`
                  : `${book.view_count ?? 0} views · ${book.download_count ?? 0} downloads`}
              </span>
              {book.hasFile && <span className="font-code" style={{ color: '#334155' }}>PDF</span>}
            </div>

            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div className="d-flex align-items-center gap-2">
                <button
                  type="button"
                  onClick={() => openResourceReader(book)}
                  className="btn-masar-primary masar-touch-btn px-3"
                >
                  <Eye size={14} aria-hidden="true" />
                  <span>{isAr ? 'معاينة وقراءة' : 'Read & Preview'}</span>
                </button>
                <a
                  href={`/api/library/resources/${book.id}/download`}
                  onClick={() => trackDownloadCount(book.id)}
                  className="btn-masar-outline masar-touch-btn px-3"
                >
                  <Download size={14} aria-hidden="true" />
                  <span>{isAr ? 'تحميل' : 'Download'}</span>
                </a>
              </div>

              <div className="d-flex align-items-center gap-1">
                <button
                  type="button"
                  disabled={favoriteBusyId === book.id}
                  onClick={() => void toggleFavorite(book.id, Boolean(book.is_favorite))}
                  aria-label={isAr ? `تبديل مفضلة ${book.title_ar}` : `Toggle favorite ${book.title_en}`}
                  aria-pressed={Boolean(book.is_favorite)}
                  className="btn btn-sm border-0 d-flex align-items-center justify-content-center"
                  style={{
                    minWidth: '38px',
                    minHeight: '38px',
                    color: book.is_favorite ? '#B91C1C' : '#475569',
                  }}
                >
                  <Heart size={16} fill={book.is_favorite ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  onClick={() => setReportResId(book.id)}
                  aria-label={isAr ? `إبلاغ عن ${book.title_ar}` : `Report ${book.title_en}`}
                  className="btn btn-sm border-0 d-flex align-items-center justify-content-center"
                  style={{ minWidth: '38px', minHeight: '38px', color: '#475569' }}
                >
                  <Flag size={16} />
                </button>
              </div>
            </div>
          </div>
        </article>
      </div>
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
      icon: <BookOpen size={14} aria-hidden="true" />,
    },
    {
      id: 'courses',
      label: isAr ? `المقررات (${tabCoursesCount})` : `Courses (${tabCoursesCount})`,
      icon: <Layers size={14} aria-hidden="true" />,
    },
    {
      id: 'favorites',
      label: isAr ? `المفضلة (${stats.favoritesCount})` : `Favorites (${stats.favoritesCount})`,
      icon: <Heart size={14} aria-hidden="true" />,
    },
  ];

  const topicCompletionPct =
    stats.totalTopicsCount > 0
      ? Math.round((stats.completedTopicsCount / stats.totalTopicsCount) * 100)
      : 0;

  return (
    <div className="d-flex flex-column gap-4">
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
              className="btn-masar-outline masar-touch-btn"
            >
              {isAr ? 'عرض جميع المقررات' : 'Show All Courses'}
            </button>
          ) : undefined
        }
      />

      {!loading && data && (
        <section aria-label={isAr ? 'ملخص المكتبة' : 'Library Summary'}>
          <div className="row g-3">
            <div className="col-6 col-lg-3">
              <div className="masar-surface p-3 d-flex align-items-center justify-content-between gap-2 h-100">
                <div className="min-w-0">
                  <div style={{ fontSize: '0.75rem', color: '#475569' }}>{isAr ? 'الكتب والمراجع' : 'Available Books'}</div>
                  <div className="fs-5 fw-bold font-tabular mt-1" style={{ color: '#0F172A' }}>
                    {stats.totalEligibleBooks}
                  </div>
                </div>
                <BookOpen size={20} className="flex-shrink-0" style={{ color: '#1D4ED8' }} aria-hidden="true" />
              </div>
            </div>

            <div className="col-6 col-lg-3">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('books');
                  setRelevantOnly((prev) => !prev);
                }}
                aria-pressed={relevantOnly}
                className="w-100 h-100 text-start masar-surface p-3 d-flex align-items-center justify-content-between gap-2"
                style={{
                  backgroundColor: relevantOnly ? '#F0FDFA' : '#FFFFFF',
                  borderColor: relevantOnly ? '#0F766E' : undefined,
                }}
              >
                <div className="min-w-0">
                  <div style={{ fontSize: '0.75rem', color: '#475569' }}>{isAr ? 'ذات صلة بتخصصك' : 'Major Relevant'}</div>
                  <div className="fs-5 fw-bold font-tabular mt-1" style={{ color: '#0F766E' }}>
                    {stats.relevantBooksCount}
                  </div>
                </div>
                <Sparkles size={20} className="flex-shrink-0" style={{ color: '#0F766E' }} aria-hidden="true" />
              </button>
            </div>

            <div className="col-6 col-lg-3">
              <button
                type="button"
                onClick={() => setActiveTab('courses')}
                className="w-100 h-100 text-start masar-surface p-3 d-flex align-items-center justify-content-between gap-2"
              >
                <div className="min-w-0">
                  <div style={{ fontSize: '0.75rem', color: '#475569' }}>{isAr ? 'إنجاز الموضوعات' : 'Topic Progress'}</div>
                  <div className="fs-5 fw-bold font-tabular mt-1" style={{ color: '#0F172A' }}>
                    {stats.completedTopicsCount}/{stats.totalTopicsCount}{' '}
                    <span style={{ fontSize: '0.75rem', color: '#0F766E' }}>({topicCompletionPct}%)</span>
                  </div>
                </div>
                <GraduationCap size={20} className="flex-shrink-0" style={{ color: '#1D4ED8' }} aria-hidden="true" />
              </button>
            </div>

            <div className="col-6 col-lg-3">
              <button
                type="button"
                onClick={() => setActiveTab((prev) => (prev === 'favorites' ? 'books' : 'favorites'))}
                className="w-100 h-100 text-start masar-surface p-3 d-flex align-items-center justify-content-between gap-2"
                style={{
                  backgroundColor: activeTab === 'favorites' ? '#FEF2F2' : '#FFFFFF',
                  borderColor: activeTab === 'favorites' ? '#FCA5A5' : undefined,
                }}
              >
                <div className="min-w-0">
                  <div style={{ fontSize: '0.75rem', color: '#475569' }}>{isAr ? 'المحفوظة بالمفضلة' : 'Saved Favorites'}</div>
                  <div className="fs-5 fw-bold font-tabular mt-1" style={{ color: '#B91C1C' }}>
                    {stats.favoritesCount}
                  </div>
                </div>
                <Heart
                  size={20}
                  className="flex-shrink-0"
                  style={{ color: '#B91C1C' }}
                  fill={stats.favoritesCount > 0 ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </section>
      )}

      {!loading && data && !profileSummary && (
        <Surface padding="sm" className="bg-light">
          <div className="d-flex align-items-center gap-3">
            <MasarCompanion mood="welcome" size={48} />
            <div className="min-w-0">
              <div className="fw-bold" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                {isAr ? 'المكتبة العامة مفتوحة لك بالكامل' : 'The General Library is fully open to you'}
              </div>
              <p className="mt-1 mb-0" style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.6 }}>
                {isAr
                  ? 'يمكنك تصفح وقراءة جميع الكتب العامة مباشرة. وإذا أضفت تخصصك أو جامعتك في ملفك الشخصي فستظهر لك الكتب والمقررات ذات الصلة بتخصصك تلقائيًا.'
                  : 'You can browse and download all open books directly. Optionally add your university or major in your profile to surface major-specific references.'}
              </p>
            </div>
          </div>
        </Surface>
      )}

      <Surface padding="sm" className="d-flex flex-column gap-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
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
              className="btn-masar-outline masar-touch-btn"
            >
              <FilterX size={14} aria-hidden="true" />
              <span>{isAr ? 'مسح التصفية' : 'Clear Filters'}</span>
            </button>
          )}
        </div>

        <div className="row g-2 pt-2 border-top">
          <div className={`${activeTab === 'courses' ? 'col-12 col-lg-6' : 'col-12 col-lg-5'} position-relative`}>
            <label htmlFor="library-search" className="visually-hidden">
              {isAr ? 'البحث في المكتبة' : 'Search library'}
            </label>
            <Search
              size={16}
              className="position-absolute top-50 translate-middle-y pointer-events-none"
              style={{ insetInlineStart: '0.75rem', color: '#475569' }}
              aria-hidden="true"
            />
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
              className="masar-input"
              style={{ paddingInlineStart: '2.25rem', paddingInlineEnd: '2.25rem' }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={isAr ? 'مسح البحث' : 'Clear search'}
                className="btn btn-sm border-0 position-absolute top-50 translate-middle-y p-1"
                style={{ insetInlineEnd: '0.5rem', color: '#64748B' }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          {activeTab === 'courses' ? (
            <div className="col-12 col-sm-6 col-lg-3">
              <label htmlFor="library-type-filter" className="visually-hidden">
                {isAr ? 'تصفية حسب نوع المصدر' : 'Filter by resource type'}
              </label>
              <select
                id="library-type-filter"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="masar-select"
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
              <div className="col-12 col-sm-6 col-lg-3">
                <label htmlFor="library-category-filter" className="visually-hidden">
                  {isAr ? 'تصفية حسب التصنيف' : 'Filter by category'}
                </label>
                <select
                  id="library-category-filter"
                  value={selectedCategoryId}
                  onChange={(e) => setSelectedCategoryId(e.target.value)}
                  className="masar-select"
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

              <div className="col-12 col-sm-6 col-lg-2">
                <label htmlFor="library-sort" className="visually-hidden">
                  {isAr ? 'ترتيب الكتب' : 'Sort books'}
                </label>
                <div className="position-relative">
                  <ArrowUpDown
                    size={14}
                    className="position-absolute top-50 translate-middle-y pointer-events-none"
                    style={{ insetInlineStart: '0.75rem', color: '#64748B' }}
                    aria-hidden="true"
                  />
                  <select
                    id="library-sort"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as LibrarySortOption)}
                    className="masar-select"
                    style={{ paddingInlineStart: '2rem' }}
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

          <div className={activeTab === 'courses' ? 'col-12 col-sm-6 col-lg-3' : 'col-12 col-sm-6 col-lg-2'}>
            <label htmlFor="library-language-filter" className="visually-hidden">
              {isAr ? 'تصفية حسب اللغة' : 'Filter by language'}
            </label>
            <select
              id="library-language-filter"
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="masar-select"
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
              className="btn btn-sm border-0 d-flex align-items-center justify-content-center"
              style={{ minWidth: '36px', minHeight: '36px' }}
            >
              <X size={16} aria-hidden="true" />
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
                  className="btn-masar-primary masar-touch-btn"
                >
                  {isAr ? 'استكشف الكتب والمراجع' : 'Browse Books & References'}
                </button>
              }
            />
          </Surface>
        ) : (
          <section className="d-flex flex-column gap-3" aria-labelledby="favorites-heading">
            <h2 id="favorites-heading" className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
              {isAr
                ? `المصادر المحفوظة في المفضلة (${favoriteItems.length})`
                : `Saved Library Favorites (${favoriteItems.length})`}
            </h2>
            <div className="row g-3">{favoriteItems.map(renderBookCard)}</div>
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
                    className="btn-masar-outline masar-touch-btn"
                  >
                    {isAr ? 'إعادة ضبط البحث والتصفية' : 'Reset Search & Filters'}
                  </button>
                ) : undefined
              }
            />
          </Surface>
        ) : (
          <div className="d-flex flex-column gap-4">
            {relevantBooks.length > 0 && (
              <section className="d-flex flex-column gap-3" aria-labelledby="relevant-books-heading">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <div className="d-flex align-items-center gap-2">
                    <Sparkles size={16} style={{ color: '#0F766E' }} aria-hidden="true" />
                    <h2 id="relevant-books-heading" className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                      {isAr
                        ? `مقترحة لمقرراتك وتخصصك (${relevantBooks.length})`
                        : `Tailored to Your Courses & Major (${relevantBooks.length})`}
                    </h2>
                  </div>
                  {!relevantOnly && relevantBooks.length < booksList.length && (
                    <button
                      type="button"
                      onClick={() => setRelevantOnly(true)}
                      className="btn btn-link p-0 text-decoration-none fw-semibold"
                      style={{ fontSize: '0.75rem', color: '#0F766E' }}
                    >
                      {isAr ? 'عرض كتب تخصصي فقط' : 'Show major matches only'}
                    </button>
                  )}
                </div>
                <div className="row g-3">{relevantBooks.slice(0, booksLimit).map(renderBookCard)}</div>
              </section>
            )}

            {generalBooks.length > 0 && !relevantOnly && (
              <section className="d-flex flex-column gap-3" aria-labelledby="student-books-heading">
                <div className="d-flex flex-wrap align-items-baseline justify-content-between gap-2">
                  <h2 id="student-books-heading" className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                    {relevantBooks.length > 0
                      ? isAr
                        ? `المكتبة العامة لجميع الطلاب (${generalBooks.length})`
                        : `General Open Library (${generalBooks.length})`
                      : isAr
                      ? `الكتب والمراجع المتاحة (${generalBooks.length})`
                      : `Available Books & References (${generalBooks.length})`}
                  </h2>
                </div>
                <div className="row g-3">{generalBooks.slice(0, booksLimit).map(renderBookCard)}</div>
                {generalBooks.length > booksLimit && (
                  <div className="d-flex justify-content-center pt-2">
                    <button
                      type="button"
                      onClick={() => setBooksLimit((prev) => prev + BOOKS_PAGE_STEP)}
                      className="btn-masar-outline masar-touch-btn"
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
                  className="btn-masar-outline masar-touch-btn"
                >
                  {isAr ? 'عرض جميع المقررات' : 'Show All Courses'}
                </button>
              ) : undefined
            }
          />
        </Surface>
      ) : (
        <div className="d-flex flex-column gap-3">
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
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleCourseAccordion(course.id)}
                    aria-expanded={isExpanded}
                    className="btn border-0 p-0 flex-grow-1 min-w-0 text-start d-flex flex-wrap align-items-center gap-2"
                    style={{ minHeight: '44px' }}
                  >
                    {course.code && (
                      <span className="font-code fw-bold flex-shrink-0" style={{ fontSize: '0.75rem', color: '#1D4ED8' }}>
                        {course.code}
                      </span>
                    )}
                    <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                      {isAr ? course.title_ar : course.title_en}
                    </h2>
                    {course.isInMyPlan ? (
                      <span className="fw-semibold" style={{ fontSize: '0.75rem', color: '#0F766E' }}>
                        · {isAr ? 'ضمن خطتك الدراسية' : 'In Your Study Plan'}
                      </span>
                    ) : course.isProgramCourse ? (
                      <span className="fw-semibold" style={{ fontSize: '0.75rem', color: '#1D4ED8' }}>
                        · {isAr ? 'مقرر تخصصك' : 'Major Curriculum'}
                      </span>
                    ) : null}
                  </button>

                  <div className="d-flex align-items-center gap-3 flex-shrink-0">
                    <div className="d-flex align-items-center gap-2">
                      <div className="progress" style={{ width: '5rem', height: '6px', backgroundColor: '#E2E8F0' }} aria-hidden="true">
                        <div className="progress-bar" style={{ width: `${prog.progressPercent}%`, backgroundColor: '#0F766E' }} />
                      </div>
                      <span className="font-tabular" style={{ fontSize: '0.75rem', color: '#475569' }}>
                        {prog.completedTopics}/{prog.totalTopics}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedCourseId(selectedCourseId === course.id ? null : course.id)}
                      className="btn btn-link p-0 text-decoration-none fw-semibold"
                      style={{ fontSize: '0.75rem', color: '#1D4ED8' }}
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
                      className="btn btn-sm border-0 d-flex align-items-center justify-content-center"
                      style={{ minWidth: '40px', minHeight: '40px', color: '#475569' }}
                    >
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 pt-3 border-top d-flex flex-column gap-3">
                    {cTopics.map((topic, idx) => {
                      const tRes = resourcesList.filter((r) => r.topic_id === topic.id);
                      if (tRes.length === 0 && (typeFilter || languageFilter || query)) return null;
                      return (
                        <div key={topic.id} className={`d-flex flex-column gap-2 ${idx > 0 ? 'pt-3 border-top' : ''}`}>
                          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                            <div className="small fw-bold" style={{ color: '#0F172A' }}>
                              {isAr ? topic.title_ar : topic.title_en}
                            </div>
                            <button
                              type="button"
                              disabled={completingTopicId === topic.id}
                              onClick={() => void completeTopic(topic.id)}
                              className="masar-touch-btn px-3 py-1 rounded-3 border fw-semibold d-inline-flex align-items-center gap-2"
                              style={{
                                fontSize: '0.75rem',
                                backgroundColor: topic.completed ? '#F0FDFA' : '#FFFFFF',
                                color: topic.completed ? '#0F766E' : '#0F172A',
                                borderColor: topic.completed ? '#99F6E4' : '#CBD5E1',
                              }}
                            >
                              {completingTopicId === topic.id ? (
                                <Loader2 size={14} aria-hidden="true" />
                              ) : (
                                <CheckCircle2 size={14} aria-hidden="true" />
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

                          <ul className="list-group list-group-flush ps-2">
                            {tRes.map((res) => (
                              <li
                                key={res.id}
                                className="list-group-item px-2 py-2 d-flex align-items-center justify-content-between gap-3 border-0 border-bottom"
                              >
                                <button
                                  type="button"
                                  onClick={() => openResourceReader(res)}
                                  className="btn border-0 p-0 text-start min-w-0 flex-grow-1 d-flex flex-wrap align-items-baseline gap-2"
                                  style={{ minHeight: '40px' }}
                                >
                                  <span className="fw-semibold text-truncate" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                                    {isAr ? res.title_ar : res.title_en}
                                  </span>
                                  <span className="flex-shrink-0" style={{ fontSize: '0.75rem', color: '#475569' }}>
                                    {translateEnum('resourceType', res.resource_type, locale)}
                                    {res.author ? ` · ${res.author}` : ''}
                                    {' · '}
                                    {translateEnum('resourceLang', res.language, locale)}
                                  </span>
                                </button>

                                <div className="d-flex align-items-center gap-1 flex-shrink-0">
                                  <button
                                    type="button"
                                    disabled={favoriteBusyId === res.id}
                                    onClick={() => void toggleFavorite(res.id, Boolean(res.is_favorite))}
                                    aria-label={isAr ? 'تبديل المفضلة' : 'Toggle favorite'}
                                    aria-pressed={Boolean(res.is_favorite)}
                                    className="btn btn-sm border-0 d-flex align-items-center justify-content-center"
                                    style={{
                                      minWidth: '36px',
                                      minHeight: '36px',
                                      color: res.is_favorite ? '#B91C1C' : '#475569',
                                    }}
                                  >
                                    <Heart size={16} fill={res.is_favorite ? 'currentColor' : 'none'} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setReportResId(res.id)}
                                    aria-label={isAr ? 'إبلاغ عن مصدر' : 'Report resource'}
                                    className="btn btn-sm border-0 d-flex align-items-center justify-content-center"
                                    style={{ minWidth: '36px', minHeight: '36px', color: '#475569' }}
                                  >
                                    <Flag size={16} />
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
            <div className="d-flex justify-content-center pt-2">
              <button
                type="button"
                onClick={() => setCoursesLimit((prev) => prev + COURSES_PAGE_STEP)}
                className="btn-masar-outline masar-touch-btn"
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

      {/* In-App Reader / Preview Modal */}
      {activeResource && (
        <div
          className="masar-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="library-reader-title"
        >
          <div
            className="masar-modal-card p-4 d-flex flex-column gap-3 overflow-y-auto"
            style={{ maxWidth: '48rem', maxHeight: '90vh' }}
          >
            <div className="d-flex align-items-start justify-content-between gap-3 pb-3 border-bottom">
              <div className="d-flex align-items-start gap-3 min-w-0">
                <div
                  className="rounded-3 border overflow-hidden flex-shrink-0"
                  style={{ width: '3.5rem', height: '5rem' }}
                >
                  {renderEditorialCover(activeResource)}
                </div>
                <div className="min-w-0 d-flex flex-column gap-1">
                  <div className="fw-semibold" style={{ fontSize: '0.75rem', color: '#1D4ED8' }}>
                    {translateEnum('resourceType', activeResource.resource_type, locale)}
                    {activeResource.license ? ` · ${activeResource.license}` : ''}
                  </div>
                  <h2 id="library-reader-title" className="fs-5 fw-bold mb-0" style={{ color: '#0F172A' }}>
                    {isAr ? activeResource.title_ar : activeResource.title_en}
                  </h2>
                  <div style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.55 }}>
                    {formatBookMeta(activeResource)}
                  </div>
                  <div className="font-tabular" style={{ fontSize: '11px', color: '#64748B' }}>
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
                className="btn btn-sm border-0 d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ minWidth: '44px', minHeight: '44px', color: '#475569' }}
              >
                <X size={20} />
              </button>
            </div>

            {activeResource.hasFile ? (
              <iframe
                title={isAr ? activeResource.title_ar : activeResource.title_en}
                src={`/api/library/resources/${activeResource.id}/view`}
                className="w-100 rounded-3 border"
                style={{ height: '56vh', backgroundColor: '#F8FAFC' }}
              />
            ) : previewLoading ? (
              <div
                className="p-4 rounded-3 border d-flex align-items-center justify-content-center gap-2"
                style={{ backgroundColor: '#F8FAFC', fontSize: '0.75rem', color: '#475569' }}
              >
                <Loader2 size={16} aria-hidden="true" />
                <span>{isAr ? 'جاري تجهيز محتوى القراءة...' : 'Loading study content...'}</span>
              </div>
            ) : (
              <div className="p-4 rounded-3 border d-flex flex-column gap-2" style={{ backgroundColor: '#F8FAFC' }}>
                <div className="d-flex align-items-center gap-2 fw-semibold" style={{ fontSize: '0.75rem', color: '#475569' }}>
                  <FileText size={14} style={{ color: '#1D4ED8' }} aria-hidden="true" />
                  <span>{isAr ? 'نص المرجع والمحتوى الدراسي' : 'Reference Study Content'}</span>
                </div>
                <div dir="auto" className="small" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.75, color: '#0F172A' }}>
                  {previewText ??
                    activeResource.content_text ??
                    (isAr ? 'مصدر خارجي أو مرجع متاح للتحميل.' : 'External link or downloadable reference.')}
                </div>
              </div>
            )}

            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-2 border-top">
              <div className="d-flex flex-wrap align-items-center gap-2">
                <button
                  type="button"
                  disabled={favoriteBusyId === activeResource.id}
                  onClick={() => void toggleFavorite(activeResource.id, Boolean(activeResource.is_favorite))}
                  className="btn-masar-outline masar-touch-btn"
                  style={
                    activeResource.is_favorite
                      ? { borderColor: '#FCA5A5', backgroundColor: '#FEF2F2', color: '#B91C1C' }
                      : undefined
                  }
                >
                  <Heart
                    size={14}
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
                  className="btn-masar-outline masar-touch-btn"
                >
                  <Flag size={14} aria-hidden="true" />
                  <span>{isAr ? 'إبلاغ' : 'Report'}</span>
                </button>

                {activeTopicForReader && (
                  <button
                    type="button"
                    disabled={completingTopicId === activeTopicForReader.id}
                    onClick={() => void completeTopic(activeTopicForReader.id)}
                    className="btn-masar-outline masar-touch-btn"
                    style={
                      activeTopicForReader.completed
                        ? { backgroundColor: '#F0FDFA', color: '#0F766E', borderColor: '#99F6E4' }
                        : { borderColor: '#0F766E', color: '#0F766E' }
                    }
                  >
                    <CheckCircle2 size={14} aria-hidden="true" />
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

              <div className="d-flex flex-wrap align-items-center gap-2">
                {activeResource.external_url && /^https?:\/\//i.test(activeResource.external_url) && (
                  <a
                    href={activeResource.external_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-masar-outline masar-touch-btn"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    <span>{isAr ? 'فتح الرابط الخارجي' : 'Open External Link'}</span>
                  </a>
                )}
                <a
                  href={`/api/library/resources/${activeResource.id}/download`}
                  onClick={() => trackDownloadCount(activeResource.id)}
                  className="btn-masar-primary masar-touch-btn"
                >
                  <Download size={14} aria-hidden="true" />
                  <span>{isAr ? 'تنزيل الكتاب / المصدر' : 'Download Resource'}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Report Resource Modal */}
      {reportResId && (
        <div className="masar-modal-backdrop" role="dialog" aria-modal="true">
          <form onSubmit={submitReport} className="masar-modal-card p-4 d-flex flex-column gap-3" style={{ maxWidth: '28rem' }}>
            <div className="d-flex align-items-center justify-content-between">
              <h2 className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
                {isAr ? 'الإبلاغ عن مصدر معطل أو غير دقيق' : 'Report Resource Issue'}
              </h2>
              <button
                type="button"
                onClick={() => setReportResId(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="btn btn-sm border-0 d-flex align-items-center justify-content-center"
                style={{ minWidth: '44px', minHeight: '44px', color: '#475569' }}
              >
                <X size={20} />
              </button>
            </div>
            <div>
              <label htmlFor="library-report-notes" className="form-label fw-semibold mb-1" style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                {isAr ? 'تفاصيل البلاغ' : 'Issue Details'}
              </label>
              <textarea
                id="library-report-notes"
                required
                rows={3}
                value={reportText}
                onChange={(e) => setReportText(e.target.value)}
                placeholder={isAr ? 'صف المشكلة باختصار...' : 'Describe the issue briefly...'}
                className="masar-textarea"
              />
            </div>
            <button
              type="submit"
              disabled={submittingReport}
              className="btn-masar-primary masar-touch-btn w-100"
            >
              {submittingReport && <Loader2 size={14} aria-hidden="true" />}
              <span>{isAr ? 'إرسال البلاغ' : 'Submit Report'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
