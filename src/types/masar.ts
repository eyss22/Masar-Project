export type Locale = 'ar' | 'en';

export type NavSection =
  | 'dashboard'
  | 'daily'
  | 'plan'
  | 'progress'
  | 'calendar'
  | 'gpa'
  | 'library'
  | 'explore'
  | 'guidance'
  | 'intelligence'
  | 'notifications'
  | 'profile'
  | 'subscription'
  | 'admin'
  | 'admin_users'
  | 'admin_books'
  | 'admin_catalog'
  | 'admin_explore'
  | 'admin_requests'
  | 'admin_flags'
  | 'admin_audit';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: 'student' | 'super_admin';
  locale: Locale;
  timezone: string;
  emailVerified: boolean;
  mfaVerified: boolean;
  mustChangePassword?: boolean;
}

export interface UserPreferences {
  notifyReminders: boolean;
  notifyDailyGoal: boolean;
  notifySubscription: boolean;
  interests: string[];
  onboardingSkipped: boolean;
}

export interface AcademicProfile {
  id: number;
  userId: number;
  programId: number | null;
  academicProgramId?: number | null;
  majorId?: number | null;
  departmentId?: number | null;
  facultyId?: number | null;
  collegeId?: number | null;
  universityId?: number | null;
  degreeId: number | null;
  degreeCode: string | null;
  degreeNameAr: string | null;
  degreeNameEn: string | null;
  programNameAr: string | null;
  programNameEn: string | null;
  majorNameAr?: string | null;
  majorNameEn?: string | null;
  departmentNameAr?: string | null;
  departmentNameEn?: string | null;
  facultyNameAr?: string | null;
  facultyNameEn?: string | null;
  collegeNameAr: string | null;
  collegeNameEn: string | null;
  universityNameAr: string | null;
  universityNameEn: string | null;
  universityCustom: string | null;
  collegeCustom: string | null;
  majorCustom: string | null;
  admissionYear: number | null;
  currentLevel: number | null;
  currentTerm: number | null;
  isMedical: boolean;
}

export type BookAudienceScope =
  | 'all_students'
  | 'university'
  | 'college_all_majors'
  | 'selected_colleges'
  | 'selected_majors'
  | 'custom_group';

export interface LibraryCategory {
  id: number;
  slug: string;
  name_ar: string;
  name_en: string;
  sort_order: number;
  is_default: number;
  book_count?: number;
}

export interface BookTargetCollege {
  id: number;
  name_ar: string;
  name_en: string;
  university_id: number;
}

export interface BookTargetProgram {
  id: number;
  name_ar: string;
  name_en: string;
  college_id: number;
}

export interface SubscriptionSummary {
  subscriptionId: number;
  trialStartedAt: string;
  trialEndsAt: string;
  paidUntil: string | null;
  autoRenew: boolean;
  accessState: 'active_paid' | 'active_trial' | 'expired';
  hasToolAccess: boolean;
  isSimulatedPaid: boolean;
  remainingMs: number;
  remainingDays: number;
  remainingHours: number;
  activeUntil: string;
}

export interface MeResponse {
  authenticated: boolean;
  user?: AuthUser;
  preferences?: UserPreferences | null;
  academicProfile?: AcademicProfile | null;
  subscription?: SubscriptionSummary | null;
  unreadNotifications?: number;
  featureFlags: Record<string, boolean>;
}

export interface V1University {
  id: number;
  country_id?: number;
  name_ar: string;
  name_en: string;
  region: 'gaza' | 'west_bank' | 'national';
  city: string;
  official_website: string | null;
  is_active?: number;
  faculties_count: number;
  programs_count: number;
}

export interface V1Faculty {
  id: number;
  university_id: number;
  legacy_college_id?: number | null;
  name_ar: string;
  name_en: string;
  departments_count: number;
  majors_count: number;
}

export interface V1Department {
  id: number;
  faculty_id: number;
  name_ar: string;
  name_en: string;
  majors_count: number;
}

export interface V1Degree {
  id: number;
  code: 'diploma' | 'bachelor' | 'master' | string;
  name_ar: string;
  name_en: string;
}

export interface V1MajorProgram {
  id: number;
  university_id: number;
  major_id: number;
  academic_degree_id: number;
  legacy_program_id: number | null;
  total_credits: number | null;
  study_years: number | null;
  language: string;
  degree_code: string;
  degree_name_ar: string;
  degree_name_en: string;
}

export interface V1Major {
  id: number;
  department_id: number;
  name_ar: string;
  name_en: string;
  programs?: V1MajorProgram[];
}

export interface V1SourceRow {
  id: number;
  academic_program_id: number;
  source_name: string;
  source_url: string;
  source_type: string;
  verification_status: 'verified' | 'pending_review' | 'needs_update';
  verified_at: string | null;
  university_name_ar?: string;
  university_name_en?: string;
  major_name_ar?: string;
  major_name_en?: string;
  degree_code?: string;
}

export interface V1AcademicProgram {
  id: number;
  university_id: number;
  major_id: number;
  academic_degree_id: number;
  total_credits: number | null;
  study_years: number | null;
  language: string;
  is_active: number;
  status: string;
  major_name_ar: string;
  major_name_en: string;
  department_id: number;
  department_name_ar: string;
  department_name_en: string;
  faculty_id: number;
  faculty_name_ar: string;
  faculty_name_en: string;
  university_name_ar: string;
  university_name_en: string;
  region: string;
  degree_code: string;
  degree_name_ar: string;
  degree_name_en: string;
  sources: V1SourceRow[];
}

