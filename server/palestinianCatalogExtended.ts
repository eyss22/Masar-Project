import type { PalestinianUniversityDef } from './palestinianCatalog.ts';

const VERIFIED_DATE = '2026-12-17';
const MOHE_URL = 'https://www.mohe.pna.ps';

export const EXTENDED_PALESTINIAN_UNIVERSITIES: PalestinianUniversityDef[] = [
  // =========================================================================
  // GAZA STRIP — Additional Verified Universities & University Colleges
  // =========================================================================
  {
    nameAr: 'جامعة غزة',
    nameEn: 'University of Gaza',
    slug: 'university-of-gaza',
    region: 'gaza',
    city: 'Gaza City',
    governorateAr: 'محافظة غزة',
    governorateEn: 'Gaza Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.gu.edu.ps',
    sourceUrl: 'https://www.gu.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — University of Gaza (gu.edu.ps) & MOHE Palestine',
    colleges: [
      {
        nameAr: 'كلية الهندسة',
        nameEn: 'Faculty of Engineering',
        programs: [
          { nameAr: 'الهندسة المدنية', nameEn: 'Civil Engineering', degreeCode: 'bachelor', credits: 162 },
        ],
      },
      {
        nameAr: 'كلية علوم الحاسوب وتكنولوجيا المعلومات',
        nameEn: 'Faculty of Computer Science and Information Technology',
        programs: [
          { nameAr: 'ألعاب الحاسوب', nameEn: 'Computer Games', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'التصميم الجرافيكي والملتميديا', nameEn: 'Graphic Design and Multimedia', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية العلوم الإدارية والمالية',
        nameEn: 'Faculty of Administrative and Financial Sciences',
        programs: [
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية علوم الاتصال واللغات',
        nameEn: 'Faculty of Communication and Languages',
        programs: [
          { nameAr: 'اللغة الإنجليزية والترجمة', nameEn: 'English Language and Translation', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الإنتاج التلفزيوني والسينمائي', nameEn: 'Television and Cinema Production', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية التربية',
        nameEn: 'Faculty of Education',
        programs: [
          { nameAr: 'التعليم الأساسي', nameEn: 'Basic Stage Education', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'تعليم اللغة العربية', nameEn: 'Arabic Language Teaching', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'تعليم اللغة الإنجليزية', nameEn: 'English Language Teaching', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'تعليم الرياضيات', nameEn: 'Mathematics Teaching', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية القانون',
        nameEn: 'Faculty of Law',
        programs: [{ nameAr: 'القانون', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 }],
      },
      {
        nameAr: 'كلية التمريض',
        nameEn: 'Faculty of Nursing',
        programs: [{ nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 }],
      },
      {
        nameAr: 'كلية الدراسات المتوسطة - جامعة غزة',
        nameEn: 'Intermediate Studies College - University of Gaza',
        programs: [
          { nameAr: 'دبلوم المحاسبة التطبيقية', nameEn: 'Diploma in Applied Accounting', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم تصميم وتطوير مواقع الويب', nameEn: 'Diploma in Web Design and Development', degreeCode: 'diploma', credits: 72 },
        ],
      },
    ],
  },
  {
    nameAr: 'جامعة الإسراء - غزة',
    nameEn: 'Israa University - Gaza',
    slug: 'israa-university-gaza',
    region: 'gaza',
    city: 'Al-Zahra, Gaza',
    governorateAr: 'محافظة غزة',
    governorateEn: 'Gaza Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.israa.edu.ps',
    sourceUrl: 'https://www.israa.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Israa University Gaza (israa.edu.ps) & MOHE Palestine',
    colleges: [
      {
        nameAr: 'كلية الطب البشري',
        nameEn: 'Faculty of Human Medicine',
        programs: [{ nameAr: 'الطب البشري', nameEn: 'Human Medicine', degreeCode: 'bachelor', credits: 240 }],
      },
      {
        nameAr: 'كلية الهندسة وتكنولوجيا المعلومات',
        nameEn: 'Faculty of Engineering and Information Technology',
        programs: [
          { nameAr: 'الذكاء الاصطناعي', nameEn: 'Artificial Intelligence', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'الأمن السيبراني', nameEn: 'Cybersecurity', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'الحوسبة النقالة', nameEn: 'Mobile Computing', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'الوسائط المتعددة والرسوم المتحركة', nameEn: 'Multimedia and Animation', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'هندسة تكنولوجيا البيئة والطاقة', nameEn: 'Environment and Energy Technology Engineering', degreeCode: 'bachelor', credits: 162 },
        ],
      },
      {
        nameAr: 'كلية العلوم الطبية',
        nameEn: 'Faculty of Medical Sciences',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'العلوم الطبية المخبرية', nameEn: 'Medical Laboratory Sciences', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'علم النفس الإكلينيكي', nameEn: 'Clinical Psychology', degreeCode: 'bachelor', credits: 134 },
        ],
      },
      {
        nameAr: 'كلية العلوم الإدارية والمالية',
        nameEn: 'Faculty of Administrative and Financial Sciences',
        programs: [
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التجارة الإلكترونية والتسويق الرقمي', nameEn: 'E-Commerce and Digital Marketing', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية العلوم الإنسانية',
        nameEn: 'Faculty of Humanities',
        programs: [
          { nameAr: 'الصحافة وتكنولوجيا الإعلام والاتصال', nameEn: 'Journalism and Communication Technology', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'اللغة الإنجليزية وآدابها', nameEn: 'English Language and Literature', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية القانون',
        nameEn: 'Faculty of Law',
        programs: [{ nameAr: 'القانون', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 }],
      },
      {
        nameAr: 'كلية الدراسات المتوسطة - جامعة الإسراء',
        nameEn: 'Intermediate Studies College - Israa University',
        programs: [
          { nameAr: 'دبلوم الصيدلة', nameEn: 'Diploma in Pharmacy', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم التمريض', nameEn: 'Diploma in Nursing', degreeCode: 'diploma', credits: 72 },
        ],
      },
    ],
  },
  {
    nameAr: 'جامعة الأمة للتعليم المفتوح',
    nameEn: 'Al-Ummah Open University - Gaza',
    slug: 'al-ummah-open-university-gaza',
    region: 'gaza',
    city: 'Al-Zahra, Gaza',
    governorateAr: 'محافظة غزة',
    governorateEn: 'Gaza Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.uou.edu.ps',
    sourceUrl: 'https://www.uou.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Al-Ummah Open University (uou.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية العلوم الشرطية والقانون',
        nameEn: 'Faculty of Police Sciences and Law',
        programs: [
          { nameAr: 'القانون', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 },
          { nameAr: 'العلوم الشرطية والقانون', nameEn: 'Police Sciences and Law', degreeCode: 'bachelor', credits: 138 },
        ],
      },
      {
        nameAr: 'كلية الآداب - جامعة الأمة',
        nameEn: 'Faculty of Arts - Al-Ummah Open University',
        programs: [
          { nameAr: 'الصحافة والإعلام', nameEn: 'Journalism and Media', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الخدمة الاجتماعية', nameEn: 'Social Work', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الاقتصاد والعلوم الإدارية',
        nameEn: 'Faculty of Economics and Administrative Sciences',
        programs: [
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية التربية',
        nameEn: 'Faculty of Education',
        programs: [
          { nameAr: 'التعليم الأساسي', nameEn: 'Basic Stage Education', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التربية الإسلامية', nameEn: 'Islamic Education', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'تعليم اللغة العربية', nameEn: 'Arabic Language Teaching', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية تكنولوجيا المعلومات',
        nameEn: 'Faculty of Information Technology',
        programs: [{ nameAr: 'علوم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 136 }],
      },
    ],
  },
  {
    nameAr: 'كلية فلسطين التقنية – دير البلح',
    nameEn: 'Palestine Technical College - Deir Al-Balah',
    slug: 'ptc-deir-al-balah',
    region: 'gaza',
    city: 'Deir Al-Balah',
    governorateAr: 'المحافظة الوسطى',
    governorateEn: 'Middle Area Governorate',
    institutionType: 'university_college',
    officialWebsite: 'https://www.ptcdb.edu.ps',
    sourceUrl: 'https://www.ptcdb.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Palestine Technical College Deir Al-Balah (ptcdb.edu.ps)',
    colleges: [
      {
        nameAr: 'برامج الحوسبة وتكنولوجيا المعلومات - دير البلح',
        nameEn: 'Computing and IT Studies - PTC Deir Al-Balah',
        programs: [
          { nameAr: 'هندسة أنظمة الحاسوب', nameEn: 'Computer Systems Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'تكنولوجيا المعلومات والاتصالات', nameEn: 'Information and Communication Technology', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'دبلوم تصميم وتطوير مواقع الإنترنت', nameEn: 'Diploma in Web Design and Development', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم البرمجيات وقواعد البيانات', nameEn: 'Diploma in Software and Databases', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم الوسائط المتعددة', nameEn: 'Diploma in Multimedia', degreeCode: 'diploma', credits: 72 },
        ],
      },
      {
        nameAr: 'برامج الهندسة والتكنولوجيا التطبيقية - دير البلح',
        nameEn: 'Applied Engineering and Technology - PTC Deir Al-Balah',
        programs: [
          { nameAr: 'الصيانة الإلكترونية', nameEn: 'Electronic Maintenance', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'دبلوم تكنولوجيا التحكم الصناعي', nameEn: 'Diploma in Industrial Control Technology', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم التركيبات الكهربائية', nameEn: 'Diploma in Electrical Installations', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم التبريد والتكييف', nameEn: 'Diploma in Refrigeration and Air Conditioning', degreeCode: 'diploma', credits: 72 },
        ],
      },
      {
        nameAr: 'برامج الإدارة والعلوم المالية - دير البلح',
        nameEn: 'Administration and Financial Studies - PTC Deir Al-Balah',
        programs: [
          { nameAr: 'الإدارة الإلكترونية', nameEn: 'E-Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'المحاسبة والتمويل', nameEn: 'Accounting and Finance', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'دبلوم إدارة وأتمتة المكاتب', nameEn: 'Diploma in Office Management and Automation', degreeCode: 'diploma', credits: 72 },
        ],
      },
      {
        nameAr: 'برامج التربية التكنولوجية والفنون الإعلامية - دير البلح',
        nameEn: 'Technological Education and Media Arts - PTC Deir Al-Balah',
        programs: [
          { nameAr: 'التربية التكنولوجية', nameEn: 'Technological Education', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'دبلوم فنون التلفزيون', nameEn: 'Diploma in Television Arts', degreeCode: 'diploma', credits: 72 },
        ],
      },
    ],
  },
  {
    nameAr: 'كلية فلسطين للتمريض - خان يونس',
    nameEn: 'Palestine College of Nursing - Khan Yunis',
    slug: 'palestine-college-of-nursing',
    region: 'gaza',
    city: 'Khan Yunis',
    governorateAr: 'محافظة خان يونس',
    governorateEn: 'Khan Yunis Governorate',
    institutionType: 'university_college',
    officialWebsite: 'https://pcn.edu.ps',
    sourceUrl: 'https://pcn.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Palestine College of Nursing (pcn.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية التمريض والقبالة - خان يونس',
        nameEn: 'Faculty of Nursing and Midwifery - Khan Yunis',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'القبالة', nameEn: 'Midwifery', degreeCode: 'bachelor', credits: 138 },
          { nameAr: 'دبلوم التمريض', nameEn: 'Diploma in Nursing', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم القبالة', nameEn: 'Diploma in Midwifery', degreeCode: 'diploma', credits: 72 },
        ],
      },
    ],
  },
  {
    nameAr: 'الكلية الجامعية للعلوم والتكنولوجيا - خان يونس',
    nameEn: 'University College of Science and Technology - Khan Yunis',
    slug: 'ucst-khan-yunis',
    region: 'gaza',
    city: 'Khan Yunis',
    governorateAr: 'محافظة خان يونس',
    governorateEn: 'Khan Yunis Governorate',
    institutionType: 'university_college',
    officialWebsite: 'https://cst.ps',
    sourceUrl: 'https://cst.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — UCST Khan Yunis (cst.ps / ucst.edu.ps)',
    colleges: [
      {
        nameAr: 'قسم علوم الحاسوب وتكنولوجيا المعلومات - خان يونس',
        nameEn: 'Computer Science and Information Technology - UCST',
        programs: [
          { nameAr: 'تكنولوجيا المعلومات', nameEn: 'Information Technology', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'تكنولوجيا الوسائط المتعددة', nameEn: 'Multimedia Technology', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'دبلوم البرمجيات وقواعد البيانات', nameEn: 'Diploma in Software and Databases', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم شبكات الحاسوب والدعم الفني', nameEn: 'Diploma in Computer Networks and Technical Support', degreeCode: 'diploma', credits: 72 },
        ],
      },
      {
        nameAr: 'قسم العلوم الهندسية والفنون التطبيقية - خان يونس',
        nameEn: 'Engineering Sciences and Applied Arts - UCST',
        programs: [
          { nameAr: 'هندسة المباني', nameEn: 'Building Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'هندسة أنظمة الحاسوب', nameEn: 'Computer Systems Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'التصميم الداخلي والديكور', nameEn: 'Interior Design and Decoration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'دبلوم التصميم الجرافيكي', nameEn: 'Diploma in Graphic Design', degreeCode: 'diploma', credits: 72 },
        ],
      },
      {
        nameAr: 'قسم العلوم الإدارية والمالية - خان يونس',
        nameEn: 'Administrative and Financial Sciences - UCST',
        programs: [
          { nameAr: 'إدارة الأعمال والتجارة الإلكترونية', nameEn: 'Business Administration and E-Commerce', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'المحاسبة التطبيقية', nameEn: 'Applied Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'دبلوم المحاسبة', nameEn: 'Diploma in Accounting', degreeCode: 'diploma', credits: 72 },
        ],
      },
      {
        nameAr: 'قسم العلوم الطبية - خان يونس',
        nameEn: 'Medical Sciences - UCST',
        programs: [
          { nameAr: 'العلوم الطبية المخبرية', nameEn: 'Medical Laboratory Sciences', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'التغذية وتكنولوجيا الغذاء', nameEn: 'Nutrition and Food Technology', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'دبلوم الصيدلة', nameEn: 'Diploma in Pharmacy', degreeCode: 'diploma', credits: 72 },
        ],
      },
    ],
  },
  {
    nameAr: 'الكلية العربية للعلوم التطبيقية - رفح',
    nameEn: 'Arab College of Applied Sciences - Rafah',
    slug: 'acas-rafah',
    region: 'gaza',
    city: 'Rafah',
    governorateAr: 'محافظة رفح',
    governorateEn: 'Rafah Governorate',
    institutionType: 'university_college',
    officialWebsite: 'https://www.acas.edu.ps',
    sourceUrl: 'https://www.acas.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Arab College of Applied Sciences (acas.edu.ps)',
    colleges: [
      {
        nameAr: 'برامج تكنولوجيا المعلومات والذكاء الاصطناعي - رفح',
        nameEn: 'IT and Artificial Intelligence Programs - ACAS',
        programs: [
          { nameAr: 'الذكاء الاصطناعي', nameEn: 'Artificial Intelligence', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'الأمن السيبراني', nameEn: 'Cybersecurity', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'علم البيانات', nameEn: 'Data Science', degreeCode: 'bachelor', credits: 134 },
        ],
      },
      {
        nameAr: 'برامج العلوم الصحية والإدارة - رفح',
        nameEn: 'Health Sciences and Business Programs - ACAS',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'إدارة البيانات والخدمات الصحية', nameEn: 'Health Data and Services Management', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التكنولوجيا المالية', nameEn: 'Financial Technology', degreeCode: 'bachelor', credits: 132 },
        ],
      },
    ],
  },

  // =========================================================================
  // WEST BANK — Verified Universities & University Colleges
  // =========================================================================
  {
    nameAr: 'جامعة الاستقلال - أريحا',
    nameEn: 'Al-Istiqlal University',
    slug: 'al-istiqlal-university',
    region: 'west_bank',
    city: 'Jericho',
    governorateAr: 'محافظة أريحا والأغوار',
    governorateEn: 'Jericho and Al-Aghwar Governorate',
    institutionType: 'university',
    officialWebsite: 'https://alistiqlal.edu.ps',
    sourceUrl: 'https://alistiqlal.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Al-Istiqlal University (alistiqlal.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية القانون - جامعة الاستقلال',
        nameEn: 'Faculty of Law - Al-Istiqlal University',
        programs: [
          { nameAr: 'القانون والعلوم الشرطية', nameEn: 'Law and Police Sciences', degreeCode: 'bachelor', credits: 138 },
          { nameAr: 'علم الجريمة والقانون', nameEn: 'Criminology and Law', degreeCode: 'bachelor', credits: 136 },
        ],
      },
      {
        nameAr: 'كلية العلوم الإنسانية - جامعة الاستقلال',
        nameEn: 'Faculty of Humanities - Al-Istiqlal University',
        programs: [
          { nameAr: 'علم النفس الأمني', nameEn: 'Security Psychology', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'اللغة الإنجليزية', nameEn: 'English Language', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية العلوم الإدارية والمعلوماتية - جامعة الاستقلال',
        nameEn: 'Faculty of Administrative Sciences and Informatics - Al-Istiqlal University',
        programs: [
          { nameAr: 'الإدارة العامة والعلوم العسكرية', nameEn: 'Public Administration and Military Sciences', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'نظم المعلومات الإدارية', nameEn: 'Management Information Systems', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'العلوم الأمنية', nameEn: 'Security Sciences', degreeCode: 'bachelor', credits: 134 },
        ],
      },
      {
        nameAr: 'الكلية المتوسطة للدراسات الأمنية',
        nameEn: 'Intermediate College for Security Studies',
        programs: [
          { nameAr: 'دبلوم أمن السياحة والآثار والبيئة', nameEn: 'Diploma in Tourism, Antiquities and Environmental Security', degreeCode: 'diploma', credits: 70 },
          { nameAr: 'دبلوم الإدارة المكتبية العسكرية', nameEn: 'Diploma in Military Office Administration', degreeCode: 'diploma', credits: 70 },
        ],
      },
    ],
  },
  {
    nameAr: 'جامعة فلسطين الأهلية - بيت لحم',
    nameEn: 'Palestine Ahliya University',
    slug: 'palestine-ahliya-university',
    region: 'west_bank',
    city: 'Bethlehem',
    governorateAr: 'محافظة بيت لحم',
    governorateEn: 'Bethlehem Governorate',
    institutionType: 'university',
    officialWebsite: 'https://paluniv.edu.ps',
    sourceUrl: 'https://paluniv.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Palestine Ahliya University (paluniv.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية الهندسة وتكنولوجيا المعلومات',
        nameEn: 'Faculty of Engineering and Information Technology',
        programs: [
          { nameAr: 'هندسة الحاسوب', nameEn: 'Computer Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'هندسة النظم الذكية', nameEn: 'Smart Systems Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة المدنية وخدمات المباني', nameEn: 'Civil Engineering and Building Services', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'تكنولوجيا المعلومات', nameEn: 'Information Technology', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'الأمن السيبراني', nameEn: 'Cybersecurity', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'الذكاء الاصطناعي', nameEn: 'Artificial Intelligence', degreeCode: 'bachelor', credits: 134 },
        ],
      },
      {
        nameAr: 'كلية العلوم الإدارية والمالية',
        nameEn: 'Faculty of Administrative and Financial Sciences',
        programs: [
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'أنظمة المعلومات الإدارية', nameEn: 'Management Information Systems', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التجارة والتسويق الإلكتروني', nameEn: 'E-Commerce and Digital Marketing', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية العلوم الطبية المساندة',
        nameEn: 'Faculty of Allied Medical Sciences',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'التصوير الطبي', nameEn: 'Medical Imaging', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'العلاج الطبيعي', nameEn: 'Physical Therapy', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'العلوم الطبية المخبرية', nameEn: 'Medical Laboratory Sciences', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'التغذية الطبية العلاجية', nameEn: 'Clinical Medical Nutrition', degreeCode: 'bachelor', credits: 138 },
        ],
      },
      {
        nameAr: 'كلية الحقوق',
        nameEn: 'Faculty of Law',
        programs: [{ nameAr: 'الحقوق', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 }],
      },
      {
        nameAr: 'كلية العلوم الإنسانية والتربوية',
        nameEn: 'Faculty of Humanities and Educational Sciences',
        programs: [
          { nameAr: 'التربية الخاصة', nameEn: 'Special Education', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'رياض الأطفال', nameEn: 'Early Childhood Education', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الوسائط المتعددة والإنتاج الرقمي', nameEn: 'Multimedia and Digital Production', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية المهن والعلوم التطبيقية',
        nameEn: 'College of Applied Professions and Sciences',
        programs: [
          { nameAr: 'دبلوم العلاج الطبيعي', nameEn: 'Diploma in Physical Therapy', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم المحاسبة التقنية', nameEn: 'Diploma in Technical Accounting', degreeCode: 'diploma', credits: 70 },
        ],
      },
      {
        nameAr: 'كلية الدراسات العليا - فلسطين الأهلية',
        nameEn: 'Faculty of Graduate Studies - PAU',
        programs: [
          { nameAr: 'ماجستير الذكاء الاصطناعي وتحليل البيانات', nameEn: 'MSc Artificial Intelligence and Data Analytics', degreeCode: 'master', credits: 36 },
          { nameAr: 'ماجستير إدارة الأعمال', nameEn: 'Master of Business Administration', degreeCode: 'master', credits: 36 },
        ],
      },
    ],
  },
  {
    nameAr: 'جامعة دار الكلمة - بيت لحم',
    nameEn: 'Dar al-Kalima University',
    slug: 'dar-al-kalima-university',
    region: 'west_bank',
    city: 'Bethlehem',
    governorateAr: 'محافظة بيت لحم',
    governorateEn: 'Bethlehem Governorate',
    institutionType: 'university',
    officialWebsite: 'https://daralkalima.edu.ps',
    sourceUrl: 'https://daralkalima.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Dar al-Kalima University (daralkalima.edu.ps / dak.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية الفنون - دار الكلمة',
        nameEn: 'Faculty of Arts - Dar al-Kalima',
        programs: [
          { nameAr: 'الإنتاج الفيلمي', nameEn: 'Film Production', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الفنون المعاصرة', nameEn: 'Contemporary Art', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'الموسيقى', nameEn: 'Music', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية التصميم والهندسة - دار الكلمة',
        nameEn: 'Faculty of Design and Engineering - Dar al-Kalima',
        programs: [
          { nameAr: 'التصميم الجرافيكي', nameEn: 'Graphic Design', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التصميم المعماري الداخلي', nameEn: 'Interior Architectural Design', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'الهندسة المعمارية', nameEn: 'Architectural Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'تصميم الأزياء', nameEn: 'Fashion Design', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الإدارة الثقافية - دار الكلمة',
        nameEn: 'Faculty of Cultural Management - Dar al-Kalima',
        programs: [
          { nameAr: 'إدارة الفنون', nameEn: 'Arts Management', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'السياحة الثقافية والمستدامة', nameEn: 'Cultural and Sustainable Tourism', degreeCode: 'bachelor', credits: 130 },
          { nameAr: 'التسويق الرقمي', nameEn: 'Digital Marketing', degreeCode: 'bachelor', credits: 130 },
        ],
      },
      {
        nameAr: 'كلية دار الكلمة التقنية المجتمعية',
        nameEn: 'Dar al-Kalima Technical Community College',
        programs: [
          { nameAr: 'دبلوم الإنتاج الفيلمي الوثائقي', nameEn: 'Diploma in Documentary Film Production', degreeCode: 'diploma', credits: 70 },
          { nameAr: 'دبلوم التصوير الفوتوغرافي', nameEn: 'Diploma in Photography', degreeCode: 'diploma', credits: 70 },
          { nameAr: 'دبلوم فن الصياغة وتصميم المجوهرات', nameEn: 'Diploma in Goldsmithing and Jewelry Design', degreeCode: 'diploma', credits: 70 },
        ],
      },
    ],
  },
  {
    nameAr: 'جامعة الزيتونة للعلوم والتكنولوجيا - سلفيت',
    nameEn: 'Al-Zaytoonah University of Science and Technology',
    slug: 'al-zaytoonah-university-salfit',
    region: 'west_bank',
    city: 'Salfit',
    governorateAr: 'محافظة سلفيت',
    governorateEn: 'Salfit Governorate',
    institutionType: 'university',
    officialWebsite: 'https://zust.edu.ps',
    sourceUrl: 'https://zust.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Al-Zaytoonah University (zust.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية الهندسة والتكنولوجيا - الزيتونة',
        nameEn: 'Faculty of Engineering and Technology - ZUST',
        programs: [
          { nameAr: 'هندسة الروبوت والتحكم', nameEn: 'Robotics and Control Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'هندسة الطاقة المتجددة', nameEn: 'Renewable Energy Engineering', degreeCode: 'bachelor', credits: 162 },
          { nameAr: 'الهندسة المعمارية', nameEn: 'Architectural Engineering', degreeCode: 'bachelor', credits: 165 },
          { nameAr: 'الأمن السيبراني وأمن المعلومات', nameEn: 'Cybersecurity and Information Security', degreeCode: 'bachelor', credits: 134 },
        ],
      },
      {
        nameAr: 'كلية العلوم الطبيعية والصحية - الزيتونة',
        nameEn: 'Faculty of Natural and Health Sciences - ZUST',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'التحاليل الطبية', nameEn: 'Medical Laboratory Analysis', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'علوم الباراميدك وإدارة الطوارئ', nameEn: 'Paramedic Science and Emergency Care', degreeCode: 'bachelor', credits: 136 },
          { nameAr: 'المعلوماتية الصحية', nameEn: 'Health Informatics', degreeCode: 'bachelor', credits: 134 },
        ],
      },
      {
        nameAr: 'كلية الإدارة والأعمال - الزيتونة',
        nameEn: 'Faculty of Management and Business - ZUST',
        programs: [
          { nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'إدارة سلسلة الإمداد والتوريد', nameEn: 'Supply Chain Management', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التسويق الرقمي', nameEn: 'Digital Marketing', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التكنولوجيا المالية', nameEn: 'Financial Technology', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'الكلية التقنية المتوسطة - الزيتونة',
        nameEn: 'Intermediate Technical College - ZUST',
        programs: [
          { nameAr: 'دبلوم برمجة تطبيقات الموبايل', nameEn: 'Diploma in Mobile Application Programming', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم التصميم الداخلي والديكور', nameEn: 'Diploma in Interior Design and Decoration', degreeCode: 'diploma', credits: 72 },
        ],
      },
    ],
  },
  {
    nameAr: 'جامعة نابلس للتعليم المهني والتقني',
    nameEn: 'Nablus University for Vocational and Technical Education',
    slug: 'nuvte-nablus',
    region: 'west_bank',
    city: 'Nablus',
    governorateAr: 'محافظة نابلس',
    governorateEn: 'Nablus Governorate',
    institutionType: 'university',
    officialWebsite: 'https://nu-vte.edu.ps',
    sourceUrl: 'https://nu-vte.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — NUVTE (nu-vte.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية ابن سينا للمهن الصحية',
        nameEn: 'Ibn Sina Faculty of Health Professions',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'القبالة', nameEn: 'Midwifery', degreeCode: 'bachelor', credits: 138 },
        ],
      },
      {
        nameAr: 'كلية الهندسة المهنية والتقنية',
        nameEn: 'Faculty of Vocational and Technical Engineering',
        programs: [
          { nameAr: 'الهندسة المهنية والتقنية', nameEn: 'Vocational and Technical Engineering', degreeCode: 'bachelor', credits: 155 },
        ],
      },
      {
        nameAr: 'كلية الاتصالات وتكنولوجيا المعلومات - نابلس',
        nameEn: 'Faculty of Communications and IT - NUVTE',
        programs: [
          { nameAr: 'الاتصالات وتكنولوجيا المعلومات', nameEn: 'Communications and Information Technology', degreeCode: 'bachelor', credits: 134 },
        ],
      },
      {
        nameAr: 'كلية الهندسة الزراعية والموارد الطبيعية المستدامة',
        nameEn: 'Faculty of Agricultural Engineering and Sustainable Natural Resources',
        programs: [
          { nameAr: 'الهندسة الزراعية والموارد المستدامة', nameEn: 'Agricultural Engineering and Sustainable Resources', degreeCode: 'bachelor', credits: 138 },
        ],
      },
    ],
  },
  {
    nameAr: 'الكلية العصرية الجامعية - رام الله',
    nameEn: 'Modern University College (MUC)',
    slug: 'modern-university-college-ramallah',
    region: 'west_bank',
    city: 'Ramallah',
    governorateAr: 'محافظة رام الله والبيرة',
    governorateEn: 'Ramallah and Al-Bireh Governorate',
    institutionType: 'university_college',
    officialWebsite: 'https://www.muc.edu.ps',
    sourceUrl: 'https://www.muc.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Modern University College (muc.edu.ps)',
    colleges: [
      {
        nameAr: 'قسم العلوم الطبية والصحية - العصرية',
        nameEn: 'Health and Medical Sciences - MUC',
        programs: [
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'دبلوم التخدير والإنعاش', nameEn: 'Diploma in Anesthesia and Resuscitation', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم العلاج الطبيعي', nameEn: 'Diploma in Physical Therapy', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم الصيدلة', nameEn: 'Diploma in Pharmacy', degreeCode: 'diploma', credits: 72 },
        ],
      },
      {
        nameAr: 'قسم التكنولوجيا والهندسة والتصميم - العصرية',
        nameEn: 'Technology, Engineering and Design - MUC',
        programs: [
          { nameAr: 'الشبكات والأمن السيبراني', nameEn: 'Networks and Cybersecurity', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'دبلوم التصميم الجرافيكي', nameEn: 'Diploma in Graphic Design', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم الأراضي والمساحة', nameEn: 'Diploma in Land Surveying', degreeCode: 'diploma', credits: 72 },
        ],
      },
      {
        nameAr: 'قسم العلوم الإدارية والقانون والتربية - العصرية',
        nameEn: 'Administration, Law and Education - MUC',
        programs: [
          { nameAr: 'القانون', nameEn: 'Law', degreeCode: 'bachelor', credits: 138 },
          { nameAr: 'إدارة الأعمال الإلكترونية', nameEn: 'E-Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'تربية الطفولة المبكرة', nameEn: 'Early Childhood Education', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'إدارة السياحة والفندقة', nameEn: 'Tourism and Hospitality Management', degreeCode: 'bachelor', credits: 132 },
        ],
      },
    ],
  },
  {
    nameAr: 'الكلية الذكية الجامعية للتعليم الحديث - الخليل',
    nameEn: 'Smart University College for Modern Education',
    slug: 'smart-university-college-hebron',
    region: 'west_bank',
    city: 'Hebron',
    governorateAr: 'محافظة الخليل',
    governorateEn: 'Hebron Governorate',
    institutionType: 'university_college',
    officialWebsite: 'https://scme.edu.ps',
    sourceUrl: 'https://scme.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Smart University College (scme.edu.ps)',
    colleges: [
      {
        nameAr: 'برامج الذكاء الاصطناعي والأمن السيبراني - الذكية',
        nameEn: 'AI and Cybersecurity Programs - SCME',
        programs: [
          { nameAr: 'البرمجة والذكاء الاصطناعي', nameEn: 'Programming and Artificial Intelligence', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'الأمن السيبراني', nameEn: 'Cybersecurity', degreeCode: 'bachelor', credits: 134 },
          { nameAr: 'دبلوم علم البيانات', nameEn: 'Diploma in Data Science', degreeCode: 'diploma', credits: 72 },
        ],
      },
      {
        nameAr: 'برامج الأعمال والتمريض والتصميم - الذكية',
        nameEn: 'Digital Business, Nursing and Design - SCME',
        programs: [
          { nameAr: 'إدارة الأعمال الرقمية', nameEn: 'Digital Business Administration', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التسويق الرقمي', nameEn: 'Digital Marketing', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 140 },
          { nameAr: 'التصميم الإبداعي والوسائط الرقمية', nameEn: 'Creative Design and Digital Media', degreeCode: 'bachelor', credits: 132 },
        ],
      },
    ],
  },
  {
    nameAr: 'الجامعة العربية المفتوحة - فلسطين',
    nameEn: 'Arab Open University - Palestine',
    slug: 'arab-open-university-palestine',
    region: 'west_bank',
    city: 'Ramallah',
    governorateAr: 'محافظة رام الله والبيرة',
    governorateEn: 'Ramallah and Al-Bireh Governorate',
    institutionType: 'university',
    officialWebsite: 'https://www.aou.edu.ps',
    sourceUrl: 'https://www.aou.edu.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Arab Open University Palestine (aou.edu.ps)',
    colleges: [
      {
        nameAr: 'كلية دراسات الأعمال - العربية المفتوحة',
        nameEn: 'Faculty of Business Studies - AOU',
        programs: [
          { nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 131 },
          { nameAr: 'إدارة المخاطر والتأمين', nameEn: 'Risk Management and Insurance', degreeCode: 'bachelor', credits: 131 },
          { nameAr: 'التمويل الأصغر', nameEn: 'Microfinance', degreeCode: 'bachelor', credits: 131 },
        ],
      },
      {
        nameAr: 'كلية تقنية المعلومات والحوسبة - العربية المفتوحة',
        nameEn: 'Faculty of Computer Studies - AOU',
        programs: [
          { nameAr: 'تقنية المعلومات والحوسبة', nameEn: 'Information Technology and Computing', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'التصميم الجرافيكي والوسائط المتعددة', nameEn: 'Graphic Design and Multimedia', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'كلية الدراسات اللغوية - العربية المفتوحة',
        nameEn: 'Faculty of Language Studies - AOU',
        programs: [
          { nameAr: 'الترجمة والأدب في اللغة الإنجليزية', nameEn: 'English Language, Literature and Translation', degreeCode: 'bachelor', credits: 131 },
        ],
      },
    ],
  },

  // =========================================================================
  // JERUSALEM — Verified Higher Education Institutions
  // =========================================================================
  {
    nameAr: 'كلية المقاصد الجامعية - القدس',
    nameEn: 'Al-Makassed University College',
    slug: 'al-makassed-university-college-jerusalem',
    region: 'jerusalem',
    city: 'Mount of Olives, Jerusalem',
    governorateAr: 'محافظة القدس',
    governorateEn: 'Jerusalem Governorate',
    institutionType: 'university_college',
    officialWebsite: 'https://almakassed-college.com',
    sourceUrl: 'https://almakassed-college.com',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Al-Makassed University College (almakassed-college.com)',
    colleges: [
      {
        nameAr: 'كلية علوم التمريض - المقاصد',
        nameEn: 'Faculty of Nursing Sciences - Al-Makassed',
        programs: [
          { nameAr: 'علوم التمريض', nameEn: 'Nursing Sciences', degreeCode: 'bachelor', credits: 140 },
        ],
      },
    ],
  },
  {
    nameAr: 'كلية الأمة الجامعية - القدس',
    nameEn: 'Al-Ummah University College - Jerusalem',
    slug: 'al-ummah-university-college-jerusalem',
    region: 'jerusalem',
    city: 'Al-Ram, Jerusalem',
    governorateAr: 'محافظة القدس',
    governorateEn: 'Jerusalem Governorate',
    institutionType: 'university_college',
    officialWebsite: 'https://www.alummah.ps',
    sourceUrl: 'https://www.alummah.ps',
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'verified',
    sourceNote: 'Official academic catalog — Al-Ummah University College Jerusalem (alummah.ps)',
    colleges: [
      {
        nameAr: 'برامج البكالوريوس - كلية الأمة الجامعية',
        nameEn: 'Bachelor Programs - Al-Ummah University College',
        programs: [
          { nameAr: 'التصميم الجرافيكي', nameEn: 'Graphic Design', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'اللغة العبرية وآدابها والتأهيل التربوي', nameEn: 'Hebrew Language and Educational Qualification', degreeCode: 'bachelor', credits: 132 },
          { nameAr: 'رياض الأطفال وتربية الطفل', nameEn: 'Early Childhood Education', degreeCode: 'bachelor', credits: 132 },
        ],
      },
      {
        nameAr: 'برامج الدبلوم المتوسط والتقني - كلية الأمة الجامعية',
        nameEn: 'Technical Diploma Programs - Al-Ummah University College',
        programs: [
          { nameAr: 'دبلوم المحاسبة التقنية', nameEn: 'Diploma in Technical Accounting', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم برمجة تطبيقات الحاسوب والويب', nameEn: 'Diploma in Computer and Web Programming', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم الإدارة وأتمتة المكاتب', nameEn: 'Diploma in Office Management and Automation', degreeCode: 'diploma', credits: 72 },
          { nameAr: 'دبلوم تكنولوجيا التمديدات الكهربائية والطاقة المتجددة', nameEn: 'Diploma in Electrical Installations and Renewable Energy', degreeCode: 'diploma', credits: 72 },
        ],
      },
    ],
  },

  // =========================================================================
  // MOHE-Accredited Institutions Pending Catalog Verification (HIDDEN FROM STUDENTS)
  // =========================================================================
  {
    nameAr: 'كلية الدعوة الإسلامية - غزة',
    nameEn: 'Al-Dawa Islamic College - Gaza',
    slug: 'al-dawa-islamic-college-gaza',
    region: 'gaza',
    city: 'Gaza City',
    governorateAr: 'محافظة غزة',
    governorateEn: 'Gaza Governorate',
    institutionType: 'university_college',
    officialWebsite: MOHE_URL,
    sourceUrl: MOHE_URL,
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'incomplete',
    sourceNote: 'Listed on MOHE Palestine accredited registry — full college/specialization prospectus pending administrative review',
    colleges: [],
  },
  {
    nameAr: 'كلية الروضة للعلوم المهنية - نابلس',
    nameEn: 'Al-Rawdah College for Vocational Sciences - Nablus',
    slug: 'al-rawdah-college-nablus',
    region: 'west_bank',
    city: 'Nablus',
    governorateAr: 'محافظة نابلس',
    governorateEn: 'Nablus Governorate',
    institutionType: 'community_college',
    officialWebsite: MOHE_URL,
    sourceUrl: MOHE_URL,
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'incomplete',
    sourceNote: 'Listed on MOHE Palestine accredited registry — full college/specialization prospectus pending administrative review',
    colleges: [],
  },
  {
    nameAr: 'كلية وجدي نهاد أبو غربية التكنولوجية - القدس',
    nameEn: 'Wajdi Nihad Abu Gharbieh University College - Jerusalem',
    slug: 'wajdi-nihad-abu-gharbieh-college-jerusalem',
    region: 'jerusalem',
    city: 'Beit Hanina, Jerusalem',
    governorateAr: 'محافظة القدس',
    governorateEn: 'Jerusalem Governorate',
    institutionType: 'university_college',
    officialWebsite: MOHE_URL,
    sourceUrl: MOHE_URL,
    verifiedDate: VERIFIED_DATE,
    verificationStatus: 'incomplete',
    sourceNote: 'Listed on MOHE Palestine accredited registry — full college/specialization prospectus pending administrative review',
    colleges: [],
  },
];
