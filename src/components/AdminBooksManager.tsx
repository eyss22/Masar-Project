import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Eye,
  FileText,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BookAudienceScope, BookTargetProgram, Locale } from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateEnum, translateError } from '../i18n/translations';
import { EmptyState, SubtleBanner, Surface } from './ui/DesignSystem';

export interface AdminBookRow {
  id: number;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  resource_type: string;
  language: string;
  author: string;
  status: 'draft' | 'published' | 'archived';
  file_path: string | null;
  cover_path: string | null;
  scope_type: BookAudienceScope | string;
  university_id: number | null;
  college_id: number | null;
  academic_level: number | null;
  semester_number: number | null;
  view_count: number;
  download_count: number;
  created_at: string;
  university_name_ar?: string | null;
  university_name_en?: string | null;
  college_name_ar?: string | null;
  college_name_en?: string | null;
  hasFile: boolean;
  hasCover: boolean;
  targetProgramIds: number[];
  targetPrograms: BookTargetProgram[];
}

export interface AdminDirectoryContext {
  universities: Array<{ id: number; name_ar: string; name_en: string; status: string }>;
  colleges: Array<{ id: number; university_id: number; name_ar: string; name_en: string; status: string }>;
  programs: Array<{ id: number; college_id: number; name_ar: string; name_en: string; status: string }>;
}

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('file_read_error'));
    reader.readAsDataURL(file);
  });

export const AdminBooksManager: React.FC<{
  locale: Locale;
  books: AdminBookRow[];
  directory: AdminDirectoryContext;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ locale, books, directory, onRefresh, onNotice, onError }) => {
  const isAr = locale === 'ar';

  // Filters
  const [searchQ, setSearchQ] = useState('');
  const [filterUniId, setFilterUniId] = useState<string>('');
  const [filterColId, setFilterColId] = useState<string>('');
  const [filterProgId, setFilterProgId] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  // Add/Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<AdminBookRow | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scopeType, setScopeType] = useState<BookAudienceScope>('all_students');
  const [universityId, setUniversityId] = useState<string>('');
  const [collegeId, setCollegeId] = useState<string>('');
  const [selectedProgramIds, setSelectedProgramIds] = useState<number[]>([]);
  const [academicLevel, setAcademicLevel] = useState<string>('');
  const [semesterNumber, setSemesterNumber] = useState<string>('');
  const [status, setStatus] = useState<'published' | 'draft'>('published');

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [removeExistingCover, setRemoveExistingCover] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Preview & Delete confirmation state
  const [previewBook, setPreviewBook] = useState<AdminBookRow | null>(null);
  const [previewTextData, setPreviewTextData] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminBookRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Filter cascading options
  const filterColleges = filterUniId
    ? directory.colleges.filter((c) => c.university_id === Number(filterUniId))
    : directory.colleges;
  const filterPrograms = filterColId
    ? directory.programs.filter((p) => p.college_id === Number(filterColId))
    : filterUniId
    ? directory.programs.filter((p) => filterColleges.some((c) => c.id === p.college_id))
    : directory.programs;

  // Modal cascading options
  const modalColleges = universityId
    ? directory.colleges.filter((c) => c.university_id === Number(universityId))
    : [];
  const modalPrograms = collegeId
    ? directory.programs.filter((p) => p.college_id === Number(collegeId))
    : [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
        setPreviewBook(null);
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!previewBook || previewBook.hasFile) {
      setPreviewTextData(null);
      return;
    }
    let active = true;
    apiFetch<{ descriptionAr?: string; descriptionEn?: string; contentText?: string }>(
      `/api/admin/books/${previewBook.id}/view`
    )
      .then((res) => {
        if (!active) return;
        const text =
          (isAr ? res.descriptionAr : res.descriptionEn) ||
          res.contentText ||
          (isAr ? 'لا يوجد نص معاينة مرفق لهذا الكتاب.' : 'No preview text available for this book.');
        setPreviewTextData(text);
      })
      .catch(() => {
        if (active) setPreviewTextData(previewBook.description_ar || previewBook.description_en || '');
      });
    return () => {
      active = false;
    };
  }, [previewBook, isAr]);

  const openAddModal = () => {
    setEditingBook(null);
    setTitle('');
    setDescription('');
    setScopeType('all_students');
    setUniversityId('');
    setCollegeId('');
    setSelectedProgramIds([]);
    setAcademicLevel('');
    setSemesterNumber('');
    setStatus('published');
    setPdfFile(null);
    setCoverFile(null);
    setCoverPreviewUrl(null);
    setRemoveExistingCover(false);
    setModalError(null);
    setModalOpen(true);
  };

  const openEditModal = (book: AdminBookRow) => {
    setEditingBook(book);
    setTitle(isAr ? book.title_ar : book.title_en);
    setDescription((isAr ? book.description_ar : book.description_en) || '');
    const normalizedScope: BookAudienceScope =
      book.scope_type === 'college'
        ? 'college_all_majors'
        : (['all_students', 'university', 'college_all_majors', 'selected_majors'].includes(book.scope_type)
            ? (book.scope_type as BookAudienceScope)
            : 'all_students');
    setScopeType(normalizedScope);
    setUniversityId(book.university_id ? String(book.university_id) : '');
    setCollegeId(book.college_id ? String(book.college_id) : '');
    setSelectedProgramIds(book.targetProgramIds ?? []);
    setAcademicLevel(book.academic_level ? String(book.academic_level) : '');
    setSemesterNumber(book.semester_number ? String(book.semester_number) : '');
    setStatus(book.status === 'draft' ? 'draft' : 'published');
    setPdfFile(null);
    setCoverFile(null);
    setCoverPreviewUrl(book.hasCover ? `/api/admin/books/${book.id}/cover` : null);
    setRemoveExistingCover(false);
    setModalError(null);
    setModalOpen(true);
  };

  const handleCoverPick = (file: File | null) => {
    if (!file) return;
    setCoverFile(file);
    setRemoveExistingCover(false);
    const url = URL.createObjectURL(file);
    setCoverPreviewUrl(url);
  };

  const toggleProgramId = (pid: number) => {
    setSelectedProgramIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
  };

  const handleSubmitBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!title.trim()) {
      setModalError(isAr ? 'يرجى إدخال عنوان الكتاب.' : 'Please enter a book title.');
      return;
    }
    if (scopeType === 'university' && !universityId) {
      setModalError(translateError(locale, 'university_required'));
      return;
    }
    if ((scopeType === 'college_all_majors' || scopeType === 'selected_majors') && (!universityId || !collegeId)) {
      setModalError(translateError(locale, 'college_required'));
      return;
    }
    if (scopeType === 'selected_majors' && selectedProgramIds.length === 0) {
      setModalError(translateError(locale, 'target_programs_required'));
      return;
    }

    setSaving(true);
    try {
      const pdfUpload = pdfFile
        ? { fileName: pdfFile.name, base64Data: await readFileAsDataUrl(pdfFile) }
        : undefined;
      const coverUpload = coverFile
        ? { fileName: coverFile.name, base64Data: await readFileAsDataUrl(coverFile) }
        : undefined;

      const payload = {
        title: title.trim(),
        titleAr: title.trim(),
        titleEn: title.trim(),
        description: description.trim(),
        descriptionAr: description.trim(),
        descriptionEn: description.trim(),
        scopeType,
        universityId: scopeType !== 'all_students' && universityId ? Number(universityId) : null,
        collegeId:
          (scopeType === 'college_all_majors' || scopeType === 'selected_majors') && collegeId
            ? Number(collegeId)
            : null,
        programIds: scopeType === 'selected_majors' ? selectedProgramIds : [],
        academicLevel: academicLevel ? Number(academicLevel) : null,
        semesterNumber: semesterNumber ? Number(semesterNumber) : null,
        status,
        pdfUpload,
        coverUpload,
        removeCover: removeExistingCover,
      };

      if (editingBook) {
        await apiFetch(`/api/admin/books/${editingBook.id}`, { method: 'PUT', body: payload });
        onNotice(isAr ? 'تم تحديث بيانات الكتاب وإعداده للطلبة المستهدفين.' : 'Book updated successfully.');
      } else {
        await apiFetch('/api/admin/books', { method: 'POST', body: payload });
        onNotice(isAr ? 'تمت إضافة الكتاب وحفظ إعدادات الإتاحة بنجاح.' : 'Book created and audience rules saved.');
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setModalError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/books/${deleteTarget.id}`, { method: 'DELETE' });
      onNotice(isAr ? 'تم حذف الكتاب من المكتبة.' : 'Book deleted from library.');
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filteredBooks = books.filter((b) => {
    if (filterStatus && b.status !== filterStatus) return false;
    if (filterUniId && b.university_id !== Number(filterUniId)) return false;
    if (filterColId && b.college_id !== Number(filterColId)) return false;
    if (filterProgId) {
      const pid = Number(filterProgId);
      const progRow = directory.programs.find((p) => p.id === pid);
      const matchesCollegeScope =
        (b.scope_type === 'college_all_majors' || b.scope_type === 'college') &&
        progRow &&
        b.college_id === progRow.college_id;
      if (!b.targetProgramIds?.includes(pid) && !matchesCollegeScope) return false;
    }
    if (searchQ.trim()) {
      const q = searchQ.trim().toLowerCase();
      return (
        b.title_ar.toLowerCase().includes(q) ||
        b.title_en.toLowerCase().includes(q) ||
        (b.description_ar ?? '').toLowerCase().includes(q) ||
        (b.description_en ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const formatScopeText = (b: AdminBookRow): string => {
    const parts: string[] = [];
    if (b.scope_type === 'all_students') {
      parts.push(isAr ? 'جميع الطلاب' : 'All students');
    } else if (b.scope_type === 'university') {
      parts.push(isAr ? 'جميع طلاب الجامعة' : 'Whole university');
    } else if (b.scope_type === 'college_all_majors' || b.scope_type === 'college') {
      parts.push(isAr ? 'جميع تخصصات الكلية' : 'All college majors');
    } else if (b.targetPrograms && b.targetPrograms.length > 0) {
      parts.push(b.targetPrograms.map((p) => (isAr ? p.name_ar : p.name_en)).join('، '));
    } else {
      parts.push(isAr ? 'تخصصات محددة' : 'Selected majors');
    }

    if (b.academic_level) {
      parts.push(isAr ? `المستوى ${b.academic_level}` : `Lvl ${b.academic_level}`);
    }
    if (b.semester_number) {
      const semLabel =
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
          : 'Summer';
      parts.push(semLabel);
    }
    return parts.join(' · ');
  };

  return (
    <div className="space-y-5">
      {/* Top Action & Cascading Filters Bar */}
      <Surface className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              {isAr ? 'إدارة الكتب والمراجع الأكاديمية' : 'Academic Books & References Management'}
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              {isAr
                ? 'تحكم في إتاحة كل كتاب حسب الجامعة والكلية والتخصص والمستوى الدراسي.'
                : 'Control book visibility dynamically by university, college, major, level, and semester.'}
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{isAr ? 'إضافة كتاب' : 'Add Book'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-2 border-t border-[#F1F5F9]">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
            <input
              type="search"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder={isAr ? 'ابحث باسم الكتاب أو الوصف...' : 'Search by book title...'}
              aria-label={isAr ? 'ابحث باسم الكتاب' : 'Search books'}
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={filterUniId}
              onChange={(e) => {
                setFilterUniId(e.target.value);
                setFilterColId('');
                setFilterProgId('');
              }}
              aria-label={isAr ? 'تصفية حسب الجامعة' : 'Filter by university'}
              className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
            >
              <option value="">{isAr ? 'كل الجامعات' : 'All Universities'}</option>
              {directory.universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {isAr ? u.name_ar : u.name_en}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={filterColId}
              onChange={(e) => {
                setFilterColId(e.target.value);
                setFilterProgId('');
              }}
              aria-label={isAr ? 'تصفية حسب الكلية' : 'Filter by college'}
              className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
            >
              <option value="">{isAr ? 'كل الكليات' : 'All Colleges'}</option>
              {filterColleges.map((c) => (
                <option key={c.id} value={c.id}>
                  {isAr ? c.name_ar : c.name_en}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={filterProgId}
              onChange={(e) => setFilterProgId(e.target.value)}
              aria-label={isAr ? 'تصفية حسب التخصص' : 'Filter by major'}
              className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
            >
              <option value="">{isAr ? 'كل التخصصات' : 'All Majors'}</option>
              {filterPrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {isAr ? p.name_ar : p.name_en}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              aria-label={isAr ? 'تصفية حسب حالة النشر' : 'Filter by status'}
              className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[42px]"
            >
              <option value="">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
              <option value="published">{isAr ? 'منشور' : 'Published'}</option>
              <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
              <option value="archived">{isAr ? 'مؤرشف' : 'Archived'}</option>
            </select>
          </div>
        </div>
      </Surface>

      {/* Books Management Table */}
      <Surface className="overflow-x-auto" padding="md">
        <div className="flex items-center justify-between mb-3 text-xs text-[#475569]">
          <span className="font-semibold text-[#0F172A]">
            {isAr ? `النتائج (${filteredBooks.length})` : `Books (${filteredBooks.length})`}
          </span>
        </div>

        {filteredBooks.length === 0 ? (
          <EmptyState
            companionMood="studying"
            title={isAr ? 'لا توجد كتب مطابقة للتصفية الحالية' : 'No books match the current filters'}
          />
        ) : (
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#475569]">
                <th className="py-3 pe-3 text-start font-semibold">{isAr ? 'الكتاب والغلاف' : 'Book & Cover'}</th>
                <th className="py-3 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'الجامعة' : 'University'}</th>
                <th className="py-3 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'الكلية' : 'College'}</th>
                <th className="py-3 pe-3 text-start font-semibold">{isAr ? 'التخصصات المستهدفة' : 'Target Audience'}</th>
                <th className="py-3 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'تاريخ الإضافة' : 'Added'}</th>
                <th className="py-3 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-3 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'مشاهدة / تحميل' : 'Views / DL'}</th>
                <th className="py-3 text-start font-semibold whitespace-nowrap">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredBooks.map((b) => (
                <tr key={b.id} className="hover:bg-[#F8FAFC]/70">
                  <td className="py-3 pe-3 min-w-[220px]">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-13 rounded-lg border border-[#DCE6F2] bg-[#F1F5F9] overflow-hidden shrink-0 flex items-center justify-center">
                        {b.hasCover ? (
                          <img
                            src={`/api/admin/books/${b.id}/cover`}
                            alt={isAr ? b.title_ar : b.title_en}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <BookOpen className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F172A] truncate max-w-[260px]">
                          {isAr ? b.title_ar : b.title_en}
                        </div>
                        <div className="text-[11px] text-[#475569] mt-0.5 truncate max-w-[260px]">
                          {(isAr ? b.description_ar : b.description_en) ||
                            (b.hasFile ? 'PDF' : isAr ? 'مرجع نصي' : 'Text reference')}
                          {b.hasFile && (b.description_ar || b.description_en) ? ' · PDF' : ''}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pe-3 text-[#334155] whitespace-nowrap">
                    {b.university_name_ar || b.university_name_en
                      ? isAr
                        ? b.university_name_ar
                        : b.university_name_en
                      : isAr
                      ? 'الكل'
                      : 'All'}
                  </td>
                  <td className="py-3 pe-3 text-[#334155] whitespace-nowrap">
                    {b.college_name_ar || b.college_name_en
                      ? isAr
                        ? b.college_name_ar
                        : b.college_name_en
                      : isAr
                      ? 'الكل'
                      : 'All'}
                  </td>
                  <td className="py-3 pe-3 text-[#334155] max-w-[240px]">
                    <span className="leading-relaxed">{formatScopeText(b)}</span>
                  </td>
                  <td className="py-3 pe-3 font-tabular text-[#475569] whitespace-nowrap">
                    {b.created_at.slice(0, 10)}
                  </td>
                  <td
                    className={`py-3 pe-3 font-semibold whitespace-nowrap ${
                      b.status === 'published'
                        ? 'text-[#0F766E]'
                        : b.status === 'draft'
                        ? 'text-[#B45309]'
                        : 'text-[#475569]'
                    }`}
                  >
                    {translateEnum('status', b.status, locale)}
                  </td>
                  <td className="py-3 pe-3 font-tabular text-[#334155] whitespace-nowrap">
                    {b.view_count} / {b.download_count}
                  </td>
                  <td className="py-3 whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewBook(b)}
                        aria-label={isAr ? `معاينة ${b.title_ar}` : `Preview ${b.title_en}`}
                        title={isAr ? 'معاينة' : 'Preview'}
                        className="p-2 rounded-lg border border-[#E2E8F0] text-[#334155] hover:bg-white hover:border-[#1D4ED8] hover:text-[#1D4ED8] min-h-[38px] min-w-[38px] flex items-center justify-center"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(b)}
                        aria-label={isAr ? `تعديل ${b.title_ar}` : `Edit ${b.title_en}`}
                        title={isAr ? 'تعديل' : 'Edit'}
                        className="p-2 rounded-lg border border-[#E2E8F0] text-[#334155] hover:bg-white hover:border-[#0F766E] hover:text-[#0F766E] min-h-[38px] min-w-[38px] flex items-center justify-center"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(b)}
                        aria-label={isAr ? `حذف ${b.title_ar}` : `Delete ${b.title_en}`}
                        title={isAr ? 'حذف' : 'Delete'}
                        className="p-2 rounded-lg border border-[#E2E8F0] text-[#B91C1C] hover:bg-red-50 hover:border-red-300 min-h-[38px] min-w-[38px] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Surface>

      {/* Add / Edit Book Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-modal-heading"
        >
          <form
            onSubmit={handleSubmitBook}
            className="bg-white border border-[#DCE6F2] rounded-2xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto space-y-5"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
              <h2 id="book-modal-heading" className="text-base font-bold text-[#0F172A]">
                {editingBook
                  ? isAr
                    ? 'تعديل بيانات الكتاب والإتاحة'
                    : 'Edit Book & Targeting'
                  : isAr
                  ? 'إضافة كتاب جديد للمكتبة'
                  : 'Add Book to Library'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && <SubtleBanner tone="error">{modalError}</SubtleBanner>}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Book Title */}
              <div className="md:col-span-8">
                <label htmlFor="book-modal-title" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'عنوان الكتاب' : 'Book Title'}
                </label>
                <input
                  id="book-modal-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={isAr ? 'مثال: أساسيات نظم المعلومات الإدارية' : 'e.g. Principles of MIS'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm min-h-[44px]"
                />
              </div>

              {/* Publish Status */}
              <div className="md:col-span-4">
                <label htmlFor="book-modal-status" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'حالة النشر' : 'Publish Status'}
                </label>
                <select
                  id="book-modal-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white min-h-[44px]"
                >
                  <option value="published">{isAr ? 'منشور' : 'Published'}</option>
                  <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
                </select>
              </div>

              {/* Short Description */}
              <div className="md:col-span-12">
                <label htmlFor="book-modal-desc" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'وصف مختصر' : 'Short Description'}
                </label>
                <textarea
                  id="book-modal-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={isAr ? 'نبذة مختصرة تساعد الطالب على فهم محتوى الكتاب...' : 'Brief overview for students...'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>

              {/* Cover Image Upload (Optional) */}
              <div className="md:col-span-6 space-y-1.5">
                <span className="block text-xs font-semibold text-[#0F172A]">
                  {isAr ? 'صورة غلاف الكتاب (اختياري)' : 'Cover Image (Optional)'}
                </span>
                <div className="flex items-center gap-3">
                  {coverPreviewUrl && (
                    <div className="w-12 h-16 rounded-lg border border-[#DCE6F2] overflow-hidden shrink-0 bg-[#F8FAFC]">
                      <img src={coverPreviewUrl} alt="Cover preview" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <label className="flex-1 flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#94A3B8] bg-[#F8FAFC] hover:bg-[#F1F5F9] cursor-pointer text-xs text-[#334155] min-h-[44px] min-w-0">
                    <span className="truncate">
                      {coverFile
                        ? coverFile.name
                        : coverPreviewUrl
                        ? isAr
                          ? 'تغيير صورة الغلاف'
                          : 'Replace cover image'
                        : isAr
                        ? 'رفع صورة (PNG / JPG)'
                        : 'Upload PNG / JPG'}
                    </span>
                    <ImageIcon className="w-4 h-4 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        handleCoverPick(e.target.files?.[0] ?? null);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {coverPreviewUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setCoverFile(null);
                        setCoverPreviewUrl(null);
                        setRemoveExistingCover(true);
                      }}
                      aria-label={isAr ? 'إزالة الغلاف' : 'Remove cover'}
                      className="p-2 rounded-xl border border-[#CBD5E1] text-[#475569] hover:text-[#0F172A] min-h-[44px] min-w-[44px] flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* PDF Upload */}
              <div className="md:col-span-6 space-y-1.5">
                <span className="block text-xs font-semibold text-[#0F172A]">
                  {isAr ? 'ملف الكتاب (PDF)' : 'Book File (PDF)'}
                </span>
                <div className="flex items-center gap-2">
                  <label className="flex-1 flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#94A3B8] bg-[#F8FAFC] hover:bg-[#F1F5F9] cursor-pointer text-xs text-[#334155] min-h-[44px] min-w-0">
                    <span className="truncate">
                      {pdfFile
                        ? pdfFile.name
                        : editingBook?.hasFile
                        ? isAr
                          ? 'يوجد ملف PDF محفوظ (اضغط للاستبدال)'
                          : 'PDF attached (click to replace)'
                        : isAr
                        ? 'اختيار ملف PDF (حتى 25MB)'
                        : 'Choose PDF (max 25MB)'}
                    </span>
                    <Upload className="w-4 h-4 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        setPdfFile(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {pdfFile && (
                    <button
                      type="button"
                      onClick={() => setPdfFile(null)}
                      aria-label={isAr ? 'إزالة ملف PDF' : 'Clear PDF'}
                      className="p-2 rounded-xl border border-[#CBD5E1] text-[#475569] hover:text-[#0F172A] min-h-[44px] min-w-[44px] flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Smart Cascading Audience Targeting */}
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] space-y-3.5">
              <div className="text-xs font-bold text-[#0F172A]">
                {isAr ? 'شروط إتاحة الكتاب للطلبة' : 'Student Eligibility & Targeting'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="book-scope-select" className="block text-[11px] font-semibold text-[#475569] mb-1">
                    {isAr ? 'نطاق الإتاحة' : 'Audience Scope'}
                  </label>
                  <select
                    id="book-scope-select"
                    value={scopeType}
                    onChange={(e) => {
                      const next = e.target.value as BookAudienceScope;
                      setScopeType(next);
                      if (next === 'all_students') {
                        setUniversityId('');
                        setCollegeId('');
                        setSelectedProgramIds([]);
                      } else if (next === 'university') {
                        setCollegeId('');
                        setSelectedProgramIds([]);
                      } else if (next === 'college_all_majors') {
                        setSelectedProgramIds([]);
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium min-h-[42px]"
                  >
                    <option value="all_students">{isAr ? 'متاح لجميع الطلاب' : 'Available to all students'}</option>
                    <option value="university">{isAr ? 'متاح لجميع طلاب الجامعة' : 'All students in a university'}</option>
                    <option value="college_all_majors">
                      {isAr ? 'متاح لجميع تخصصات الكلية' : 'All majors inside a college'}
                    </option>
                    <option value="selected_majors">
                      {isAr ? 'تخصص واحد أو عدة تخصصات محددة' : 'One or more specific majors'}
                    </option>
                  </select>
                </div>

                {scopeType !== 'all_students' && (
                  <div>
                    <label htmlFor="book-uni-select" className="block text-[11px] font-semibold text-[#475569] mb-1">
                      {isAr ? 'الجامعة' : 'University'}
                    </label>
                    <select
                      id="book-uni-select"
                      required
                      value={universityId}
                      onChange={(e) => {
                        setUniversityId(e.target.value);
                        setCollegeId('');
                        setSelectedProgramIds([]);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[42px]"
                    >
                      <option value="">{isAr ? 'اختر الجامعة...' : 'Select university...'}</option>
                      {directory.universities.map((u) => (
                        <option key={u.id} value={u.id}>
                          {isAr ? u.name_ar : u.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {(scopeType === 'college_all_majors' || scopeType === 'selected_majors') && (
                  <div>
                    <label htmlFor="book-col-select" className="block text-[11px] font-semibold text-[#475569] mb-1">
                      {isAr ? 'الكلية' : 'College'}
                    </label>
                    <select
                      id="book-col-select"
                      required
                      disabled={!universityId}
                      value={collegeId}
                      onChange={(e) => {
                        setCollegeId(e.target.value);
                        setSelectedProgramIds([]);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[42px] disabled:opacity-50"
                    >
                      <option value="">{isAr ? 'اختر الكلية...' : 'Select college...'}</option>
                      {modalColleges.map((c) => (
                        <option key={c.id} value={c.id}>
                          {isAr ? c.name_ar : c.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {scopeType === 'selected_majors' && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#475569]">
                      {isAr ? 'التخصصات المستهدفة' : 'Target Majors'}
                    </span>
                    {modalPrograms.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedProgramIds(
                            selectedProgramIds.length === modalPrograms.length
                              ? []
                              : modalPrograms.map((p) => p.id)
                          )
                        }
                        className="text-[11px] font-semibold text-[#1D4ED8] hover:underline"
                      >
                        {selectedProgramIds.length === modalPrograms.length
                          ? isAr
                            ? 'إلغاء تحديد الكل'
                            : 'Deselect all'
                          : isAr
                          ? 'تحديد جميع تخصصات الكلية'
                          : 'Select all college majors'}
                      </button>
                    )}
                  </div>
                  {!collegeId ? (
                    <p className="text-xs text-[#475569]">
                      {isAr ? 'اختر الجامعة والكلية أولًا لعرض التخصصات التابعة لها.' : 'Select a university and college first.'}
                    </p>
                  ) : modalPrograms.length === 0 ? (
                    <p className="text-xs text-[#475569]">
                      {isAr ? 'لا توجد تخصصات مسجلة في هذه الكلية.' : 'No programs registered under this college.'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {modalPrograms.map((p) => (
                        <label
                          key={p.id}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-[#DCE6F2] text-xs cursor-pointer hover:border-[#1D4ED8]"
                        >
                          <input
                            type="checkbox"
                            checked={selectedProgramIds.includes(p.id)}
                            onChange={() => toggleProgramId(p.id)}
                            className="w-4 h-4 accent-[#1D4ED8]"
                          />
                          <span className="font-medium text-[#0F172A] truncate">{isAr ? p.name_ar : p.name_en}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="book-level-select" className="block text-[11px] font-semibold text-[#475569] mb-1">
                    {isAr ? 'المستوى الدراسي (اختياري)' : 'Academic Level (Optional)'}
                  </label>
                  <select
                    id="book-level-select"
                    value={academicLevel}
                    onChange={(e) => setAcademicLevel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[42px]"
                  >
                    <option value="">{isAr ? 'جميع المستويات' : 'All Levels'}</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {isAr ? `المستوى ${lvl}` : `Level ${lvl}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="book-sem-select" className="block text-[11px] font-semibold text-[#475569] mb-1">
                    {isAr ? 'الفصل الدراسي (اختياري)' : 'Semester (Optional)'}
                  </label>
                  <select
                    id="book-sem-select"
                    value={semesterNumber}
                    onChange={(e) => setSemesterNumber(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[42px]"
                  >
                    <option value="">{isAr ? 'جميع الفصول' : 'All Semesters'}</option>
                    <option value="1">{isAr ? 'الفصل الأول' : 'Semester 1 (Fall)'}</option>
                    <option value="2">{isAr ? 'الفصل الثاني' : 'Semester 2 (Spring)'}</option>
                    <option value="3">{isAr ? 'الفصل الصيفي' : 'Semester 3 (Summer)'}</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px]"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-60 min-h-[44px]"
              >
                {saving
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : editingBook
                  ? isAr
                    ? 'حفظ التعديلات'
                    : 'Save Changes'
                  : isAr
                  ? 'حفظ وإضافة الكتاب'
                  : 'Save & Add Book'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Book Preview Modal */}
      {previewBook && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-preview-heading"
        >
          <div className="bg-white border border-[#DCE6F2] rounded-2xl max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-3 min-w-0">
                {previewBook.hasCover && (
                  <img
                    src={`/api/admin/books/${previewBook.id}/cover`}
                    alt={isAr ? previewBook.title_ar : previewBook.title_en}
                    loading="lazy"
                    decoding="async"
                    className="w-12 h-16 rounded-lg border border-[#DCE6F2] object-cover shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <h2 id="book-preview-heading" className="text-base font-bold text-[#0F172A]">
                    {isAr ? previewBook.title_ar : previewBook.title_en}
                  </h2>
                  <p className="text-xs text-[#475569] mt-0.5">{formatScopeText(previewBook)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewBook(null)}
                aria-label={isAr ? 'إغلاق المعاينة' : 'Close preview'}
                className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {previewBook.hasFile ? (
              <iframe
                title={isAr ? previewBook.title_ar : previewBook.title_en}
                src={`/api/admin/books/${previewBook.id}/view`}
                className="w-full h-[60vh] rounded-xl border border-[#DCE6F2] bg-[#F8FAFC]"
              />
            ) : (
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] text-sm text-[#152033] whitespace-pre-wrap leading-relaxed flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-[#1E3A5F] shrink-0 mt-1" aria-hidden="true" />
                <span>{previewTextData ?? (isAr ? 'جاري التحميل...' : 'Loading...')}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* In-App Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-delete-heading"
        >
          <div className="bg-white border border-[#DCE6F2] rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 id="book-delete-heading" className="text-base font-bold text-[#0F172A]">
              {isAr ? 'تأكيد حذف الكتاب' : 'Confirm Book Deletion'}
            </h2>
            <p className="text-xs text-[#475569] leading-relaxed">
              {isAr
                ? `هل أنت متأكد من حذف الكتاب «${deleteTarget.title_ar}»؟ سيتم حذف ملفه وصورة غلافه نهائيًا.`
                : `Are you sure you want to delete "${deleteTarget.title_en}"? Its file and cover image will be removed permanently.`}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px]"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className="px-4 py-2.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] disabled:opacity-60 min-h-[44px]"
              >
                {deleting ? (isAr ? 'جاري الحذف...' : 'Deleting...') : isAr ? 'حذف نهائي' : 'Delete Book'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
