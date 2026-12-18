import type { DatabaseSync } from 'node:sqlite';
import { EXTENDED_PALESTINIAN_UNIVERSITIES } from './palestinianCatalogExtended.ts';

export interface PalestinianProgramDef {
  nameAr: string;
  nameEn: string;
  degreeCode: 'diploma' | 'bachelor' | 'master';
  credits: number;
  departmentAr?: string;
  departmentEn?: string;
  studyYears?: number;
  language?: 'ar' | 'en' | 'bilingual';
  demoProgIdx?: number;
  verificationStatus?: 'verified' | 'pending_review' | 'incomplete';
}

export interface PalestinianCollegeDef {
  nameAr: string;
  nameEn: string;
  programs: PalestinianProgramDef[];
  verificationStatus?: 'verified' | 'pending_review' | 'incomplete';
}

export interface PalestinianUniversityDef {
  nameAr: string;
  nameEn: string;
  slug?: string;
  region?: 'gaza' | 'west_bank' | 'jerusalem' | 'national';
  city?: string;
  governorateAr?: string;
  governorateEn?: string;
  institutionType?: 'university' | 'university_college' | 'community_college';
  officialWebsite?: string;
  sourceUrl?: string;
  verifiedDate?: string;
  verificationStatus?: 'verified' | 'pending_review' | 'incomplete';
  sourceNote: string;
  colleges: PalestinianCollegeDef[];
}

const UNIVERSITY_METADATA_BY_EN: Record<
  string,
  {
    slug: string;
    region: 'gaza' | 'west_bank' | 'jerusalem' | 'national';
    city: string;
    governorateAr: string;
    governorateEn: string;
    institutionType: 'university' | 'university_college' | 'community_college';
    officialWebsite: string;
  }
> = {
  'Islamic University of Gaza': {
    slug: 'islamic-university-of-gaza',
    region: 'gaza',
    city: 'Gaza City',
    governorateAr: 'محافظة غزة',
    governorateEn: 'Gaza Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.iugaza.edu.ps',
  },
  'Al-Aqsa University - Gaza': {
    slug: 'al-aqsa-university-gaza',
    region: 'gaza',
    city: 'Gaza City',
    governorateAr: 'محافظة غزة وخان يونس',
    governorateEn: 'Gaza & Khan Yunis Governorates',
    institutionType: 'university',
    officialWebsite: 'https://www.alaqsa.edu.ps',
  },
  'Al-Azhar University - Gaza': {
    slug: 'al-azhar-university-gaza',
    region: 'gaza',
    city: 'Gaza City',
    governorateAr: 'محافظة غزة',
    governorateEn: 'Gaza Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.alazhar.edu.ps',
  },
  'University College of Applied Sciences - Gaza': {
    slug: 'ucas-gaza',
    region: 'gaza',
    city: 'Gaza City',
    governorateAr: 'محافظة غزة',
    governorateEn: 'Gaza Governorate',
    institutionType: 'university_college',
    officialWebsite: 'https://ucas.edu.ps',
  },
  'University of Palestine - Gaza': {
    slug: 'university-of-palestine-gaza',
    region: 'gaza',
    city: 'Al-Zahra, Gaza',
    governorateAr: 'محافظة غزة',
    governorateEn: 'Gaza Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.up.edu.ps',
  },
  'An-Najah National University': {
    slug: 'an-najah-national-university',
    region: 'west_bank',
    city: 'Nablus',
    governorateAr: 'محافظة نابلس',
    governorateEn: 'Nablus Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.najah.edu',
  },
  'Birzeit University': {
    slug: 'birzeit-university',
    region: 'west_bank',
    city: 'Birzeit, Ramallah',
    governorateAr: 'محافظة رام الله والبيرة',
    governorateEn: 'Ramallah and Al-Bireh Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.birzeit.edu',
  },
  'Al-Quds University': {
    slug: 'al-quds-university',
    region: 'jerusalem',
    city: 'Abu Dis, Jerusalem',
    governorateAr: 'محافظة القدس',
    governorateEn: 'Jerusalem Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.alquds.edu',
  },
  'Hebron University': {
    slug: 'hebron-university',
    region: 'west_bank',
    city: 'Hebron',
    governorateAr: 'محافظة الخليل',
    governorateEn: 'Hebron Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.hebron.edu',
  },
  'Palestine Polytechnic University': {
    slug: 'palestine-polytechnic-university',
    region: 'west_bank',
    city: 'Hebron',
    governorateAr: 'محافظة الخليل',
    governorateEn: 'Hebron Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.ppu.edu',
  },
  'Arab American University (AAUP)': {
    slug: 'arab-american-university',
    region: 'west_bank',
    city: 'Jenin & Ramallah',
    governorateAr: 'محافظة جنين ورام الله',
    governorateEn: 'Jenin & Ramallah Governorates',
    institutionType: 'university',
    officialWebsite: 'https://www.aaup.edu',
  },
  'Palestine Technical University - Kadoorie': {
    slug: 'ptuk-kadoorie',
    region: 'west_bank',
    city: 'Tulkarm',
    governorateAr: 'محافظة طولكرم',
    governorateEn: 'Tulkarm Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.ptuk.edu.ps',
  },
  'Al-Quds Open University': {
    slug: 'al-quds-open-university',
    region: 'national',
    city: 'Gaza & West Bank',
    governorateAr: 'كافة المحافظات (الضفة وغزة والقدس)',
    governorateEn: 'All Palestinian Governorates',
    institutionType: 'university',
    officialWebsite: 'https://www.qou.edu',
  },
  'Bethlehem University': {
    slug: 'bethlehem-university',
    region: 'west_bank',
    city: 'Bethlehem',
    governorateAr: 'محافظة بيت لحم',
    governorateEn: 'Bethlehem Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.bethlehem.edu',
  },
};

export function slugifyCatalogName(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `item-${Math.random().toString(36).slice(2, 8)}`;
}

export function resolveDepartmentForProgram(
  _colDef: { nameAr: string; nameEn: string },
  progDef: PalestinianProgramDef
): { nameAr: string; nameEn: string } {
  if (progDef.departmentAr && progDef.departmentEn) {
    return { nameAr: progDef.departmentAr, nameEn: progDef.departmentEn };
  }
  const en = progDef.nameEn.toLowerCase();
  const ar = progDef.nameAr;

  const rules: Array<[RegExp, string, string]> = [
    [/software engineering/i, 'قسم هندسة البرمجيات', 'Department of Software Engineering'],
    [/computer science|applied computing/i, 'قسم علوم الحاسوب', 'Department of Computer Science'],
    [/cybersecurity|information security|network|mobile/i, 'قسم الشبكات والأمن السيبراني', 'Department of Networks and Cybersecurity'],
    [/artificial intelligence|data science/i, 'قسم الذكاء الاصطناعي وعلم البيانات', 'Department of Artificial Intelligence and Data Science'],
    [/multimedia|web|programming and databases|software and web|software and database/i, 'قسم تكنولوجيا المعلومات وتطوير البرمجيات', 'Department of Information Technology and Software'],
    [/information technology|information systems/i, 'قسم نظم وتكنولوجيا المعلومات', 'Department of Information Systems and Technology'],
    [/management information systems/i, 'قسم نظم المعلومات الإدارية', 'Department of Management Information Systems'],
    [/accounting/i, 'قسم المحاسبة', 'Department of Accounting'],
    [/business administration|e-business|mba|public administration/i, 'قسم إدارة الأعمال', 'Department of Business Administration'],
    [/finance|banking|economics/i, 'قسم الاقتصاد والعلوم المالية والمصرفية', 'Department of Economics, Finance and Banking'],
    [/marketing/i, 'قسم التسويق', 'Department of Marketing'],
    [/computer (?:systems )?engineering/i, 'قسم هندسة الحاسوب', 'Department of Computer Engineering'],
    [/civil/i, 'قسم الهندسة المدنية', 'Department of Civil Engineering'],
    [/architect/i, 'قسم الهندسة المعمارية', 'Department of Architectural Engineering'],
    [/electrical|electronics|energy/i, 'قسم الهندسة الكهربائية والطاقة', 'Department of Electrical and Energy Engineering'],
    [/mechatronics|mechanical|industrial|engineering management/i, 'قسم الهندسة الميكانيكية والصناعية', 'Department of Mechanical and Industrial Engineering'],
    [/human medicine/i, 'قسم الطب البشري', 'Department of Human Medicine'],
    [/nursing|midwifery/i, 'قسم التمريض والقبالة', 'Department of Nursing and Midwifery'],
    [/dentistry|dental/i, 'قسم طب وجراحة الفم والأسنان', 'Department of Dentistry'],
    [/pharmacy|pharmd/i, 'قسم الصيدلة', 'Department of Pharmacy'],
    [/laboratory|anesthesia|imaging|public health/i, 'قسم العلوم الطبية المساندة', 'Department of Allied Medical Sciences'],
    [/physical therapy|occupational therapy/i, 'قسم العلاج التأهيلي والطبيعي', 'Department of Rehabilitation and Physical Therapy'],
    [/nutrition|food|plant|horticulture|veterinary/i, 'قسم علوم الأغذية والزراعة', 'Department of Food Science and Agriculture'],
    [/mathematics/i, 'قسم الرياضيات', 'Department of Mathematics'],
    [/physics/i, 'قسم الفيزياء', 'Department of Physics'],
    [/chemistry/i, 'قسم الكيمياء', 'Department of Chemistry'],
    [/biology|biotech/i, 'قسم العلوم الحياتية والتكنولوجيا الحيوية', 'Department of Biology and Biotechnology'],
    [/arabic/i, 'قسم اللغة العربية وآدابها', 'Department of Arabic Language and Literature'],
    [/english/i, 'قسم اللغة الإنجليزية وآدابها', 'Department of English Language and Literature'],
    [/journalism|media|public relations/i, 'قسم الصحافة والإعلام والاتصال', 'Department of Journalism, Media and Communication'],
    [/graphic design|visual art|design/i, 'قسم الفنون التشكيلية والتصميم الجرافيكي', 'Department of Fine Arts and Graphic Design'],
    [/interior design/i, 'قسم التصميم الداخلي والديكور', 'Department of Interior Design'],
    [/law|sharia|jurisprudence|islamic|usul/i, 'قسم الشريعة والقانون', 'Department of Sharia and Law'],
    [/political science|history|geography|social work/i, 'قسم العلوم الاجتماعية والإنسانية', 'Department of Social Sciences and Humanities'],
    [/education|counseling|mental health|educational technology/i, 'قسم العلوم التربوية والإرشاد النفسي', 'Department of Educational Sciences and Counseling'],
    [/physical education|sport/i, 'قسم التربية البدنية وعلوم الرياضة', 'Department of Physical Education and Sport Sciences'],
  ];

  for (const [regex, deptAr, deptEn] of rules) {
    if (regex.test(en)) {
      return { nameAr: deptAr, nameEn: deptEn };
    }
  }
  return {
    nameAr: `قسم ${ar}`,
    nameEn: `Department of ${progDef.nameEn}`,
  };
}

export const CORE_PALESTINIAN_UNIVERSITIES: PalestinianUniversityDef[] = [
  {
    nameAr: 'الجامعة الإسلامية - غزة',
    nameEn: 'Islamic University of Gaza',
    sourceNote: 'Official academic catalog — Islamic University of Gaza (iugaza.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية تكنولوجيا المعلومات',
        nameEn: 'Faculty of Information Technology',
        programs: [
          { nameAr: 'هندسة البرمجيات', nameEn: 'Software Engineering', degreeCode: 'bachelor', credits: 140, demoProgIdx: 0 },
          { nameAr: 'علم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'تكنولوجيا الوسائط المتعددة وتطوير الويب', nameEn: 'Multimedia Technology and Web Development', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'أمن المعلومات والشبكات', nameEn: 'Information Security and Networks', degreeCode: 'bachelor', credits: 136 },
        ],
      },
      {
        nameAr: 'كلية الاقتصاد والعلوم الإدارية',
        nameEn: 'Faculty of Economics and Administrative Sciences',
        programs: [
          { nameAr: 'نظم المعلومات الإدارية', nameEn: 'Management Information Systems', degreeCode: 'bachelor', credits: 132, demoProgIdx: 1 },
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الاقتصاد والعلوم المالية والمصرفية', nameEn: 'Economics, Finance and Banking', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الهندسة',
        nameEn: 'Faculty of Engineering',
        programs: [
          { nameAr: 'هندسة الحاسوب', nameEn: 'Computer Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة المدنية', nameEn: 'Civil Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة الكهربائية', nameEn: 'Electrical Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة المعمارية', nameEn: 'Architectural Engineering', degreeCode: 'bachelor', credits: 165 },
        ],
      },
      {
        nameAr: 'كلية الطب البشري',
        nameEn: 'Faculty of Medicine',
        programs: [{ nameAr: 'الطب البشري', nameEn: 'Human Medicine', degreeCode: 'bachelor', credits: 240 }],
      },
      {
        nameAr: 'كلية التمريض',
        nameEn: 'Faculty of Nursing',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'القبالة', nameEn: 'Midwifery', degreeCode: 'bachelor', credits: 138 },
        ],
      },
      {
        nameAr: 'كلية العلوم الصحية',
        nameEn: 'Faculty of Health Sciences',
        programs: [
          { nameAr: 'العلوم الطبية المخبرية', nameEn: 'Medical Laboratory Sciences', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'العلاج الطبيعي', nameEn: 'Physical Therapy', degreeCode: 'bachelor', credits: 140 },
        ],
      },
      {
        nameAr: 'كلية العلوم',
        nameEn: 'Faculty of Science',
        programs: [
          { nameAr: 'الرياضيات', nameEn: 'Mathematics', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الفيزياء', nameEn: 'Physics', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الكيمياء', nameEn: 'Chemistry', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الأحياء والتكنولوجيا الحيوية', nameEn: 'Biology and Biotechnology', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الآداب',
        nameEn: 'Faculty of Arts',
        programs: [
          { nameAr: 'اللغة العربية وآدابها', nameEn: 'Arabic Language and Literature', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'اللغة الإنجليزية وآدابها', nameEn: 'English Language and Literature', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الصحافة والإعلام', nameEn: 'Journalism and Media', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية التربية',
        nameEn: 'Faculty of Education',
        programs: [
          { nameAr: 'التعليم الأساسي', nameEn: 'Basic Education', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الإرشاد النفسي والتوجيه التربوي', nameEn: 'Psychological Counseling and Guidance', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الشريعة والقانون',
        nameEn: 'Faculty of Sharia and Law',
        programs: [{ nameAr: 'الشريعة والقانون', nameEn: 'Sharia and Law', degreeCode: 'bachelor', credits: 138 }],
      },
      {
        nameAr: 'كلية أصول الدين',
        nameEn: 'Faculty of Usul al-Din',
        programs: [{ nameAr: 'أصول الدين', nameEn: 'Foundations of Religion', degreeCode: 'bachelor', credits: 132 }],
      },
    ],
  },
  {
    nameAr: 'جامعة النجاح الوطنية - نابلس',
    nameEn: 'An-Najah National University',
    sourceNote: 'Official academic catalog — An-Najah National University (najah.edu)',
    colleges: [
      {
        nameAr: 'كلية الطب البشري والعلوم الطبية المساندة',
        nameEn: 'Faculty of Medicine and Allied Medical Sciences',
        programs: [
          { nameAr: 'الطب البشري', nameEn: 'Human Medicine', degreeCode: 'bachelor', credits: 240, demoProgIdx: 2 },
          { nameAr: 'العلوم الطبية المخبرية', nameEn: 'Medical Laboratory Sciences', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'التصوير الطبي', nameEn: 'Medical Imaging', degreeCode: 'bachelor', credits: 140 },
        ],
      },
      {
        nameAr: 'كلية التمريض',
        nameEn: 'Faculty of Nursing',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140, demoProgIdx: 3 },
          { nameAr: 'القبالة', nameEn: 'Midwifery', degreeCode: 'bachelor', credits: 138 },
        ],
      },
      {
        nameAr: 'كلية طب وجراحة الفم والأسنان',
        nameEn: 'Faculty of Dentistry',
        programs: [{ nameAr: 'طب وجراحة الفم والأسنان', nameEn: 'Doctor of Dental Surgery', degreeCode: 'bachelor', credits: 190 }],
      },
      {
        nameAr: 'كلية الصيدلة',
        nameEn: 'Faculty of Pharmacy',
        programs: [
          { nameAr: 'الصيدلة', nameEn: 'Pharmacy', degreeCode: 'bachelor', credits: 160 },
          { nameAr: 'دكتور صيدلي', nameEn: 'Doctor of Pharmacy (PharmD)', degreeCode: 'bachelor', credits: 185 },
        ],
      },
      {
        nameAr: 'كلية الهندسة وتكنولوجيا المعلومات',
        nameEn: 'Faculty of Engineering and Information Technology',
        programs: [
          { nameAr: 'هندسة الحاسوب', nameEn: 'Computer Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة المعمارية', nameEn: 'Architectural Engineering', degreeCode: 'bachelor', credits: 165 },
          { nameAr: 'الهندسة المدنية', nameEn: 'Civil Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة الصناعية', nameEn: 'Industrial Engineering', degreeCode: 'bachelor', credits: 160 },
        ],
      },
      {
        nameAr: 'كلية تكنولوجيا المعلومات والذكاء الاصطناعي',
        nameEn: 'Faculty of Information Technology and Artificial Intelligence',
        programs: [
          { nameAr: 'علم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'الذكاء الاصطناعي وعلم البيانات', nameEn: 'Artificial Intelligence and Data Science', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'الأمن السيبراني', nameEn: 'Cybersecurity', degreeCode: 'bachelor', credits: 134 },
        ],
      },
      {
        nameAr: 'كلية الأعمال والاتصال',
        nameEn: 'Faculty of Business and Communication',
        programs: [
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'العلوم المالية والمصرفية', nameEn: 'Finance and Banking', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'العلاقات العامة والاتصال', nameEn: 'Public Relations and Communication', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية العلوم',
        nameEn: 'Faculty of Science',
        programs: [
          { nameAr: 'الرياضيات', nameEn: 'Mathematics', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الكيمياء', nameEn: 'Chemistry', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الفيزياء', nameEn: 'Physics', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية العلوم الإنسانية والتربوية',
        nameEn: 'Faculty of Humanities and Educational Sciences',
        programs: [
          { nameAr: 'اللغة العربية وآدابها', nameEn: 'Arabic Language and Literature', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'اللغة الإنجليزية وآدابها', nameEn: 'English Language and Literature', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'معلم المرحلة الأساسية الدنيا', nameEn: 'Lower Basic Stage Teacher Education', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية القانون والعلوم السياسية',
        nameEn: 'Faculty of Law and Political Science',
        programs: [
          { nameAr: 'القانون', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 },
          { nameAr: 'العلوم السياسية', nameEn: 'Political Science', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الشريعة',
        nameEn: 'Faculty of Sharia',
        programs: [{ nameAr: 'الفقه والتشريع', nameEn: 'Islamic Jurisprudence and Legislation', degreeCode: 'bachelor', credits: 132 }],
      },
      {
        nameAr: 'كلية الفنون الجميلة',
        nameEn: 'Faculty of Fine Arts',
        programs: [
          { nameAr: 'التصميم الجرافيكي', nameEn: 'Graphic Design', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التصميم الداخلي', nameEn: 'Interior Design', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الطب البيطري والهندسة الزراعية',
        nameEn: 'Faculty of Veterinary Medicine and Agricultural Engineering',
        programs: [
          { nameAr: 'الطب البيطري', nameEn: 'Veterinary Medicine', degreeCode: 'bachelor', credits: 170 },
          { nameAr: 'الإنتاج النباتي ووقاية النبات', nameEn: 'Plant Production and Protection', degreeCode: 'bachelor', credits: 136 },
        ],
      },
      {
        nameAr: 'كلية الدراسات العليا',
        nameEn: 'Faculty of Graduate Studies',
        programs: [
          { nameAr: 'ماجستير هندسة البرمجيات', nameEn: 'MSc Software Engineering', degreeCode: 'master', credits: 36 },
          { nameAr: 'ماجستير الإدارة الهندسية', nameEn: 'MSc Engineering Management', degreeCode: 'master', credits: 36 },
        ],
      },
      {
        nameAr: 'كلية هشام حجاوي التكنولوجية',
        nameEn: 'Hisham Hijjawi College of Technology',
        programs: [
          { nameAr: 'دبلوم تطوير البرمجيات والويب', nameEn: 'Diploma in Software and Web Development', degreeCode: 'diploma', credits: 68 },
          { nameAr: 'دبلوم تكنولوجيا الطاقة المتجددة', nameEn: 'Diploma in Renewable Energy Technology', degreeCode: 'diploma', credits: 68 },
        ],
      },
    ],
  },
  {
    nameAr: 'جامعة بيرزيت - رام الله',
    nameEn: 'Birzeit University',
    sourceNote: 'Official academic catalog — Birzeit University (birzeit.edu)',
    colleges: [
      {
        nameAr: 'كلية الأعمال والاقتصاد',
        nameEn: 'Faculty of Business and Economics',
        programs: [
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 130, demoProgIdx: 4 },
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'التمويل والمصارف', nameEn: 'Finance and Banking', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'التسويق', nameEn: 'Marketing', degreeCode: 'bachelor', credits: 130 },
        ],
      },
      {
        nameAr: 'كلية الدراسات العليا والأبحاث',
        nameEn: 'Faculty of Graduate Studies and Research',
        programs: [
          { nameAr: 'إدارة الأعمال (MBA)', nameEn: 'Business Administration (MBA)', degreeCode: 'master', credits: 36, demoProgIdx: 5 },
          { nameAr: 'ماجستير الحوسبة', nameEn: 'Master in Computing', degreeCode: 'master', credits: 36 },
        ],
      },
      {
        nameAr: 'كلية الهندسة والتكنولوجيا',
        nameEn: 'Faculty of Engineering and Technology',
        programs: [
          { nameAr: 'علم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'هندسة أنظمة الحاسوب', nameEn: 'Computer Systems Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة الكهربائية', nameEn: 'Electrical Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة المدنية', nameEn: 'Civil Engineering', degreeCode: 'bachelor', credits: 162 },
        ],
      },
      {
        nameAr: 'كلية العلوم',
        nameEn: 'Faculty of Science',
        programs: [
          { nameAr: 'الرياضيات', nameEn: 'Mathematics', degreeCode: 'bachelor', credits: 128 },
          { nameAr: 'الفيزياء', nameEn: 'Physics', degreeCode: 'bachelor', credits: 128 },
          { nameAr: 'الكيمياء', nameEn: 'Chemistry', degreeCode: 'bachelor', credits: 128 },
          { nameAr: 'الأحياء والكيمياء الحيوية', nameEn: 'Biology and Biochemistry', degreeCode: 'bachelor', credits: 128 },
        ],
      },
      {
        nameAr: 'كلية الآداب',
        nameEn: 'Faculty of Arts',
        programs: [
          { nameAr: 'اللغة العربية وآدابها', nameEn: 'Arabic Language and Literature', degreeCode: 'bachelor', credits: 126 },
          { nameAr: 'اللغة الإنجليزية وآدابها', nameEn: 'English Language and Literature', degreeCode: 'bachelor', credits: 126 },
          { nameAr: 'الإعلام', nameEn: 'Media Studies', degreeCode: 'bachelor', credits: 126 },
        ],
      },
      {
        nameAr: 'كلية الحقوق والإدارة العامة',
        nameEn: 'Faculty of Law and Public Administration',
        programs: [
          { nameAr: 'الحقوق', nameEn: 'Law', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'الإدارة العامة', nameEn: 'Public Administration', degreeCode: 'bachelor', credits: 128 },
        ],
      },
      {
        nameAr: 'كلية الصيدلة والتمريض والمهن الصحية',
        nameEn: 'Faculty of Pharmacy, Nursing and Health Professions',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'دكتور صيدلي', nameEn: 'Doctor of Pharmacy (PharmD)', degreeCode: 'bachelor', credits: 185 },
          { nameAr: 'التغذية والحمية', nameEn: 'Nutrition and Dietetics', degreeCode: 'bachelor', credits: 136 },
        ],
      },
      {
        nameAr: 'كلية التربية',
        nameEn: 'Faculty of Education',
        programs: [{ nameAr: 'التربية الابتدائية', nameEn: 'Elementary Education', degreeCode: 'bachelor', credits: 128 }],
      },
      {
        nameAr: 'كلية الفنون والموسيقى والتصميم',
        nameEn: 'Faculty of Art, Music and Design',
        programs: [
          { nameAr: 'التصميم', nameEn: 'Design', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الفنون البصرية المعاصرة', nameEn: 'Contemporary Visual Art', degreeCode: 'bachelor', credits: 132 },
        ],
      },
    ],
  },
  {
    nameAr: 'الكلية الجامعية للعلوم التطبيقية - غزة',
    nameEn: 'University College of Applied Sciences - Gaza',
    sourceNote: 'Official academic catalog — UCAS Gaza (ucas.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية العلوم الإدارية والمالية',
        nameEn: 'Faculty of Administrative and Financial Sciences',
        programs: [
          { nameAr: 'التسويق الرقمي', nameEn: 'Digital Marketing', degreeCode: 'diploma', credits: 66, demoProgIdx: 6 },
          { nameAr: 'المحاسبة التطبيقية', nameEn: 'Applied Accounting', degreeCode: 'diploma', credits: 66 },
          { nameAr: 'الأعمال الإلكترونية', nameEn: 'E-Business', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية تكنولوجيا المعلومات',
        nameEn: 'Faculty of Information Technology',
        programs: [
          { nameAr: 'هندسة أمن المعلومات السيبراني', nameEn: 'Information Security Engineering', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'تطوير البرمجيات وقواعد البيانات', nameEn: 'Software and Database Development', degreeCode: 'diploma', credits: 68 },
        ],
      },
      {
        nameAr: 'كلية الهندسة والنظم الذكية',
        nameEn: 'Faculty of Engineering and Smart Systems',
        programs: [
          { nameAr: 'هندسة التخطيط الحضري والعمارة', nameEn: 'Architecture and Urban Planning', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة المساحية والمدنية', nameEn: 'Civil and Surveying Engineering', degreeCode: 'diploma', credits: 70 },
        ],
      },
      {
        nameAr: 'كلية العلوم الصحية والتمريض',
        nameEn: 'Faculty of Health Sciences and Nursing',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'التخدير والإنعاش', nameEn: 'Anesthesia and Resuscitation', degreeCode: 'diploma', credits: 72 },
        ],
      },
    ],
  },
  {
    nameAr: 'جامعة الأقصى - غزة',
    nameEn: 'Al-Aqsa University - Gaza',
    sourceNote: 'Official academic catalog — Al-Aqsa University (alaqsa.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية مجتمع الأقصى للدراسات المتوسطة',
        nameEn: 'Al-Aqsa Community College for Intermediate Studies',
        programs: [
          { nameAr: 'التصميم الجرافيكي', nameEn: 'Graphic Design', degreeCode: 'diploma', credits: 66, demoProgIdx: 7 },
          { nameAr: 'البرمجة وقواعد البيانات', nameEn: 'Programming and Databases', degreeCode: 'diploma', credits: 68 },
          { nameAr: 'السكرتارية وإدارة المكاتب', nameEn: 'Secretarial and Office Management', degreeCode: 'diploma', credits: 66 },
        ],
      },
      {
        nameAr: 'كلية الإدارة والتمويل',
        nameEn: 'Faculty of Management and Finance',
        programs: [
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'نظم المعلومات الإدارية', nameEn: 'Management Information Systems', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الإدارة المالية والمصرفية', nameEn: 'Finance and Banking', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الحاسبات وتكنولوجيا المعلومات',
        nameEn: 'Faculty of Computing and Information Technology',
        programs: [
          { nameAr: 'علم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'تكنولوجيا المعلومات التطبيقية', nameEn: 'Applied Information Technology', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'تكنولوجيا الشبكات والهواتف النقالة', nameEn: 'Networking and Mobile Technology', degreeCode: 'bachelor', credits: 136 },
        ],
      },
      {
        nameAr: 'كلية العلوم الطبية',
        nameEn: 'Faculty of Medical Sciences',
        programs: [
          { nameAr: 'العلوم الطبية المخبرية', nameEn: 'Medical Laboratory Sciences', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 142 },
        ],
      },
      {
        nameAr: 'كلية التربية',
        nameEn: 'Faculty of Education',
        programs: [
          { nameAr: 'الإرشاد النفسي والتوجيه التربوي', nameEn: 'Psychological Counseling and Educational Guidance', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التعليم الأساسي', nameEn: 'Elementary Education', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'تعليم العلوم والرياضيات', nameEn: 'Science and Mathematics Education', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الآداب والعلوم الإنسانية',
        nameEn: 'Faculty of Arts and Human Sciences',
        programs: [
          { nameAr: 'اللغة العربية وآدابها', nameEn: 'Arabic Language and Literature', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'اللغة الإنجليزية وآدابها', nameEn: 'English Language and Literature', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التاريخ والجغرافيا', nameEn: 'History and Geography', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية العلوم التطبيقية',
        nameEn: 'Faculty of Applied Sciences',
        programs: [
          { nameAr: 'الرياضيات', nameEn: 'Mathematics', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الفيزياء', nameEn: 'Physics', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الكيمياء', nameEn: 'Chemistry', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الأحياء (العلوم الحياتية)', nameEn: 'Biology', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الإعلام',
        nameEn: 'Faculty of Media',
        programs: [
          { nameAr: 'الصحافة والنشر', nameEn: 'Journalism and Publishing', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'العلاقات العامة والإعلان', nameEn: 'Public Relations and Advertising', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الفنون الجميلة',
        nameEn: 'Faculty of Fine Arts',
        programs: [
          { nameAr: 'الفنون التشكيلية والتصميم الجرافيكي', nameEn: 'Fine Arts and Graphic Design', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الديكور والتصميم الداخلي', nameEn: 'Interior Design and Decoration', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية التربية البدنية والرياضة',
        nameEn: 'Faculty of Physical Education and Sports',
        programs: [{ nameAr: 'التربية البدنية والرياضية', nameEn: 'Physical Education and Sports', degreeCode: 'bachelor', credits: 132 }],
      },
    ],
  },
  {
    nameAr: 'جامعة الأزهر - غزة',
    nameEn: 'Al-Azhar University - Gaza',
    sourceNote: 'Official academic catalog — Al-Azhar University Gaza (alazhar.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية طب فلسطين',
        nameEn: 'Faculty of Medicine',
        programs: [{ nameAr: 'الطب البشري', nameEn: 'Human Medicine', degreeCode: 'bachelor', credits: 240 }],
      },
      {
        nameAr: 'كلية الدكتور حيدر عبد الشافي لطب الفم والأسنان',
        nameEn: 'Faculty of Dentistry',
        programs: [{ nameAr: 'طب وجراحة الفم والأسنان', nameEn: 'Dentistry', degreeCode: 'bachelor', credits: 190 }],
      },
      {
        nameAr: 'كلية الصيدلة',
        nameEn: 'Faculty of Pharmacy',
        programs: [{ nameAr: 'الصيدلة', nameEn: 'Pharmacy', degreeCode: 'bachelor', credits: 160 }],
      },
      {
        nameAr: 'كلية العلوم الطبية التطبيقية',
        nameEn: 'Faculty of Applied Medical Sciences',
        programs: [
          { nameAr: 'الطب المخبري', nameEn: 'Laboratory Medicine', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'العلاج الطبيعي', nameEn: 'Physical Therapy', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
        ],
      },
      {
        nameAr: 'كلية الهندسة وتكنولوجيا المعلومات',
        nameEn: 'Faculty of Engineering and Information Technology',
        programs: [
          { nameAr: 'هندسة الحاسوب والاتصالات', nameEn: 'Computer and Communications Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'تكنولوجيا المعلومات', nameEn: 'Information Technology', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'هندسة الميكاترونكس', nameEn: 'Mechatronics Engineering', degreeCode: 'bachelor', credits: 162 },
        ],
      },
      {
        nameAr: 'كلية العلوم',
        nameEn: 'Faculty of Science',
        programs: [
          { nameAr: 'الرياضيات', nameEn: 'Mathematics', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الكيمياء', nameEn: 'Chemistry', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الأحياء', nameEn: 'Biology', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الزراعة والبيئة',
        nameEn: 'Faculty of Agriculture and Environment',
        programs: [{ nameAr: 'علوم الأغذية والتكنولوجيا الزراعية', nameEn: 'Food Science and Agricultural Technology', degreeCode: 'bachelor', credits: 136 }],
      },
      {
        nameAr: 'كلية الاقتصاد والعلوم الإدارية',
        nameEn: 'Faculty of Economics and Administrative Sciences',
        programs: [
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الحقوق',
        nameEn: 'Faculty of Law',
        programs: [{ nameAr: 'الحقوق', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 }],
      },
      {
        nameAr: 'كلية الآداب والعلوم الإنسانية',
        nameEn: 'Faculty of Arts and Human Sciences',
        programs: [
          { nameAr: 'اللغة الإنجليزية', nameEn: 'English Language', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'علم النفس', nameEn: 'Psychology', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية التربية',
        nameEn: 'Faculty of Education',
        programs: [{ nameAr: 'تكنولوجيا التعليم', nameEn: 'Educational Technology', degreeCode: 'bachelor', credits: 132 }],
      },
      {
        nameAr: 'كلية الشريعة',
        nameEn: 'Faculty of Sharia',
        programs: [{ nameAr: 'الشريعة الإسلامية', nameEn: 'Islamic Sharia', degreeCode: 'bachelor', credits: 132 }],
      },
    ],
  },
  {
    nameAr: 'جامعة القدس - أبو ديس',
    nameEn: 'Al-Quds University',
    sourceNote: 'Official academic catalog — Al-Quds University (alquds.edu)',
    colleges: [
      {
        nameAr: 'كلية الطب البشري',
        nameEn: 'Faculty of Medicine',
        programs: [{ nameAr: 'الطب البشري', nameEn: 'Human Medicine', degreeCode: 'bachelor', credits: 240 }],
      },
      {
        nameAr: 'كلية طب الأسنان',
        nameEn: 'Faculty of Dentistry',
        programs: [{ nameAr: 'طب وجراحة الفم والأسنان', nameEn: 'Dentistry', degreeCode: 'bachelor', credits: 190 }],
      },
      {
        nameAr: 'كلية الصيدلة',
        nameEn: 'Faculty of Pharmacy',
        programs: [{ nameAr: 'الصيدلة', nameEn: 'Pharmacy', degreeCode: 'bachelor', credits: 162 }],
      },
      {
        nameAr: 'كلية المهن الصحية',
        nameEn: 'Faculty of Health Professions',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'العلاج الطبيعي', nameEn: 'Physical Therapy', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'التصوير الطبي', nameEn: 'Medical Imaging', degreeCode: 'bachelor', credits: 138 },
        ],
      },
      {
        nameAr: 'كلية نجاد زعني للهندسة',
        nameEn: 'Najjad Zeenni Faculty of Engineering',
        programs: [
          { nameAr: 'هندسة الحاسوب', nameEn: 'Computer Engineering', degreeCode: 'bachelor', credits: 160 },
          { nameAr: 'الهندسة المعمارية', nameEn: 'Architectural Engineering', degreeCode: 'bachelor', credits: 165 },
          { nameAr: 'هندسة الإلكترونيات', nameEn: 'Electronics Engineering', degreeCode: 'bachelor', credits: 160 },
        ],
      },
      {
        nameAr: 'كلية العلوم والتقنية',
        nameEn: 'Faculty of Science and Technology',
        programs: [
          { nameAr: 'علم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الرياضيات', nameEn: 'Mathematics', degreeCode: 'bachelor', credits: 128 },
          { nameAr: 'الكيمياء الصناعية', nameEn: 'Industrial Chemistry', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الأعمال والاقتصاد',
        nameEn: 'Faculty of Business and Economics',
        programs: [
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 128 },
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 128 },
          { nameAr: 'التمويل والمصارف', nameEn: 'Finance and Banking', degreeCode: 'bachelor', credits: 128 },
        ],
      },
      {
        nameAr: 'كلية الحقوق',
        nameEn: 'Faculty of Law',
        programs: [{ nameAr: 'الحقوق', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 }],
      },
      {
        nameAr: 'كلية الآداب',
        nameEn: 'Faculty of Arts',
        programs: [
          { nameAr: 'اللغة العربية وآدابها', nameEn: 'Arabic Language', degreeCode: 'bachelor', credits: 128 },
          { nameAr: 'اللغة الإنجليزية', nameEn: 'English Language', degreeCode: 'bachelor', credits: 128 },
        ],
      },
      {
        nameAr: 'كلية الصحة العامة',
        nameEn: 'Faculty of Public Health',
        programs: [{ nameAr: 'ماجستير الصحة العامة', nameEn: 'Master of Public Health (MPH)', degreeCode: 'master', credits: 36 }],
      },
      {
        nameAr: 'كلية القرآن والدراسات الإسلامية',
        nameEn: 'Faculty of Quran and Islamic Studies',
        programs: [{ nameAr: 'الدراسات الإسلامية', nameEn: 'Islamic Studies', degreeCode: 'bachelor', credits: 128 }],
      },
    ],
  },
  {
    nameAr: 'جامعة الخليل',
    nameEn: 'Hebron University',
    sourceNote: 'Official academic catalog — Hebron University (hebron.edu)',
    colleges: [
      {
        nameAr: 'كلية تكنولوجيا المعلومات',
        nameEn: 'Faculty of Information Technology',
        programs: [
          { nameAr: 'علم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'تكنولوجيا المعلومات', nameEn: 'Information Technology', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الوسائط المتعددة', nameEn: 'Multimedia Technology', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الشؤون المالية والإدارية',
        nameEn: 'Faculty of Finance and Management',
        programs: [
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التسويق', nameEn: 'Marketing', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية التمريض والقبالة',
        nameEn: 'Faculty of Nursing and Midwifery',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'القبالة', nameEn: 'Midwifery', degreeCode: 'bachelor', credits: 138 },
        ],
      },
      {
        nameAr: 'كلية الصيدلة والعلوم الطبية',
        nameEn: 'Faculty of Pharmacy and Medical Sciences',
        programs: [
          { nameAr: 'الصيدلة', nameEn: 'Pharmacy', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'العلوم الطبية المخبرية', nameEn: 'Medical Laboratory Sciences', degreeCode: 'bachelor', credits: 140 },
        ],
      },
      {
        nameAr: 'كلية العلوم والتكنولوجيا',
        nameEn: 'Faculty of Science and Technology',
        programs: [
          { nameAr: 'الرياضيات', nameEn: 'Mathematics', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'الكيمياء', nameEn: 'Chemistry', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'الأحياء والتكنولوجيا الحيوية', nameEn: 'Biology and Biotechnology', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الآداب',
        nameEn: 'Faculty of Arts',
        programs: [
          { nameAr: 'اللغة العربية', nameEn: 'Arabic Language', degreeCode: 'bachelor', credits: 128 },
          { nameAr: 'اللغة الإنجليزية', nameEn: 'English Language', degreeCode: 'bachelor', credits: 128 },
          { nameAr: 'الإعلام', nameEn: 'Media', degreeCode: 'bachelor', credits: 128 },
        ],
      },
      {
        nameAr: 'كلية التربية',
        nameEn: 'Faculty of Education',
        programs: [
          { nameAr: 'معلم المرحلة الأساسية', nameEn: 'Basic Stage Education', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'الإرشاد النفسي', nameEn: 'Psychological Counseling', degreeCode: 'bachelor', credits: 130 },
        ],
      },
      {
        nameAr: 'كلية الشريعة والدراسات الإسلامية',
        nameEn: 'Faculty of Sharia and Islamic Studies',
        programs: [{ nameAr: 'الفقه والتشريع', nameEn: 'Jurisprudence and Legislation', degreeCode: 'bachelor', credits: 132 }],
      },
      {
        nameAr: 'كلية الحقوق والعلوم السياسية',
        nameEn: 'Faculty of Law and Political Science',
        programs: [{ nameAr: 'الحقوق', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 }],
      },
      {
        nameAr: 'كلية الزراعة',
        nameEn: 'Faculty of Agriculture',
        programs: [{ nameAr: 'الإنتاج النباتي والتغذية', nameEn: 'Plant Production and Nutrition', degreeCode: 'bachelor', credits: 136 }],
      },
    ],
  },
  {
    nameAr: 'جامعة بوليتكنك فلسطين - الخليل',
    nameEn: 'Palestine Polytechnic University',
    sourceNote: 'Official academic catalog — Palestine Polytechnic University (ppu.edu)',
    colleges: [
      {
        nameAr: 'كلية تكنولوجيا المعلومات وهندسة الحاسوب',
        nameEn: 'College of IT and Computer Engineering',
        programs: [
          { nameAr: 'هندسة أنظمة الحاسوب', nameEn: 'Computer Systems Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'علم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'الأمن السيبراني', nameEn: 'Cybersecurity', degreeCode: 'bachelor', credits: 134 },
        ],
      },
      {
        nameAr: 'كلية الهندسة والتكنولوجيا',
        nameEn: 'College of Engineering and Technology',
        programs: [
          { nameAr: 'الهندسة المدنية والمعمارية', nameEn: 'Civil and Architectural Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة الميكانيكية', nameEn: 'Mechanical Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'هندسة الكهرباء والطاقة', nameEn: 'Electrical and Energy Engineering', degreeCode: 'bachelor', credits: 162 },
        ],
      },
      {
        nameAr: 'كلية العلوم الإدارية ونظم المعلومات',
        nameEn: 'College of Administrative Sciences and Informatics',
        programs: [
          { nameAr: 'نظم المعلومات الإدارية', nameEn: 'Management Information Systems', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التسويق الإلكتروني', nameEn: 'Digital Marketing', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الطب وعلوم الصحة',
        nameEn: 'College of Medicine and Health Sciences',
        programs: [{ nameAr: 'الطب البشري', nameEn: 'Human Medicine', degreeCode: 'bachelor', credits: 240 }],
      },
      {
        nameAr: 'كلية طب الأسنان',
        nameEn: 'College of Dentistry',
        programs: [{ nameAr: 'طب الأسنان', nameEn: 'Dentistry', degreeCode: 'bachelor', credits: 190 }],
      },
      {
        nameAr: 'كلية التمريض',
        nameEn: 'College of Nursing',
        programs: [{ nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 }],
      },
      {
        nameAr: 'كلية العلوم التطبيقية',
        nameEn: 'College of Applied Sciences',
        programs: [
          { nameAr: 'الرياضيات التطبيقية', nameEn: 'Applied Mathematics', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'الكيمياء التطبيقية', nameEn: 'Applied Chemistry', degreeCode: 'bachelor', credits: 130 },
        ],
      },
      {
        nameAr: 'كلية المهن التطبيقية',
        nameEn: 'College of Applied Professions',
        programs: [
          { nameAr: 'دبلوم تكنولوجيا الوسائط المتعددة', nameEn: 'Diploma in Multimedia Technology', degreeCode: 'diploma', credits: 68 },
          { nameAr: 'دبلوم الشبكات وصيانة الحاسوب', nameEn: 'Diploma in Networking and Computer Maintenance', degreeCode: 'diploma', credits: 68 },
        ],
      },
    ],
  },
  {
    nameAr: 'الجامعة العربية الأمريكية - جنين ورام الله',
    nameEn: 'Arab American University (AAUP)',
    sourceNote: 'Official academic catalog — Arab American University (aaup.edu)',
    colleges: [
      {
        nameAr: 'كلية الطب البشري',
        nameEn: 'Faculty of Medicine',
        programs: [{ nameAr: 'الطب البشري', nameEn: 'Human Medicine', degreeCode: 'bachelor', credits: 240 }],
      },
      {
        nameAr: 'كلية طب الأسنان',
        nameEn: 'Faculty of Dentistry',
        programs: [{ nameAr: 'طب وجراحة الفم والأسنان', nameEn: 'Dentistry', degreeCode: 'bachelor', credits: 190 }],
      },
      {
        nameAr: 'كلية التمريض',
        nameEn: 'Faculty of Nursing',
        programs: [{ nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 }],
      },
      {
        nameAr: 'كلية العلوم الطبية المساندة',
        nameEn: 'Faculty of Allied Medical Sciences',
        programs: [
          { nameAr: 'العلاج الطبيعي', nameEn: 'Physical Therapy', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'العلاج الوظيفي', nameEn: 'Occupational Therapy', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'علوم المختبرات الطبية', nameEn: 'Medical Laboratory Sciences', degreeCode: 'bachelor', credits: 140 },
        ],
      },
      {
        nameAr: 'كلية الهندسة',
        nameEn: 'Faculty of Engineering',
        programs: [
          { nameAr: 'هندسة الحاسوب', nameEn: 'Computer Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة المعمارية', nameEn: 'Architecture', degreeCode: 'bachelor', credits: 165 },
        ],
      },
      {
        nameAr: 'كلية تكنولوجيا المعلومات',
        nameEn: 'Faculty of Information Technology',
        programs: [
          { nameAr: 'علم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'هندسة البرمجيات', nameEn: 'Software Engineering', degreeCode: 'bachelor', credits: 136 },
        ],
      },
      {
        nameAr: 'كلية الذكاء الاصطناعي وعلم البيانات',
        nameEn: 'Faculty of Artificial Intelligence and Data Science',
        programs: [{ nameAr: 'علم البيانات والذكاء الاصطناعي', nameEn: 'Data Science and Artificial Intelligence', degreeCode: 'bachelor', credits: 134 }],
      },
      {
        nameAr: 'كلية الأعمال',
        nameEn: 'Faculty of Business',
        programs: [
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التسويق الرقمي', nameEn: 'Digital Marketing', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'العلوم المالية والمصرفية', nameEn: 'Finance and Banking', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الحقوق',
        nameEn: 'Faculty of Law',
        programs: [{ nameAr: 'القانون', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 }],
      },
      {
        nameAr: 'كلية الآداب والتربية',
        nameEn: 'Faculty of Arts and Education',
        programs: [{ nameAr: 'اللغة الإنجليزية والاتصال', nameEn: 'English Language and Communication', degreeCode: 'bachelor', credits: 132 }],
      },
      {
        nameAr: 'كلية علوم الرياضة',
        nameEn: 'Faculty of Sport Sciences',
        programs: [{ nameAr: 'علوم الرياضة', nameEn: 'Sport Sciences', degreeCode: 'bachelor', credits: 132 }],
      },
    ],
  },
  {
    nameAr: 'جامعة فلسطين التقنية - خضوري (طولكرم)',
    nameEn: 'Palestine Technical University - Kadoorie',
    sourceNote: 'Official academic catalog — PTUK (ptuk.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية الهندسة والتكنولوجيا',
        nameEn: 'Faculty of Engineering and Technology',
        programs: [
          { nameAr: 'هندسة الحاسوب', nameEn: 'Computer Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة الكهربائية', nameEn: 'Electrical Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'هندسة الميكاترونكس', nameEn: 'Mechatronics Engineering', degreeCode: 'bachelor', credits: 162 },
        ],
      },
      {
        nameAr: 'كلية تكنولوجيا المعلومات والذكاء الاصطناعي',
        nameEn: 'Faculty of Information Technology and AI',
        programs: [
          { nameAr: 'الحوسبة التطبيقية', nameEn: 'Applied Computing', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'علم الحاسوب والذكاء الاصطناعي', nameEn: 'Computer Science and AI', degreeCode: 'bachelor', credits: 134 },
        ],
      },
      {
        nameAr: 'كلية العلوم التطبيقية',
        nameEn: 'Faculty of Applied Sciences',
        programs: [
          { nameAr: 'الرياضيات التطبيقية', nameEn: 'Applied Mathematics', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'الكيمياء التطبيقية', nameEn: 'Applied Chemistry', degreeCode: 'bachelor', credits: 130 },
        ],
      },
      {
        nameAr: 'كلية الهندسة الزراعية',
        nameEn: 'Faculty of Agricultural Engineering',
        programs: [{ nameAr: 'البستنة والإرشاد الزراعي', nameEn: 'Horticulture and Agricultural Extension', degreeCode: 'bachelor', credits: 136 }],
      },
      {
        nameAr: 'كلية الأعمال والاقتصاد',
        nameEn: 'Faculty of Business and Economics',
        programs: [
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الإدارة المالية والمصرفية', nameEn: 'Finance and Banking', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الآداب والعلوم التربوية',
        nameEn: 'Faculty of Arts and Educational Sciences',
        programs: [{ nameAr: 'الإعلام التكنولوجي', nameEn: 'Technological Media', degreeCode: 'bachelor', credits: 132 }],
      },
      {
        nameAr: 'كلية التربية البدنية وعلوم الرياضة',
        nameEn: 'Faculty of Physical Education and Sport Sciences',
        programs: [{ nameAr: 'التربية البدنية وعلوم الرياضة', nameEn: 'Physical Education and Sport Sciences', degreeCode: 'bachelor', credits: 132 }],
      },
      {
        nameAr: 'كلية فلسطين التقنية للدبلوم المتوسط',
        nameEn: 'Palestine Technical College (Diploma)',
        programs: [{ nameAr: 'دبلوم البرمجة وقواعد البيانات', nameEn: 'Diploma in Programming and Databases', degreeCode: 'diploma', credits: 68 }],
      },
    ],
  },
  {
    nameAr: 'جامعة القدس المفتوحة',
    nameEn: 'Al-Quds Open University',
    sourceNote: 'Official academic catalog — Al-Quds Open University (qou.edu)',
    colleges: [
      {
        nameAr: 'كلية التكنولوجيا والعلوم التطبيقية',
        nameEn: 'Faculty of Technology and Applied Sciences',
        programs: [
          { nameAr: 'أنظمة المعلومات الحاسوبية', nameEn: 'Computer Information Systems', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'تكنولوجيا المعلومات والاتصالات', nameEn: 'Information and Communications Technology', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية العلوم الإدارية والاقتصادية',
        nameEn: 'Faculty of Administrative and Economic Sciences',
        programs: [
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التسويق', nameEn: 'Marketing', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الآداب',
        nameEn: 'Faculty of Arts',
        programs: [
          { nameAr: 'اللغة العربية وآدابها', nameEn: 'Arabic Language and Literature', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'اللغة الإنجليزية وآدابها', nameEn: 'English Language and Literature', degreeCode: 'bachelor', credits: 130 },
        ],
      },
      {
        nameAr: 'كلية العلوم التربوية',
        nameEn: 'Faculty of Educational Sciences',
        programs: [
          { nameAr: 'التعليم الأساسي', nameEn: 'Elementary Education', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الإرشاد والصحة النفسية', nameEn: 'Counseling and Mental Health', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية التنمية الاجتماعية والأسرية',
        nameEn: 'Faculty of Social and Family Development',
        programs: [{ nameAr: 'الخدمة الاجتماعية', nameEn: 'Social Work', degreeCode: 'bachelor', credits: 132 }],
      },
      {
        nameAr: 'كلية الإعلام',
        nameEn: 'Faculty of Media',
        programs: [{ nameAr: 'الإعلام الجديد', nameEn: 'New Media', degreeCode: 'bachelor', credits: 132 }],
      },
    ],
  },
  {
    nameAr: 'جامعة بيت لحم',
    nameEn: 'Bethlehem University',
    sourceNote: 'Official academic catalog — Bethlehem University (bethlehem.edu)',
    colleges: [
      {
        nameAr: 'كلية الآداب',
        nameEn: 'Faculty of Arts',
        programs: [
          { nameAr: 'اللغة الإنجليزية', nameEn: 'English Language', degreeCode: 'bachelor', credits: 126 },
          { nameAr: 'اللغة العربية', nameEn: 'Arabic Language', degreeCode: 'bachelor', credits: 126 },
        ],
      },
      {
        nameAr: 'كلية إدارة الأعمال',
        nameEn: 'Faculty of Business Administration',
        programs: [
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 128 },
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 128 },
        ],
      },
      {
        nameAr: 'كلية التمريض والعلوم الصحية',
        nameEn: 'Faculty of Nursing and Health Sciences',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'العلاج الطبيعي', nameEn: 'Physical Therapy', degreeCode: 'bachelor', credits: 140 },
        ],
      },
      {
        nameAr: 'كلية العلوم',
        nameEn: 'Faculty of Science',
        programs: [
          { nameAr: 'علم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'الرياضيات', nameEn: 'Mathematics', degreeCode: 'bachelor', credits: 126 },
        ],
      },
      {
        nameAr: 'كلية التربية',
        nameEn: 'Faculty of Education',
        programs: [{ nameAr: 'التربية الابتدائية', nameEn: 'Elementary Education', degreeCode: 'bachelor', credits: 128 }],
      },
    ],
  },
  {
    nameAr: 'جامعة فلسطين - غزة',
    nameEn: 'University of Palestine - Gaza',
    slug: 'university-of-palestine-gaza',
    region: 'gaza',
    city: 'Al-Zahra, Gaza',
    officialWebsite: 'https://www.up.edu.ps',
    sourceNote: 'Official academic catalog — University of Palestine (up.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية هندسة البرمجيات والذكاء الاصطناعي',
        nameEn: 'Faculty of Software Engineering and Artificial Intelligence',
        programs: [
          { nameAr: 'هندسة البرمجيات', nameEn: 'Software Engineering', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'الذكاء الاصطناعي والنظم الذكية', nameEn: 'Artificial Intelligence and Smart Systems', degreeCode: 'bachelor', credits: 136 },
        ],
      },
      {
        nameAr: 'كلية تكنولوجيا المعلومات',
        nameEn: 'Faculty of Information Technology',
        programs: [
          { nameAr: 'تكنولوجيا المعلومات', nameEn: 'Information Technology', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'نظم المعلومات الحاسوبية', nameEn: 'Computer Information Systems', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الهندسة التطبيقية والتخطيط العمراني',
        nameEn: 'Faculty of Applied Engineering and Urban Planning',
        programs: [
          { nameAr: 'الهندسة المدنية', nameEn: 'Civil Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'هندسة العمارة والتخطيط العمراني', nameEn: 'Architecture and Urban Planning', degreeCode: 'bachelor', credits: 165 },
        ],
      },
      {
        nameAr: 'كلية طب وجراحة الفم والأسنان',
        nameEn: 'Faculty of Dentistry',
        programs: [{ nameAr: 'طب وجراحة الفم والأسنان', nameEn: 'Dentistry', degreeCode: 'bachelor', credits: 190 }],
      },
      {
        nameAr: 'كلية إدارة المال والأعمال',
        nameEn: 'Faculty of Finance and Business Administration',
        programs: [
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية القانون والممارسة القضائية',
        nameEn: 'Faculty of Law and Judicial Practice',
        programs: [{ nameAr: 'القانون', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 }],
      },
      {
        nameAr: 'كلية الإعلام والاتصال',
        nameEn: 'Faculty of Media and Communication',
        programs: [{ nameAr: 'الصحافة والإعلام الرقمي', nameEn: 'Digital Journalism and Media', degreeCode: 'bachelor', credits: 132 }],
      },
    ],
  },
];

export const PALESTINIAN_UNIVERSITIES: PalestinianUniversityDef[] = [
  ...CORE_PALESTINIAN_UNIVERSITIES,
  ...EXTENDED_PALESTINIAN_UNIVERSITIES,
];

export interface PalestinianCatalogSeedResult {
  countryId: number;
  universitiesInserted: number;
  collegesInserted: number;
  programsInserted: number;
  facultiesInserted: number;
  departmentsInserted: number;
  majorsInserted: number;
  academicProgramsInserted: number;
  sourcesInserted: number;
  demoProgramIds: number[];
  demoRefPlanIds: number[];
}

export function seedPalestinianCatalog(db: DatabaseSync): PalestinianCatalogSeedResult {
  const nowIso = new Date().toISOString();

  // 1. Ensure Palestine ('PS') country exists
  let psCountry = db.prepare("SELECT id FROM countries WHERE code = 'PS' LIMIT 1").get() as { id: number } | undefined;
  if (!psCountry) {
    const cr = db
      .prepare("INSERT INTO countries (code, name_ar, name_en, status) VALUES ('PS', 'فلسطين', 'Palestine', 'published')")
      .run();
    psCountry = { id: Number(cr.lastInsertRowid) };
  }

  // 2. Ensure degrees lookup
  const degMap = new Map<string, number>();
  for (const row of db.prepare('SELECT id, code FROM academic_degrees').all() as Array<{ id: number; code: string }>) {
    degMap.set(row.code, row.id);
  }

  let universitiesInserted = 0;
  let collegesInserted = 0;
  let programsInserted = 0;
  let facultiesInserted = 0;
  let departmentsInserted = 0;
  let majorsInserted = 0;
  let academicProgramsInserted = 0;
  let sourcesInserted = 0;

  const demoProgramIds: number[] = new Array(8).fill(0);
  const demoRefPlanIds: number[] = new Array(8).fill(0);

  for (const uniDef of PALESTINIAN_UNIVERSITIES) {
    const meta = UNIVERSITY_METADATA_BY_EN[uniDef.nameEn] ?? {
      slug: uniDef.slug ?? slugifyCatalogName(uniDef.nameEn),
      region: uniDef.region ?? 'west_bank',
      city: uniDef.city ?? '',
      governorateAr: uniDef.governorateAr ?? '',
      governorateEn: uniDef.governorateEn ?? '',
      institutionType: uniDef.institutionType ?? 'university',
      officialWebsite: uniDef.officialWebsite ?? '',
    };
    const uniVerificationStatus = uniDef.verificationStatus ?? 'verified';
    const uniVerifiedAt = uniVerificationStatus === 'verified' ? (uniDef.verifiedDate ?? '2026-12-17') : null;
    const uniSourceUrl = uniDef.sourceUrl ?? (meta.officialWebsite || null);
    const uniStatus = uniVerificationStatus === 'verified' ? 'published' : 'draft';
    const uniActive = uniVerificationStatus === 'verified' ? 1 : 0;

    let uniRow = db
      .prepare('SELECT id FROM universities WHERE LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?) LIMIT 1')
      .get(uniDef.nameAr, uniDef.nameEn) as { id: number } | undefined;
    if (!uniRow) {
      const ur = db
        .prepare(
          `INSERT INTO universities (
             country_id, name_ar, name_en, slug, region, city, governorate_ar, governorate_en,
             institution_type, official_website, source_url, verification_status, verified_at, is_active, source_note, status
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          psCountry.id,
          uniDef.nameAr,
          uniDef.nameEn,
          meta.slug,
          meta.region,
          meta.city,
          meta.governorateAr,
          meta.governorateEn,
          meta.institutionType,
          meta.officialWebsite,
          uniSourceUrl,
          uniVerificationStatus,
          uniVerifiedAt,
          uniActive,
          uniDef.sourceNote,
          uniStatus
        );
      uniRow = { id: Number(ur.lastInsertRowid) };
      universitiesInserted++;
    } else {
      db.prepare(
        `UPDATE universities
         SET slug = COALESCE(NULLIF(slug, ''), ?),
             region = ?,
             city = COALESCE(NULLIF(city, ''), ?),
             governorate_ar = CASE WHEN COALESCE(governorate_ar, '') = '' THEN ? ELSE governorate_ar END,
             governorate_en = CASE WHEN COALESCE(governorate_en, '') = '' THEN ? ELSE governorate_en END,
             institution_type = ?,
             official_website = COALESCE(NULLIF(official_website, ''), ?),
             source_url = COALESCE(NULLIF(source_url, ''), ?),
             verification_status = COALESCE(NULLIF(verification_status, ''), ?),
             verified_at = COALESCE(verified_at, ?),
             is_active = COALESCE(is_active, 1)
         WHERE id = ?`
      ).run(
        meta.slug,
        meta.region,
        meta.city,
        meta.governorateAr,
        meta.governorateEn,
        meta.institutionType,
        meta.officialWebsite,
        uniSourceUrl,
        uniVerificationStatus,
        uniVerifiedAt,
        uniRow.id
      );
    }

    for (const colDef of uniDef.colleges) {
      let colRow = db
        .prepare(
          'SELECT id FROM colleges WHERE university_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?)) LIMIT 1'
        )
        .get(uniRow.id, colDef.nameAr, colDef.nameEn) as { id: number } | undefined;
      if (!colRow) {
        const cr = db
          .prepare("INSERT INTO colleges (university_id, name_ar, name_en, status) VALUES (?, ?, ?, 'published')")
          .run(uniRow.id, colDef.nameAr, colDef.nameEn);
        colRow = { id: Number(cr.lastInsertRowid) };
        collegesInserted++;
      }

      // Sync matching Faculty record in the normalized faculties table
      const colVerificationStatus = colDef.verificationStatus ?? uniVerificationStatus;
      const colVerifiedAt = colVerificationStatus === 'verified' ? (uniDef.verifiedDate ?? '2026-12-17') : null;
      let facRow = db
        .prepare(
          'SELECT id FROM faculties WHERE university_id = ? AND (legacy_college_id = ? OR LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?)) LIMIT 1'
        )
        .get(uniRow.id, colRow.id, colDef.nameAr, colDef.nameEn) as { id: number } | undefined;
      if (!facRow) {
        const fr = db
          .prepare(
            `INSERT INTO faculties (
               university_id, legacy_college_id, name_ar, name_en, slug,
               verification_status, source_name, source_url, verified_at,
               is_active, status, created_at, updated_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            uniRow.id,
            colRow.id,
            colDef.nameAr,
            colDef.nameEn,
            slugifyCatalogName(`${meta.slug}-${colDef.nameEn}`),
            colVerificationStatus,
            uniDef.nameAr,
            uniSourceUrl,
            colVerifiedAt,
            colVerificationStatus === 'verified' ? 1 : 0,
            colVerificationStatus === 'verified' ? 'published' : 'draft',
            nowIso,
            nowIso
          );
        facRow = { id: Number(fr.lastInsertRowid) };
        facultiesInserted++;
      } else {
        db.prepare(
          `UPDATE faculties
           SET legacy_college_id = COALESCE(legacy_college_id, ?),
               verification_status = COALESCE(NULLIF(verification_status, ''), ?),
               source_name = COALESCE(NULLIF(source_name, ''), ?),
               source_url = COALESCE(NULLIF(source_url, ''), ?),
               verified_at = COALESCE(verified_at, ?)
           WHERE id = ?`
        ).run(colRow.id, colVerificationStatus, uniDef.nameAr, uniSourceUrl, colVerifiedAt, facRow.id);
      }

      for (const progDef of colDef.programs) {
        const degId = degMap.get(progDef.degreeCode);
        if (!degId) continue;

        let progRow = db
          .prepare(
            'SELECT id FROM programs WHERE college_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?)) LIMIT 1'
          )
          .get(colRow.id, progDef.nameAr, progDef.nameEn) as { id: number } | undefined;
        if (!progRow) {
          const pr = db
            .prepare("INSERT INTO programs (college_id, degree_id, name_ar, name_en, status) VALUES (?, ?, ?, ?, 'published')")
            .run(colRow.id, degId, progDef.nameAr, progDef.nameEn);
          progRow = { id: Number(pr.lastInsertRowid) };
          programsInserted++;
        }

        // Sync Department -> Major -> AcademicProgram -> AcademicProgramSource
        const deptInfo = resolveDepartmentForProgram(colDef, progDef);
        let deptRow = db
          .prepare(
            'SELECT id FROM departments WHERE faculty_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?)) LIMIT 1'
          )
          .get(facRow.id, deptInfo.nameAr, deptInfo.nameEn) as { id: number } | undefined;
        if (!deptRow) {
          const dr = db
            .prepare(
              `INSERT INTO departments (
                 faculty_id, name_ar, name_en, slug,
                 verification_status, source_url, verified_at,
                 is_active, status, created_at, updated_at
               )
               VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'published', ?, ?)`
            )
            .run(
              facRow.id,
              deptInfo.nameAr,
              deptInfo.nameEn,
              slugifyCatalogName(deptInfo.nameEn),
              colVerificationStatus,
              uniSourceUrl,
              colVerifiedAt,
              nowIso,
              nowIso
            );
          deptRow = { id: Number(dr.lastInsertRowid) };
          departmentsInserted++;
        }

        const progVerificationStatus = progDef.verificationStatus ?? colVerificationStatus;
        const progVerifiedAt = progVerificationStatus === 'verified' ? (uniDef.verifiedDate ?? '2026-12-17') : null;
        let majorRow = db
          .prepare(
            'SELECT id FROM majors WHERE department_id = ? AND (LOWER(TRIM(name_ar)) = LOWER(?) OR LOWER(TRIM(name_en)) = LOWER(?)) LIMIT 1'
          )
          .get(deptRow.id, progDef.nameAr, progDef.nameEn) as { id: number } | undefined;
        if (!majorRow) {
          const mr = db
            .prepare(
              `INSERT INTO majors (
                 department_id, name_ar, name_en, slug,
                 verification_status, source_name, source_url, verified_at,
                 is_active, status, created_at, updated_at
               )
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              deptRow.id,
              progDef.nameAr,
              progDef.nameEn,
              slugifyCatalogName(progDef.nameEn),
              progVerificationStatus,
              uniDef.nameAr,
              uniSourceUrl,
              progVerifiedAt,
              progVerificationStatus === 'verified' ? 1 : 0,
              progVerificationStatus === 'verified' ? 'published' : 'draft',
              nowIso,
              nowIso
            );
          majorRow = { id: Number(mr.lastInsertRowid) };
          majorsInserted++;
        }

        const defaultYears =
          progDef.studyYears ??
          (progDef.degreeCode === 'diploma'
            ? 2
            : progDef.degreeCode === 'master'
            ? 2
            : progDef.credits >= 220
            ? 6
            : progDef.credits >= 155
            ? 5
            : 4);

        let acadProgRow = db
          .prepare('SELECT id FROM academic_programs WHERE university_id = ? AND major_id = ? AND academic_degree_id = ? LIMIT 1')
          .get(uniRow.id, majorRow.id, degId) as { id: number } | undefined;
        if (!acadProgRow) {
          const apr = db
            .prepare(
              `INSERT INTO academic_programs
               (university_id, major_id, academic_degree_id, legacy_program_id, total_credits, study_years, language, verification_status, verified_at, is_active, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              uniRow.id,
              majorRow.id,
              degId,
              progRow.id,
              progDef.credits,
              defaultYears,
              progDef.language ?? 'ar',
              progVerificationStatus,
              progVerifiedAt,
              progVerificationStatus === 'verified' ? 1 : 0,
              progVerificationStatus === 'verified' ? 'published' : 'draft',
              nowIso,
              nowIso
            );
          acadProgRow = { id: Number(apr.lastInsertRowid) };
          academicProgramsInserted++;
        } else {
          db.prepare('UPDATE academic_programs SET legacy_program_id = COALESCE(legacy_program_id, ?) WHERE id = ?').run(
            progRow.id,
            acadProgRow.id
          );
        }

        if (meta.officialWebsite) {
          const existingSource = db
            .prepare('SELECT id FROM academic_program_sources WHERE academic_program_id = ? LIMIT 1')
            .get(acadProgRow.id) as { id: number } | undefined;
          if (!existingSource) {
            db.prepare(
              `INSERT INTO academic_program_sources
               (academic_program_id, source_name, source_url, source_type, verification_status, verified_at, notes, created_at, updated_at)
               VALUES (?, ?, ?, 'official_catalog', ?, ?, ?, ?, ?)`
            ).run(
              acadProgRow.id,
              `${uniDef.nameAr} — الدليل الأكاديمي الرسمي`,
              meta.officialWebsite,
              progVerificationStatus === 'verified' ? 'verified' : 'pending_review',
              progVerifiedAt,
              uniDef.sourceNote,
              nowIso,
              nowIso
            );
            sourcesInserted++;
          }
        }

        if (progDef.demoProgIdx !== undefined) {
          demoProgramIds[progDef.demoProgIdx] = progRow.id;
          let existingPlan = db
            .prepare('SELECT id FROM reference_plans WHERE program_id = ? ORDER BY id ASC LIMIT 1')
            .get(progRow.id) as { id: number } | undefined;
          if (!existingPlan) {
            const rpr = db
              .prepare(
                `INSERT INTO reference_plans (program_id, version, effective_year, total_credits, source_note, status, created_at, updated_at)
                 VALUES (?, '2026.1', 2026, ?, 'Palestinian university reference curriculum', 'published', ?, ?)`
              )
              .run(progRow.id, progDef.credits, nowIso, nowIso);
            existingPlan = { id: Number(rpr.lastInsertRowid) };
          }
          demoRefPlanIds[progDef.demoProgIdx] = existingPlan.id;
        }
      }
    }
  }

  db.prepare(
    "INSERT OR REPLACE INTO platform_settings (setting_key, setting_value, updated_at) VALUES ('palestine_catalog_seeded', '2', ?)"
  ).run(nowIso);

  return {
    countryId: psCountry.id,
    universitiesInserted,
    collegesInserted,
    programsInserted,
    facultiesInserted,
    departmentsInserted,
    majorsInserted,
    academicProgramsInserted,
    sourcesInserted,
    demoProgramIds,
    demoRefPlanIds,
  };
}

/**
 * Safely upgrades an older dev DB seeded with the 3 synthetic "(افتراضية)" demo universities
 * or an earlier 3-tier schema lacking faculties/departments/majors/academic_programs or v2 institutions.
 */
export function upgradeLegacySyntheticCatalogIfNeeded(db: DatabaseSync): void {
  const alreadySynced = db
    .prepare("SELECT setting_value FROM platform_settings WHERE setting_key = 'palestine_catalog_seeded'")
    .get() as { setting_value: string } | undefined;
  const facultiesCount = (db.prepare('SELECT COUNT(*) AS c FROM faculties').get() as { c: number }).c;
  const departmentsCount = (db.prepare('SELECT COUNT(*) AS c FROM departments').get() as { c: number }).c;
  if (alreadySynced?.setting_value === '2' && facultiesCount > 0 && departmentsCount > 0) return;

  const syntheticUniNames: Array<{ oldEn: string; newAr: string; newEn: string; note: string }> = [
    {
      oldEn: 'Horizon Tech University (Demo)',
      newAr: 'الجامعة الإسلامية - غزة',
      newEn: 'Islamic University of Gaza',
      note: 'Official academic catalog — Islamic University of Gaza (iugaza.edu.ps)',
    },
    {
      oldEn: 'Future Medical University (Demo)',
      newAr: 'جامعة النجاح الوطنية - نابلس',
      newEn: 'An-Najah National University',
      note: 'Official academic catalog — An-Najah National University (najah.edu)',
    },
    {
      oldEn: 'Pioneer Business & Arts University (Demo)',
      newAr: 'جامعة بيرزيت - رام الله',
      newEn: 'Birzeit University',
      note: 'Official academic catalog — Birzeit University (birzeit.edu)',
    },
  ];

  for (const item of syntheticUniNames) {
    const row = db.prepare('SELECT id FROM universities WHERE name_en = ? LIMIT 1').get(item.oldEn) as { id: number } | undefined;
    if (row) {
      db.prepare('UPDATE universities SET name_ar = ?, name_en = ?, source_note = ? WHERE id = ?').run(
        item.newAr,
        item.newEn,
        item.note,
        row.id
      );
    }
  }

  const syntheticColleges: Array<{ oldEn: string; newAr: string; newEn: string }> = [
    { oldEn: 'Faculty of Digital Business Systems', newAr: 'كلية الاقتصاد والعلوم الإدارية', newEn: 'Faculty of Economics and Administrative Sciences' },
    { oldEn: 'Faculty of Human Medicine', newAr: 'كلية الطب البشري والعلوم الطبية المساندة', newEn: 'Faculty of Medicine and Allied Medical Sciences' },
    { oldEn: 'Faculty of Nursing & Health Sciences', newAr: 'كلية التمريض', newEn: 'Faculty of Nursing' },
    { oldEn: 'Faculty of Finance & Accounting', newAr: 'كلية الأعمال والاقتصاد', newEn: 'Faculty of Business and Economics' },
    { oldEn: 'Graduate School of Management', newAr: 'كلية الدراسات العليا والأبحاث', newEn: 'Faculty of Graduate Studies and Research' },
    { oldEn: 'College of Professional Marketing', newAr: 'كلية العلوم الإدارية والمالية', newEn: 'Faculty of Administrative and Financial Sciences' },
    { oldEn: 'College of Digital Design', newAr: 'كلية مجتمع الأقصى للدراسات المتوسطة', newEn: 'Al-Aqsa Community College for Intermediate Studies' },
  ];

  for (const c of syntheticColleges) {
    db.prepare('UPDATE colleges SET name_ar = ?, name_en = ? WHERE name_en = ?').run(c.newAr, c.newEn, c.oldEn);
  }

  seedPalestinianCatalog(db);
}
