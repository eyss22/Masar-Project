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

  const [showCategoriesPanel, setShowCategoriesPanel] = useState(false);

  const [newCatNameAr, setNewCatNameAr] = useState('');
  const [newCatNameEn, setNewCatNameEn] = useState('');
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editCatNameAr, setEditCatNameAr] = useState('');
  const [editCatNameEn, setEditCatNameEn] = useState('');
  const [catSaving, setCatSaving] = useState(false);
  const [catDeleteTarget, setCatDeleteTarget] = useState<LibraryCategory | null>(null);

  const [searchQ, setSearchQ] = useState('');
  const [filterCatId, setFilterCatId] = useState<string>('');
  const [filterUniId, setFilterUniId] = useState<string>('');
  const [filterColId, setFilterColId] = useState<string>('');
  const [filterProgId, setFilterProgId] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<AdminBookRow | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>('published');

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

  const [previewBook, setPreviewBook] = useState<AdminBookRow | null>(null);
  const [previewTextData, setPreviewTextData] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminBookRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [brokenCovers, setBrokenCovers] = useState<Record<number, boolean>>({});

  const hasAcademicDirectory = directory.universities.length > 0;

  const filterColleges = filterUniId
    ? directory.colleges.filter((c) => c.university_id === Number(filterUniId))
    : directory.colleges;
  const filterPrograms = filterColId
    ? directory.programs.filter((p) => p.college_id === Number(filterColId))
    : filterUniId
    ? directory.programs.filter((p) => filterColleges.some((c) => c.id === p.college_id))
    : directory.programs;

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
    setAccessOpen(false);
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
        : [
            'all_students',
            'university',
            'college_all_majors',
            'selected_colleges',
            'selected_majors',
            'custom_group',
          ].includes(book.scope_type)
        ? (book.scope_type as BookAudienceScope)
        : 'all_students';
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
    <div className="d-flex flex-column gap-4">
      <Surface className="d-flex flex-column gap-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h2 className="fs-6 fw-bold mb-1" style={{ color: '#0F172A' }}>
              {isAr ? 'إدارة المكتبة التعليمية والكتب' : 'Flexible Learning Library & Books'}
            </h2>
            <p className="small text-secondary mb-0">
              {isAr
                ? 'أضف الكتب والمراجع مباشرة في تصنيفات مستقلة دون اشتراط جامعات، مع خيارات وصول اختيارية للجمهور.'
                : 'Publish books directly under independent library categories without mandatory university hierarchies.'}
            </p>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCategoriesPanel((v) => !v)}
              className="btn-masar-outline masar-touch-btn"
              style={
                showCategoriesPanel
                  ? { backgroundColor: '#F0FDFA', color: '#0F766E', borderColor: '#0F766E' }
                  : undefined
              }
            >
              <FolderKanban size={16} aria-hidden="true" />
              <span>{isAr ? 'تصنيفات المكتبة' : 'Categories'}</span>
            </button>
            <button type="button" onClick={openAddModal} className="btn-masar-primary masar-touch-btn">
              <Plus size={16} aria-hidden="true" />
              <span>{isAr ? 'إضافة كتاب' : 'Add Book'}</span>
            </button>
          </div>
        </div>

        {showCategoriesPanel && (
          <div className="masar-surface-subtle p-3 p-lg-4 d-flex flex-column gap-3">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <h3 className="small fw-bold mb-1" style={{ color: '#0F172A' }}>
                  {isAr ? 'إدارة تصنيفات المكتبة المستقلة' : 'Independent Library Categories'}
                </h3>
                <p className="small text-secondary mb-0" style={{ fontSize: '0.75rem' }}>
                  {isAr
                    ? 'تصنيفات مستقلة عن الهيكل الجامعي. حذف التصنيف يُبقي الكتب والملفات محفوظة.'
                    : 'Categories are decoupled from universities. Deleting a category preserves all existing books.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateCategory} className="row g-2 align-items-end">
              <div className="col-12 col-sm-5">
                <label htmlFor="cat-add-ar" className="form-label small fw-semibold text-secondary mb-1">
                  {isAr ? 'اسم التصنيف (عربي)' : 'Category Name (AR)'}
                </label>
                <input
                  id="cat-add-ar"
                  type="text"
                  required
                  value={newCatNameAr}
                  onChange={(e) => setNewCatNameAr(e.target.value)}
                  placeholder={isAr ? 'مثال: أدلة المشاريع الجامعية' : 'e.g. Graduation Project Guides'}
                  className="masar-input"
                  style={{ fontSize: '0.8125rem' }}
                />
              </div>
              <div className="col-12 col-sm-5">
                <label htmlFor="cat-add-en" className="form-label small fw-semibold text-secondary mb-1">
                  {isAr ? 'الاسم بالإنجليزية (اختياري)' : 'English Name (Optional)'}
                </label>
                <input
                  id="cat-add-en"
                  type="text"
                  value={newCatNameEn}
                  onChange={(e) => setNewCatNameEn(e.target.value)}
                  placeholder="Optional English label"
                  className="masar-input"
                  style={{ fontSize: '0.8125rem' }}
                />
              </div>
              <div className="col-12 col-sm-2">
                <button
                  type="submit"
                  disabled={catSaving}
                  className="btn-masar-teal masar-touch-btn w-100"
                >
                  {catSaving && <span className="spinner-border spinner-border-sm" aria-hidden="true" />}
                  <span>{isAr ? 'إضافة' : 'Add'}</span>
                </button>
              </div>
            </form>

            <div className="list-group">
              {categories.length === 0 ? (
                <div className="list-group-item small text-secondary py-3">
                  {isAr ? 'لا توجد تصنيفات مضافة بعد.' : 'No categories added yet.'}
                </div>
              ) : (
                categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="list-group-item py-3 d-flex flex-wrap align-items-center justify-content-between gap-3"
                  >
                    {editingCatId === cat.id ? (
                      <div className="d-flex flex-wrap align-items-center gap-2 flex-grow-1">
                        <input
                          type="text"
                          value={editCatNameAr}
                          onChange={(e) => setEditCatNameAr(e.target.value)}
                          aria-label={isAr ? 'اسم التصنيف بالعربية' : 'Arabic name'}
                          className="masar-input flex-grow-1"
                          style={{ minWidth: '160px', width: 'auto', minHeight: '40px', fontSize: '0.8125rem' }}
                        />
                        <input
                          type="text"
                          value={editCatNameEn}
                          onChange={(e) => setEditCatNameEn(e.target.value)}
                          aria-label={isAr ? 'اسم التصنيف بالإنجليزية' : 'English name'}
                          className="masar-input flex-grow-1"
                          style={{ minWidth: '160px', width: 'auto', minHeight: '40px', fontSize: '0.8125rem' }}
                        />
                        <button
                          type="button"
                          disabled={catSaving}
                          onClick={() => void handleSaveEditCategory(cat.id)}
                          aria-label={isAr ? 'حفظ التصنيف' : 'Save category'}
                          className="btn-masar-teal"
                          style={{ minHeight: '40px' }}
                        >
                          <Check size={14} aria-hidden="true" />
                          <span>{isAr ? 'حفظ' : 'Save'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          className="btn-masar-outline"
                          style={{ minHeight: '40px' }}
                        >
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <div className="small fw-bold" style={{ color: '#0F172A' }}>
                            {isAr ? cat.name_ar : cat.name_en}
                          </div>
                          <div className="text-secondary mt-1" style={{ fontSize: '0.75rem' }}>
                            {(isAr ? cat.name_en : cat.name_ar) !== (isAr ? cat.name_ar : cat.name_en)
                              ? `${isAr ? cat.name_en : cat.name_ar} · `
                              : ''}
                            {isAr ? `${cat.book_count ?? 0} كتاب` : `${cat.book_count ?? 0} books`}
                          </div>
                        </div>
                        <div className="d-inline-flex align-items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatId(cat.id);
                              setEditCatNameAr(cat.name_ar);
                              setEditCatNameEn(cat.name_en);
                            }}
                            aria-label={isAr ? `تعديل تصنيف ${cat.name_ar}` : `Edit ${cat.name_en}`}
                            className="btn-masar-outline"
                            style={{ minWidth: '40px', minHeight: '40px', padding: '0.375rem' }}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCatDeleteTarget(cat)}
                            aria-label={isAr ? `حذف تصنيف ${cat.name_ar}` : `Delete ${cat.name_en}`}
                            className="btn-masar-danger-outline"
                            style={{ minWidth: '40px', minHeight: '40px', padding: '0.375rem' }}
                          >
                            <Trash2 size={14} />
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

        <div className="row g-2 pt-3 border-top">
          <div className={`col-12 col-sm-6 ${hasAcademicDirectory ? 'col-lg-3' : 'col-lg-6'} position-relative`}>
            <label htmlFor="books-search" className="visually-hidden">
              {isAr ? 'ابحث باسم الكتاب' : 'Search books'}
            </label>
            <Search
              size={16}
              className="position-absolute top-50 translate-middle-y text-secondary"
              style={{ insetInlineStart: '1.15rem', pointerEvents: 'none' }}
              aria-hidden="true"
            />
            <input
              id="books-search"
              type="search"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder={isAr ? 'ابحث باسم الكتاب أو المؤلف أو التصنيف...' : 'Search by title, author, category...'}
              className="masar-input"
              style={{ paddingInlineStart: '2.25rem', fontSize: '0.8125rem' }}
            />
          </div>

          <div className="col-12 col-sm-6 col-lg-3">
            <label htmlFor="books-filter-cat" className="visually-hidden">
              {isAr ? 'تصفية حسب التصنيف' : 'Filter by category'}
            </label>
            <select
              id="books-filter-cat"
              value={filterCatId}
              onChange={(e) => setFilterCatId(e.target.value)}
              className="masar-select"
              style={{ fontSize: '0.8125rem' }}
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
              <div className="col-12 col-sm-6 col-lg-2">
                <label htmlFor="books-filter-uni" className="visually-hidden">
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
                  className="masar-select"
                  style={{ fontSize: '0.8125rem' }}
                >
                  <option value="">{isAr ? 'كل الجامعات (اختياري)' : 'All Universities'}</option>
                  {directory.universities.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isAr ? u.name_ar : u.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-sm-6 col-lg-2">
                <label htmlFor="books-filter-col" className="visually-hidden">
                  {isAr ? 'تصفية حسب الكلية' : 'Filter by college'}
                </label>
                <select
                  id="books-filter-col"
                  value={filterColId}
                  onChange={(e) => {
                    setFilterColId(e.target.value);
                    setFilterProgId('');
                  }}
                  className="masar-select"
                  style={{ fontSize: '0.8125rem' }}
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

          <div className={`col-12 col-sm-6 ${hasAcademicDirectory ? 'col-lg-2' : 'col-lg-3'}`}>
            <label htmlFor="books-filter-status" className="visually-hidden">
              {isAr ? 'تصفية حسب حالة النشر' : 'Filter by status'}
            </label>
            <select
              id="books-filter-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="masar-select"
              style={{ fontSize: '0.8125rem' }}
            >
              <option value="">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
              <option value="published">{isAr ? 'منشور' : 'Published'}</option>
              <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
              <option value="archived">{isAr ? 'مؤرشف' : 'Archived'}</option>
            </select>
          </div>

          {hasAcademicDirectory && filterColId && filterPrograms.length > 0 && (
            <div className="col-12 col-lg-4">
              <label htmlFor="books-filter-prog" className="visually-hidden">
                {isAr ? 'تصفية حسب التخصص' : 'Filter by major'}
              </label>
              <select
                id="books-filter-prog"
                value={filterProgId}
                onChange={(e) => setFilterProgId(e.target.value)}
                className="masar-select"
                style={{ fontSize: '0.8125rem' }}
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

      <Surface padding="md">
        <div className="d-flex align-items-center justify-content-between mb-3 small text-secondary">
          <span className="fw-semibold" style={{ color: '#0F172A' }}>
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
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0" style={{ fontSize: '0.8125rem' }}>
              <thead>
                <tr className="text-secondary">
                  <th className="py-3 fw-semibold">{isAr ? 'الكتاب والغلاف' : 'Book & Cover'}</th>
                  <th className="py-3 fw-semibold text-nowrap">{isAr ? 'التصنيف' : 'Category'}</th>
                  <th className="py-3 fw-semibold">{isAr ? 'الجمهور المستهدف' : 'Audience Access'}</th>
                  <th className="py-3 fw-semibold text-nowrap">{isAr ? 'تاريخ الإضافة' : 'Added'}</th>
                  <th className="py-3 fw-semibold text-nowrap">{isAr ? 'الحالة' : 'Status'}</th>
                  <th className="py-3 fw-semibold text-nowrap">{isAr ? 'مشاهدة / تحميل' : 'Views / DL'}</th>
                  <th className="py-3 fw-semibold text-nowrap">{isAr ? 'إجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredBooks.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3" style={{ minWidth: '230px' }}>
                      <div className="d-flex align-items-center gap-3">
                        <div
                          className="rounded-2 border d-flex align-items-center justify-content-center flex-shrink-0 overflow-hidden"
                          style={{ width: '2.5rem', height: '3.25rem', backgroundColor: '#F1F5F9' }}
                        >
                          {b.hasCover && !brokenCovers[b.id] ? (
                            <img
                              src={`/api/admin/books/${b.id}/cover`}
                              alt={isAr ? b.title_ar : b.title_en}
                              loading="lazy"
                              decoding="async"
                              onError={() => setBrokenCovers((prev) => ({ ...prev, [b.id]: true }))}
                              className="w-100 h-100"
                              style={{ objectFit: 'cover' }}
                            />
                          ) : (
                            <BookOpen size={16} style={{ color: '#1D4ED8' }} aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="fw-bold text-truncate" style={{ color: '#0F172A', maxWidth: '260px' }}>
                            {isAr ? b.title_ar : b.title_en}
                          </div>
                          <div className="text-secondary text-truncate mt-1" style={{ fontSize: '0.75rem', maxWidth: '260px' }}>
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
                    <td className="py-3 text-nowrap fw-medium">
                      {(isAr ? b.category_name_ar : b.category_name_en) || (isAr ? 'بدون تصنيف' : 'Uncategorized')}
                    </td>
                    <td className="py-3 text-secondary" style={{ maxWidth: '250px' }}>
                      {formatScopeText(b)}
                    </td>
                    <td className="py-3 font-tabular text-secondary text-nowrap">{b.created_at.slice(0, 10)}</td>
                    <td
                      className="py-3 fw-semibold text-nowrap"
                      style={{
                        color:
                          b.status === 'published'
                            ? '#0F766E'
                            : b.status === 'draft'
                            ? '#B45309'
                            : '#475569',
                      }}
                    >
                      {translateEnum('status', b.status, locale)}
                    </td>
                    <td className="py-3 font-tabular text-nowrap">
                      {b.view_count} / {b.download_count}
                    </td>
                    <td className="py-3 text-nowrap">
                      <div className="d-inline-flex align-items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewBook(b)}
                          aria-label={isAr ? `معاينة ${b.title_ar}` : `Preview ${b.title_en}`}
                          title={isAr ? 'معاينة' : 'Preview'}
                          className="btn-masar-outline"
                          style={{ minWidth: '38px', minHeight: '38px', padding: '0.375rem' }}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(b)}
                          aria-label={isAr ? `تعديل ${b.title_ar}` : `Edit ${b.title_en}`}
                          title={isAr ? 'تعديل' : 'Edit'}
                          className="btn-masar-outline"
                          style={{ minWidth: '38px', minHeight: '38px', padding: '0.375rem' }}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(b)}
                          aria-label={isAr ? `حذف ${b.title_ar}` : `Delete ${b.title_en}`}
                          title={isAr ? 'حذف' : 'Delete'}
                          className="btn-masar-danger-outline"
                          style={{ minWidth: '38px', minHeight: '38px', padding: '0.375rem' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Surface>

      {modalOpen && (
        <div
          className="masar-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-modal-heading"
        >
          <form
            onSubmit={handleSubmitBook}
            className="masar-modal-card p-4 d-flex flex-column gap-3 overflow-y-auto"
            style={{ maxWidth: '42rem', maxHeight: '90vh' }}
          >
            <div className="d-flex align-items-center justify-content-between gap-3 pb-3 border-bottom">
              <h2 id="book-modal-heading" className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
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
                className="btn-masar-outline"
                style={{ minWidth: '40px', minHeight: '40px', padding: '0.375rem' }}
              >
                <X size={18} />
              </button>
            </div>

            {modalError && <SubtleBanner tone="error">{modalError}</SubtleBanner>}

            <div className="row g-3">
              <div className="col-12 col-md-7">
                <label htmlFor="book-modal-title" className="form-label small fw-semibold" style={{ color: '#0F172A' }}>
                  {isAr ? 'اسم الكتاب' : 'Book Title'}
                </label>
                <input
                  id="book-modal-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={isAr ? 'مثال: دليل مهارات التفكير والتحليل' : 'e.g. Analytical Thinking Handbook'}
                  className="masar-input"
                />
              </div>

              <div className="col-12 col-md-5">
                <label htmlFor="book-modal-category" className="form-label small fw-semibold" style={{ color: '#0F172A' }}>
                  {isAr ? 'تصنيف الكتاب' : 'Book Category'}
                </label>
                <select
                  id="book-modal-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="masar-select"
                >
                  <option value="">{isAr ? 'بدون تصنيف محدد' : 'Uncategorized'}</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {isAr ? cat.name_ar : cat.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-md-7">
                <label htmlFor="book-modal-author" className="form-label small fw-semibold" style={{ color: '#0F172A' }}>
                  {isAr ? 'المؤلف (اختياري)' : 'Author (Optional)'}
                </label>
                <input
                  id="book-modal-author"
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder={isAr ? 'اسم المؤلف أو الجهة الناشرة...' : 'Author or publisher name...'}
                  className="masar-input"
                />
              </div>

              <div className="col-12 col-md-5">
                <label htmlFor="book-modal-status" className="form-label small fw-semibold" style={{ color: '#0F172A' }}>
                  {isAr ? 'حالة النشر' : 'Publish Status'}
                </label>
                <select
                  id="book-modal-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                  className="masar-select"
                >
                  <option value="published">{isAr ? 'منشور' : 'Published'}</option>
                  <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
                </select>
              </div>

              <div className="col-12">
                <label htmlFor="book-modal-desc" className="form-label small fw-semibold" style={{ color: '#0F172A' }}>
                  {isAr ? 'وصف الكتاب' : 'Book Description'}
                </label>
                <textarea
                  id="book-modal-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={isAr ? 'نبذة مختصرة عن محتوى الكتاب وفائدته للطالب...' : 'Brief overview for students...'}
                  className="masar-textarea"
                />
              </div>

              <div className="col-12 col-md-6">
                <span className="d-block small fw-semibold mb-1" style={{ color: '#0F172A' }}>
                  {isAr ? 'غلاف الكتاب (اختياري)' : 'Book Cover (Optional)'}
                </span>
                <div className="d-flex align-items-center gap-2">
                  {coverPreviewUrl && (
                    <div
                      className="rounded-2 border overflow-hidden flex-shrink-0"
                      style={{ width: '3rem', height: '4rem', backgroundColor: '#F8FAFC' }}
                    >
                      <img
                        src={coverPreviewUrl}
                        alt="Cover preview"
                        loading="lazy"
                        decoding="async"
                        className="w-100 h-100"
                        style={{ objectFit: 'cover' }}
                      />
                    </div>
                  )}
                  <label
                    htmlFor="book-cover-input"
                    className="flex-grow-1 d-flex align-items-center justify-content-between gap-2 px-3 py-2 rounded-3 min-w-0"
                    style={{
                      border: '1px dashed #94A3B8',
                      backgroundColor: '#F8FAFC',
                      minHeight: '44px',
                      fontSize: '0.75rem',
                      color: '#334155',
                      cursor: 'pointer',
                    }}
                  >
                    <span className="text-truncate">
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
                    <ImageIcon size={16} className="flex-shrink-0" style={{ color: '#1D4ED8' }} aria-hidden="true" />
                    <input
                      id="book-cover-input"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="d-none"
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
                      className="btn-masar-outline"
                      style={{ minWidth: '44px', minHeight: '44px', padding: '0.375rem' }}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>

              <div className="col-12 col-md-6">
                <span className="d-block small fw-semibold mb-1" style={{ color: '#0F172A' }}>
                  {isAr ? 'رفع ملف PDF' : 'Upload PDF File'}
                </span>
                <div className="d-flex align-items-center gap-2">
                  <label
                    htmlFor="book-pdf-input"
                    className="flex-grow-1 d-flex align-items-center justify-content-between gap-2 px-3 py-2 rounded-3 min-w-0"
                    style={{
                      border: '1px dashed #94A3B8',
                      backgroundColor: '#F8FAFC',
                      minHeight: '44px',
                      fontSize: '0.75rem',
                      color: '#334155',
                      cursor: 'pointer',
                    }}
                  >
                    <span className="text-truncate">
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
                    <Upload size={16} className="flex-shrink-0" style={{ color: '#1D4ED8' }} aria-hidden="true" />
                    <input
                      id="book-pdf-input"
                      type="file"
                      accept=".pdf,application/pdf"
                      className="d-none"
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
                      className="btn-masar-outline"
                      style={{ minWidth: '44px', minHeight: '44px', padding: '0.375rem' }}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="masar-surface-subtle overflow-hidden">
              <button
                type="button"
                aria-expanded={accessOpen}
                onClick={() => setAccessOpen((v) => !v)}
                className="w-100 px-3 py-3 border-0 bg-transparent d-flex align-items-center justify-content-between gap-3 text-start"
                style={{ minHeight: '48px' }}
              >
                <div className="min-w-0">
                  <div className="small fw-bold" style={{ color: '#0F172A' }}>
                    {isAr ? 'خيارات الوصول (اختياري)' : 'Access Options (Optional)'}
                  </div>
                  <div className="text-secondary text-truncate mt-1" style={{ fontSize: '0.75rem' }}>
                    {getAccessSummaryLabel()}
                  </div>
                </div>
                {accessOpen ? (
                  <ChevronUp size={16} className="text-secondary flex-shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown size={16} className="text-secondary flex-shrink-0" aria-hidden="true" />
                )}
              </button>

              {accessOpen && (
                <div className="px-3 pb-3 pt-2 border-top d-flex flex-column gap-3">
                  <div>
                    <label htmlFor="book-scope-select" className="form-label small fw-semibold text-secondary mb-1">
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
                      className="masar-select"
                      style={{ fontSize: '0.8125rem' }}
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
                      <div className="masar-surface p-3 d-flex align-items-center gap-3">
                        <MasarCompanion mood="studying" size={44} />
                        <p className="small text-secondary mb-0">
                          {isAr
                            ? 'لا توجد جامعات أو كليات مسجلة بعد. يمكنك إتاحة الكتاب لجميع الطلاب أو استخدام خيار «فئة مخصصة من الطلاب» مباشرة.'
                            : 'No universities or colleges are registered yet. Publish for all students or target a custom group instead.'}
                        </p>
                      </div>
                    )}

                  {scopeType === 'university' && hasAcademicDirectory && (
                    <div>
                      <label htmlFor="book-uni-select" className="form-label small fw-semibold text-secondary mb-1">
                        {isAr ? 'اختر الجامعة' : 'Select University'}
                      </label>
                      <select
                        id="book-uni-select"
                        value={universityId}
                        onChange={(e) => setUniversityId(e.target.value)}
                        className="masar-select"
                        style={{ fontSize: '0.8125rem' }}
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
                    <div className="row g-2">
                      <div className="col-12 col-sm-6">
                        <label htmlFor="book-uni-filter-opt" className="form-label small fw-semibold text-secondary mb-1">
                          {isAr ? 'تصفية بالجامعة (اختياري)' : 'Filter by University (Optional)'}
                        </label>
                        <select
                          id="book-uni-filter-opt"
                          value={universityId}
                          onChange={(e) => {
                            setUniversityId(e.target.value);
                            setCollegeId('');
                          }}
                          className="masar-select"
                          style={{ fontSize: '0.8125rem' }}
                        >
                          <option value="">{isAr ? 'كل الجامعات' : 'All universities'}</option>
                          {directory.universities.map((u) => (
                            <option key={u.id} value={u.id}>
                              {isAr ? u.name_ar : u.name_en}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-12 col-sm-6">
                        <label htmlFor="book-col-select" className="form-label small fw-semibold text-secondary mb-1">
                          {isAr ? 'الكلية المستهدفة' : 'Target College'}
                        </label>
                        <select
                          id="book-col-select"
                          value={collegeId}
                          onChange={(e) => setCollegeId(e.target.value)}
                          className="masar-select"
                          style={{ fontSize: '0.8125rem' }}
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
                    <div className="d-flex flex-column gap-2">
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                        <span className="small fw-semibold text-secondary">
                          {isAr ? 'اختر كلية واحدة أو أكثر' : 'Select one or more colleges'}
                        </span>
                        <select
                          value={universityId}
                          onChange={(e) => setUniversityId(e.target.value)}
                          aria-label={isAr ? 'تصفية الكليات بالجامعة (اختياري)' : 'Optional university filter'}
                          className="masar-select"
                          style={{ width: 'auto', minHeight: '36px', fontSize: '0.75rem' }}
                        >
                          <option value="">{isAr ? 'كل الجامعات (اختياري)' : 'All universities (optional)'}</option>
                          {directory.universities.map((u) => (
                            <option key={u.id} value={u.id}>
                              {isAr ? u.name_ar : u.name_en}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="row g-2 overflow-y-auto p-1" style={{ maxHeight: '11rem' }}>
                        {modalColleges.map((c) => (
                          <div key={c.id} className="col-12 col-sm-6">
                            <label
                              className="masar-surface px-3 py-2 d-flex align-items-center gap-2 mb-0"
                              style={{ fontSize: '0.75rem', cursor: 'pointer' }}
                            >
                              <input
                                type="checkbox"
                                checked={selectedCollegeIds.includes(c.id)}
                                onChange={() => toggleCollegeId(c.id)}
                                className="form-check-input mt-0 flex-shrink-0"
                              />
                              <span className="fw-medium text-truncate">{isAr ? c.name_ar : c.name_en}</span>
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {scopeType === 'selected_majors' && hasAcademicDirectory && (
                    <div className="d-flex flex-column gap-2">
                      <div className="row g-2">
                        <div className="col-12 col-sm-6">
                          <select
                            value={universityId}
                            onChange={(e) => {
                              setUniversityId(e.target.value);
                              setCollegeId('');
                            }}
                            aria-label={isAr ? 'تصفية بالجامعة (اختياري)' : 'Filter by university'}
                            className="masar-select"
                            style={{ fontSize: '0.8125rem' }}
                          >
                            <option value="">{isAr ? 'كل الجامعات (اختياري)' : 'All universities (optional)'}</option>
                            {directory.universities.map((u) => (
                              <option key={u.id} value={u.id}>
                                {isAr ? u.name_ar : u.name_en}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-12 col-sm-6">
                          <select
                            value={collegeId}
                            onChange={(e) => setCollegeId(e.target.value)}
                            aria-label={isAr ? 'تصفية بالكلية (اختياري)' : 'Filter by college'}
                            className="masar-select"
                            style={{ fontSize: '0.8125rem' }}
                          >
                            <option value="">{isAr ? 'كل الكليات (اختياري)' : 'All colleges (optional)'}</option>
                            {modalColleges.map((c) => (
                              <option key={c.id} value={c.id}>
                                {isAr ? c.name_ar : c.name_en}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <span className="small fw-semibold text-secondary">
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
                            className="btn btn-link btn-sm p-0 fw-semibold text-decoration-none"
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

                      <div className="row g-2 overflow-y-auto p-1" style={{ maxHeight: '11rem' }}>
                        {modalPrograms.map((p) => (
                          <div key={p.id} className="col-12 col-sm-6">
                            <label
                              className="masar-surface px-3 py-2 d-flex align-items-center gap-2 mb-0"
                              style={{ fontSize: '0.75rem', cursor: 'pointer' }}
                            >
                              <input
                                type="checkbox"
                                checked={selectedProgramIds.includes(p.id)}
                                onChange={() => toggleProgramId(p.id)}
                                className="form-check-input mt-0 flex-shrink-0"
                              />
                              <span className="fw-medium text-truncate">{isAr ? p.name_ar : p.name_en}</span>
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {scopeType === 'custom_group' && (
                    <div>
                      <label htmlFor="book-custom-group" className="form-label small fw-semibold text-secondary mb-1">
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
                        className="masar-input"
                        style={{ fontSize: '0.8125rem' }}
                      />
                    </div>
                  )}

                  <div className="row g-2 pt-1">
                    <div className="col-12 col-sm-6">
                      <label htmlFor="book-level-select" className="form-label small fw-semibold text-secondary mb-1">
                        {isAr ? 'المستوى الدراسي (اختياري)' : 'Academic Level (Optional)'}
                      </label>
                      <select
                        id="book-level-select"
                        value={academicLevel}
                        onChange={(e) => setAcademicLevel(e.target.value)}
                        className="masar-select"
                        style={{ fontSize: '0.8125rem' }}
                      >
                        <option value="">{isAr ? 'جميع المستويات' : 'All Levels'}</option>
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {isAr ? `المستوى ${lvl}` : `Level ${lvl}`}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-12 col-sm-6">
                      <label htmlFor="book-sem-select" className="form-label small fw-semibold text-secondary mb-1">
                        {isAr ? 'الفصل الدراسي (اختياري)' : 'Semester (Optional)'}
                      </label>
                      <select
                        id="book-sem-select"
                        value={semesterNumber}
                        onChange={(e) => setSemesterNumber(e.target.value)}
                        className="masar-select"
                        style={{ fontSize: '0.8125rem' }}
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

            <div className="d-flex flex-wrap align-items-center justify-content-end gap-2 pt-3 border-top">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="btn-masar-outline masar-touch-btn"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" disabled={saving} className="btn-masar-primary masar-touch-btn">
                {saving && <span className="spinner-border spinner-border-sm" aria-hidden="true" />}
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

      {previewBook && (
        <div
          className="masar-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-preview-heading"
        >
          <div
            className="masar-modal-card p-4 d-flex flex-column gap-3 overflow-y-auto"
            style={{ maxWidth: '48rem', maxHeight: '90vh' }}
          >
            <div className="d-flex align-items-start justify-content-between gap-3 pb-3 border-bottom">
              <div className="d-flex align-items-center gap-3 min-w-0">
                {previewBook.hasCover && !brokenCovers[previewBook.id] ? (
                  <img
                    src={`/api/admin/books/${previewBook.id}/cover`}
                    alt={isAr ? previewBook.title_ar : previewBook.title_en}
                    loading="lazy"
                    decoding="async"
                    onError={() => setBrokenCovers((prev) => ({ ...prev, [previewBook.id]: true }))}
                    className="rounded-2 border flex-shrink-0"
                    style={{ width: '3rem', height: '4rem', objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    className="rounded-2 border d-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '3rem', height: '4rem', backgroundColor: '#F1F5F9' }}
                  >
                    <BookOpen size={20} style={{ color: '#1D4ED8' }} aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 id="book-preview-heading" className="fs-6 fw-bold mb-1" style={{ color: '#0F172A' }}>
                    {isAr ? previewBook.title_ar : previewBook.title_en}
                  </h2>
                  <p className="small text-secondary mb-0">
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
                className="btn-masar-outline"
                style={{ minWidth: '40px', minHeight: '40px', padding: '0.375rem' }}
              >
                <X size={18} />
              </button>
            </div>

            {previewBook.hasFile ? (
              <iframe
                title={isAr ? previewBook.title_ar : previewBook.title_en}
                src={`/api/admin/books/${previewBook.id}/view`}
                className="w-100 rounded-3 border"
                style={{ height: '60vh', backgroundColor: '#F8FAFC' }}
              />
            ) : (
              <div className="masar-surface-subtle p-3 small d-flex align-items-start gap-2" style={{ whiteSpace: 'pre-wrap' }}>
                <FileText size={16} className="flex-shrink-0 mt-1" style={{ color: '#1D4ED8' }} aria-hidden="true" />
                <span>{previewTextData ?? (isAr ? 'جاري التحميل...' : 'Loading...')}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="masar-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-delete-heading"
        >
          <div className="masar-modal-card p-4 d-flex flex-column gap-3" style={{ maxWidth: '28rem' }}>
            <h2 id="book-delete-heading" className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
              {isAr ? 'تأكيد حذف الكتاب' : 'Confirm Book Deletion'}
            </h2>
            <p className="small text-secondary mb-0">
              {isAr
                ? `هل أنت متأكد من حذف الكتاب «${deleteTarget.title_ar}»؟ سيتم حذف ملفه وصورة غلافه نهائيًا.`
                : `Are you sure you want to delete "${deleteTarget.title_en}"? Its file and cover image will be removed permanently.`}
            </p>
            <div className="d-flex align-items-center justify-content-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="btn-masar-outline masar-touch-btn">
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className="btn btn-danger fw-semibold masar-touch-btn d-inline-flex align-items-center gap-2"
                style={{ fontSize: '0.75rem' }}
              >
                {deleting && <span className="spinner-border spinner-border-sm" aria-hidden="true" />}
                <span>{deleting ? (isAr ? 'جاري الحذف...' : 'Deleting...') : isAr ? 'حذف نهائي' : 'Delete Book'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {catDeleteTarget && (
        <div
          className="masar-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cat-delete-heading"
        >
          <div className="masar-modal-card p-4 d-flex flex-column gap-3" style={{ maxWidth: '28rem' }}>
            <h2 id="cat-delete-heading" className="fs-6 fw-bold mb-0" style={{ color: '#0F172A' }}>
              {isAr ? 'حذف التصنيف' : 'Delete Category'}
            </h2>
            <p className="small text-secondary mb-0">
              {isAr
                ? `سيتم حذف التصنيف «${catDeleteTarget.name_ar}» فقط، وستبقى جميع الكتب والملفات المرتبطة به متاحة داخل المكتبة بدون حذف.`
                : `Only the category "${catDeleteTarget.name_en}" will be removed. All books and PDF files remain safely in the library.`}
            </p>
            <div className="d-flex align-items-center justify-content-end gap-2">
              <button type="button" onClick={() => setCatDeleteTarget(null)} className="btn-masar-outline masar-touch-btn">
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={catSaving}
                onClick={() => void handleDeleteCategory()}
                className="btn btn-danger fw-semibold masar-touch-btn d-inline-flex align-items-center gap-2"
                style={{ fontSize: '0.75rem' }}
              >
                {catSaving && <span className="spinner-border spinner-border-sm" aria-hidden="true" />}
                <span>{catSaving ? (isAr ? 'جاري الحذف...' : 'Deleting...') : isAr ? 'تأكيد الحذف' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
