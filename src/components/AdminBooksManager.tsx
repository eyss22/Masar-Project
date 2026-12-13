import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BookAudienceScope,
  BookTargetCollege,
  BookTargetProgram,
  LibraryCategory,
  Locale,
} from '../types/masar';
import { apiFetch, ApiError } from '../utils/api';
import { translateEnum, translateError } from '../i18n/translations';
import { EmptyState, SubtleBanner, Surface } from './ui/DesignSystem';
import { MasarCompanion } from './ui/MasarCompanion';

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
  category_id: number | null;
  category_slug?: string | null;
  category_name_ar?: string | null;
  category_name_en?: string | null;
  custom_audience_label?: string | null;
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
  targetCollegeIds: number[];
  targetColleges: BookTargetCollege[];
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
  categories: LibraryCategory[];
  directory: AdminDirectoryContext;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ locale, books, categories, directory, onRefresh, onNotice, onError }) => {
  const isAr = locale === 'ar';

  // Panel toggle: Books vs Independent Categories Manager
  const [showCategoriesPanel, setShowCategoriesPanel] = useState(false);

  // Category CRUD state
  const [newCatNameAr, setNewCatNameAr] = useState('');
  const [newCatNameEn, setNewCatNameEn] = useState('');
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editCatNameAr, setEditCatNameAr] = useState('');
  const [editCatNameEn, setEditCatNameEn] = useState('');
  const [catSaving, setCatSaving] = useState(false);
  const [catDeleteTarget, setCatDeleteTarget] = useState<LibraryCategory | null>(null);

  // Table Filters
  const [searchQ, setSearchQ] = useState('');
  const [filterCatId, setFilterCatId] = useState<string>('');
  const [filterUniId, setFilterUniId] = useState<string>('');
  const [filterColId, setFilterColId] = useState<string>('');
  const [filterProgId, setFilterProgId] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  // Add/Edit Book Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<AdminBookRow | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>('published');

  // Collapsible Access Options («خيارات الوصول») — collapsed by default on new books
  const [accessOpen, setAccessOpen] = useState(false);
  const [scopeType, setScopeType] = useState<BookAudienceScope>('all_students');
  const [universityId, setUniversityId] = useState<string>('');
  const [collegeId, setCollegeId] = useState<string>('');
  const [selectedCollegeIds, setSelectedCollegeIds] = useState<number[]>([]);
  const [selectedProgramIds, setSelectedProgramIds] = useState<number[]>([]);
  const [customAudienceLabel, setCustomAudienceLabel] = useState('');
  const [academicLevel, setAcademicLevel] = useState<string>('');
  const [semesterNumber, setSemesterNumber] = useState<string>('');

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
  const [brokenCovers, setBrokenCovers] = useState<Record<number, boolean>>({});

  const hasAcademicDirectory = directory.universities.length > 0;

  // Filter cascading options (purely optional when directory exists)
  const filterColleges = filterUniId
    ? directory.colleges.filter((c) => c.university_id === Number(filterUniId))
    : directory.colleges;
  const filterPrograms = filterColId
    ? directory.programs.filter((p) => p.college_id === Number(filterColId))
    : filterUniId
    ? directory.programs.filter((p) => filterColleges.some((c) => c.id === p.college_id))
    : directory.programs;

  // Modal optional academic cascading helpers (university filter is optional even for colleges/majors!)
  const modalColleges = universityId
    ? directory.colleges.filter((c) => c.university_id === Number(universityId))
    : directory.colleges;
  const modalPrograms = collegeId
    ? directory.programs.filter((p) => p.college_id === Number(collegeId))
    : universityId
    ? directory.programs.filter((p) => modalColleges.some((c) => c.id === p.college_id))
    : directory.programs;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
        setPreviewBook(null);
        setDeleteTarget(null);
        setCatDeleteTarget(null);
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
    setAuthor('');
    setCategoryId(categories[0] ? String(categories[0].id) : '');
    setDescription('');
    setStatus('published');
    setAccessOpen(false); // Collapsed by default for fast book creation!
    setScopeType('all_students');
    setUniversityId('');
    setCollegeId('');
    setSelectedCollegeIds([]);
    setSelectedProgramIds([]);
    setCustomAudienceLabel('');
    setAcademicLevel('');
    setSemesterNumber('');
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
    setAuthor(book.author ?? '');
    setCategoryId(book.category_id ? String(book.category_id) : '');
    setDescription((isAr ? book.description_ar : book.description_en) || '');
    const normalizedScope: BookAudienceScope =
      book.scope_type === 'college'
        ? 'college_all_majors'
        : ([
            'all_students',
            'university',
            'college_all_majors',
            'selected_colleges',
            'selected_majors',
            'custom_group',
          ].includes(book.scope_type)
            ? (book.scope_type as BookAudienceScope)
            : 'all_students');
    setScopeType(normalizedScope);
    setAccessOpen(
      normalizedScope !== 'all_students' || Boolean(book.academic_level) || Boolean(book.semester_number)
    );
    setUniversityId(book.university_id ? String(book.university_id) : '');
    setCollegeId(book.college_id ? String(book.college_id) : '');
    setSelectedCollegeIds(book.targetCollegeIds ?? []);
    setSelectedProgramIds(book.targetProgramIds ?? []);
    setCustomAudienceLabel(book.custom_audience_label ?? '');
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
    setCoverPreviewUrl(URL.createObjectURL(file));
  };

  const toggleCollegeId = (cid: number) => {
    setSelectedCollegeIds((prev) => (prev.includes(cid) ? prev.filter((id) => id !== cid) : [...prev, cid]));
  };

  const toggleProgramId = (pid: number) => {
    setSelectedProgramIds((prev) => (prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]));
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatNameAr.trim()) return;
    setCatSaving(true);
    try {
      await apiFetch('/api/admin/library-categories', {
        method: 'POST',
        body: {
          nameAr: newCatNameAr.trim(),
          nameEn: newCatNameEn.trim() || newCatNameAr.trim(),
        },
      });
      setNewCatNameAr('');
      setNewCatNameEn('');
      onNotice(isAr ? 'تمت إضافة التصنيف بنجاح.' : 'Category created successfully.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setCatSaving(false);
    }
  };

  const handleSaveEditCategory = async (catId: number) => {
    if (!editCatNameAr.trim()) return;
    setCatSaving(true);
    try {
      await apiFetch(`/api/admin/library-categories/${catId}`, {
        method: 'PUT',
        body: {
          nameAr: editCatNameAr.trim(),
          nameEn: editCatNameEn.trim() || editCatNameAr.trim(),
        },
      });
      setEditingCatId(null);
      onNotice(isAr ? 'تم تحديث اسم التصنيف.' : 'Category updated.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
    } finally {
      setCatSaving(false);
    }
  };

  const handleDeleteCategory = async () => {
    if (!catDeleteTarget) return;
    setCatSaving(true);
    try {
      await apiFetch(`/api/admin/library-categories/${catDeleteTarget.id}`, { method: 'DELETE' });
      onNotice(
        isAr
          ? 'تم حذف التصنيف مع بقاء جميع الكتب والملفات محفوظة.'
          : 'Category deleted while keeping all books intact.'
      );
      setCatDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onError(err instanceof ApiError ? translateError(locale, err.code) : String(err));
      setCatDeleteTarget(null);
    } finally {
      setCatSaving(false);
    }
  };

  const handleSubmitBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!title.trim()) {
      setModalError(isAr ? 'يرجى إدخال اسم الكتاب.' : 'Please enter a book title.');
      return;
    }

    if (scopeType === 'university' && !universityId) {
      setAccessOpen(true);
      setModalError(translateError(locale, 'university_required'));
      return;
    }
    if (scopeType === 'college_all_majors' && !collegeId) {
      setAccessOpen(true);
      setModalError(translateError(locale, 'college_required'));
      return;
    }
    if (scopeType === 'selected_colleges' && selectedCollegeIds.length === 0) {
      setAccessOpen(true);
      setModalError(translateError(locale, 'colleges_required'));
      return;
    }
    if (scopeType === 'selected_majors' && selectedProgramIds.length === 0) {
      setAccessOpen(true);
      setModalError(translateError(locale, 'target_programs_required'));
      return;
    }
    if (scopeType === 'custom_group' && !customAudienceLabel.trim() && !academicLevel && !semesterNumber) {
      setAccessOpen(true);
      setModalError(translateError(locale, 'custom_audience_required'));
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
        author: author.trim(),
        categoryId: categoryId ? Number(categoryId) : null,
        description: description.trim(),
        descriptionAr: description.trim(),
        descriptionEn: description.trim(),
        scopeType,
        universityId:
          scopeType !== 'all_students' && scopeType !== 'custom_group' && universityId
            ? Number(universityId)
            : null,
        collegeId:
          (scopeType === 'college_all_majors' || scopeType === 'selected_majors') && collegeId
            ? Number(collegeId)
            : null,
        collegeIds: scopeType === 'selected_colleges' ? selectedCollegeIds : [],
        programIds: scopeType === 'selected_majors' ? selectedProgramIds : [],
        customAudienceLabel: scopeType === 'custom_group' ? customAudienceLabel.trim() : '',
        academicLevel: academicLevel ? Number(academicLevel) : null,
        semesterNumber: semesterNumber ? Number(semesterNumber) : null,
        status,
        pdfUpload,
        coverUpload,
        removeCover: removeExistingCover,
      };

      if (editingBook) {
        await apiFetch(`/api/admin/books/${editingBook.id}`, { method: 'PUT', body: payload });
        onNotice(isAr ? 'تم تحديث بيانات الكتاب وخيارات الوصول بنجاح.' : 'Book updated successfully.');
      } else {
        await apiFetch('/api/admin/books', { method: 'POST', body: payload });
        onNotice(isAr ? 'تمت إضافة الكتاب إلى المكتبة التعليمية بنجاح.' : 'Book added to the library successfully.');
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
    if (filterCatId && Number(b.category_id) !== Number(filterCatId)) return false;
    if (filterUniId && b.university_id !== Number(filterUniId)) return false;
    if (filterColId) {
      const cid = Number(filterColId);
      if (b.college_id !== cid && !b.targetCollegeIds?.includes(cid)) return false;
    }
    if (filterProgId) {
      const pid = Number(filterProgId);
      const progRow = directory.programs.find((p) => p.id === pid);
      const matchesCollegeScope =
        progRow &&
        (((b.scope_type === 'college_all_majors' || b.scope_type === 'college') &&
          b.college_id === progRow.college_id) ||
          (b.scope_type === 'selected_colleges' && b.targetCollegeIds?.includes(progRow.college_id)));
      if (!b.targetProgramIds?.includes(pid) && !matchesCollegeScope) return false;
    }
    if (searchQ.trim()) {
      const q = searchQ.trim().toLowerCase();
      return (
        b.title_ar.toLowerCase().includes(q) ||
        b.title_en.toLowerCase().includes(q) ||
        (b.author ?? '').toLowerCase().includes(q) ||
        (b.description_ar ?? '').toLowerCase().includes(q) ||
        (b.description_en ?? '').toLowerCase().includes(q) ||
        (b.category_name_ar ?? '').toLowerCase().includes(q) ||
        (b.category_name_en ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const formatScopeText = (b: AdminBookRow): string => {
    const parts: string[] = [];
    if (b.scope_type === 'all_students') {
      parts.push(isAr ? 'متاح لجميع الطلاب' : 'All students');
    } else if (b.scope_type === 'university') {
      parts.push(
        (isAr ? b.university_name_ar : b.university_name_en) ||
          (isAr ? 'جامعة محددة' : 'Specific university')
      );
    } else if (b.scope_type === 'college_all_majors' || b.scope_type === 'college') {
      parts.push(
        (isAr ? b.college_name_ar : b.college_name_en) || (isAr ? 'كلية محددة' : 'Specific college')
      );
    } else if (b.scope_type === 'selected_colleges') {
      if (b.targetColleges && b.targetColleges.length > 0) {
        parts.push(b.targetColleges.map((c) => (isAr ? c.name_ar : c.name_en)).join('، '));
      } else {
        parts.push(isAr ? 'عدة كليات' : 'Selected colleges');
      }
    } else if (b.scope_type === 'custom_group') {
      parts.push(
        b.custom_audience_label?.trim()
          ? isAr
            ? `فئة مخصصة: ${b.custom_audience_label}`
            : `Custom: ${b.custom_audience_label}`
          : isAr
          ? 'فئة مخصصة من الطلاب'
          : 'Custom student segment'
      );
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

  const getAccessSummaryLabel = () => {
    if (scopeType === 'all_students') {
      return isAr ? 'الافتراضي: متاح لجميع الطلاب' : 'Default: Available to all students';
    }
    if (scopeType === 'university') return isAr ? 'طلاب جامعة محددة' : 'Specific university';
    if (scopeType === 'college_all_majors') return isAr ? 'كلية محددة' : 'Specific college';
    if (scopeType === 'selected_colleges') {
      return isAr
        ? `عدة كليات (${selectedCollegeIds.length})`
        : `Multiple colleges (${selectedCollegeIds.length})`;
    }
    if (scopeType === 'selected_majors') {
      return isAr
        ? `تخصصات محددة (${selectedProgramIds.length})`
        : `Selected majors (${selectedProgramIds.length})`;
    }
    return isAr ? 'فئة مخصصة من الطلاب' : 'Custom student segment';
  };

  return (
    <div className="space-y-5">
      {/* Top Action & Filters Bar */}
      <Surface className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              {isAr ? 'إدارة المكتبة التعليمية والكتب' : 'Flexible Learning Library & Books'}
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              {isAr
                ? 'أضف الكتب والمراجع مباشرة في تصنيفات مستقلة دون اشتراط جامعات، مع خيارات وصول اختيارية للجمهور.'
                : 'Publish books directly under independent library categories without mandatory university hierarchies.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCategoriesPanel((v) => !v)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold min-h-[44px] ${
                showCategoriesPanel
                  ? 'bg-[#F0FDFA] text-[#0F766E] border-[#0F766E]'
                  : 'bg-white text-[#0F172A] border-[#CBD5E1] hover:bg-[#F8FAFC]'
              }`}
            >
              <FolderKanban className="w-4 h-4" aria-hidden="true" />
              <span>{isAr ? 'تصنيفات المكتبة' : 'Categories'}</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] min-h-[44px]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{isAr ? 'إضافة كتاب' : 'Add Book'}</span>
            </button>
          </div>
        </div>

        {/* Independent Categories Management Panel */}
        {showCategoriesPanel && (
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE6F2] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  {isAr ? 'إدارة تصنيفات المكتبة المستقلة' : 'Independent Library Categories'}
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  {isAr
                    ? 'تصنيفات مستقلة عن الهيكل الجامعي. حذف التصنيف يُبقي الكتب والملفات محفوظة.'
                    : 'Categories are decoupled from universities. Deleting a category preserves all existing books.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-5">
                <label htmlFor="cat-add-ar" className="block text-xs font-semibold text-[#475569] mb-1">
                  {isAr ? 'اسم التصنيف (عربي)' : 'Category Name (AR)'}
                </label>
                <input
                  id="cat-add-ar"
                  type="text"
                  required
                  value={newCatNameAr}
                  onChange={(e) => setNewCatNameAr(e.target.value)}
                  placeholder={isAr ? 'مثال: أدلة المشاريع الجامعية' : 'e.g. Graduation Project Guides'}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[44px]"
                />
              </div>
              <div className="sm:col-span-5">
                <label htmlFor="cat-add-en" className="block text-xs font-semibold text-[#475569] mb-1">
                  {isAr ? 'الاسم بالإنجليزية (اختياري)' : 'English Name (Optional)'}
                </label>
                <input
                  id="cat-add-en"
                  type="text"
                  value={newCatNameEn}
                  onChange={(e) => setNewCatNameEn(e.target.value)}
                  placeholder="Optional English label"
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[44px]"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={catSaving}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed min-h-[44px]"
                >
                  {catSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                  <span>{isAr ? 'إضافة' : 'Add'}</span>
                </button>
              </div>
            </form>

            <div className="divide-y divide-[#E2E8F0] bg-white border border-[#DCE6F2] rounded-xl">
              {categories.length === 0 ? (
                <div className="p-4 text-xs text-[#475569]">
                  {isAr ? 'لا توجد تصنيفات مضافة بعد.' : 'No categories added yet.'}
                </div>
              ) : (
                categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    {editingCatId === cat.id ? (
                      <div className="flex-1 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={editCatNameAr}
                          onChange={(e) => setEditCatNameAr(e.target.value)}
                          aria-label={isAr ? 'اسم التصنيف بالعربية' : 'Arabic name'}
                          className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs min-h-[40px]"
                        />
                        <input
                          type="text"
                          value={editCatNameEn}
                          onChange={(e) => setEditCatNameEn(e.target.value)}
                          aria-label={isAr ? 'اسم التصنيف بالإنجليزية' : 'English name'}
                          className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs min-h-[40px]"
                        />
                        <button
                          type="button"
                          disabled={catSaving}
                          onClick={() => void handleSaveEditCategory(cat.id)}
                          aria-label={isAr ? 'حفظ التصنيف' : 'Save category'}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold min-h-[40px]"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isAr ? 'حفظ' : 'Save'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          className="px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs font-semibold min-h-[40px]"
                        >
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#0F172A]">
                            {isAr ? cat.name_ar : cat.name_en}
                          </div>
                          <div className="text-xs text-[#475569] mt-0.5">
                            {(isAr ? cat.name_en : cat.name_ar) !== (isAr ? cat.name_ar : cat.name_en)
                              ? `${isAr ? cat.name_en : cat.name_ar} · `
                              : ''}
                            {isAr ? `${cat.book_count ?? 0} كتاب` : `${cat.book_count ?? 0} books`}
                          </div>
                        </div>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatId(cat.id);
                              setEditCatNameAr(cat.name_ar);
                              setEditCatNameEn(cat.name_en);
                            }}
                            aria-label={isAr ? `تعديل تصنيف ${cat.name_ar}` : `Edit ${cat.name_en}`}
                            className="p-2 rounded-lg border border-[#E2E8F0] text-[#334155] hover:border-[#0F766E] hover:text-[#0F766E] min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCatDeleteTarget(cat)}
                            aria-label={isAr ? `حذف تصنيف ${cat.name_ar}` : `Delete ${cat.name_en}`}
                            className="p-2 rounded-lg border border-[#E2E8F0] text-[#B91C1C] hover:bg-red-50 hover:border-red-300 min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-2 border-t border-[#F1F5F9]">
          <div className={hasAcademicDirectory ? 'lg:col-span-3 relative' : 'lg:col-span-6 relative'}>
            <label htmlFor="books-search" className="sr-only">
              {isAr ? 'ابحث باسم الكتاب' : 'Search books'}
            </label>
            <Search className="w-4 h-4 text-[#475569] absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
            <input
              id="books-search"
              type="search"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder={isAr ? 'ابحث باسم الكتاب أو المؤلف أو التصنيف...' : 'Search by title, author, category...'}
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[44px] sm:min-h-[42px]"
            />
          </div>

          <div className={hasAcademicDirectory ? 'lg:col-span-3' : 'lg:col-span-3'}>
            <label htmlFor="books-filter-cat" className="sr-only">
              {isAr ? 'تصفية حسب التصنيف' : 'Filter by category'}
            </label>
            <select
              id="books-filter-cat"
              value={filterCatId}
              onChange={(e) => setFilterCatId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[44px] sm:min-h-[42px]"
            >
              <option value="">{isAr ? 'كل التصنيفات' : 'All Categories'}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {isAr ? c.name_ar : c.name_en}
                </option>
              ))}
            </select>
          </div>

          {hasAcademicDirectory && (
            <>
              <div className="lg:col-span-2">
                <label htmlFor="books-filter-uni" className="sr-only">
                  {isAr ? 'تصفية حسب الجامعة' : 'Filter by university'}
                </label>
                <select
                  id="books-filter-uni"
                  value={filterUniId}
                  onChange={(e) => {
                    setFilterUniId(e.target.value);
                    setFilterColId('');
                    setFilterProgId('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[44px] sm:min-h-[42px]"
                >
                  <option value="">{isAr ? 'كل الجامعات (اختياري)' : 'All Universities'}</option>
                  {directory.universities.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isAr ? u.name_ar : u.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label htmlFor="books-filter-col" className="sr-only">
                  {isAr ? 'تصفية حسب الكلية' : 'Filter by college'}
                </label>
                <select
                  id="books-filter-col"
                  value={filterColId}
                  onChange={(e) => {
                    setFilterColId(e.target.value);
                    setFilterProgId('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[44px] sm:min-h-[42px]"
                >
                  <option value="">{isAr ? 'كل الكليات' : 'All Colleges'}</option>
                  {filterColleges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isAr ? c.name_ar : c.name_en}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className={hasAcademicDirectory ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <label htmlFor="books-filter-status" className="sr-only">
              {isAr ? 'تصفية حسب حالة النشر' : 'Filter by status'}
            </label>
            <select
              id="books-filter-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[44px] sm:min-h-[42px]"
            >
              <option value="">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
              <option value="published">{isAr ? 'منشور' : 'Published'}</option>
              <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
              <option value="archived">{isAr ? 'مؤرشف' : 'Archived'}</option>
            </select>
          </div>

          {hasAcademicDirectory && filterColId && filterPrograms.length > 0 && (
            <div className="lg:col-span-4">
              <label htmlFor="books-filter-prog" className="sr-only">
                {isAr ? 'تصفية حسب التخصص' : 'Filter by major'}
              </label>
              <select
                id="books-filter-prog"
                value={filterProgId}
                onChange={(e) => setFilterProgId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs bg-white min-h-[44px] sm:min-h-[42px]"
              >
                <option value="">{isAr ? 'كل التخصصات' : 'All Majors'}</option>
                {filterPrograms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isAr ? p.name_ar : p.name_en}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </Surface>

      {/* Books Management Table */}
      <Surface className="overflow-x-auto" padding="md">
        <div className="flex items-center justify-between mb-3 text-xs text-[#475569]">
          <span className="font-semibold text-[#0F172A]">
            {isAr ? `الكتب المتاحة (${filteredBooks.length})` : `Books (${filteredBooks.length})`}
          </span>
        </div>

        {filteredBooks.length === 0 ? (
          <EmptyState
            companionMood="studying"
            title={
              books.length === 0
                ? isAr
                  ? 'المكتبة جاهزة لإضافة أول كتاب — لا يلزم وجود جامعات أو كليات مسبقًا.'
                  : 'Your library is ready — add books directly without needing universities first.'
                : isAr
                ? 'لا توجد كتب مطابقة للتصفية الحالية'
                : 'No books match the current filters'
            }
          />
        ) : (
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#475569]">
                <th className="py-3 pe-3 text-start font-semibold">{isAr ? 'الكتاب والغلاف' : 'Book & Cover'}</th>
                <th className="py-3 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'التصنيف' : 'Category'}</th>
                <th className="py-3 pe-3 text-start font-semibold">{isAr ? 'الجمهور المستهدف' : 'Audience Access'}</th>
                <th className="py-3 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'تاريخ الإضافة' : 'Added'}</th>
                <th className="py-3 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-3 pe-3 text-start font-semibold whitespace-nowrap">{isAr ? 'مشاهدة / تحميل' : 'Views / DL'}</th>
                <th className="py-3 text-start font-semibold whitespace-nowrap">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredBooks.map((b) => (
                <tr key={b.id} className="hover:bg-[#F8FAFC]/70">
                  <td className="py-3 pe-3 min-w-[230px]">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-13 rounded-lg border border-[#DCE6F2] bg-[#F1F5F9] overflow-hidden shrink-0 flex items-center justify-center">
                        {b.hasCover && !brokenCovers[b.id] ? (
                          <img
                            src={`/api/admin/books/${b.id}/cover`}
                            alt={isAr ? b.title_ar : b.title_en}
                            loading="lazy"
                            decoding="async"
                            onError={() => setBrokenCovers((prev) => ({ ...prev, [b.id]: true }))}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <BookOpen className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F172A] truncate max-w-[260px]">
                          {isAr ? b.title_ar : b.title_en}
                        </div>
                        <div className="text-xs text-[#475569] mt-0.5 truncate max-w-[260px]">
                          {[
                            b.author || null,
                            (isAr ? b.description_ar : b.description_en) ||
                              (b.hasFile ? 'PDF' : isAr ? 'مرجع نصي' : 'Text reference'),
                            b.hasFile && (b.description_ar || b.description_en) ? 'PDF' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pe-3 text-[#334155] whitespace-nowrap font-medium">
                    {(isAr ? b.category_name_ar : b.category_name_en) || (isAr ? 'بدون تصنيف' : 'Uncategorized')}
                  </td>
                  <td className="py-3 pe-3 text-[#334155] max-w-[250px]">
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
                        className="p-2 rounded-lg border border-[#E2E8F0] text-[#334155] hover:bg-white hover:border-[#1D4ED8] hover:text-[#1D4ED8] min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(b)}
                        aria-label={isAr ? `تعديل ${b.title_ar}` : `Edit ${b.title_en}`}
                        title={isAr ? 'تعديل' : 'Edit'}
                        className="p-2 rounded-lg border border-[#E2E8F0] text-[#334155] hover:bg-white hover:border-[#0F766E] hover:text-[#0F766E] min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(b)}
                        aria-label={isAr ? `حذف ${b.title_ar}` : `Delete ${b.title_en}`}
                        title={isAr ? 'حذف' : 'Delete'}
                        className="p-2 rounded-lg border border-[#E2E8F0] text-[#B91C1C] hover:bg-red-50 hover:border-red-300 min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center"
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

      {/* Simplified Add / Edit Book Modal */}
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
                    ? 'تعديل بيانات الكتاب'
                    : 'Edit Book'
                  : isAr
                  ? 'إضافة كتاب للمكتبة التعليمية'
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
              {/* Book Name */}
              <div className="md:col-span-7">
                <label htmlFor="book-modal-title" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'اسم الكتاب' : 'Book Title'}
                </label>
                <input
                  id="book-modal-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={isAr ? 'مثال: دليل مهارات التفكير والتحليل' : 'e.g. Analytical Thinking Handbook'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm min-h-[44px]"
                />
              </div>

              {/* Independent Book Category */}
              <div className="md:col-span-5">
                <label htmlFor="book-modal-category" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'تصنيف الكتاب' : 'Book Category'}
                </label>
                <select
                  id="book-modal-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white min-h-[44px]"
                >
                  <option value="">{isAr ? 'بدون تصنيف محدد' : 'Uncategorized'}</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {isAr ? cat.name_ar : cat.name_en}
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional Author */}
              <div className="md:col-span-7">
                <label htmlFor="book-modal-author" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'المؤلف (اختياري)' : 'Author (Optional)'}
                </label>
                <input
                  id="book-modal-author"
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder={isAr ? 'اسم المؤلف أو الجهة الناشرة...' : 'Author or publisher name...'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm min-h-[44px]"
                />
              </div>

              {/* Publish Status */}
              <div className="md:col-span-5">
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

              {/* Description */}
              <div className="md:col-span-12">
                <label htmlFor="book-modal-desc" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAr ? 'وصف الكتاب' : 'Book Description'}
                </label>
                <textarea
                  id="book-modal-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={isAr ? 'نبذة مختصرة عن محتوى الكتاب وفائدته للطالب...' : 'Brief overview for students...'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>

              {/* Cover Image */}
              <div className="md:col-span-6 space-y-1.5">
                <span className="block text-xs font-semibold text-[#0F172A]">
                  {isAr ? 'غلاف الكتاب (اختياري)' : 'Book Cover (Optional)'}
                </span>
                <div className="flex items-center gap-3">
                  {coverPreviewUrl && (
                    <div className="w-12 h-16 rounded-lg border border-[#DCE6F2] overflow-hidden shrink-0 bg-[#F8FAFC]">
                      <img src={coverPreviewUrl} alt="Cover preview" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <label htmlFor="book-cover-input" className="flex-1 flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#94A3B8] bg-[#F8FAFC] hover:bg-[#F1F5F9] cursor-pointer text-xs text-[#334155] min-h-[44px] min-w-0">
                    <span className="truncate">
                      {coverFile
                        ? coverFile.name
                        : coverPreviewUrl
                        ? isAr
                          ? 'تغيير صورة الغلاف'
                          : 'Replace cover'
                        : isAr
                        ? 'رفع صورة الغلاف (PNG / JPG)'
                        : 'Upload PNG / JPG'}
                    </span>
                    <ImageIcon className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <input
                      id="book-cover-input"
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
                  {isAr ? 'رفع ملف PDF' : 'Upload PDF File'}
                </span>
                <div className="flex items-center gap-2">
                  <label htmlFor="book-pdf-input" className="flex-1 flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#94A3B8] bg-[#F8FAFC] hover:bg-[#F1F5F9] cursor-pointer text-xs text-[#334155] min-h-[44px] min-w-0">
                    <span className="truncate">
                      {pdfFile
                        ? pdfFile.name
                        : editingBook?.hasFile
                        ? isAr
                          ? 'ملف PDF مرفق (اضغط للاستبدال)'
                          : 'PDF attached (click to replace)'
                        : isAr
                        ? 'اختيار ملف PDF (حتى 25MB)'
                        : 'Choose PDF (max 25MB)'}
                    </span>
                    <Upload className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <input
                      id="book-pdf-input"
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        setPdfFile(e.target.files?.[0] ?? null);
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

            {/* Collapsible Access Options («خيارات الوصول») */}
            <div className="rounded-xl border border-[#DCE6F2] bg-[#F8FAFC] overflow-hidden">
              <button
                type="button"
                aria-expanded={accessOpen}
                onClick={() => setAccessOpen((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-[#F1F5F9]/70 min-h-[48px]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0F172A]">
                    {isAr ? 'خيارات الوصول (اختياري)' : 'Access Options (Optional)'}
                  </div>
                  <div className="text-xs text-[#475569] mt-0.5 truncate">{getAccessSummaryLabel()}</div>
                </div>
                {accessOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
                )}
              </button>

              {accessOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-[#E2E8F0] space-y-3.5">
                  <div>
                    <label htmlFor="book-scope-select" className="block text-xs font-semibold text-[#475569] mb-1">
                      {isAr ? 'تحديد الجمهور المستهدف' : 'Target Audience'}
                    </label>
                    <select
                      id="book-scope-select"
                      value={scopeType}
                      onChange={(e) => {
                        const next = e.target.value as BookAudienceScope;
                        setScopeType(next);
                        if (next === 'all_students' || next === 'custom_group') {
                          setUniversityId('');
                          setCollegeId('');
                          setSelectedCollegeIds([]);
                          setSelectedProgramIds([]);
                        } else if (next === 'university') {
                          setCollegeId('');
                          setSelectedCollegeIds([]);
                          setSelectedProgramIds([]);
                        } else if (next === 'college_all_majors') {
                          setSelectedCollegeIds([]);
                          setSelectedProgramIds([]);
                        } else if (next === 'selected_colleges') {
                          setCollegeId('');
                          setSelectedProgramIds([]);
                        } else if (next === 'selected_majors') {
                          setSelectedCollegeIds([]);
                        }
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium min-h-[42px]"
                    >
                      <option value="all_students">
                        {isAr ? '1. متاح لجميع الطلاب (الافتراضي)' : '1. Available to all students (Default)'}
                      </option>
                      <option value="university">
                        {isAr ? '2. متاح لطلاب جامعة محددة (اختياري)' : '2. Specific university (Optional)'}
                      </option>
                      <option value="college_all_majors">
                        {isAr ? '3. متاح لكلية محددة (اختياري)' : '3. Specific college (Optional)'}
                      </option>
                      <option value="selected_majors">
                        {isAr ? '4. متاح لتخصص محدد أو عدة تخصصات' : '4. One or multiple specific majors'}
                      </option>
                      <option value="selected_colleges">
                        {isAr ? '5. متاح لعدة كليات' : '5. Multiple colleges'}
                      </option>
                      <option value="custom_group">
                        {isAr ? '6. متاح لفئة مخصصة من الطلاب' : '6. Custom student group'}
                      </option>
                    </select>
                  </div>

                  {!hasAcademicDirectory &&
                    ['university', 'college_all_majors', 'selected_colleges', 'selected_majors'].includes(scopeType) && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-[#DCE6F2]">
                        <MasarCompanion mood="studying" size={44} />
                        <p className="text-xs text-[#334155] leading-relaxed">
                          {isAr
                            ? 'لا توجد جامعات أو كليات مسجلة بعد. يمكنك إتاحة الكتاب لجميع الطلاب أو استخدام خيار «فئة مخصصة من الطلاب» مباشرة.'
                            : 'No universities or colleges are registered yet. Publish for all students or target a custom group instead.'}
                        </p>
                      </div>
                    )}

                  {scopeType === 'university' && hasAcademicDirectory && (
                    <div>
                      <label htmlFor="book-uni-select" className="block text-xs font-semibold text-[#475569] mb-1">
                        {isAr ? 'اختر الجامعة' : 'Select University'}
                      </label>
                      <select
                        id="book-uni-select"
                        value={universityId}
                        onChange={(e) => setUniversityId(e.target.value)}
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

                  {scopeType === 'college_all_majors' && hasAcademicDirectory && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="book-uni-filter-opt" className="block text-xs font-semibold text-[#475569] mb-1">
                          {isAr ? 'تصفية بالجامعة (اختياري)' : 'Filter by University (Optional)'}
                        </label>
                        <select
                          id="book-uni-filter-opt"
                          value={universityId}
                          onChange={(e) => {
                            setUniversityId(e.target.value);
                            setCollegeId('');
                          }}
                          className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[42px]"
                        >
                          <option value="">{isAr ? 'كل الجامعات' : 'All universities'}</option>
                          {directory.universities.map((u) => (
                            <option key={u.id} value={u.id}>
                              {isAr ? u.name_ar : u.name_en}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="book-col-select" className="block text-xs font-semibold text-[#475569] mb-1">
                          {isAr ? 'الكلية المستهدفة' : 'Target College'}
                        </label>
                        <select
                          id="book-col-select"
                          value={collegeId}
                          onChange={(e) => setCollegeId(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[42px]"
                        >
                          <option value="">{isAr ? 'اختر الكلية...' : 'Select college...'}</option>
                          {modalColleges.map((c) => (
                            <option key={c.id} value={c.id}>
                              {isAr ? c.name_ar : c.name_en}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {scopeType === 'selected_colleges' && hasAcademicDirectory && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#475569]">
                          {isAr ? 'اختر كلية واحدة أو أكثر' : 'Select one or more colleges'}
                        </span>
                        <select
                          value={universityId}
                          onChange={(e) => setUniversityId(e.target.value)}
                          aria-label={isAr ? 'تصفية الكليات بالجامعة (اختياري)' : 'Optional university filter'}
                          className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                        >
                          <option value="">{isAr ? 'كل الجامعات (اختياري)' : 'All universities (optional)'}</option>
                          {directory.universities.map((u) => (
                            <option key={u.id} value={u.id}>
                              {isAr ? u.name_ar : u.name_en}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto p-0.5">
                        {modalColleges.map((c) => (
                          <label
                            key={c.id}
                            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-[#DCE6F2] text-xs cursor-pointer hover:border-[#1D4ED8]"
                          >
                            <input
                              type="checkbox"
                              checked={selectedCollegeIds.includes(c.id)}
                              onChange={() => toggleCollegeId(c.id)}
                              className="w-4 h-4 accent-[#1D4ED8]"
                            />
                            <span className="font-medium text-[#0F172A] truncate">{isAr ? c.name_ar : c.name_en}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {scopeType === 'selected_majors' && hasAcademicDirectory && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <select
                          value={universityId}
                          onChange={(e) => {
                            setUniversityId(e.target.value);
                            setCollegeId('');
                          }}
                          aria-label={isAr ? 'تصفية بالجامعة (اختياري)' : 'Filter by university'}
                          className="px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[40px]"
                        >
                          <option value="">{isAr ? 'كل الجامعات (اختياري)' : 'All universities (optional)'}</option>
                          {directory.universities.map((u) => (
                            <option key={u.id} value={u.id}>
                              {isAr ? u.name_ar : u.name_en}
                            </option>
                          ))}
                        </select>
                        <select
                          value={collegeId}
                          onChange={(e) => setCollegeId(e.target.value)}
                          aria-label={isAr ? 'تصفية بالكلية (اختياري)' : 'Filter by college'}
                          className="px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[40px]"
                        >
                          <option value="">{isAr ? 'كل الكليات (اختياري)' : 'All colleges (optional)'}</option>
                          {modalColleges.map((c) => (
                            <option key={c.id} value={c.id}>
                              {isAr ? c.name_ar : c.name_en}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#475569]">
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
                            className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                          >
                            {selectedProgramIds.length === modalPrograms.length
                              ? isAr
                                ? 'إلغاء التحديد'
                                : 'Clear all'
                              : isAr
                              ? 'تحديد المعروض'
                              : 'Select visible'}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto p-0.5">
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
                    </div>
                  )}

                  {scopeType === 'custom_group' && (
                    <div>
                      <label htmlFor="book-custom-group" className="block text-xs font-semibold text-[#475569] mb-1">
                        {isAr
                          ? 'وصف الفئة المستهدفة أو الكلمات المفتاحية (مثل: التمريض، هندسة، الذكاء الاصطناعي)'
                          : 'Custom Group Keywords (comma-separated, e.g. Nursing, AI)'}
                      </label>
                      <input
                        id="book-custom-group"
                        type="text"
                        value={customAudienceLabel}
                        onChange={(e) => setCustomAudienceLabel(e.target.value)}
                        placeholder={isAr ? 'مثال: التمريض، طلبة الماجستير، برمجة' : 'e.g. Nursing, AI, MBA'}
                        className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs min-h-[42px]"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label htmlFor="book-level-select" className="block text-xs font-semibold text-[#475569] mb-1">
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
                      <label htmlFor="book-sem-select" className="block text-xs font-semibold text-[#475569] mb-1">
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
              )}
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
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed min-h-[44px]"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>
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
                </span>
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
                {previewBook.hasCover && !brokenCovers[previewBook.id] ? (
                  <img
                    src={`/api/admin/books/${previewBook.id}/cover`}
                    alt={isAr ? previewBook.title_ar : previewBook.title_en}
                    loading="lazy"
                    decoding="async"
                    onError={() => setBrokenCovers((prev) => ({ ...prev, [previewBook.id]: true }))}
                    className="w-12 h-16 rounded-lg border border-[#DCE6F2] object-cover shrink-0"
                  />
                ) : (
                  <div className="w-12 h-16 rounded-lg border border-[#DCE6F2] bg-[#F1F5F9] flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5 text-[#1D4ED8]" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 id="book-preview-heading" className="text-base font-bold text-[#0F172A]">
                    {isAr ? previewBook.title_ar : previewBook.title_en}
                  </h2>
                  <p className="text-xs text-[#475569] mt-0.5">
                    {[
                      (isAr ? previewBook.category_name_ar : previewBook.category_name_en) || null,
                      formatScopeText(previewBook),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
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
                <FileText className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-1" aria-hidden="true" />
                <span>{previewTextData ?? (isAr ? 'جاري التحميل...' : 'Loading...')}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Book Confirmation Modal */}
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
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed min-h-[44px]"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{deleting ? (isAr ? 'جاري الحذف...' : 'Deleting...') : isAr ? 'حذف نهائي' : 'Delete Book'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Category Confirmation Modal */}
      {catDeleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cat-delete-heading"
        >
          <div className="bg-white border border-[#DCE6F2] rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 id="cat-delete-heading" className="text-base font-bold text-[#0F172A]">
              {isAr ? 'حذف التصنيف' : 'Delete Category'}
            </h2>
            <p className="text-xs text-[#475569] leading-relaxed">
              {isAr
                ? `سيتم حذف التصنيف «${catDeleteTarget.name_ar}» فقط، وستبقى جميع الكتب والملفات المرتبطة به متاحة داخل المكتبة بدون حذف.`
                : `Only the category "${catDeleteTarget.name_en}" will be removed. All books and PDF files remain safely in the library.`}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCatDeleteTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] min-h-[44px]"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={catSaving}
                onClick={() => void handleDeleteCategory()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed min-h-[44px]"
              >
                {catSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{catSaving ? (isAr ? 'جاري الحذف...' : 'Deleting...') : isAr ? 'تأكيد الحذف' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
