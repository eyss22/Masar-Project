import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { getDb, getStorageDir, runInTransaction, closeDb } from '../db.ts';

interface CollegeDef {
  key: string;
  nameAr: string;
  nameEn: string;
  programs: Array<{
    key: string;
    nameAr: string;
    nameEn: string;
    degreeCode: 'bachelor' | 'diploma' | 'master';
    credits: number;
  }>;
}

interface BookDef {
  collegeKey: string;
  programKeys: string[];
  courseCode: string;
  courseAr: string;
  courseEn: string;
  titleAr: string;
  titleEn: string;
  author: string;
  summaryAr: string;
  summaryEn: string;
  year: number;
  edition: string;
  language: 'ar' | 'en';
  publisher: string;
  isbn: string | null;
  externalUrl: string;
  sourceTypeAr: string;
  sourceTypeEn: string;
  categorySlug: 'academic-books' | 'scientific-references';
  academicLevel: number;
  semesterNumber: number;
  license: string;
  alAqsaVerified: boolean;
}

interface OppDef {
  fieldKey: string;
  pathKey: string;
  type: 'training_course' | 'professional_certificate';
  titleAr: string;
  titleEn: string;
  providerName: string;
  descriptionAr: string;
  descriptionEn: string;
  externalUrl: string;
  language: 'ar' | 'en' | 'bilingual';
  level: 'beginner' | 'intermediate' | 'advanced';
  costType: 'free' | 'paid' | 'unspecified';
  price: number | null;
  currency: string | null;
}

const AL_AQSA_COLLEGES: CollegeDef[] = [
  {
    key: 'mgmt',
    nameAr: 'كلية الإدارة والتمويل',
    nameEn: 'Faculty of Management and Finance',
    programs: [
      { key: 'ba', nameAr: 'إدارة الأعمال', nameEn: 'Business Administration', degreeCode: 'bachelor', credits: 132 },
      { key: 'acc', nameAr: 'المحاسبة', nameEn: 'Accounting', degreeCode: 'bachelor', credits: 132 },
      { key: 'mis', nameAr: 'نظم المعلومات الإدارية', nameEn: 'Management Information Systems', degreeCode: 'bachelor', credits: 132 },
      { key: 'fin', nameAr: 'الإدارة المالية والمصرفية', nameEn: 'Finance and Banking', degreeCode: 'bachelor', credits: 132 },
      { key: 'mkt', nameAr: 'التسويق', nameEn: 'Marketing', degreeCode: 'bachelor', credits: 132 },
    ],
  },
  {
    key: 'it',
    nameAr: 'كلية الحاسبات وتكنولوجيا المعلومات',
    nameEn: 'Faculty of Computing and Information Technology',
    programs: [
      { key: 'cs', nameAr: 'علم الحاسوب', nameEn: 'Computer Science', degreeCode: 'bachelor', credits: 136 },
      { key: 'ait', nameAr: 'تكنولوجيا المعلومات التطبيقية', nameEn: 'Applied Information Technology', degreeCode: 'bachelor', credits: 136 },
      { key: 'net', nameAr: 'تكنولوجيا الشبكات والهواتف النقالة', nameEn: 'Networking and Mobile Technology', degreeCode: 'bachelor', credits: 136 },
    ],
  },
  {
    key: 'med',
    nameAr: 'كلية العلوم الطبية',
    nameEn: 'Faculty of Medical Sciences',
    programs: [
      { key: 'mls', nameAr: 'العلوم الطبية المخبرية', nameEn: 'Medical Laboratory Sciences', degreeCode: 'bachelor', credits: 140 },
      { key: 'nur', nameAr: 'التمريض', nameEn: 'Nursing', degreeCode: 'bachelor', credits: 142 },
    ],
  },
  {
    key: 'edu',
    nameAr: 'كلية التربية',
    nameEn: 'Faculty of Education',
    programs: [
      { key: 'pcg', nameAr: 'الإرشاد النفسي والتوجيه التربوي', nameEn: 'Psychological Counseling and Educational Guidance', degreeCode: 'bachelor', credits: 132 },
      { key: 'elem', nameAr: 'التعليم الأساسي', nameEn: 'Elementary Education', degreeCode: 'bachelor', credits: 132 },
      { key: 'sciedu', nameAr: 'تعليم العلوم', nameEn: 'Science Education', degreeCode: 'bachelor', credits: 132 },
      { key: 'mathedu', nameAr: 'تعليم الرياضيات', nameEn: 'Mathematics Education', degreeCode: 'bachelor', credits: 132 },
      { key: 'engedu', nameAr: 'تعليم اللغة الإنجليزية', nameEn: 'English Language Teaching', degreeCode: 'bachelor', credits: 132 },
    ],
  },
  {
    key: 'arts',
    nameAr: 'كلية الآداب والعلوم الإنسانية',
    nameEn: 'Faculty of Arts and Human Sciences',
    programs: [
      { key: 'arab', nameAr: 'اللغة العربية وآدابها', nameEn: 'Arabic Language and Literature', degreeCode: 'bachelor', credits: 132 },
      { key: 'engl', nameAr: 'اللغة الإنجليزية وآدابها', nameEn: 'English Language and Literature', degreeCode: 'bachelor', credits: 132 },
      { key: 'hist', nameAr: 'التاريخ', nameEn: 'History', degreeCode: 'bachelor', credits: 132 },
      { key: 'geog', nameAr: 'الجغرافيا', nameEn: 'Geography', degreeCode: 'bachelor', credits: 132 },
      { key: 'lis', nameAr: 'علم المكتبات والمعلومات', nameEn: 'Library and Information Science', degreeCode: 'bachelor', credits: 132 },
    ],
  },
  {
    key: 'sci',
    nameAr: 'كلية العلوم التطبيقية',
    nameEn: 'Faculty of Applied Sciences',
    programs: [
      { key: 'math', nameAr: 'الرياضيات', nameEn: 'Mathematics', degreeCode: 'bachelor', credits: 132 },
      { key: 'phys', nameAr: 'الفيزياء', nameEn: 'Physics', degreeCode: 'bachelor', credits: 132 },
      { key: 'chem', nameAr: 'الكيمياء', nameEn: 'Chemistry', degreeCode: 'bachelor', credits: 132 },
      { key: 'bio', nameAr: 'الأحياء (العلوم الحياتية)', nameEn: 'Biology', degreeCode: 'bachelor', credits: 132 },
    ],
  },
  {
    key: 'media',
    nameAr: 'كلية الإعلام',
    nameEn: 'Faculty of Media',
    programs: [
      { key: 'jour', nameAr: 'الصحافة والنشر', nameEn: 'Journalism and Publishing', degreeCode: 'bachelor', credits: 132 },
      { key: 'pr', nameAr: 'العلاقات العامة والإعلان', nameEn: 'Public Relations and Advertising', degreeCode: 'bachelor', credits: 132 },
    ],
  },
  {
    key: 'arts_fine',
    nameAr: 'كلية الفنون الجميلة',
    nameEn: 'Faculty of Fine Arts',
    programs: [
      { key: 'gd', nameAr: 'الفنون التشكيلية والتصميم الجرافيكي', nameEn: 'Fine Arts and Graphic Design', degreeCode: 'bachelor', credits: 132 },
      { key: 'int', nameAr: 'الديكور والتصميم الداخلي', nameEn: 'Interior Design and Decoration', degreeCode: 'bachelor', credits: 132 },
    ],
  },
  {
    key: 'pe',
    nameAr: 'كلية التربية البدنية والرياضة',
    nameEn: 'Faculty of Physical Education and Sports',
    programs: [
      { key: 'ped', nameAr: 'التربية البدنية والرياضية', nameEn: 'Physical Education and Sports', degreeCode: 'bachelor', credits: 132 },
      { key: 'coach', nameAr: 'التدريب الرياضي', nameEn: 'Sports Coaching', degreeCode: 'bachelor', credits: 132 },
    ],
  },
  {
    key: 'cc',
    nameAr: 'كلية مجتمع الأقصى للدراسات المتوسطة',
    nameEn: 'Al-Aqsa Community College for Intermediate Studies',
    programs: [
      { key: 'mm', nameAr: 'الوسائط المتعددة وتصميم الجرافيك', nameEn: 'Multimedia and Graphic Design', degreeCode: 'diploma', credits: 68 },
      { key: 'ece', nameAr: 'تربية الطفل', nameEn: 'Early Childhood Education', degreeCode: 'diploma', credits: 68 },
      { key: 'badip', nameAr: 'إدارة الأعمال (دبلوم)', nameEn: 'Business Administration (Diploma)', degreeCode: 'diploma', credits: 68 },
    ],
  },
];

const BOOKS: BookDef[] = [
  // 1. Faculty of Computing & IT (8)
  {
    collegeKey: 'it',
    programKeys: ['cs', 'ait'],
    courseCode: 'AQSA-CS201',
    courseAr: 'تراكيب البيانات والخوارزميات',
    courseEn: 'Data Structures and Algorithms',
    titleAr: 'مقدمة في الخوارزميات (Introduction to Algorithms)',
    titleEn: 'Introduction to Algorithms (4th Edition)',
    author: 'Thomas H. Cormen, Charles E. Leiserson, Ronald L. Rivest, Clifford Stein',
    summaryAr: 'مرجع أكاديمي معتمد عالميًا في تحليل الخوارزميات وهياكل البيانات والرسوم البيانية والبرمجة الديناميكية.',
    summaryEn: 'Comprehensive academic textbook covering algorithm analysis, data structures, graph algorithms, and dynamic programming.',
    year: 2022,
    edition: '4th Edition',
    language: 'en',
    publisher: 'The MIT Press',
    isbn: '9780262046305',
    externalUrl: 'https://openlibrary.org/isbn/9780262046305',
    sourceTypeAr: 'سجل ببليوغرافي موثق (Open Library / MIT Press)',
    sourceTypeEn: 'Verified Bibliographic Record (Open Library / MIT Press)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'it',
    programKeys: ['cs', 'ait'],
    courseCode: 'AQSA-CS204',
    courseAr: 'نظم إدارة قواعد البيانات',
    courseEn: 'Database Management Systems',
    titleAr: 'مفاهيم أنظمة قواعد البيانات (Database System Concepts)',
    titleEn: 'Database System Concepts (7th Edition)',
    author: 'Abraham Silberschatz, Henry F. Korth, S. Sudarshan',
    summaryAr: 'كتاب جامعي أساسي يغطي النموذج العلائقي، لغة SQL، التطبيع، المعاملات، وتصميم قواعد البيانات.',
    summaryEn: 'Foundational university textbook covering relational modeling, SQL, normalization, transactions, and database design.',
    year: 2020,
    edition: '7th Edition',
    language: 'en',
    publisher: 'McGraw-Hill Education',
    isbn: '9780078022159',
    externalUrl: 'https://www.db-book.com/',
    sourceTypeAr: 'الموقع الرسمي المرافق للكتاب (McGraw-Hill / db-book.com)',
    sourceTypeEn: 'Official Textbook Companion Site (db-book.com)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Companion Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'it',
    programKeys: ['net', 'cs'],
    courseCode: 'AQSA-NET201',
    courseAr: 'شبكات الحاسوب وبروتوكولات الاتصال',
    courseEn: 'Computer Networks',
    titleAr: 'شبكات الحاسوب: مقاربة من الأعلى إلى الأسفل (Computer Networking)',
    titleEn: 'Computer Networking: A Top-Down Approach (8th Edition)',
    author: 'James F. Kurose, Keith W. Ross',
    summaryAr: 'مرجع شامل لشبكات الحاسوب يشرح طبقات الإنترنت وبروتوكولات TCP/IP والتوجيه وأمن الشبكات.',
    summaryEn: 'Standard university networking textbook exploring application-to-physical layers, TCP/IP, routing, and network security.',
    year: 2021,
    edition: '8th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780136681540',
    externalUrl: 'https://www.pearson.com/en-us/subject-catalog/p/computer-networking-a-top-down-approach/P200000003335/9780136681540',
    sourceTypeAr: 'صفحة الناشر الأكاديمي الرسمية (Pearson)',
    sourceTypeEn: 'Official Academic Publisher Page (Pearson)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'it',
    programKeys: ['cs', 'net'],
    courseCode: 'AQSA-CS301',
    courseAr: 'نظم التشغيل',
    courseEn: 'Operating Systems',
    titleAr: 'مفاهيم أنظمة التشغيل (Operating System Concepts)',
    titleEn: 'Operating System Concepts (10th Edition)',
    author: 'Abraham Silberschatz, Peter B. Galvin, Greg Gagne',
    summaryAr: 'يتناول إدارة العمليات والخيوط، جدولة المعالج، إدارة الذاكرة، وأنظمة الملفات والحماية.',
    summaryEn: 'Covers process and thread management, CPU scheduling, memory management, file systems, and OS security.',
    year: 2018,
    edition: '10th Edition',
    language: 'en',
    publisher: 'John Wiley & Sons',
    isbn: '9781119320913',
    externalUrl: 'https://www.os-book.com/',
    sourceTypeAr: 'الموقع الرسمي المرافق للكتاب (Wiley / os-book.com)',
    sourceTypeEn: 'Official Textbook Companion Site (os-book.com)',
    categorySlug: 'academic-books',
    academicLevel: 3,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Companion Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'it',
    programKeys: ['cs', 'ait'],
    courseCode: 'AQSA-CS305',
    courseAr: 'هندسة البرمجيات',
    courseEn: 'Software Engineering',
    titleAr: 'هندسة البرمجيات (Software Engineering)',
    titleEn: 'Software Engineering (10th Edition)',
    author: 'Ian Sommerville',
    summaryAr: 'يشرح دورة حياة البرمجيات، المنهجيات الرشيقة، هندسة المتطلبات، التصميم المعماري، واختبار الأنظمة.',
    summaryEn: 'Presents software processes, agile development, requirements engineering, architectural design, and testing.',
    year: 2016,
    edition: '10th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780133943030',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780133943030',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Pearson)',
    sourceTypeEn: 'Google Books Bibliographic Record (Pearson)',
    categorySlug: 'academic-books',
    academicLevel: 3,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'it',
    programKeys: ['cs', 'ait'],
    courseCode: 'AQSA-CS102',
    courseAr: 'البرمجة الكائنية بلغة جافا',
    courseEn: 'Object-Oriented Programming with Java',
    titleAr: 'البدء بلغة جافا: من تراكيب التحكم إلى الكائنات (Starting Out with Java)',
    titleEn: 'Starting Out with Java: From Control Structures through Objects (8th Edition)',
    author: 'Tony Gaddis',
    summaryAr: 'كتاب تأسيسي يشرح أساسيات البرمجة بلغة Java والكائنات والوراثة وتعدد الأشكال ومعالجة الاستثناءات.',
    summaryEn: 'Introductory textbook guiding students through Java fundamentals, classes, inheritance, polymorphism, and exceptions.',
    year: 2024,
    edition: '8th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780137357956',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780137357956',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Pearson)',
    sourceTypeEn: 'Google Books Bibliographic Record (Pearson)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'it',
    programKeys: ['cs', 'ait'],
    courseCode: 'AQSA-CS101',
    courseAr: 'أساسيات البرمجة بلغة C++',
    courseEn: 'Programming Fundamentals in C++',
    titleAr: 'كيف تبرمج بلغة C++ (C++ How to Program)',
    titleEn: 'C++ How to Program (10th Edition)',
    author: 'Paul Deitel, Harvey Deitel',
    summaryAr: 'يغطي أساسيات البرمجة المهيكلة والكائنية بلغة C++، المؤشرات، القوالب، ومكتبة القياس القياسية STL.',
    summaryEn: 'Covers structured and object-oriented C++ programming, pointers, templates, and the Standard Template Library.',
    year: 2017,
    edition: '10th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780134448237',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780134448237',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Pearson)',
    sourceTypeEn: 'Google Books Bibliographic Record (Pearson)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'it',
    programKeys: ['cs', 'ait'],
    courseCode: 'AQSA-CS401',
    courseAr: 'الذكاء الاصطناعي',
    courseEn: 'Artificial Intelligence',
    titleAr: 'الذكاء الاصطناعي: مقاربة حديثة (Artificial Intelligence: A Modern Approach)',
    titleEn: 'Artificial Intelligence: A Modern Approach (4th Edition)',
    author: 'Stuart J. Russell, Peter Norvig',
    summaryAr: 'المرجع الجامعي الرائد في خوارزميات البحث، الاستدلال المنطقي، التخطيط، وتعلم الآلة والشبكات العصبية.',
    summaryEn: 'Leading university textbook on intelligent agents, search, reasoning, probabilistic models, and machine learning.',
    year: 2020,
    edition: '4th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780134610993',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780134610993',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Pearson)',
    sourceTypeEn: 'Google Books Bibliographic Record (Pearson)',
    categorySlug: 'scientific-references',
    academicLevel: 4,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },

  // 2. Faculty of Management & Finance (10)
  {
    collegeKey: 'mgmt',
    programKeys: ['mis'],
    courseCode: 'AQSA-MIS201',
    courseAr: 'نظم المعلومات الإدارية',
    courseEn: 'Management Information Systems',
    titleAr: 'نظم المعلومات الإدارية (دار المسيرة)',
    titleEn: 'Management Information Systems (Arabic Edition — Qandilji & Al-Janabi)',
    author: 'أ.د. عامر إبراهيم قنديلجي، د. علاء الدين عبد القادر الجنابي',
    summaryAr: 'مرجع عربي معتمد في الجامعات العربية يتناول نظم المعلومات الإدارية ودعم القرار والتحول الرقمي في المنظمات.',
    summaryEn: 'Widely adopted Arabic textbook covering management information systems, decision support, and organizational IS.',
    year: 2024,
    edition: 'الطبعة الرابعة عشرة',
    language: 'ar',
    publisher: 'دار المسيرة للنشر والتوزيع والطباعة - عمان',
    isbn: '9789957062552',
    externalUrl: 'https://books.google.com/books?vid=ISBN9789957062552',
    sourceTypeAr: 'فهرس Google Books / دار المسيرة',
    sourceTypeEn: 'Google Books / Dar Al-Masirah Catalog',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'mgmt',
    programKeys: ['mis', 'ba'],
    courseCode: 'AQSA-MIS301',
    courseAr: 'نظم المعلومات الإدارية وتطبيقاتها الرقمية',
    courseEn: 'Managing the Digital Firm',
    titleAr: 'نظم المعلومات الإدارية: إدارة المؤسسة الرقمية (Laudon & Laudon)',
    titleEn: 'Management Information Systems: Managing the Digital Firm (18th Edition)',
    author: 'Kenneth C. Laudon, Jane P. Laudon',
    summaryAr: 'يربط بين استراتيجية الأعمال وتقنية المعلومات والذكاء التجاري وأمن المعلومات في المؤسسات المعاصرة.',
    summaryEn: 'Integrates business strategy, enterprise systems, business intelligence, and digital security in modern firms.',
    year: 2025,
    edition: '18th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780138344245',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780138344245',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Pearson)',
    sourceTypeEn: 'Google Books Bibliographic Record (Pearson)',
    categorySlug: 'academic-books',
    academicLevel: 3,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'mgmt',
    programKeys: ['acc', 'fin'],
    courseCode: 'AQSA-ACC101',
    courseAr: 'مبادئ المحاسبة المالية',
    courseEn: 'Principles of Financial Accounting',
    titleAr: 'مبادئ المحاسبة المالية (الذيبة والرمحي)',
    titleEn: 'Principles of Financial Accounting (Arabic Edition — Al-Theeba & Al-Ramahi)',
    author: 'أ.د. زياد عبد الحليم الذيبة، أ.د. نضال محمود الرمحي',
    summaryAr: 'يشرح الدورة المحاسبية، القيود اليومية، التسويات الجردية، وإعداد القوائم المالية وفق المعايير المحاسبية.',
    summaryEn: 'Covers the accounting cycle, journal entries, adjusting entries, and financial statement preparation in Arabic.',
    year: 2018,
    edition: 'الطبعة المعتمدة - دار المسيرة',
    language: 'ar',
    publisher: 'دار المسيرة للنشر والتوزيع والطباعة - عمان',
    isbn: '9789957066390',
    externalUrl: 'https://books.google.com/books?vid=ISBN9789957066390',
    sourceTypeAr: 'فهرس Google Books / دار المسيرة',
    sourceTypeEn: 'Google Books / Dar Al-Masirah Catalog',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'mgmt',
    programKeys: ['acc'],
    courseCode: 'AQSA-ACC102',
    courseAr: 'المحاسبة المالية بالإنجليزية',
    courseEn: 'Accounting Principles',
    titleAr: 'مبادئ المحاسبة (Accounting Principles - Weygandt)',
    titleEn: 'Accounting Principles (15th Edition)',
    author: 'Jerry J. Weygandt, Paul D. Kimmel, Jill E. Mitchell',
    summaryAr: 'مرجع دولي في المحاسبة المالية والإدارية يغطي الأصول والالتزامات والتدفقات النقدية وتحليل القوائم.',
    summaryEn: 'International accounting textbook covering GAAP/IFRS fundamentals, assets, liabilities, cash flows, and analysis.',
    year: 2024,
    edition: '15th Edition',
    language: 'en',
    publisher: 'John Wiley & Sons',
    isbn: '9781394254798',
    externalUrl: 'https://books.google.com/books?vid=ISBN9781394254798',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Wiley)',
    sourceTypeEn: 'Google Books Bibliographic Record (Wiley)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'mgmt',
    programKeys: ['ba', 'badip'],
    courseCode: 'AQSA-BUS101',
    courseAr: 'مبادئ إدارة الأعمال',
    courseEn: 'Principles of Business Administration',
    titleAr: 'إدارة الأعمال وفق منظور معاصر',
    titleEn: 'Business Administration from a Contemporary Perspective (Arabic)',
    author: 'د. أنس عبد الباسط عباس',
    summaryAr: 'يقدم مدخلًا حديثًا لوظائف الإدارة من تخطيط وتنظيم وتوجيه ورقابة في بيئة الأعمال المعاصرة.',
    summaryEn: 'Introduces contemporary management functions including planning, organizing, leading, and controlling.',
    year: 2011,
    edition: 'دار المسيرة - عمان',
    language: 'ar',
    publisher: 'دار المسيرة للنشر والتوزيع والطباعة - عمان',
    isbn: '9789957067724',
    externalUrl: 'https://books.google.com/books?vid=ISBN9789957067724',
    sourceTypeAr: 'فهرس Google Books / دار المسيرة',
    sourceTypeEn: 'Google Books / Dar Al-Masirah Catalog',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'mgmt',
    programKeys: ['mkt', 'ba'],
    courseCode: 'AQSA-MKT101',
    courseAr: 'مبادئ التسويق',
    courseEn: 'Principles of Marketing',
    titleAr: 'مبادئ التسويق (Principles of Marketing - Kotler & Armstrong)',
    titleEn: 'Principles of Marketing (20th Edition)',
    author: 'Philip Kotler, Gary Armstrong',
    summaryAr: 'الكتاب المرجعي الأشهر في التسويق وبناء قيمة العميل، تجزئة السوق، المزيج التسويقي، والتسويق الرقمي.',
    summaryEn: 'Flagship marketing textbook covering customer value, segmentation, marketing mix, and digital strategy.',
    year: 2026,
    edition: '20th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780135413265',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780135413265',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Pearson)',
    sourceTypeEn: 'Google Books Bibliographic Record (Pearson)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'mgmt',
    programKeys: ['fin', 'acc'],
    courseCode: 'AQSA-FIN201',
    courseAr: 'أساسيات الإدارة المالية وتمويل الشركات',
    courseEn: 'Fundamentals of Corporate Finance',
    titleAr: 'أساسيات تمويل الشركات (Fundamentals of Corporate Finance)',
    titleEn: 'Fundamentals of Corporate Finance (13th Edition)',
    author: 'Stephen A. Ross, Randolph W. Westerfield, Bradford D. Jordan',
    summaryAr: 'يشرح القيمة الزمنية للنقود، تقييم الأسهم والسندات، الموازنة الرأسمالية، وإدارة المخاطر المالية.',
    summaryEn: 'Explains time value of money, valuation, capital budgeting, cost of capital, and financial risk.',
    year: 2021,
    edition: '13th Edition',
    language: 'en',
    publisher: 'McGraw-Hill Education',
    isbn: '9781260772395',
    externalUrl: 'https://books.google.com/books?vid=ISBN9781260772395',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (McGraw-Hill)',
    sourceTypeEn: 'Google Books Bibliographic Record (McGraw-Hill)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'mgmt',
    programKeys: ['fin', 'ba', 'acc'],
    courseCode: 'AQSA-ECO101',
    courseAr: 'مبادئ الاقتصاد الجزئي والكلي',
    courseEn: 'Principles of Economics',
    titleAr: 'مبادئ الاقتصاد (Principles of Economics - Mankiw)',
    titleEn: 'Principles of Economics (10th Edition)',
    author: 'N. Gregory Mankiw',
    summaryAr: 'يتناول العرض والطلب، مرونة السوق، هياكل المنافسة، والناتج المحلي والسياسات النقدية والمالية.',
    summaryEn: 'Covers supply and demand, elasticity, market structures, GDP, inflation, and monetary/fiscal policy.',
    year: 2023,
    edition: '10th Edition',
    language: 'en',
    publisher: 'Cengage Learning',
    isbn: '9780357038312',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780357038312',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Cengage)',
    sourceTypeEn: 'Google Books Bibliographic Record (Cengage)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'mgmt',
    programKeys: ['ba'],
    courseCode: 'AQSA-BUS301',
    courseAr: 'السلوك التنظيمي',
    courseEn: 'Organizational Behavior',
    titleAr: 'السلوك التنظيمي (Organizational Behavior - Robbins & Judge)',
    titleEn: 'Organizational Behavior (18th Edition)',
    author: 'Stephen P. Robbins, Timothy A. Judge',
    summaryAr: 'يدرس سلوك الأفراد والفرق داخل المنظمات، الدافعية، القيادة، الاتصال، وإدارة التغيير التنظيمي.',
    summaryEn: 'Examines individual and group behavior in organizations, motivation, leadership, and organizational culture.',
    year: 2018,
    edition: '18th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780134729329',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780134729329',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Pearson)',
    sourceTypeEn: 'Google Books Bibliographic Record (Pearson)',
    categorySlug: 'academic-books',
    academicLevel: 3,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'mgmt',
    programKeys: ['ba'],
    courseCode: 'AQSA-BUS202',
    courseAr: 'إدارة الموارد البشرية',
    courseEn: 'Human Resource Management',
    titleAr: 'إدارة الموارد البشرية (خضير حمود وياسين الخرشة)',
    titleEn: 'Human Resource Management (Arabic Edition — Hammoud & Al-Kharsha)',
    author: 'أ.د. خضير كاظم حمود، د. ياسين كاسب الخرشة',
    summaryAr: 'يتناول استقطاب الكفاءات، الاختيار والتعيين، تقييم الأداء، التدريب والتطوير، ونظم التعويضات.',
    summaryEn: 'Covers talent acquisition, selection, performance appraisal, training, and compensation systems in Arabic.',
    year: 2015,
    edition: 'الطبعة السادسة',
    language: 'ar',
    publisher: 'دار المسيرة للنشر والتوزيع والطباعة - عمان',
    isbn: '9789957063733',
    externalUrl: 'https://books.google.com/books?vid=ISBN9789957063733',
    sourceTypeAr: 'فهرس Google Books / دار المسيرة',
    sourceTypeEn: 'Google Books / Dar Al-Masirah Catalog',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },

  // 3. Faculty of Medical Sciences (6)
  {
    collegeKey: 'med',
    programKeys: ['nur', 'mls'],
    courseCode: 'AQSA-MED101',
    courseAr: 'علم التشريح ووظائف الأعضاء',
    courseEn: 'Anatomy and Physiology',
    titleAr: 'علم التشريح ووظائف الأعضاء (Anatomy and Physiology 2e - OpenStax)',
    titleEn: 'Anatomy and Physiology 2e',
    author: 'J. Gordon Betts, Kelly A. Young, James A. Wise, Eddie Johnson, Brandon Poe',
    summaryAr: 'كتاب جامعي مفتوح المصدر محكّم يشرح أجهزة جسم الإنسان وبنيتها التشريحية ووظائفها الفسيولوجية.',
    summaryEn: 'Peer-reviewed open-access textbook detailing human body systems, structural anatomy, and physiological regulation.',
    year: 2022,
    edition: '2nd Edition',
    language: 'en',
    publisher: 'OpenStax / Rice University',
    isbn: '9781711494050',
    externalUrl: 'https://openstax.org/details/books/anatomy-and-physiology-2e',
    sourceTypeAr: 'كتاب جامعي مفتوح المصدر (OpenStax - CC BY 4.0)',
    sourceTypeEn: 'Open Educational Resource (OpenStax - CC BY 4.0)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'CC-BY-4.0 (OpenStax Legal Free Access)',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'med',
    programKeys: ['mls', 'nur'],
    courseCode: 'AQSA-MLS201',
    courseAr: 'علم الأحياء الدقيقة الطبية',
    courseEn: 'Medical Microbiology',
    titleAr: 'علم الأحياء الدقيقة (Microbiology - OpenStax)',
    titleEn: 'Microbiology (OpenStax / ASM Press)',
    author: 'Nina Parker, Mark Schneegurt, Anh-Hue Thi Tu, Philip Lister, Brian M. Forster',
    summaryAr: 'مرجع مفتوح المصدر يغطي البكتيريا والفيروسات والفطريات والمناعة وتشخيص العدوى المخبرية.',
    summaryEn: 'Open-access textbook covering bacteriology, virology, mycology, immunology, and diagnostic microbiology.',
    year: 2016,
    edition: '1st Edition',
    language: 'en',
    publisher: 'OpenStax / ASM Press',
    isbn: '9781938168147',
    externalUrl: 'https://openstax.org/details/books/microbiology',
    sourceTypeAr: 'كتاب جامعي مفتوح المصدر (OpenStax - CC BY 4.0)',
    sourceTypeEn: 'Open Educational Resource (OpenStax - CC BY 4.0)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'CC-BY-4.0 (OpenStax Legal Free Access)',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'med',
    programKeys: ['nur'],
    courseCode: 'AQSA-NUR101',
    courseAr: 'أساسيات التمريض السريري',
    courseEn: 'Fundamentals of Nursing',
    titleAr: 'أساسيات التمريض (Potter & Perry Fundamentals of Nursing)',
    titleEn: 'Fundamentals of Nursing (11th Edition)',
    author: 'Patricia A. Potter, Anne Griffin Perry, Patricia Stockert, Amy Hall',
    summaryAr: 'مرجع تمريضي أساسي يغطي العملية التمريضية، سلامة المرضى، العلامات الحيوية، ومهارات الرعاية السريرية.',
    summaryEn: 'Core nursing textbook covering the nursing process, patient safety, clinical assessment, and foundational skills.',
    year: 2021,
    edition: '11th Edition',
    language: 'en',
    publisher: 'Elsevier',
    isbn: '9780323810340',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780323810340',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Elsevier)',
    sourceTypeEn: 'Google Books Bibliographic Record (Elsevier)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'med',
    programKeys: ['mls'],
    courseCode: 'AQSA-MLS301',
    courseAr: 'الكيمياء السريرية',
    courseEn: 'Clinical Chemistry',
    titleAr: 'الكيمياء السريرية: المبادئ والتقنيات والارتباطات (Bishop)',
    titleEn: 'Clinical Chemistry: Principles, Techniques, and Correlations (9th Edition)',
    author: 'Michael L. Bishop, Edward P. Fody, Carleen Van Siclen, James March Mistler',
    summaryAr: 'يتناول التحاليل الكيميائية الحيوية للدم والسوائل، الإنزيمات، وظائف الكبد والكلى، وضبط الجودة المخبرية.',
    summaryEn: 'Covers analytical techniques, electrolytes, enzymes, organ function panels, and clinical laboratory QA.',
    year: 2023,
    edition: '9th Edition',
    language: 'en',
    publisher: 'Jones & Bartlett Learning',
    isbn: '9781284238860',
    externalUrl: 'https://books.google.com/books?vid=ISBN9781284238860',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Jones & Bartlett)',
    sourceTypeEn: 'Google Books Bibliographic Record (Jones & Bartlett)',
    categorySlug: 'academic-books',
    academicLevel: 3,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'med',
    programKeys: ['mls'],
    courseCode: 'AQSA-MLS302',
    courseAr: 'أمراض الدم السريرية',
    courseEn: 'Clinical Hematology',
    titleAr: 'أمراض الدم السريرية وتطبيقاتها (Rodak Hematology)',
    titleEn: "Rodak's Hematology: Clinical Principles and Applications (7th Edition)",
    author: 'Elaine M. Keohane, Larry C. Larson, Jeanine M. Walenga',
    summaryAr: 'مرجع تخصصي لطلاب المختبرات الطبية في فحص خلايا الدم، فقر الدم، التخثر، وتشخيص اضطرابات الدم.',
    summaryEn: 'Specialized medical laboratory reference covering hematopoiesis, anemias, hemostasis, and diagnostic microscopy.',
    year: 2025,
    edition: '7th Edition',
    language: 'en',
    publisher: 'Elsevier',
    isbn: '9780323936507',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780323936507',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Elsevier)',
    sourceTypeEn: 'Google Books Bibliographic Record (Elsevier)',
    categorySlug: 'scientific-references',
    academicLevel: 3,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'med',
    programKeys: ['nur', 'mls'],
    courseCode: 'AQSA-MED102',
    courseAr: 'المصطلحات الطبية',
    courseEn: 'Medical Terminology',
    titleAr: 'لغة الطب والمصطلحات الطبية (The Language of Medicine)',
    titleEn: 'The Language of Medicine (13th Edition)',
    author: 'Davi-Ellen Chabner',
    summaryAr: 'يشرح الجذور والسوابق واللواحق اللاتينية واليونانية للمصطلحات الطبية المرتبطة بكل جهاز حيوي.',
    summaryEn: 'Systematic guide to medical prefixes, suffixes, root words, and anatomical terminology across body systems.',
    year: 2024,
    edition: '13th Edition',
    language: 'en',
    publisher: 'Elsevier',
    isbn: '9780443105074',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780443105074',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Elsevier)',
    sourceTypeEn: 'Google Books Bibliographic Record (Elsevier)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },

  // 4. Faculty of Applied Sciences (5)
  {
    collegeKey: 'sci',
    programKeys: ['math', 'mathedu', 'cs'],
    courseCode: 'AQSA-MATH101',
    courseAr: 'التفاضل والتكامل 1',
    courseEn: 'Calculus I',
    titleAr: 'التفاضل والتكامل — المجلد الأول (Calculus Volume 1 - OpenStax)',
    titleEn: 'Calculus Volume 1 (OpenStax)',
    author: 'Gilbert Strang, Edwin "Jed" Herman',
    summaryAr: 'كتاب جامعي مفتوح المصدر يغطي النهايات والاتصال والمشتقات وتطبيقاتها والتكامل المحدود.',
    summaryEn: 'Open-access university calculus textbook covering limits, continuity, derivatives, applications, and definite integrals.',
    year: 2016,
    edition: '1st Edition',
    language: 'en',
    publisher: 'OpenStax / Rice University',
    isbn: '9781947172135',
    externalUrl: 'https://openstax.org/details/books/calculus-volume-1',
    sourceTypeAr: 'كتاب جامعي مفتوح المصدر (OpenStax - CC BY-NC-SA 4.0)',
    sourceTypeEn: 'Open Educational Resource (OpenStax - CC BY-NC-SA 4.0)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'CC-BY-NC-SA-4.0 (OpenStax Legal Free Access)',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'sci',
    programKeys: ['math', 'mathedu'],
    courseCode: 'AQSA-MATH102',
    courseAr: 'التفاضل والتكامل 2',
    courseEn: 'Calculus II',
    titleAr: 'التفاضل والتكامل — المجلد الثاني (Calculus Volume 2 - OpenStax)',
    titleEn: 'Calculus Volume 2 (OpenStax)',
    author: 'Gilbert Strang, Edwin "Jed" Herman',
    summaryAr: 'يغطي تقنيات التكامل، المعادلات التفاضلية، المتسلسلات اللانهائية، والإحداثيات القطبية.',
    summaryEn: 'Covers integration techniques, differential equations, sequences and series, and parametric/polar coordinates.',
    year: 2016,
    edition: '1st Edition',
    language: 'en',
    publisher: 'OpenStax / Rice University',
    isbn: '9781947172142',
    externalUrl: 'https://openstax.org/details/books/calculus-volume-2',
    sourceTypeAr: 'كتاب جامعي مفتوح المصدر (OpenStax - CC BY-NC-SA 4.0)',
    sourceTypeEn: 'Open Educational Resource (OpenStax - CC BY-NC-SA 4.0)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 2,
    license: 'CC-BY-NC-SA-4.0 (OpenStax Legal Free Access)',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'sci',
    programKeys: ['chem', 'sciedu', 'mls'],
    courseCode: 'AQSA-CHEM101',
    courseAr: 'الكيمياء العامة',
    courseEn: 'General Chemistry',
    titleAr: 'الكيمياء العامة (Chemistry 2e - OpenStax)',
    titleEn: 'Chemistry 2e (OpenStax)',
    author: 'Paul Flowers, Klaus Theopold, Richard Langley, William R. Robinson',
    summaryAr: 'مرجع مفتوح المصدر للكيمياء العامة يتناول البنية الذرية، الروابط الكيميائية، الديناميكا الحرارية، والاتزان.',
    summaryEn: 'Open-access general chemistry textbook covering atomic structure, bonding, stoichiometry, thermodynamics, and equilibrium.',
    year: 2019,
    edition: '2nd Edition',
    language: 'en',
    publisher: 'OpenStax / Rice University',
    isbn: '9781947172616',
    externalUrl: 'https://openstax.org/details/books/chemistry-2e',
    sourceTypeAr: 'كتاب جامعي مفتوح المصدر (OpenStax - CC BY 4.0)',
    sourceTypeEn: 'Open Educational Resource (OpenStax - CC BY 4.0)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'CC-BY-4.0 (OpenStax Legal Free Access)',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'sci',
    programKeys: ['phys', 'sciedu'],
    courseCode: 'AQSA-PHYS101',
    courseAr: 'الفيزياء العامة 1 (الميكانيكا والحرارة)',
    courseEn: 'University Physics I (Mechanics)',
    titleAr: 'الفيزياء الجامعية — المجلد الأول (University Physics Volume 1 - OpenStax)',
    titleEn: 'University Physics Volume 1 (OpenStax)',
    author: 'Samuel J. Ling, Jeff Sanny, William Moebs',
    summaryAr: 'يشرح الميكانيكا الكلاسيكية، قوانين نيوتن، الشغل والطاقة، الحركة الدورانية، والموجات.',
    summaryEn: 'Covers kinematics, Newton laws, work and energy, rotational dynamics, oscillations, and waves.',
    year: 2016,
    edition: '1st Edition',
    language: 'en',
    publisher: 'OpenStax / Rice University',
    isbn: '9781938168277',
    externalUrl: 'https://openstax.org/details/books/university-physics-volume-1',
    sourceTypeAr: 'كتاب جامعي مفتوح المصدر (OpenStax - CC BY 4.0)',
    sourceTypeEn: 'Open Educational Resource (OpenStax - CC BY 4.0)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'CC-BY-4.0 (OpenStax Legal Free Access)',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'sci',
    programKeys: ['bio', 'sciedu', 'mls'],
    courseCode: 'AQSA-BIO101',
    courseAr: 'علم الأحياء العام',
    courseEn: 'General Biology',
    titleAr: 'علم الأحياء (Biology 2e - OpenStax)',
    titleEn: 'Biology 2e (OpenStax)',
    author: 'Mary Ann Clark, Matthew Douglas, Jung Choi',
    summaryAr: 'مرجع مفتوح المصدر في علم الخلية، الوراثة، الأيض الخلوي، التنوع الحيوي، وعلم البيئة.',
    summaryEn: 'Comprehensive open-access biology textbook covering cell biology, genetics, metabolism, physiology, and ecology.',
    year: 2018,
    edition: '2nd Edition',
    language: 'en',
    publisher: 'OpenStax / Rice University',
    isbn: '9781947172524',
    externalUrl: 'https://openstax.org/details/books/biology-2e',
    sourceTypeAr: 'كتاب جامعي مفتوح المصدر (OpenStax - CC BY 4.0)',
    sourceTypeEn: 'Open Educational Resource (OpenStax - CC BY 4.0)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'CC-BY-4.0 (OpenStax Legal Free Access)',
    alAqsaVerified: false,
  },

  // 5. Faculty of Education (5)
  {
    collegeKey: 'edu',
    programKeys: ['pcg', 'elem'],
    courseCode: 'AQSA-EDU201',
    courseAr: 'علم النفس التربوي',
    courseEn: 'Educational Psychology',
    titleAr: 'علم النفس التربوي (د. صالح أبو جادو)',
    titleEn: 'Educational Psychology (Arabic Edition — Saleh Abu Jado)',
    author: 'د. صالح محمد علي أبو جادو',
    summaryAr: 'من أبرز الكتب العربية الجامعية في نظريات التعلم، النمو المعرفي، الدافعية، والقياس والتقويم التربوي.',
    summaryEn: 'Foundational Arabic textbook covering learning theories, cognitive development, motivation, and classroom assessment.',
    year: 2014,
    edition: 'الطبعة التاسعة - دار المسيرة',
    language: 'ar',
    publisher: 'دار المسيرة للنشر والتوزيع والطباعة - عمان',
    isbn: '9789957060671',
    externalUrl: 'https://books.google.com/books?vid=ISBN9789957060671',
    sourceTypeAr: 'فهرس Google Books / دار المسيرة',
    sourceTypeEn: 'Google Books / Dar Al-Masirah Catalog',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'edu',
    programKeys: ['pcg', 'elem'],
    courseCode: 'AQSA-EDU202',
    courseAr: 'علم النفس التربوي وتطبيقات التعلم',
    courseEn: 'Educational Psychology (International)',
    titleAr: 'علم النفس التربوي (Educational Psychology - Woolfolk & Usher)',
    titleEn: 'Educational Psychology (15th Edition)',
    author: 'Anita Woolfolk, Ellen L. Usher',
    summaryAr: 'يتناول سيكولوجية المتعلم، التعلم الاجتماعي المعرفي، إدارة الصف، والتدريس المتمايز.',
    summaryEn: 'Covers cognitive development, motivation, social cognitive learning, classroom management, and assessment.',
    year: 2023,
    edition: '15th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780136944904',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780136944904',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Pearson)',
    sourceTypeEn: 'Google Books Bibliographic Record (Pearson)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'edu',
    programKeys: ['elem', 'sciedu', 'mathedu'],
    courseCode: 'AQSA-EDU301',
    courseAr: 'مناهج البحث العلمي التربوي',
    courseEn: 'Scientific Research Methods in Education',
    titleAr: 'البحث العلمي: مفهومه، أدواته، أساليبه',
    titleEn: 'Scientific Research: Concept, Tools, and Methods (Obeidat et al.)',
    author: 'ذوقان عبيدات، عبد الرحمن عدس، كايد عبد الحق',
    summaryAr: 'مرجع عربي رصين في مناهج البحث الوصفي والتجريبي، تصميم الاستبانات والمقابلات، وتحليل النتائج.',
    summaryEn: 'Classic Arabic textbook on educational research designs, sampling, instrumentation, and data analysis.',
    year: 2021,
    edition: 'دار الفكر - عمان',
    language: 'ar',
    publisher: 'دار الفكر ناشرون وموزعون - عمان',
    isbn: '9789957079574',
    externalUrl: 'https://books.google.com/books?vid=ISBN9789957079574',
    sourceTypeAr: 'فهرس Google Books / دار الفكر',
    sourceTypeEn: 'Google Books / Dar Al-Fikr Catalog',
    categorySlug: 'academic-books',
    academicLevel: 3,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'edu',
    programKeys: ['elem', 'sciedu', 'mathedu'],
    courseCode: 'AQSA-EDU302',
    courseAr: 'أسس المناهج وتطويرها',
    courseEn: 'Curriculum Foundations and Design',
    titleAr: 'المناهج: الأسس والمبادئ والقضايا (Curriculum: Foundations, Principles, and Issues)',
    titleEn: 'Curriculum: Foundations, Principles, and Issues (7th Edition)',
    author: 'Allan C. Ornstein, Francis P. Hunkins',
    summaryAr: 'يدرس الأسس الفلسفية والنفسية والاجتماعية للمنهج الدراسي وتصميم المناهج وتقويمها.',
    summaryEn: 'Analyzes philosophical, historical, psychological, and social foundations of curriculum development and evaluation.',
    year: 2017,
    edition: '7th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780134060354',
    externalUrl: 'https://openlibrary.org/isbn/9780134060354',
    sourceTypeAr: 'سجل ببليوغرافي موثق (Open Library / Pearson)',
    sourceTypeEn: 'Verified Bibliographic Record (Open Library / Pearson)',
    categorySlug: 'scientific-references',
    academicLevel: 3,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'edu',
    programKeys: ['engedu', 'engl'],
    courseCode: 'AQSA-TEFL301',
    courseAr: 'طرق تدريس اللغة الإنجليزية',
    courseEn: 'Methods of Teaching English (TEFL)',
    titleAr: 'أساليب ومبادئ في تدريس اللغة (Techniques and Principles in Language Teaching)',
    titleEn: 'Techniques and Principles in Language Teaching (3rd Edition)',
    author: 'Diane Larsen-Freeman, Marti Anderson',
    summaryAr: 'يستعرض منهجيات تدريس اللغة الإنجليزية من الأسلوب التواصلي إلى التعلم القائم على المهام.',
    summaryEn: 'Surveys major language teaching methodologies from communicative language teaching to task-based learning.',
    year: 2011,
    edition: '3rd Edition',
    language: 'en',
    publisher: 'Oxford University Press',
    isbn: '9780194423601',
    externalUrl: 'https://openlibrary.org/isbn/9780194423601',
    sourceTypeAr: 'سجل ببليوغرافي موثق (Open Library / Oxford University Press)',
    sourceTypeEn: 'Verified Bibliographic Record (Open Library / Oxford University Press)',
    categorySlug: 'academic-books',
    academicLevel: 3,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },

  // 6. Faculty of Arts and Human Sciences (5)
  {
    collegeKey: 'arts',
    programKeys: ['arab'],
    courseCode: 'AQSA-ARAB201',
    courseAr: 'النحو العربي المتقدم',
    courseEn: 'Advanced Arabic Syntax',
    titleAr: 'النحو الوافي (عباس حسن)',
    titleEn: 'Al-Nahw Al-Wafi (Comprehensive Arabic Grammar — Abbas Hassan)',
    author: 'عباس حسن',
    summaryAr: 'موسوعة نحوية جامعية شاملة في 4 أجزاء تعالج قواعد النحو والصرف العربي بأسلوب تحليلي وتطبيقي معاصر.',
    summaryEn: 'Comprehensive 4-volume university reference on Arabic syntax and morphology with analytical explanations.',
    year: 1995,
    edition: 'طبعات دار المعارف (4 أجزاء)',
    language: 'ar',
    publisher: 'دار المعارف - القاهرة',
    isbn: null,
    externalUrl: 'https://shamela.ws/book/10641',
    sourceTypeAr: 'المكتبة الشاملة / طبعة دار المعارف الموثقة',
    sourceTypeEn: 'Al-Maktaba Al-Shamela / Dar Al-Maaref Edition Reference',
    categorySlug: 'scientific-references',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Open Scholarly Reference (Historical Dar Al-Maaref Edition)',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'arts',
    programKeys: ['arab'],
    courseCode: 'AQSA-ARAB202',
    courseAr: 'علم البلاغة العربية',
    courseEn: 'Arabic Rhetoric',
    titleAr: 'البلاغة الواضحة: البيان والمعاني والبديع',
    titleEn: 'Al-Balagha Al-Wadiha (Clear Arabic Rhetoric)',
    author: 'علي الجارم، مصطفى أمين',
    summaryAr: 'كتاب منهجي تأسيسي في علوم البيان والمعاني والبديع مع شواهد أدبية وتطبيقات بلاغية متدرجة.',
    summaryEn: 'Foundational Arabic textbook covering Al-Bayan, Al-Maani, and Al-Badi with classical literary examples.',
    year: 1999,
    edition: 'دار المعارف - القاهرة',
    language: 'ar',
    publisher: 'دار المعارف - القاهرة',
    isbn: '9770208108',
    externalUrl: 'https://books.google.com/books?vid=ISBN9770208108',
    sourceTypeAr: 'فهرس Google Books / دار المعارف',
    sourceTypeEn: 'Google Books / Dar Al-Maaref Catalog',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'arts',
    programKeys: ['arab'],
    courseCode: 'AQSA-ARAB101',
    courseAr: 'الأدب الجاهلي وتاريخ الأدب العربي',
    courseEn: 'History of Arabic Literature',
    titleAr: 'تاريخ الأدب العربي: العصر الجاهلي',
    titleEn: 'History of Arabic Literature: Pre-Islamic Era (Shawqi Daif)',
    author: 'د. شوقي ضيف',
    summaryAr: 'دراسة أكاديمية معمّقة للشعر والنثر العربي في العصر الجاهلي وبيئته التاريخية والفنية.',
    summaryEn: 'Authoritative academic study of pre-Islamic Arabic poetry, prose, and literary history.',
    year: 2023,
    edition: 'دار المعارف - القاهرة',
    language: 'ar',
    publisher: 'دار المعارف - القاهرة',
    isbn: '9789770281031',
    externalUrl: 'https://books.google.com/books?vid=ISBN9789770281031',
    sourceTypeAr: 'فهرس Google Books / دار المعارف',
    sourceTypeEn: 'Google Books / Dar Al-Maaref Catalog',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'arts',
    programKeys: ['engl', 'engedu'],
    courseCode: 'AQSA-ENG201',
    courseAr: 'مدخل إلى علم اللغة (اللسانيات)',
    courseEn: 'Introduction to Linguistics',
    titleAr: 'دراسة اللغة (The Study of Language - George Yule)',
    titleEn: 'The Study of Language (8th Edition)',
    author: 'George Yule',
    summaryAr: 'مدخل جامعي واضح إلى علم الصوتيات والفونولوجيا والمورفولوجيا والنحو والدلالة والتداولية.',
    summaryEn: 'Clear introduction to linguistics covering phonetics, phonology, morphology, syntax, semantics, and pragmatics.',
    year: 2022,
    edition: '8th Edition',
    language: 'en',
    publisher: 'Cambridge University Press',
    isbn: '9781009233408',
    externalUrl: 'https://openlibrary.org/isbn/9781009233408',
    sourceTypeAr: 'سجل ببليوغرافي موثق (Open Library / Cambridge University Press)',
    sourceTypeEn: 'Verified Bibliographic Record (Open Library / Cambridge University Press)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'arts',
    programKeys: ['lis'],
    courseCode: 'AQSA-LIS101',
    courseAr: 'أساسيات علم المكتبات والمعلومات',
    courseEn: 'Foundations of Library and Information Science',
    titleAr: 'أسس علم المكتبات والمعلومات (Foundations of Library and Information Science)',
    titleEn: 'Foundations of Library and Information Science (5th Edition)',
    author: 'Richard E. Rubin, Rachel G. Rubin',
    summaryAr: 'يتناول تنظيم المعرفة، الفهرسة الرقمية، خدمات المعلومات، وأخلاقيات المهنة في المكتبات المعاصرة.',
    summaryEn: 'Covers information organization, digital cataloging, library services, and professional information ethics.',
    year: 2020,
    edition: '5th Edition',
    language: 'en',
    publisher: 'ALA Neal-Schuman',
    isbn: '9780838947449',
    externalUrl: 'https://books.google.com/books?vid=ISBN9780838947449',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (ALA Neal-Schuman)',
    sourceTypeEn: 'Google Books Bibliographic Record (ALA Neal-Schuman)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },

  // 7. Faculty of Media (4)
  {
    collegeKey: 'media',
    programKeys: ['jour', 'pr'],
    courseCode: 'AQSA-MEDA101',
    courseAr: 'مدخل إلى الاتصال الجماهيري',
    courseEn: 'Introduction to Mass Communication',
    titleAr: 'مدخل إلى الاتصال الجماهيري: محو الأمية الإعلامية والثقافة',
    titleEn: 'Introduction to Mass Communication: Media Literacy and Culture (13th Edition)',
    author: 'Stanley J. Baran',
    summaryAr: 'يحلل نظريات الاتصال الجماهيري، الصحافة، الإذاعة والتلفزيون، والإعلام الرقمي وتأثيره الثقافي.',
    summaryEn: 'Explores mass communication theories, print and broadcast media, digital platforms, and media literacy.',
    year: 2024,
    edition: '13th Edition',
    language: 'en',
    publisher: 'McGraw-Hill Education',
    isbn: '9781266873492',
    externalUrl: 'https://books.google.com/books?vid=ISBN9781266873492',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (McGraw-Hill)',
    sourceTypeEn: 'Google Books Bibliographic Record (McGraw-Hill)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'media',
    programKeys: ['pr'],
    courseCode: 'AQSA-PR201',
    courseAr: 'العلاقات العامة الفعالة',
    courseEn: 'Effective Public Relations',
    titleAr: 'العلاقات العامة الفعالة (Cutlip & Center Effective Public Relations)',
    titleEn: "Cutlip and Center's Effective Public Relations (11th Edition)",
    author: 'Glen M. Broom, Bey-Ling Sha',
    summaryAr: 'المرجع الكلاسيكي في إدارة السمعة، تخطيط حملات العلاقات العامة، وإدارة الأزمات الإعلامية.',
    summaryEn: 'Standard textbook on PR management, strategic campaign planning, stakeholder communication, and crisis management.',
    year: 2013,
    edition: '11th Edition',
    language: 'en',
    publisher: 'Pearson',
    isbn: '9780132669153',
    externalUrl: 'https://openlibrary.org/isbn/9780132669153',
    sourceTypeAr: 'سجل ببليوغرافي موثق (Open Library / Pearson)',
    sourceTypeEn: 'Verified Bibliographic Record (Open Library / Pearson)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'media',
    programKeys: ['pr', 'jour'],
    courseCode: 'AQSA-PR101',
    courseAr: 'العلاقات العامة ووسائل الاتصال',
    courseEn: 'Public Relations and Media Channels',
    titleAr: 'العلاقات العامة ووسائل الاتصال',
    titleEn: 'Public Relations and Communication Media (Arabic — Dr. M. Sahib Sultan)',
    author: 'د. محمد صاحب سلطان',
    summaryAr: 'يتناول مفاهيم العلاقات العامة وتوظيف وسائل الإعلام التقليدية والرقمية في الاتصال المؤسسي.',
    summaryEn: 'Examines public relations principles and utilization of mass and digital communication channels.',
    year: 2015,
    edition: 'دار المسيرة - عمان',
    language: 'ar',
    publisher: 'دار المسيرة للنشر والتوزيع والطباعة - عمان',
    isbn: '9789957067298',
    externalUrl: 'https://books.google.com/books?vid=ISBN9789957067298',
    sourceTypeAr: 'فهرس Google Books / دار المسيرة',
    sourceTypeEn: 'Google Books / Dar Al-Masirah Catalog',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'media',
    programKeys: ['pr', 'jour'],
    courseCode: 'AQSA-PR202',
    courseAr: 'الاتصال الفعال في العلاقات العامة',
    courseEn: 'Effective PR Communication',
    titleAr: 'الاتصال الفعال للعلاقات العامة',
    titleEn: 'Effective Communication for Public Relations (Arabic — M. Munir Hijab)',
    author: 'د. محمد منير حجاب',
    summaryAr: 'يشرح مهارات التحرير الإعلامي وبناء الرسالة الإقناعية والتواصل الجماهيري في العلاقات العامة.',
    summaryEn: 'Covers persuasive communication, media writing, and public relations messaging strategies in Arabic.',
    year: 2007,
    edition: 'دار الفجر للنشر والتوزيع',
    language: 'ar',
    publisher: 'دار الفجر للنشر والتوزيع - القاهرة',
    isbn: '9773581365',
    externalUrl: 'https://books.google.com/books?vid=ISBN9773581365',
    sourceTypeAr: 'فهرس Google Books / دار الفجر',
    sourceTypeEn: 'Google Books / Dar Al-Fajr Catalog',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },

  // 8. Faculty of Fine Arts (3)
  {
    collegeKey: 'arts_fine',
    programKeys: ['gd', 'mm'],
    courseCode: 'AQSA-ART201',
    courseAr: 'التايبوغرافي وتصميم الحروف',
    courseEn: 'Typography and Layout Design',
    titleAr: 'التفكير بالخط والطباعة (Thinking with Type)',
    titleEn: 'Thinking with Type: A Critical Guide for Designers, Writers, Editors, and Students (3rd Edition)',
    author: 'Ellen Lupton',
    summaryAr: 'مرجع تصميم جرافيكي أساسي في علم الحروف والشبكات البصرية والهرمية الطباعية للوسائط المطبوعة والرقمية.',
    summaryEn: 'Essential graphic design guide covering letterforms, typographic hierarchy, grids, and layout composition.',
    year: 2024,
    edition: '3rd Edition',
    language: 'en',
    publisher: 'Princeton Architectural Press / Chronicle Books',
    isbn: '9781797226828',
    externalUrl: 'https://books.google.com/books?vid=ISBN9781797226828',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Princeton Architectural Press)',
    sourceTypeEn: 'Google Books Bibliographic Record (Princeton Architectural Press)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'arts_fine',
    programKeys: ['gd', 'mm'],
    courseCode: 'AQSA-ART101',
    courseAr: 'تاريخ التصميم الجرافيكي',
    courseEn: 'History of Graphic Design',
    titleAr: 'تاريخ التصميم الجرافيكي (Meggs History of Graphic Design)',
    titleEn: "Meggs' History of Graphic Design (6th Edition)",
    author: 'Philip B. Meggs, Alston W. Purvis',
    summaryAr: 'موسوعة مرجعية لتطور التصميم الجرافيكي والاتصال البصري من الطباعة المبكرة حتى التصميم الرقمي الحديث.',
    summaryEn: 'Definitive visual history tracing graphic design and visual communication from early print to modern digital design.',
    year: 2016,
    edition: '6th Edition',
    language: 'en',
    publisher: 'John Wiley & Sons',
    isbn: '9781118772058',
    externalUrl: 'https://openlibrary.org/isbn/9781118772058',
    sourceTypeAr: 'سجل ببليوغرافي موثق (Open Library / Wiley)',
    sourceTypeEn: 'Verified Bibliographic Record (Open Library / Wiley)',
    categorySlug: 'scientific-references',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'arts_fine',
    programKeys: ['int'],
    courseCode: 'AQSA-INT201',
    courseAr: 'تصميم الفراغات الداخلية والمنظور',
    courseEn: 'Interior Design Principles',
    titleAr: 'التصميم الداخلي المصور (Interior Design Illustrated - Ching)',
    titleEn: 'Interior Design Illustrated (4th Edition)',
    author: 'Francis D.K. Ching, Corky Binggeli',
    summaryAr: 'يشرح مفاهيم الفراغ المعماري، النسب، الإضاءة، الخامات، والرسومات التوضيحية في التصميم الداخلي.',
    summaryEn: 'Explains architectural space, proportion, lighting, materials, and interior drafting principles.',
    year: 2018,
    edition: '4th Edition',
    language: 'en',
    publisher: 'John Wiley & Sons',
    isbn: '9781119377207',
    externalUrl: 'https://books.google.com/books?vid=ISBN9781119377207',
    sourceTypeAr: 'سجل Google Books الببليوغرافي (Wiley)',
    sourceTypeEn: 'Google Books Bibliographic Record (Wiley)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },

  // 9. Faculty of Physical Education and Sports (3)
  {
    collegeKey: 'pe',
    programKeys: ['ped', 'coach'],
    courseCode: 'AQSA-PE201',
    courseAr: 'فسيولوجيا الجهد البدني والرياضة',
    courseEn: 'Exercise Physiology',
    titleAr: 'فسيولوجيا التمرين والأداء الرياضي (Exercise Physiology)',
    titleEn: 'Exercise Physiology: Theory and Application to Fitness and Performance (11th Edition)',
    author: 'Scott K. Powers, Edward T. Howley',
    summaryAr: 'يتناول استجابات الأجهزة القلبية والتنفسية والعضلية للجهد البدني وتصميم برامج اللياقة.',
    summaryEn: 'Explores bioenergetics, cardiorespiratory and neuromuscular adaptations to exercise, and fitness conditioning.',
    year: 2021,
    edition: '11th Edition',
    language: 'en',
    publisher: 'McGraw-Hill Education',
    isbn: '9781260570922',
    externalUrl: 'https://openlibrary.org/isbn/9781260570922',
    sourceTypeAr: 'سجل ببليوغرافي موثق (Open Library / McGraw-Hill)',
    sourceTypeEn: 'Verified Bibliographic Record (Open Library / McGraw-Hill)',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'pe',
    programKeys: ['coach', 'ped'],
    courseCode: 'AQSA-PE301',
    courseAr: 'أسس التدريب الرياضي والقوة البدنية',
    courseEn: 'Strength Training and Conditioning',
    titleAr: 'أساسيات تدريب القوة واللياقة البدنية (NSCA Essentials)',
    titleEn: 'Essentials of Strength Training and Conditioning (4th Edition)',
    author: 'G. Gregory Haff, N. Travis Triplett',
    summaryAr: 'مرجع علمي للتدريب الرياضي، الميكانيكا الحيوية، التغذية الرياضية، وتخطيط الأحمال التدريبية.',
    summaryEn: 'Scientific guide to biomechanics, exercise technique, periodization, and sports performance testing.',
    year: 2016,
    edition: '4th Edition',
    language: 'en',
    publisher: 'Human Kinetics',
    isbn: '9781492501626',
    externalUrl: 'https://openlibrary.org/isbn/9781492501626',
    sourceTypeAr: 'سجل ببليوغرافي موثق (Open Library / Human Kinetics)',
    sourceTypeEn: 'Verified Bibliographic Record (Open Library / Human Kinetics)',
    categorySlug: 'scientific-references',
    academicLevel: 3,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'pe',
    programKeys: ['ped', 'coach'],
    courseCode: 'AQSA-PE202',
    courseAr: 'القياس والتقويم في التربية الرياضية',
    courseEn: 'Measurement and Evaluation in Physical Education',
    titleAr: 'القياس والتقويم في التربية البدنية والرياضية',
    titleEn: 'Measurement and Evaluation in Physical Education and Sports (Arabic)',
    author: 'د. مروان عبد المجيد إبراهيم، د. محمد جاسم الياسري',
    summaryAr: 'يتناول الاختبارات البدنية والمهارية، الصدق والثبات، وبناء بطاريات القياس في التربية الرياضية.',
    summaryEn: 'Covers physical and skill testing, validity, reliability, and sports evaluation frameworks in Arabic.',
    year: 2001,
    edition: 'مؤسسة الوراق - عمان',
    language: 'ar',
    publisher: 'مؤسسة الوراق للنشر والتوزيع - عمان',
    isbn: '9957330004',
    externalUrl: 'https://books.google.com/books?vid=ISBN9957330004',
    sourceTypeAr: 'فهرس Google Books / مؤسسة الوراق',
    sourceTypeEn: 'Google Books / Al-Warraq Catalog',
    categorySlug: 'academic-books',
    academicLevel: 2,
    semesterNumber: 2,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },

  // 10. Al-Aqsa Community College for Intermediate Studies (2 dedicated + shares Business/Design)
  {
    collegeKey: 'cc',
    programKeys: ['mm'],
    courseCode: 'AQSA-MM101',
    courseAr: 'مبادئ الوسائط المتعددة',
    courseEn: 'Fundamentals of Multimedia',
    titleAr: 'الوسائط المتعددة: صناعتها وتشغيلها (Multimedia: Making It Work)',
    titleEn: 'Multimedia: Making It Work (9th Edition)',
    author: 'Tay Vaughan',
    summaryAr: 'يغطي إنتاج النصوص والصور الرقمية والصوت والفيديو والرسوم المتحركة وتكاملها في مشاريع الوسائط المتعددة.',
    summaryEn: 'Covers digital text, graphics, audio, video, animation, and project planning for interactive multimedia.',
    year: 2014,
    edition: '9th Edition',
    language: 'en',
    publisher: 'McGraw-Hill Education',
    isbn: '9780071832885',
    externalUrl: 'https://openlibrary.org/isbn/9780071832885',
    sourceTypeAr: 'سجل ببليوغرافي موثق (Open Library / McGraw-Hill)',
    sourceTypeEn: 'Verified Bibliographic Record (Open Library / McGraw-Hill)',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
  {
    collegeKey: 'cc',
    programKeys: ['ece'],
    courseCode: 'AQSA-ECE101',
    courseAr: 'مدخل إلى تربية الطفل والطفولة المبكرة',
    courseEn: 'Introduction to Early Childhood Education',
    titleAr: 'مدخل إلى تربية الطفل (د. رافدة الحريري)',
    titleEn: 'Introduction to Child Education (Arabic — Dr. Rafida Al-Hariri)',
    author: 'د. رافدة الحريري',
    summaryAr: 'يتناول خصائص نمو طفل ما قبل المدرسة، رياض الأطفال، مناهج الطفولة المبكرة، والتعلم باللعب.',
    summaryEn: 'Covers early childhood development, kindergarten pedagogy, curriculum design, and play-based learning.',
    year: 2015,
    edition: 'الطبعة الأولى - دار الفكر',
    language: 'ar',
    publisher: 'دار الفكر ناشرون وموزعون - عمان',
    isbn: '9789957079789',
    externalUrl: 'https://books.google.com/books?vid=ISBN9789957079789',
    sourceTypeAr: 'فهرس Google Books / دار الفكر',
    sourceTypeEn: 'Google Books / Dar Al-Fikr Catalog',
    categorySlug: 'academic-books',
    academicLevel: 1,
    semesterNumber: 1,
    license: 'Publisher Copyright — Official Catalog Reference',
    alAqsaVerified: false,
  },
];

async function downloadVerifiedCover(isbn: string | null, coversDir: string): Promise<string | null> {
  if (!isbn) return null;
  const filename = `isbn-${isbn}.jpg`;
  const relPath = `alaqsa-covers/${filename}`;
  const fullPath = path.join(coversDir, filename);
  if (fs.existsSync(fullPath) && fs.statSync(fullPath).size > 500) {
    return relPath;
  }

  const candidateUrls = [
    `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`,
    `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`,
  ];

  for (const url of candidateUrls) {
    try {
      const resp = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!resp.ok) continue;
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length < 600) continue;
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      if (!isJpeg && !isPng) continue;
      fs.writeFileSync(fullPath, buf);
      return relPath;
    } catch {
      // try next candidate
    }
  }
  return null;
}

function getExploreOpportunities(): OppDef[] {
  return [
    // ================= 1. Software Development (12) =================
    {
      fieldKey: 'web',
      pathKey: 'web',
      type: 'training_course',
      titleAr: 'تصميم الويب المتجاوب (HTML & CSS) — freeCodeCamp',
      titleEn: 'Responsive Web Design Certification (HTML5 & CSS3)',
      providerName: 'freeCodeCamp',
      descriptionAr:
        'مسار تفاعلي مجاني بالكامل (حوالي 300 ساعة وفق المنصة) لبناء صفحات ويب متجاوبة. المهارات المكتسبة: HTML5، CSS3، Flexbox، CSS Grid، الوصول الرقمي. المتطلبات: لا توجد. نوع الشهادة: شهادة إتمام مجانية قابلة للتحقق (غير معتمدة أكاديميًا).',
      descriptionEn:
        '100% free interactive curriculum (~300 hours per provider). Skills: HTML5, CSS3, Flexbox, CSS Grid, accessibility. Prerequisites: None. Certificate: Free verifiable completion certificate (not university-accredited).',
      externalUrl: 'https://www.freecodecamp.org/learn/2022/responsive-web-design/',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'web',
      pathKey: 'web',
      type: 'training_course',
      titleAr: 'خوارزميات وهياكل بيانات جافاسكريبت (JavaScript V8) — freeCodeCamp',
      titleEn: 'JavaScript Algorithms and Data Structures (V8)',
      providerName: 'freeCodeCamp',
      descriptionAr:
        'دورة عملية مجانية بالكامل (حوالي 300 ساعة) لإتقان لغة JavaScript من الأساس حتى المشاريع. المهارات: ES6، DOM، OOP، البرمجة الوظيفية، الخوارزميات. المتطلبات: أساسيات HTML وCSS. نوع الشهادة: شهادة إتمام مجانية قابلة للتحقق.',
      descriptionEn:
        'Free interactive JavaScript curriculum (~300 hours). Skills: ES6+, DOM manipulation, OOP, functional programming, algorithms. Prerequisites: Basic HTML/CSS. Certificate: Free verifiable completion certificate.',
      externalUrl: 'https://www.freecodecamp.org/learn/javascript-algorithms-and-data-structures-v8/',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'web',
      pathKey: 'web',
      type: 'training_course',
      titleAr: 'مسار تطوير الويب الشامل (Foundations & Full Stack JS) — The Odin Project',
      titleEn: 'Foundations & Full Stack JavaScript Path (Frontend + Backend)',
      providerName: 'The Odin Project',
      descriptionAr:
        'منهج مفتوح المصدر مجاني بالكامل قائم على المشاريع الحقيقية (تعلم ذاتي بالسرعة الشخصية). المهارات: Git، HTML/CSS، JavaScript، React، Node.js، Express، PostgreSQL. المتطلبات: لا توجد. الشهادة: لا يصدر شهادة.',
      descriptionEn:
        '100% free open-source project-based curriculum (self-paced). Skills: Git, HTML/CSS, JavaScript, React, Node.js, Express, PostgreSQL. Prerequisites: None. Certificate: None issued.',
      externalUrl: 'https://www.theodinproject.com/paths',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'web',
      pathKey: 'web',
      type: 'professional_certificate',
      titleAr: 'شهادة مطوّر الواجهات الأمامية من Meta (Frontend) — Coursera',
      titleEn: 'Meta Front-End Developer Professional Certificate',
      providerName: 'Meta via Coursera',
      descriptionAr:
        'برنامج مهني من 9 مساقات (حوالي 7 أشهر بمعدل 6 ساعات/أسبوع). التكلفة: اشتراك مدفوع عبر Coursera مع إتاحة الدعم المالي ومعاينة مجانية (Audit). المهارات: HTML/CSS، JavaScript، React، Git، UI/UX. الشهادة: شهادة مهنية معترف بها صناعيًا من Meta.',
      descriptionEn:
        '9-course professional program (~7 months at 6 hrs/week). Cost: Coursera subscription (financial aid & free course audit available). Skills: React, JavaScript, HTML/CSS, Git, UI/UX. Certificate: Industry-recognized Meta Professional Certificate.',
      externalUrl: 'https://www.coursera.org/professional-certificates/meta-front-end-developer',
      language: 'en',
      level: 'beginner',
      costType: 'paid',
      price: 49,
      currency: 'USD',
    },
    {
      fieldKey: 'web',
      pathKey: 'web',
      type: 'professional_certificate',
      titleAr: 'شهادة مطوّر الأنظمة الخلفية من Meta (Backend) — Coursera',
      titleEn: 'Meta Back-End Developer Professional Certificate',
      providerName: 'Meta via Coursera',
      descriptionAr:
        'برنامج مهني من 9 مساقات (حوالي 8 أشهر). التكلفة: اشتراك مدفوع عبر Coursera (يدعم الدعم المالي والـ Audit). المهارات: Python، SQL، APIs، Django، Git، قواعد البيانات والاختبار. الشهادة: شهادة مهنية معترف بها صناعيًا من Meta.',
      descriptionEn:
        '9-course professional program (~8 months). Cost: Coursera subscription (financial aid & free audit available). Skills: Python, SQL, REST APIs, Django, Git, Database Engineering. Certificate: Industry-recognized Meta Professional Certificate.',
      externalUrl: 'https://www.coursera.org/professional-certificates/meta-back-end-developer',
      language: 'en',
      level: 'beginner',
      costType: 'paid',
      price: 49,
      currency: 'USD',
    },
    {
      fieldKey: 'web',
      pathKey: 'web',
      type: 'training_course',
      titleAr: 'تطوير الويب ببايثون وجافاسكريبت (CS50W) — جامعة هارفارد / edX',
      titleEn: "CS50's Web Programming with Python and JavaScript",
      providerName: 'Harvard University via edX',
      descriptionAr:
        'دورة جامعية مفتوحة في تطوير الويب الخلفي والأمامي. التكلفة: مجاني للدراسة والمشاهدة (Audit)، وشهادة موثقة مدفوعة اختياريًا. المهارات: Python، Django، SQL، JavaScript، CI/CD. المتطلبات: أساسيات البرمجة.',
      descriptionEn:
        'University-level backend & frontend web course. Cost: Free to audit; paid verified certificate optional. Skills: Python, Django, SQL, JavaScript, Testing, CI/CD. Prerequisites: Introductory programming.',
      externalUrl: 'https://www.edx.org/learn/web-development/harvard-university-cs50-s-web-programming-with-python-and-javascript',
      language: 'en',
      level: 'intermediate',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'web',
      pathKey: 'web',
      type: 'training_course',
      titleAr: 'بناء تطبيقات الويب بلغة PHP — جامعة ميشيغان / Coursera',
      titleEn: 'Building Web Applications in PHP',
      providerName: 'University of Michigan via Coursera',
      descriptionAr:
        'مساق أكاديمي لتعلم PHP وتكاملها مع HTML والنماذج. التكلفة: مجاني بنظام Audit وشهادة إتمام مدفوعة عند الترقية (حوالي 30 ساعة). المتطلبات: معرفة أولية بـ HTML. الشهادة: شهادة إتمام مساق من جامعة ميشيغان عبر Coursera.',
      descriptionEn:
        'Academic PHP web course (~30 hours). Cost: Free to audit; paid Coursera completion certificate on upgrade. Skills: PHP syntax, forms, HTML/CSS integration, request/response lifecycle. Prerequisites: Basic HTML.',
      externalUrl: 'https://www.coursera.org/learn/web-applications-php',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'web',
      pathKey: 'web',
      type: 'training_course',
      titleAr: 'مسار Laravel الرسمي والتوثيق التفاعلي — Laracasts & Laravel Docs',
      titleEn: 'Official Laravel Learning Path (Laracasts & Laravel Documentation)',
      providerName: 'Laracasts / Laravel',
      descriptionAr:
        'مسار عملي لتعلم إطار عمل Laravel (سلسلة المبتدئين "Laravel From Scratch" متاحة مجانًا، والسلاسل المتقدمة باشتراك مدفوع). المهارات: PHP 8، MVC، Eloquent ORM، Blade، المصادقة. الشهادة: لا يصدر شهادة.',
      descriptionEn:
        'Structured Laravel learning path (core beginner series free; advanced series require Laracasts subscription). Skills: PHP 8, Laravel MVC, Eloquent ORM, Blade, Routing, Auth. Certificate: None issued.',
      externalUrl: 'https://laracasts.com/path',
      language: 'en',
      level: 'intermediate',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'prog',
      pathKey: 'prog',
      type: 'training_course',
      titleAr: 'الحوسبة العلمية بلغة بايثون (Python) — freeCodeCamp',
      titleEn: 'Scientific Computing with Python',
      providerName: 'freeCodeCamp',
      descriptionAr:
        'منهج مجاني بالكامل لتعلم أساسيات بايثون وهياكل البيانات والخوارزميات والبرمجة الكائنية عبر مشاريع عملية. المتطلبات: لا توجد. نوع الشهادة: شهادة إتمام مجانية قابلة للتحقق.',
      descriptionEn:
        '100% free interactive Python curriculum covering syntax, data structures, OOP, and algorithms with hands-on projects. Prerequisites: None. Certificate: Free verifiable completion certificate.',
      externalUrl: 'https://www.freecodecamp.org/learn/scientific-computing-with-python/',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'prog',
      pathKey: 'prog',
      type: 'training_course',
      titleAr: 'برمجة جافا الشاملة (Java MOOC) — جامعة هلسنكي',
      titleEn: 'Java Programming MOOC (Parts I & II)',
      providerName: 'University of Helsinki',
      descriptionAr:
        'مساق جامعي مفتوح ومجاني بالكامل في لغة Java والبرمجة الشيئية عبر اختبارات آلية في بيئة التطوير. المهارات: Java SE، OOP، المجموعات، التدفقات، الاختبار. الشهادة: شهادة إتمام مجانية من جامعة هلسنكي.',
      descriptionEn:
        '100% free university MOOC covering Java SE, object-oriented programming, collections, streams, and automated testing. Certificate: Free University of Helsinki completion certificate.',
      externalUrl: 'https://java-programming.mooc.fi/',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'prog',
      pathKey: 'prog',
      type: 'training_course',
      titleAr: 'مسار استكشاف جافا (Java Explorer) — Oracle MyLearn',
      titleEn: 'Oracle Java Explorer Learning Path',
      providerName: 'Oracle University (MyLearn)',
      descriptionAr:
        'مسار تدريبي مجاني بالكامل من أوراكل (حوالي 9 ساعات). المهارات: أساسيات لغة Java، البرمجة الكائنية، المصفوفات والفئات. الشهادة: شارة رقمية مجانية عند الإتمام (ليست شهادة OCP المدفوعة).',
      descriptionEn:
        '100% free foundational Java path (~9 hours). Skills: Java syntax, OOP, classes, arrays. Credential: Free Oracle completion badge (distinct from paid OCP certification).',
      externalUrl: 'https://mylearn.oracle.com/learning-path/java-explorer/79726',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'db',
      pathKey: 'db',
      type: 'training_course',
      titleAr: 'قواعد البيانات العلائقية و SQL و PostgreSQL — freeCodeCamp',
      titleEn: 'Relational Database Certification (SQL, PostgreSQL, Bash & Git)',
      providerName: 'freeCodeCamp',
      descriptionAr:
        'تدريب تطبيقي مجاني بالكامل (حوالي 300 ساعة) لبناء قواعد بيانات فعلية عبر سطر الأوامر وPostgreSQL. المهارات: SQL، PostgreSQL، نمذجة الجداول، Bash، Git. الشهادة: شهادة إتمام مجانية قابلة للتحقق.',
      descriptionEn:
        '100% free hands-on curriculum (~300 hours) using VS Code, PostgreSQL, Bash, and Git. Skills: SQL, Relational Database Design, CLI, Git. Certificate: Free verifiable completion certificate.',
      externalUrl: 'https://www.freecodecamp.org/learn/relational-database/',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'prog',
      pathKey: 'prog',
      type: 'training_course',
      titleAr: 'مقدمة في Git و GitHub — Google عبر Coursera',
      titleEn: 'Introduction to Git and GitHub',
      providerName: 'Google via Coursera',
      descriptionAr:
        'دورة عملية لإدارة نسخ الكود والتعاون البرمجي (حوالي 27 ساعة). التكلفة: مجاني للمشاهدة (Audit)، وشهادة إتمام مدفوعة عند الترقية. المهارات: Git CLI، الفروع، الدمج، طلبات السحب، GitHub.',
      descriptionEn:
        'Practical version control course (~27 hours). Cost: Free to audit; paid Coursera completion certificate on upgrade. Skills: Git CLI, branching, merging, pull requests, GitHub collaboration.',
      externalUrl: 'https://www.coursera.org/learn/introduction-git-github',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },

    // ================= 2. Networking (4) =================
    {
      fieldKey: 'net',
      pathKey: 'net',
      type: 'training_course',
      titleAr: 'أساسيات الشبكات (Networking Basics) — أكاديمية سيسكو',
      titleEn: 'Networking Basics',
      providerName: 'Cisco Networking Academy',
      descriptionAr:
        'دورة مجانية بالكامل (حوالي 22 ساعة) للمبتدئين تشرح بنية الشبكات وبروتوكولات IPv4/IPv6 والتوجيه اللاسلكي. المتطلبات: لا توجد. الشهادة: شارة رقمية/سجل إتمام مجاني من Cisco (ليست شهادة CCNA الدولية).',
      descriptionEn:
        '100% free beginner course (~22 hours) covering network types, IPv4/IPv6, wireless concepts, and home/enterprise networking. Prerequisites: None. Credential: Free Cisco digital badge.',
      externalUrl: 'https://www.netacad.com/courses/networking-basics',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'net',
      pathKey: 'net',
      type: 'training_course',
      titleAr: 'CCNA: مقدمة في الشبكات (Introduction to Networks) — سيسكو',
      titleEn: 'CCNA: Introduction to Networks',
      providerName: 'Cisco Networking Academy',
      descriptionAr:
        'المساق الأول الرسمي ضمن مسار CCNA (حوالي 70 ساعة). التكلفة: متاح مجانًا عبر أكاديمية سيسكو (امتحان شهادة CCNA الدولية مدفوع بشكل مستقل). المهارات: OSI، TCP/IP، تقسيم الشبكات Subnetting، إعداد موجهات Cisco IOS.',
      descriptionEn:
        'First official course in Cisco CCNA track (~70 hours). Free learning access via NetAcad (official CCNA certification exam paid separately). Skills: OSI/TCP-IP, subnetting, Cisco IOS CLI, switching.',
      externalUrl: 'https://www.netacad.com/courses/ccna-introduction-networks',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'net',
      pathKey: 'net',
      type: 'professional_certificate',
      titleAr: 'مسار فني الشبكات وشهادة CCST/CCNA — أكاديمية سيسكو',
      titleEn: 'Cisco Network Technician Career Path (CCST Networking Prep)',
      providerName: 'Cisco Networking Academy',
      descriptionAr:
        'مسار تدريبي مجاني يؤهل لامتحان الشهادة المهنية المعترف بها Cisco Certified Support Technician (CCST Networking) ومسار CCNA (رسوم الامتحان الرسمي مدفوعة عبر Certiport/Pearson VUE). المهارات: التوجيه، التبديل، استكشاف الأعطال.',
      descriptionEn:
        'Free Cisco NetAcad career path preparing for the industry-recognized CCST Networking & CCNA exams (official certification exam fee paid separately). Skills: Routing, switching, diagnostics.',
      externalUrl: 'https://www.netacad.com/career-paths/network-technician',
      language: 'en',
      level: 'intermediate',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'net',
      pathKey: 'net',
      type: 'training_course',
      titleAr: 'أمن الشبكات والدفاع الشبكي (Network Defense) — سيسكو',
      titleEn: 'Network Defense',
      providerName: 'Cisco Networking Academy',
      descriptionAr:
        'دورة مجانية (حوالي 27 ساعة) تركز على حماية الشبكات والأنظمة. المهارات: جدران الحماية، قوائم التحكم بالوصول ACL، كشف التسلل، تأمين السحابة. المتطلبات: أساسيات الشبكات. الشهادة: شارة رقمية مجانية من Cisco.',
      descriptionEn:
        'Free course (~27 hours) on network hardening and security controls. Skills: Firewalls, ACLs, intrusion prevention, cloud & endpoint defense. Prerequisites: Basic networking. Credential: Free Cisco badge.',
      externalUrl: 'https://www.netacad.com/courses/network-defense',
      language: 'en',
      level: 'intermediate',
      costType: 'free',
      price: null,
      currency: null,
    },

    // ================= 3. Cybersecurity (6) =================
    {
      fieldKey: 'cyber',
      pathKey: 'cyber',
      type: 'training_course',
      titleAr: 'مقدمة في الأمن السيبراني — أكاديمية سيسكو',
      titleEn: 'Introduction to Cybersecurity',
      providerName: 'Cisco Networking Academy',
      descriptionAr:
        'دورة تمهيدية مجانية بالكامل (حوالي 6 ساعات). المهارات: الهجمات السيبرانية الشائعة، حماية البيانات، ثالوث CIA، الوعي الأمني. المتطلبات: لا توجد. الشهادة: شارة رقمية مجانية من Cisco (شهادة إتمام وليست اعتمادًا مهنيًا).',
      descriptionEn:
        '100% free introductory course (~6 hours). Skills: Cyber threats, vulnerabilities, CIA triad, online privacy. Prerequisites: None. Credential: Free Cisco digital badge (completion badge).',
      externalUrl: 'https://www.netacad.com/courses/introduction-to-cybersecurity',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'cyber',
      pathKey: 'cyber',
      type: 'training_course',
      titleAr: 'أساسيات الأمن السيبراني (Cybersecurity Essentials) — سيسكو',
      titleEn: 'Cybersecurity Essentials',
      providerName: 'Cisco Networking Academy',
      descriptionAr:
        'دورة شاملة مجانية (حوالي 70 ساعة) تغطي مبادئ أمن المعلومات والتشفير وضبط الوصول وحماية الأنظمة. تؤهل لاختبار CCST Cybersecurity. المتطلبات: مقدمة في الأمن السيبراني أو معرفة أساسية بالشبكات.',
      descriptionEn:
        'Free foundational curriculum (~70 hours) covering security principles, cryptography, access control, and system defense; aligns with CCST Cybersecurity. Prerequisites: Basic networking/IT.',
      externalUrl: 'https://www.netacad.com/courses/cybersecurity-essentials',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'cyber',
      pathKey: 'cyber',
      type: 'training_course',
      titleAr: 'أساسيات الاختبار الأخلاقي (Ethical Hacker) — أكاديمية سيسكو',
      titleEn: 'Ethical Hacker',
      providerName: 'Cisco Networking Academy',
      descriptionAr:
        'دورة مجانية بالكامل (حوالي 70 ساعة) تشرح منهجية اختبار الاختراق الأخلاقي وفحص الثغرات وتأمين الأنظمة. المهارات: الاستطلاع، فحص الشبكات، ثغرات الويب، التوثيق الأمني. المتطلبات: أساسيات الشبكات والأمن.',
      descriptionEn:
        '100% free course (~70 hours) teaching ethical hacking lifecycle, reconnaissance, vulnerability scanning, and reporting. Prerequisites: Networking and basic cybersecurity. Credential: Free Cisco badge.',
      externalUrl: 'https://www.netacad.com/courses/ethical-hacker',
      language: 'en',
      level: 'intermediate',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'cyber',
      pathKey: 'cyber',
      type: 'training_course',
      titleAr: 'إدارة التهديدات السيبرانية وحماية الأنظمة — سيسكو',
      titleEn: 'Cyber Threat Management',
      providerName: 'Cisco Networking Academy',
      descriptionAr:
        'دورة مجانية (حوالي 16 ساعة) في الحوكمة الأمنية، تقييم المخاطر، سلسلة الهجوم Cyber Kill Chain، والاستجابة للحوادث. الشهادة: شارة رقمية مجانية من Cisco.',
      descriptionEn:
        'Free course (~16 hours) on cybersecurity governance, risk assessment, CVSS, Cyber Kill Chain, and incident response. Credential: Free Cisco digital badge.',
      externalUrl: 'https://www.netacad.com/courses/cyber-threat-management',
      language: 'en',
      level: 'intermediate',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'cyber',
      pathKey: 'cyber',
      type: 'professional_certificate',
      titleAr: 'شهادة Google المهنية في الأمن السيبراني — Coursera',
      titleEn: 'Google Cybersecurity Professional Certificate',
      providerName: 'Google via Coursera',
      descriptionAr:
        'شهادة مهنية معترف بها صناعيًا (حوالي 6 أشهر). التكلفة: اشتراك مدفوع عبر Coursera مع توفر دعم مالي ومعاينة مجانية Audit. المهارات: Linux، SQL، Python، أدوات SIEM وIDS، إدارة المخاطر والاستجابة للحوادث.',
      descriptionEn:
        'Industry-recognized 8-course certificate (~6 months). Cost: Coursera subscription (financial aid & free audit available). Skills: Linux, SQL, Python, SIEM/IDS tools, incident response.',
      externalUrl: 'https://www.coursera.org/professional-certificates/google-cybersecurity',
      language: 'en',
      level: 'beginner',
      costType: 'paid',
      price: 49,
      currency: 'USD',
    },
    {
      fieldKey: 'cyber',
      pathKey: 'cyber',
      type: 'professional_certificate',
      titleAr: 'شهادة محلل الأمن السيبراني من IBM — Coursera',
      titleEn: 'IBM Cybersecurity Analyst Professional Certificate',
      providerName: 'IBM via Coursera',
      descriptionAr:
        'برنامج احترافي من IBM (8 مساقات). التكلفة: اشتراك Coursera مدفوع (يدعم الدعم المالي ومعاينة Audit). المهارات: حماية الشبكات والنقاط الطرفية، ذكاء التهديدات، التحقيق الرقمي. الشهادة: شهادة مهنية معترف بها من IBM.',
      descriptionEn:
        '8-course IBM credential. Cost: Coursera subscription (financial aid & audit available). Skills: Network security, endpoint protection, threat intelligence, forensics. Certificate: IBM Professional Certificate.',
      externalUrl: 'https://www.coursera.org/professional-certificates/ibm-cybersecurity-analyst',
      language: 'en',
      level: 'beginner',
      costType: 'paid',
      price: 49,
      currency: 'USD',
    },

    // ================= 4. Data & AI (8) =================
    {
      fieldKey: 'data',
      pathKey: 'data',
      type: 'professional_certificate',
      titleAr: 'شهادة Google المهنية في تحليل البيانات — Coursera',
      titleEn: 'Google Data Analytics Professional Certificate',
      providerName: 'Google via Coursera',
      descriptionAr:
        'شهادة مهنية شاملة من 8 مساقات (حوالي 6 أشهر). التكلفة: اشتراك Coursera مدفوع (مع إتاحة الدعم المالي والـ Audit). المهارات: جداول البيانات، SQL، لغة R، Tableau، تنظيف البيانات وعرضها بصريًا.',
      descriptionEn:
        'Industry-recognized 8-course certificate (~6 months). Cost: Coursera subscription (financial aid & audit available). Skills: Spreadsheets, SQL, R programming, Tableau, data cleaning & visualization.',
      externalUrl: 'https://www.coursera.org/professional-certificates/google-data-analytics',
      language: 'en',
      level: 'beginner',
      costType: 'paid',
      price: 49,
      currency: 'USD',
    },
    {
      fieldKey: 'data',
      pathKey: 'data',
      type: 'training_course',
      titleAr: 'تحليل البيانات بلغة بايثون — freeCodeCamp',
      titleEn: 'Data Analysis with Python',
      providerName: 'freeCodeCamp',
      descriptionAr:
        'مسار عملي مجاني بالكامل (حوالي 300 ساعة) لتحليل البيانات ومشاريعها. المهارات: NumPy، Pandas، Matplotlib، Seaborn، استيراد CSV/SQL. المتطلبات: أساسيات Python. الشهادة: شهادة إتمام مجانية قابلة للتحقق.',
      descriptionEn:
        '100% free curriculum (~300 hours) with practical projects. Skills: NumPy, Pandas, Matplotlib, Seaborn, SQL/CSV ingestion. Prerequisites: Basic Python. Certificate: Free verifiable completion certificate.',
      externalUrl: 'https://www.freecodecamp.org/learn/data-analysis-with-python/',
      language: 'en',
      level: 'intermediate',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'data',
      pathKey: 'data',
      type: 'training_course',
      titleAr: 'بايثون لعلوم البيانات والذكاء الاصطناعي — IBM / Coursera',
      titleEn: 'Python for Data Science, AI & Development',
      providerName: 'IBM via Coursera',
      descriptionAr:
        'دورة عملية من IBM (حوالي 25 ساعة). التكلفة: مجاني بنظام Audit، وشهادة إتمام مدفوعة عند الترقية. المهارات: هياكل بيانات بايثون، Pandas، NumPy، واجهات REST APIs، واستخلاص البيانات.',
      descriptionEn:
        'Hands-on IBM course (~25 hours). Cost: Free to audit; paid certificate on upgrade. Skills: Python fundamentals, Pandas, NumPy, REST APIs, web scraping. Prerequisites: None.',
      externalUrl: 'https://www.coursera.org/learn/python-for-applied-data-science-ai',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'data',
      pathKey: 'data',
      type: 'training_course',
      titleAr: 'مسار تدريب Power BI الرسمي — Microsoft Learn',
      titleEn: 'Microsoft Power BI Training & Analytics Learning Path',
      providerName: 'Microsoft Learn',
      descriptionAr:
        'محتوى تدريبي مجاني بالكامل من مايكروسوفت دون شهادة رسمية مجانية (امتحان PL-300 للشهادة الدولية مدفوع). المهارات: Power Query، نمذجة البيانات، لغة DAX، بناء التقارير واللوحات التفاعلية.',
      descriptionEn:
        '100% free official self-paced training (paid PL-300 exam separate for certification). Skills: Power Query, data modeling, DAX formulas, interactive Power BI dashboards.',
      externalUrl: 'https://learn.microsoft.com/en-us/training/powerplatform/power-bi',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'data',
      pathKey: 'data',
      type: 'professional_certificate',
      titleAr: 'شهادة محلل بيانات Power BI المعتمدة (PL-300) — Microsoft',
      titleEn: 'Microsoft Certified: Power BI Data Analyst Associate (PL-300)',
      providerName: 'Microsoft',
      descriptionAr:
        'شهادة مهنية دولية معتمدة من مايكروسوفت. التدريب على Microsoft Learn مجاني بالكامل، بينما يتطلب اجتياز امتحان PL-300 رسومًا رسمية (~165 دولار). المهارات: تجهيز البيانات، DAX، النمذجة، حوكمة Power BI.',
      descriptionEn:
        'Recognized Microsoft role-based certification. Official learning paths are free on MS Learn; proctored Exam PL-300 requires an exam fee (~$165 USD). Skills: Data prep, DAX, modeling, Power BI governance.',
      externalUrl: 'https://learn.microsoft.com/en-us/credentials/certifications/data-analyst-associate/',
      language: 'en',
      level: 'intermediate',
      costType: 'paid',
      price: 165,
      currency: 'USD',
    },
    {
      fieldKey: 'data',
      pathKey: 'ai',
      type: 'training_course',
      titleAr: 'تخصص تعلم الآلة (Machine Learning) — DeepLearning.AI & Stanford',
      titleEn: 'Machine Learning Specialization (Andrew Ng)',
      providerName: 'DeepLearning.AI & Stanford Online via Coursera',
      descriptionAr:
        'برنامج تأسيسي رائد من 3 مساقات (حوالي شهرين). التكلفة: مجاني بنظام Audit، وشهادة إتمام مدفوعة عبر Coursera. المهارات: التعلم الخاضع للإشراف، الانحدار، الشبكات العصبية، أشجار القرار، التعلم غير الخاضع للإشراف.',
      descriptionEn:
        '3-course foundational specialization (~2 months). Cost: Free to audit; paid Coursera certificate on upgrade. Skills: Supervised/unsupervised learning, neural networks, decision trees, recommender systems.',
      externalUrl: 'https://www.coursera.org/specializations/machine-learning-introduction',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'data',
      pathKey: 'ai',
      type: 'training_course',
      titleAr: 'الذكاء الاصطناعي وبناء التطبيقات الذكية — Microsoft Learn',
      titleEn: 'Get Started with Artificial Intelligence Apps & Agents',
      providerName: 'Microsoft Learn',
      descriptionAr:
        'مسار تعليمي مجاني بالكامل من مايكروسوفت في أساسيات الذكاء الاصطناعي وتطبيقاته والوكلاء الأذكياء (دون شهادة اعتماد مجانية). المهارات: مفاهيم الذكاء الاصطناعي، النماذج التوليدية، معالجة اللغات والرؤية الحاسوبية.',
      descriptionEn:
        '100% free Microsoft Learn AI pathway (no free accreditation certificate). Skills: Core AI concepts, computer vision, NLP, generative AI apps & agents.',
      externalUrl: 'https://learn.microsoft.com/en-us/training/paths/get-started-ai-apps-agents/',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'data',
      pathKey: 'ai',
      type: 'training_course',
      titleAr: 'مقدمة في الذكاء الاصطناعي التوليدي (Generative AI) — Google Cloud',
      titleEn: 'Introduction to Generative AI',
      providerName: 'Google Cloud via Coursera',
      descriptionAr:
        'دورة مكثفة للمبتدئين (ساعة واحدة تقريبًا). التكلفة: مجاني بنظام Audit، وشهادة إتمام مدفوعة عبر Coursera. المهارات: مفاهيم الذكاء التوليدي، النماذج اللغوية الكبيرة LLMs، ومبادئ الذكاء المسؤول.',
      descriptionEn:
        'Introductory micro-course (~1 hour). Cost: Free to audit; paid Coursera certificate. Skills: Generative AI concepts, LLMs vs traditional ML, Responsible AI principles.',
      externalUrl: 'https://www.coursera.org/learn/introduction-to-generative-ai',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'data',
      pathKey: 'ai',
      type: 'training_course',
      titleAr: 'الذكاء الاصطناعي التوليدي والنماذج اللغوية (LLMs) — DeepLearning.AI & AWS',
      titleEn: 'Generative AI with Large Language Models',
      providerName: 'DeepLearning.AI & AWS via Coursera',
      descriptionAr:
        'دورة متقدمة عملية (حوالي 16 ساعة). التكلفة: مجاني بنظام Audit، وشهادة إتمام مدفوعة. المتطلبات: خبرة جيدة بـ Python وأساسيات تعلم الآلة. المهارات: بنية Transformers، الضبط الدقيق Fine-tuning، RLHF، النشر.',
      descriptionEn:
        'Intermediate technical course (~16 hours). Cost: Free to audit; paid certificate. Prerequisites: Python & basic ML. Skills: Transformer architecture, prompt engineering, fine-tuning, RLHF, deployment.',
      externalUrl: 'https://www.coursera.org/learn/generative-ai-with-llms',
      language: 'en',
      level: 'intermediate',
      costType: 'free',
      price: null,
      currency: null,
    },

    // ================= 5. Cloud Computing (5) =================
    {
      fieldKey: 'cloud',
      pathKey: 'cloud',
      type: 'training_course',
      titleAr: 'برامج تعلم الحوسبة السحابية — edX',
      titleEn: 'Cloud Computing Courses & MicroBachelors Hub',
      providerName: 'edX',
      descriptionAr:
        'مساقات جامعية في أساسيات الحوسبة السحابية. التكلفة: مجاني بنظام Audit وشهادة موثقة مدفوعة عند الطلب. المهارات: IaaS/PaaS/SaaS، المحاكاة الافتراضية، الحاويات، وتصميم الأنظمة السحابية.',
      descriptionEn:
        'University cloud courses. Cost: Free to audit; paid verified certificate optional. Skills: IaaS/PaaS/SaaS models, virtualization, containers, distributed cloud architecture.',
      externalUrl: 'https://www.edx.org/learn/cloud-computing',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'cloud',
      pathKey: 'cloud',
      type: 'training_course',
      titleAr: 'أساسيات ممارس سحابة AWS (Cloud Practitioner Essentials) — AWS Skill Builder',
      titleEn: 'AWS Cloud Practitioner Essentials',
      providerName: 'Amazon Web Services (AWS Skill Builder)',
      descriptionAr:
        'تدريب رقمي مجاني بالكامل (13 وحدة، حوالي 6 ساعات) لإتقان أساسيات AWS (بدون شهادة دولية مجانية؛ امتحان الشهادة منفصل). المهارات: EC2، S3، IAM، الشبكات السحابية، التسعير والأمان.',
      descriptionEn:
        '100% free self-paced digital training (13 modules, ~6 hours; official certification exam paid separately). Skills: AWS Core Services, EC2, S3, IAM, Shared Responsibility, Billing.',
      externalUrl: 'https://aws.amazon.com/training/learn-about/cloud-practitioner/',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'cloud',
      pathKey: 'cloud',
      type: 'professional_certificate',
      titleAr: 'شهادة AWS المعتمدة لممارس السحابة (CLF-C02) — Amazon Web Services',
      titleEn: 'AWS Certified Cloud Practitioner (CLF-C02)',
      providerName: 'Amazon Web Services',
      descriptionAr:
        'شهادة مهنية دولية معترف بها صناعيًا من أمازون. التحضير عبر AWS Skill Builder مجاني، ورسوم الامتحان الرسمي 100 دولار أمريكي. المهارات: مفاهيم السحابة، أمن AWS، التقنيات الأساسية، والفوترة.',
      descriptionEn:
        'Industry-recognized AWS foundational certification. Prep training is free; official proctored CLF-C02 exam fee is $100 USD. Skills: Cloud concepts, security & compliance, core AWS tech, billing.',
      externalUrl: 'https://aws.amazon.com/certification/certified-cloud-practitioner/',
      language: 'en',
      level: 'beginner',
      costType: 'paid',
      price: 100,
      currency: 'USD',
    },
    {
      fieldKey: 'cloud',
      pathKey: 'cloud',
      type: 'training_course',
      titleAr: 'أساسيات مايكروسوفت أزور (AZ-900) — Microsoft Learn',
      titleEn: 'Microsoft Azure Fundamentals (AZ-900 Learning Path)',
      providerName: 'Microsoft Learn',
      descriptionAr:
        'مسار تعلم رسمي مجاني بالكامل من مايكروسوفت (بدون شهادة اعتماد مجانية؛ امتحان AZ-900 اختياري مدفوع ~99 دولار). المهارات: مفاهيم السحابة، البنية التحتية في Azure، الحوكمة والأمن.',
      descriptionEn:
        '100% free Microsoft Learn pathway (optional proctored Exam AZ-900 paid separately). Skills: Cloud models, Azure architecture & services, governance, compliance.',
      externalUrl: 'https://learn.microsoft.com/en-us/training/paths/microsoft-azure-fundamentals-describe-cloud-concepts/',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'cloud',
      pathKey: 'cloud',
      type: 'professional_certificate',
      titleAr: 'شهادة ومسار قائد التحول الرقمي السحابي — Google Cloud Digital Leader',
      titleEn: 'Google Cloud Digital Leader Certification & Training',
      providerName: 'Google Cloud',
      descriptionAr:
        'شهادة مهنية معتمدة من Google Cloud تغطي أساسيات الحوسبة السحابية والتحول الرقمي بالبيانات والذكاء الاصطناعي. رسوم الامتحان الرسمي 99 دولار أمريكي وفق موقع Google Cloud.',
      descriptionEn:
        'Recognized Google Cloud foundational certification covering digital transformation, data/AI innovation, and cloud infrastructure. Official exam fee is $99 USD.',
      externalUrl: 'https://cloud.google.com/learn/certification/cloud-digital-leader',
      language: 'en',
      level: 'beginner',
      costType: 'paid',
      price: 99,
      currency: 'USD',
    },

    // ================= 6. UI/UX Design (4) =================
    {
      fieldKey: 'uiux',
      pathKey: 'uiux',
      type: 'professional_certificate',
      titleAr: 'شهادة Google المهنية في تصميم تجربة المستخدم (UX Design) — Coursera',
      titleEn: 'Google UX Design Professional Certificate',
      providerName: 'Google via Coursera',
      descriptionAr:
        'شهادة مهنية معترف بها من 7 مساقات (حوالي 6 أشهر). التكلفة: اشتراك مدفوع عبر Coursera (يدعم الدعم المالي ومعاينة Audit). المهارات: بحوث المستخدمين، Wireframing، النماذج التفاعلية، Figma، اختبارات القابلية للاستخدام.',
      descriptionEn:
        'Industry-recognized 7-course UX certificate (~6 months). Cost: Coursera subscription (financial aid & free audit available). Skills: User research, wireframing, prototyping, Figma, usability testing.',
      externalUrl: 'https://www.coursera.org/professional-certificates/google-ux-design',
      language: 'en',
      level: 'beginner',
      costType: 'paid',
      price: 49,
      currency: 'USD',
    },
    {
      fieldKey: 'uiux',
      pathKey: 'uiux',
      type: 'training_course',
      titleAr: 'تعلم التصميم باستخدام Figma للمبتدئين — Figma Official',
      titleEn: 'Figma Design for Beginners (Official Course)',
      providerName: 'Figma',
      descriptionAr:
        'دورة عملية مجانية بالكامل من شركة Figma لبناء موقع أعمال تفاعلي من الصفر. المهارات: الطبقات، Frames، التخطيط التلقائي Auto Layout، المكونات Components، والنماذج التفاعلية. الشهادة: لا يصدر شهادة.',
      descriptionEn:
        '100% free official hands-on course from Figma. Skills: Frames, layers, Auto Layout, components, variables, prototyping. Prerequisites: None. Certificate: None issued.',
      externalUrl: 'https://help.figma.com/hc/en-us/sections/30880632542743-Figma-Design-for-beginners',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'uiux',
      pathKey: 'uiux',
      type: 'training_course',
      titleAr: 'أساسيات التصميم ومبادئ واجهات المستخدم — Figma Resource Library',
      titleEn: 'Design Basics & UI/UX Fundamentals Library',
      providerName: 'Figma',
      descriptionAr:
        'مكتبة تعليمية مجانية بالكامل من Figma تغطي أسس التصميم البصري والواجهات. المهارات: التسلسل البصري، التايبوغرافي، أنظمة الألوان، سهولة الوصول. الشهادة: بدون شهادة.',
      descriptionEn:
        '100% free official design fundamentals resource library by Figma. Skills: Visual hierarchy, typography, color systems, inclusive design & accessibility. Certificate: None.',
      externalUrl: 'https://www.figma.com/resource-library/design-basics/',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'uiux',
      pathKey: 'uiux',
      type: 'training_course',
      titleAr: 'تخصص تصميم التفاعل (Interaction Design) — جامعة كاليفورنيا سان دييغو',
      titleEn: 'Interaction Design Specialization',
      providerName: 'UC San Diego via Coursera',
      descriptionAr:
        'تخصص أكاديمي في تصميم التفاعل وبحوث المستخدمين (حوالي 6 أشهر). التكلفة: مجاني بنظام Audit، وشهادة إتمام مدفوعة عبر Coursera. المهارات: التصميم المتمحور حول الإنسان، التقييم الاستكشافي، النماذج الأولية.',
      descriptionEn:
        'University specialization (~6 months). Cost: Free to audit; paid Coursera completion certificate. Skills: Human-centered design, user research, prototyping, heuristic evaluation.',
      externalUrl: 'https://www.coursera.org/specializations/interaction-design',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },

    // ================= 7. Digital Marketing (6) =================
    {
      fieldKey: 'mkt',
      pathKey: 'mkt',
      type: 'professional_certificate',
      titleAr: 'شهادة Google المهنية في التسويق الرقمي والتجارة الإلكترونية — Coursera',
      titleEn: 'Google Digital Marketing & E-commerce Professional Certificate',
      providerName: 'Google via Coursera',
      descriptionAr:
        'شهادة مهنية معترف بها من 7 مساقات (حوالي 6 أشهر). التكلفة: اشتراك مدفوع عبر Coursera (مع إتاحة الدعم المالي والـ Audit). المهارات: SEO، SEM، التسويق بالبريد، التحليلات، والمتاجر الإلكترونية.',
      descriptionEn:
        'Industry-recognized 7-course credential (~6 months). Cost: Coursera subscription (financial aid & audit available). Skills: SEO, SEM, email marketing, analytics, e-commerce management.',
      externalUrl: 'https://www.coursera.org/professional-certificates/google-digital-marketing-ecommerce',
      language: 'en',
      level: 'beginner',
      costType: 'paid',
      price: 49,
      currency: 'USD',
    },
    {
      fieldKey: 'mkt',
      pathKey: 'mkt',
      type: 'professional_certificate',
      titleAr: 'شهادات Google Skillshop المعتمدة (Google Analytics GA4 و Google Ads)',
      titleEn: 'Google Skillshop — Official Google Analytics (GA4) & Google Ads Certifications',
      providerName: 'Google Skillshop',
      descriptionAr:
        'بوابة التدريب والاختبارات الرسمية المجانية بالكامل من Google. المهارات: قياس وتحليل GA4، حملات البحث Search Ads، التحويلات. الشهادة: شهادة رسمية مجانية من Google صالحة لمدة 12 شهرًا عند اجتياز 80%.',
      descriptionEn:
        '100% free official Google training and certification portal. Skills: Google Analytics 4 (GA4), Google Ads Search & Measurement. Certificate: Free official Google certification (valid 12 months, 80% pass mark).',
      externalUrl: 'https://skillshop.withgoogle.com/',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'mkt',
      pathKey: 'mkt',
      type: 'training_course',
      titleAr: 'تخصص تحسين محركات البحث (SEO Specialization) — UC Davis / Coursera',
      titleEn: 'Search Engine Optimization (SEO) Specialization',
      providerName: 'UC Davis via Coursera',
      descriptionAr:
        'برنامج من 5 مساقات في تحسين محركات البحث (حوالي 5 أشهر). التكلفة: مجاني بنظام Audit، وشهادة إتمام مدفوعة عبر Coursera. المهارات: البحث عن الكلمات المفتاحية، SEO التقني والداخلي، بناء الروابط، التدقيق.',
      descriptionEn:
        '5-course SEO specialization (~5 months). Cost: Free to audit; paid Coursera certificate on upgrade. Skills: Keyword research, on-page/technical SEO, off-page authority, content optimization.',
      externalUrl: 'https://www.coursera.org/specializations/seo',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'mkt',
      pathKey: 'mkt',
      type: 'training_course',
      titleAr: 'شهادة التسويق بالمحتوى — أكاديمية HubSpot',
      titleEn: 'Content Marketing Certification Course',
      providerName: 'HubSpot Academy',
      descriptionAr:
        'دورة مجانية بالكامل (حوالي 8 ساعات) تشمل فيديوهات واختبارًا عمليًا. المهارات: استراتيجية المحتوى، السرد القصصي، كتابة محتوى متوافق مع SEO، وقياس العائد. الشهادة: شهادة إتمام مجانية قابلة للمشاركة من HubSpot.',
      descriptionEn:
        '100% free certification course (~8 hours). Skills: Content strategy, storytelling frameworks, SEO blogging, repurposing, ROI measurement. Certificate: Free HubSpot Academy verifiable certificate.',
      externalUrl: 'https://academy.hubspot.com/courses/content-marketing',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'mkt',
      pathKey: 'mkt',
      type: 'training_course',
      titleAr: 'شهادة التسويق عبر منصات التواصل الاجتماعي — أكاديمية HubSpot',
      titleEn: 'Social Media Marketing Certification Course',
      providerName: 'HubSpot Academy',
      descriptionAr:
        'دورة مجانية بالكامل (حوالي 5 ساعات). المهارات: بناء استراتيجية التواصل، الاستماع الاجتماعي، المحتوى الرقمي، الإعلان الممول، وتحليل الأداء. الشهادة: شهادة إتمام مجانية من HubSpot Academy.',
      descriptionEn:
        '100% free certification course (~5 hours). Skills: Social media strategy, monitoring, content frameworks, paid social ads, ROI reporting. Certificate: Free HubSpot Academy certificate.',
      externalUrl: 'https://academy.hubspot.com/courses/social-media',
      language: 'en',
      level: 'beginner',
      costType: 'free',
      price: null,
      currency: null,
    },
    {
      fieldKey: 'mkt',
      pathKey: 'mkt',
      type: 'professional_certificate',
      titleAr: 'شهادة Meta المهنية في التسويق عبر التواصل الاجتماعي (Meta Ads) — Coursera',
      titleEn: 'Meta Social Media Marketing Professional Certificate',
      providerName: 'Meta via Coursera',
      descriptionAr:
        'برنامج احترافي من Meta في إدارة الحملات الإعلانية والتواصل الاجتماعي (حوالي 5 أشهر). التكلفة: اشتراك مدفوع عبر Coursera (يدعم الدعم المالي ومعاينة Audit). المهارات: Meta Ads Manager، الاستهداف، تحسين الحملات.',
      descriptionEn:
        'Industry-recognized Meta professional certificate (~5 months). Cost: Coursera subscription (financial aid & free audit available). Skills: Social strategy, Meta Ads Manager, campaign analytics, A/B testing.',
      externalUrl: 'https://www.coursera.org/professional-certificates/facebook-social-media-marketing',
      language: 'en',
      level: 'beginner',
      costType: 'paid',
      price: 49,
      currency: 'USD',
    },
  ];
}

async function runEnrichment(): Promise<void> {
  const db = getDb();
  const storageDir = getStorageDir();
  const coversDir = path.join(storageDir, 'uploads', 'alaqsa-covers');
  fs.mkdirSync(coversDir, { recursive: true });

  console.log('Pre-enrichment cover fetch starting...');
  const coverMap = new Map<string, string | null>();
  for (const book of BOOKS) {
    const key = book.isbn ?? book.courseCode;
    if (!coverMap.has(key)) {
      const rel = await downloadVerifiedCover(book.isbn, coversDir);
      coverMap.set(key, rel);
    }
  }
  const downloadedCount = Array.from(coverMap.values()).filter(Boolean).length;
  console.log(`Covers verified/saved locally: ${downloadedCount} / ${BOOKS.length}`);

  const nowIso = new Date().toISOString();

  const stats = runInTransaction(db, () => {
    const pre = {
      universities: (db.prepare('SELECT COUNT(*) AS c FROM universities').get() as { c: number }).c,
      colleges: (db.prepare('SELECT COUNT(*) AS c FROM colleges').get() as { c: number }).c,
      programs: (db.prepare('SELECT COUNT(*) AS c FROM programs').get() as { c: number }).c,
      courses: (db.prepare('SELECT COUNT(*) AS c FROM courses').get() as { c: number }).c,
      resources: (db.prepare('SELECT COUNT(*) AS c FROM resources').get() as { c: number }).c,
      books: (db.prepare("SELECT COUNT(*) AS c FROM resources WHERE resource_type = 'book'").get() as { c: number }).c,
      skillFields: (db.prepare('SELECT COUNT(*) AS c FROM skill_fields').get() as { c: number }).c,
      learningPaths: (db.prepare('SELECT COUNT(*) AS c FROM learning_paths').get() as { c: number }).c,
      opportunities: (db.prepare('SELECT COUNT(*) AS c FROM professional_opportunities').get() as { c: number }).c,
    };

    // 1. Ensure Country PS exists
    let psCountry = db.prepare("SELECT id FROM countries WHERE code = 'PS' LIMIT 1").get() as { id: number } | undefined;
    if (!psCountry) {
      const cr = db.prepare("INSERT INTO countries (code, name_ar, name_en, status) VALUES ('PS', 'فلسطين', 'Palestine', 'published')").run();
      psCountry = { id: Number(cr.lastInsertRowid) };
    }

    // 2. Ensure Al-Aqsa University exists
    let alAqsaUni = db
      .prepare("SELECT id FROM universities WHERE name_en = 'Al-Aqsa University - Gaza' OR name_ar = 'جامعة الأقصى - غزة' LIMIT 1")
      .get() as { id: number } | undefined;
    if (!alAqsaUni) {
      const ur = db
        .prepare("INSERT INTO universities (country_id, name_ar, name_en, source_note, status) VALUES (?, ?, ?, ?, 'published')")
        .run(
          psCountry.id,
          'جامعة الأقصى - غزة',
          'Al-Aqsa University - Gaza',
          'Official academic catalog verified from Al-Aqsa University structure (alaqsa.edu.ps)'
        );
      alAqsaUni = { id: Number(ur.lastInsertRowid) };
    }

    // Degree lookup
    const degMap = new Map<string, number>();
    for (const row of db.prepare('SELECT id, code FROM academic_degrees').all() as Array<{ id: number; code: string }>) {
      degMap.set(row.code, row.id);
    }

    // Category lookup
    const catMap = new Map<string, number>();
    for (const row of db.prepare('SELECT id, slug FROM library_categories').all() as Array<{ id: number; slug: string }>) {
      catMap.set(row.slug, row.id);
    }

    // 3. Upsert 10 Al-Aqsa Colleges & 33 Official Programs + Reference Plans
    const collegeIdMap = new Map<string, number>();
    const programIdMap = new Map<string, number>();
    const refPlanIdMap = new Map<string, number>();

    for (const col of AL_AQSA_COLLEGES) {
      let existingCol = db
        .prepare('SELECT id FROM colleges WHERE university_id = ? AND name_ar = ? LIMIT 1')
        .get(alAqsaUni.id, col.nameAr) as { id: number } | undefined;
      if (!existingCol) {
        const cr = db
          .prepare("INSERT INTO colleges (university_id, name_ar, name_en, status) VALUES (?, ?, ?, 'published')")
          .run(alAqsaUni.id, col.nameAr, col.nameEn);
        existingCol = { id: Number(cr.lastInsertRowid) };
      }
      collegeIdMap.set(col.key, existingCol.id);

      for (const prog of col.programs) {
        const degId = degMap.get(prog.degreeCode)!;
        let existingProg = db
          .prepare('SELECT id FROM programs WHERE college_id = ? AND name_ar = ? LIMIT 1')
          .get(existingCol.id, prog.nameAr) as { id: number } | undefined;
        if (!existingProg) {
          const pr = db
            .prepare("INSERT INTO programs (college_id, degree_id, name_ar, name_en, status) VALUES (?, ?, ?, ?, 'published')")
            .run(existingCol.id, degId, prog.nameAr, prog.nameEn);
          existingProg = { id: Number(pr.lastInsertRowid) };
        }
        programIdMap.set(prog.key, existingProg.id);

        let existingPlan = db
          .prepare("SELECT id FROM reference_plans WHERE program_id = ? AND version = '2026-ALAQSA' LIMIT 1")
          .get(existingProg.id) as { id: number } | undefined;
        if (!existingPlan) {
          const rpr = db
            .prepare(
              `INSERT INTO reference_plans (program_id, version, effective_year, total_credits, source_note, status, created_at, updated_at)
               VALUES (?, '2026-ALAQSA', 2026, ?, ?, 'published', ?, ?)`
            )
            .run(existingProg.id, prog.credits, 'Official Al-Aqsa University curriculum alignment structure (reference)', nowIso, nowIso);
          existingPlan = { id: Number(rpr.lastInsertRowid) };
        }
        refPlanIdMap.set(prog.key, existingPlan.id);
      }
    }

    // 4. Insert Al-Aqsa Courses, Topics & Real Verified Books (deduped)
    let booksInserted = 0;
    let coursesInserted = 0;
    const collegeByKey = new Map(AL_AQSA_COLLEGES.map((c) => [c.key, c]));
    const programNameMap = new Map<string, { ar: string; en: string }>();
    for (const c of AL_AQSA_COLLEGES) {
      for (const p of c.programs) {
        programNameMap.set(p.key, { ar: p.nameAr, en: p.nameEn });
      }
    }

    for (let idx = 0; idx < BOOKS.length; idx++) {
      const b = BOOKS[idx];
      const collegeDef = collegeByKey.get(b.collegeKey)!;
      const collegeId = collegeIdMap.get(b.collegeKey)!;
      const progIds = b.programKeys.map((pk) => programIdMap.get(pk)!);
      const progNamesAr = b.programKeys.map((pk) => programNameMap.get(pk)!.ar).join('، ');
      const progNamesEn = b.programKeys.map((pk) => programNameMap.get(pk)!.en).join(', ');

      // Upsert Course
      let courseRow = db
        .prepare('SELECT id FROM courses WHERE code = ? LIMIT 1')
        .get(b.courseCode) as { id: number } | undefined;
      if (!courseRow) {
        const cr = db
          .prepare(
            "INSERT INTO courses (code, title_ar, title_en, description_ar, description_en, status) VALUES (?, ?, ?, ?, ?, 'published')"
          )
          .run(
            b.courseCode,
            b.courseAr,
            b.courseEn,
            `مساق ${b.courseAr} — ${collegeDef.nameAr} (${progNamesAr}) في جامعة الأقصى.`,
            `${b.courseEn} course in ${collegeDef.nameEn} (${progNamesEn}) at Al-Aqsa University.`
          );
        courseRow = { id: Number(cr.lastInsertRowid) };
        coursesInserted++;
      }

      // Link course to reference plans
      for (const pk of b.programKeys) {
        const planId = refPlanIdMap.get(pk)!;
        db.prepare(
          `INSERT OR IGNORE INTO reference_plan_courses (reference_plan_id, course_id, year_number, term_number, credits, sort_order)
           VALUES (?, ?, ?, ?, 3, ?)`
        ).run(planId, courseRow.id, b.academicLevel, b.semesterNumber, idx + 1);
      }

      // Ensure 1 structured topic per Al-Aqsa course
      let topicRow = db
        .prepare('SELECT id FROM topics WHERE course_id = ? AND sort_order = 1 LIMIT 1')
        .get(courseRow.id) as { id: number } | undefined;
      if (!topicRow) {
        const tr = db
          .prepare(
            `INSERT INTO topics (course_id, title_ar, title_en, description_ar, description_en, sort_order, status)
             VALUES (?, ?, ?, ?, ?, 1, 'published')`
          )
          .run(
            courseRow.id,
            `المرجع الدراسي لمساق ${b.courseAr}`,
            `Reference Textbook for ${b.courseEn}`,
            `بيانات المرجع الأكاديمي المقترح والمرتبط بمساق ${b.courseAr} (${b.courseCode}).`,
            `Bibliographic reference linked to ${b.courseEn} (${b.courseCode}).`
          );
        topicRow = { id: Number(tr.lastInsertRowid) };
      }

      // Dedup check by ISBN or exact English title
      const existingBook = b.isbn
        ? (db
            .prepare("SELECT id FROM resources WHERE resource_type = 'book' AND (source_metadata LIKE ? OR title_en = ?) LIMIT 1")
            .get(`%"isbn":"${b.isbn}"%`, b.titleEn) as { id: number } | undefined)
        : (db
            .prepare("SELECT id FROM resources WHERE resource_type = 'book' AND title_en = ? LIMIT 1")
            .get(b.titleEn) as { id: number } | undefined);

      if (existingBook) {
        db.prepare('UPDATE resources SET academic_level = NULL, semester_number = NULL WHERE id = ?').run(existingBook.id);
        continue;
      }

      const verifyStatusAr = b.alAqsaVerified
        ? 'كتاب مقرر موثق رسميًا في خطط جامعة الأقصى'
        : 'مرجع أكاديمي مقترح — متوافق مع المساق (غير مؤكد ككتاب مقرر رسمي لعدم إتاحة توصيف المساقات علنًا)';
      const verifyStatusEn = b.alAqsaVerified
        ? 'Officially Verified Al-Aqsa University Syllabus Textbook'
        : 'Suggested Academic Reference (not publicly confirmed as official prescribed Al-Aqsa syllabus textbook)';

      const descAr = [
        b.summaryAr,
        '',
        `• الجامعة: جامعة الأقصى - غزة`,
        `• الكلية: ${collegeDef.nameAr}`,
        `• التخصص: ${progNamesAr}`,
        `• المساق المرتبط: ${b.courseAr} (${b.courseCode})`,
        `• المؤلف: ${b.author}`,
        `• الناشر: ${b.publisher}`,
        `• سنة النشر والطبعة: ${b.year} — ${b.edition}`,
        `• اللغة: ${b.language === 'ar' ? 'العربية' : 'الإنجليزية'}`,
        `• الرقم الدولي (ISBN): ${b.isbn ?? 'غير موحد لقدم الطبعات وتعدد أجزائها'}`,
        `• نوع المصدر: ${b.sourceTypeAr}`,
        `• حالة التحقق (جامعة الأقصى): ${verifyStatusAr}`,
      ].join('\n');

      const descEn = [
        b.summaryEn,
        '',
        `• University: Al-Aqsa University - Gaza`,
        `• Faculty: ${collegeDef.nameEn}`,
        `• Program(s): ${progNamesEn}`,
        `• Course: ${b.courseEn} (${b.courseCode})`,
        `• Author: ${b.author}`,
        `• Publisher: ${b.publisher}`,
        `• Year & Edition: ${b.year} — ${b.edition}`,
        `• Language: ${b.language === 'ar' ? 'Arabic' : 'English'}`,
        `• ISBN: ${b.isbn ?? 'No single unified ISBN across classic multi-volume editions'}`,
        `• Source Type: ${b.sourceTypeEn}`,
        `• Al-Aqsa Verification Status: ${verifyStatusEn}`,
      ].join('\n');

      const contentText = `${b.titleAr}\n${b.titleEn}\n\n${descAr}\n\nرابط المصدر الرسمي / الفهرس: ${b.externalUrl}`;

      const metadataJson = JSON.stringify({
        university: 'جامعة الأقصى - غزة',
        faculty: collegeDef.nameAr,
        facultyEn: collegeDef.nameEn,
        majors: b.programKeys.map((pk) => programNameMap.get(pk)!.ar),
        courseCode: b.courseCode,
        courseTitleAr: b.courseAr,
        courseTitleEn: b.courseEn,
        year: b.year,
        edition: b.edition,
        publisher: b.publisher,
        isbn: b.isbn,
        sourceUrl: b.externalUrl,
        sourceType: b.sourceTypeEn,
        alAqsaVerified: b.alAqsaVerified,
        alAqsaVerificationStatus: verifyStatusAr,
      });

      const coverRel = coverMap.get(b.isbn ?? b.courseCode) ?? null;
      const catId = catMap.get(b.categorySlug) ?? catMap.get('academic-books') ?? 1;

      const rr = db
        .prepare(
          `INSERT INTO resources
           (title_ar, title_en, description_ar, description_en, resource_type, language, external_url, file_path, cover_path, content_text, author, license, source_metadata, status, scope_type, university_id, college_id, academic_level, semester_number, category_id, custom_audience_label, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'book', ?, ?, NULL, ?, ?, ?, ?, ?, 'published', 'all_students', ?, ?, NULL, NULL, ?, ?, ?, ?)`
        )
        .run(
          b.titleAr,
          b.titleEn,
          descAr,
          descEn,
          b.language,
          b.externalUrl,
          coverRel,
          contentText,
          b.author,
          b.license,
          metadataJson,
          alAqsaUni.id,
          collegeId,
          catId,
          `${collegeDef.nameAr} — ${progNamesAr}`,
          nowIso,
          nowIso
        );
      const resourceId = Number(rr.lastInsertRowid);
      booksInserted++;

      db.prepare('INSERT OR IGNORE INTO topic_resources (topic_id, resource_id, sort_order) VALUES (?, ?, 1)').run(
        topicRow.id,
        resourceId
      );
      db.prepare('INSERT OR IGNORE INTO resource_target_colleges (resource_id, college_id) VALUES (?, ?)').run(
        resourceId,
        collegeId
      );
      for (const pId of progIds) {
        db.prepare('INSERT OR IGNORE INTO resource_target_programs (resource_id, program_id) VALUES (?, ?)').run(
          resourceId,
          pId
        );
      }
    }

    // 5. Enrich Explore Your Path (7 Domains: add Networking & Cloud Computing fields + AI Path + 45 verified opportunities)
    const ensureField = (matchEn: string, ar: string, en: string, descAr: string, descEn: string, icon: string): number => {
      const existing = db.prepare('SELECT id FROM skill_fields WHERE title_en = ? LIMIT 1').get(matchEn) as { id: number } | undefined;
      if (existing) return existing.id;
      const res = db
        .prepare("INSERT INTO skill_fields (title_ar, title_en, description_ar, description_en, icon, status) VALUES (?, ?, ?, ?, ?, 'published')")
        .run(ar, en, descAr, descEn, icon);
      return Number(res.lastInsertRowid);
    };

    const ensurePathWithCurriculum = (
      fieldId: number,
      ar: string,
      en: string,
      descAr: string,
      descEn: string,
      levels: Array<{
        titleAr: string;
        titleEn: string;
        stages: Array<{
          titleAr: string;
          titleEn: string;
          lessons: Array<{ titleAr: string; titleEn: string; contentAr: string; contentEn: string }>;
        }>;
      }>
    ): number => {
      const existing = db.prepare('SELECT id FROM learning_paths WHERE title_en = ? LIMIT 1').get(en) as { id: number } | undefined;
      if (existing) return existing.id;
      const pr = db
        .prepare("INSERT INTO learning_paths (field_id, title_ar, title_en, description_ar, description_en, status) VALUES (?, ?, ?, ?, ?, 'published')")
        .run(fieldId, ar, en, descAr, descEn);
      const pathId = Number(pr.lastInsertRowid);

      for (let li = 0; li < levels.length; li++) {
        const lv = levels[li];
        const lr = db
          .prepare('INSERT INTO path_levels (path_id, title_ar, title_en, sort_order) VALUES (?, ?, ?, ?)')
          .run(pathId, lv.titleAr, lv.titleEn, li + 1);
        const levelId = Number(lr.lastInsertRowid);

        for (let si = 0; si < lv.stages.length; si++) {
          const st = lv.stages[si];
          const sr = db
            .prepare('INSERT INTO path_stages (level_id, title_ar, title_en, sort_order) VALUES (?, ?, ?, ?)')
            .run(levelId, st.titleAr, st.titleEn, si + 1);
          const stageId = Number(sr.lastInsertRowid);

          for (let lsi = 0; lsi < st.lessons.length; lsi++) {
            const ls = st.lessons[lsi];
            db.prepare(
              `INSERT INTO path_lessons (stage_id, title_ar, title_en, content_ar, content_en, required, sort_order, status)
               VALUES (?, ?, ?, ?, ?, 1, ?, 'published')`
            ).run(stageId, ls.titleAr, ls.titleEn, ls.contentAr, ls.contentEn, lsi + 1);
          }
        }
      }
      return pathId;
    };

    const progFieldId = ensureField(
      'Programming & Software Dev',
      'البرمجة وتطوير البرمجيات',
      'Programming & Software Dev',
      'مسارات تطوير البرمجيات بلغات Python و Java و Git.',
      'Software development pathways in Python, Java, and Git.',
      'code'
    );
    const webFieldId = ensureField(
      'Web Development',
      'تطوير الويب',
      'Web Development',
      'تطوير الواجهات الأمامية والخلفية وتطبيقات الويب.',
      'Frontend, backend, and full-stack web engineering.',
      'globe'
    );
    const uiuxFieldId = ensureField(
      'UI/UX Design',
      'تصميم واجهات وتجربة المستخدم UI/UX',
      'UI/UX Design',
      'بحوث المستخدمين وتصميم الواجهات التفاعلية.',
      'User research, interaction design, and Figma workflows.',
      'layout'
    );
    const dataFieldId = ensureField(
      'Data & Business Analytics',
      'تحليل البيانات وذكاء الأعمال',
      'Data & Business Analytics',
      'تحليل البيانات، Power BI، تعلم الآلة، والذكاء الاصطناعي.',
      'Data analytics, Power BI, machine learning, and generative AI.',
      'bar-chart'
    );
    const dbFieldId = ensureField(
      'Databases & Systems',
      'قواعد البيانات والأنظمة',
      'Databases & Systems',
      'تصميم وإدارة قواعد البيانات العلائقية ولغة SQL.',
      'Relational database design, SQL, and PostgreSQL.',
      'database'
    );
    const mktFieldId = ensureField(
      'Digital Marketing',
      'التسويق الرقمي والمحتوى',
      'Digital Marketing',
      'التسويق الرقمي، SEO، تحليلات جوجل، وإعلانات التواصل.',
      'Digital marketing, SEO, analytics, content, and paid social.',
      'megaphone'
    );
    const cyberFieldId = ensureField(
      'Cybersecurity',
      'الأمن السيبراني',
      'Cybersecurity',
      'أساسيات الأمن السيبراني والاختبار الأخلاقي وحماية الأنظمة.',
      'Cybersecurity fundamentals, ethical hacking, and defense.',
      'shield'
    );
    const netFieldId = ensureField(
      'Networking & Infrastructure',
      'الشبكات والبنية التحتية',
      'Networking & Infrastructure',
      'أساسيات الشبكات وبروتوكولات TCP/IP ومسار CCNA وأمن الشبكات.',
      'Networking fundamentals, CCNA routing/switching, and network security.',
      'network'
    );
    const cloudFieldId = ensureField(
      'Cloud Computing',
      'الحوسبة السحابية',
      'Cloud Computing',
      'أساسيات الحوسبة السحابية ومسارات AWS و Microsoft Azure و Google Cloud.',
      'Cloud computing fundamentals across AWS, Microsoft Azure, and Google Cloud.',
      'cloud'
    );

    const pathLookup = new Map<string, number>();
    const existingPathByField = (fId: number, fallbackEn: string): number => {
      const r = db.prepare('SELECT id FROM learning_paths WHERE field_id = ? ORDER BY id LIMIT 1').get(fId) as { id: number } | undefined;
      if (r) return r.id;
      return ensurePathWithCurriculum(fId, fallbackEn, fallbackEn, fallbackEn, fallbackEn, []);
    };

    pathLookup.set('prog', existingPathByField(progFieldId, 'Programming & Problem Solving Path'));
    pathLookup.set('web', existingPathByField(webFieldId, 'Full-Stack Web Development Path'));
    pathLookup.set('uiux', existingPathByField(uiuxFieldId, 'UI/UX Product Design Path'));
    pathLookup.set('data', existingPathByField(dataFieldId, 'Applied Data Analytics Path'));
    pathLookup.set('db', existingPathByField(dbFieldId, 'Database Engineering Path'));
    pathLookup.set('mkt', existingPathByField(mktFieldId, 'Digital Marketing & Growth Path'));
    pathLookup.set('cyber', existingPathByField(cyberFieldId, 'Cybersecurity Foundations Path'));

    const aiPathId = ensurePathWithCurriculum(
      dataFieldId,
      'مسار الذكاء الاصطناعي وتعلم الآلة والذكاء التوليدي',
      'Applied AI, Machine Learning & Generative AI Path',
      'رحلة تعلم متكاملة من بايثون لعلوم البيانات إلى تعلم الآلة وتطبيقات النماذج اللغوية الكبيرة LLMs.',
      'Structured pathway from Python for Data Science to Machine Learning and Generative AI / LLMs.',
      [
        {
          titleAr: 'المستوى التأسيسي: البيانات وبايثون',
          titleEn: 'Foundation Level: Data & Python',
          stages: [
            {
              titleAr: 'المرحلة 1: إعداد البيئة والبيانات',
              titleEn: 'Stage 1: Python & Data Analysis Prep',
              lessons: [
                {
                  titleAr: 'التعامل مع NumPy و Pandas لتنظيف البيانات',
                  titleEn: 'Data Wrangling with NumPy and Pandas',
                  contentAr: 'بناء خطوط معالجة البيانات وتحليل الجداول الإحصائية وتجهيز مجموعات التدريب.',
                  contentEn: 'Clean, transform, and summarize tabular datasets for machine learning pipelines.',
                },
                {
                  titleAr: 'مفاهيم التعلم الخاضع للإشراف والتقويم',
                  titleEn: 'Supervised Learning & Evaluation Metrics',
                  contentAr: 'فهم الانحدار الخطي واللوجستي ومقاييس الدقة وتجنب الإفراط في التخصيص Overfitting.',
                  contentEn: 'Understand regression, classification, bias-variance tradeoff, and validation splits.',
                },
              ],
            },
          ],
        },
        {
          titleAr: 'المستوى التطبيقي: الذكاء التوليدي و LLMs',
          titleEn: 'Applied Level: Generative AI & LLMs',
          stages: [
            {
              titleAr: 'المرحلة 2: هندسة الأوامر والنماذج اللغوية',
              titleEn: 'Stage 2: Prompt Engineering & LLM Lifecycle',
              lessons: [
                {
                  titleAr: 'أساسيات المحولات Transformers والذكاء التوليدي',
                  titleEn: 'Transformers & Generative AI Fundamentals',
                  contentAr: 'استيعاب آلية الانتباه والنماذج اللغوية الكبيرة وضبط السلوك بالاسترجاع المعزز RAG.',
                  contentEn: 'Explore transformer attention, LLM prompting strategies, and retrieval-augmented workflows.',
                },
              ],
            },
          ],
        },
      ]
    );
    pathLookup.set('ai', aiPathId);

    const netPathId = ensurePathWithCurriculum(
      netFieldId,
      'مسار الشبكات والبنية التحتية و CCNA',
      'Networking, CCNA & Network Security Path',
      'مسار مهني متدرج من أساسيات الشبكات وبروتوكولات TCP/IP إلى مهارات التوجيه والتبديل CCNA وأمن الشبكات.',
      'Step-by-step networking path from TCP/IP basics to CCNA routing, switching, and network defense.',
      [
        {
          titleAr: 'المستوى التأسيسي: أساسيات الشبكات',
          titleEn: 'Foundation Level: Networking Basics',
          stages: [
            {
              titleAr: 'المرحلة 1: البنية والمفاهيم الأساسية',
              titleEn: 'Stage 1: Core Protocols & Addressing',
              lessons: [
                {
                  titleAr: 'نموذج OSI وطبقات TCP/IP',
                  titleEn: 'OSI Model and TCP/IP Stack',
                  contentAr: 'فهم رحلة الحزم الشبكية عبر الطبقات السبع ومقارنتها بمكدس TCP/IP العملي.',
                  contentEn: 'Trace packet encapsulation across the OSI layers and practical TCP/IP protocols.',
                },
                {
                  titleAr: 'عنونة IPv4/IPv6 وتقسيم الشبكات Subnetting',
                  titleEn: 'IPv4/IPv6 Addressing and Subnetting',
                  contentAr: 'حساب أقنعة الشبكات الفرعية وتوزيع عناوين IP في الشبكات المؤسسية.',
                  contentEn: 'Calculate subnet masks, network prefixes, and host ranges accurately.',
                },
              ],
            },
          ],
        },
        {
          titleAr: 'المستوى التطبيقي: التوجيه وأمن الشبكات',
          titleEn: 'Applied Level: Routing & Network Defense',
          stages: [
            {
              titleAr: 'المرحلة 2: إعداد الشبكات وحمايتها',
              titleEn: 'Stage 2: Switching, ACLs & Firewalls',
              lessons: [
                {
                  titleAr: 'تهيئة VLANs وأمن الموجهات والمحولات',
                  titleEn: 'VLAN Configuration & Router Hardening',
                  contentAr: 'تطبيق الشبكات المحلية الافتراضية وقوائم التحكم بالوصول ACL لحماية البنية الشبكية.',
                  contentEn: 'Configure VLAN segmentation and Access Control Lists to defend enterprise networks.',
                },
              ],
            },
          ],
        },
      ]
    );
    pathLookup.set('net', netPathId);

    const cloudPathId = ensurePathWithCurriculum(
      cloudFieldId,
      'مسار الحوسبة السحابية: AWS و Azure و Google Cloud',
      'Cloud Computing Path (AWS, Azure & Google Cloud)',
      'مسار متكامل يغطي مفاهيم السحابة والخدمات الأساسية في المنصات الثلاث الكبرى والتحضير لشهاداتها التأسيسية.',
      'Comprehensive cloud track covering core concepts and practitioner skills across AWS, Azure, and GCP.',
      [
        {
          titleAr: 'المستوى التأسيسي: مفاهيم السحابة',
          titleEn: 'Foundation Level: Cloud Concepts',
          stages: [
            {
              titleAr: 'المرحلة 1: نماذج الخدمة والأمان المشترك',
              titleEn: 'Stage 1: IaaS/PaaS/SaaS & Shared Responsibility',
              lessons: [
                {
                  titleAr: 'مقارنة نماذج السحابة العامة والهجينة',
                  titleEn: 'Public, Private & Hybrid Cloud Models',
                  contentAr: 'فهم اقتصاديات السحابة، التوسع المرن Elasticity، ونموذج المسؤولية المشتركة للأمن.',
                  contentEn: 'Understand cloud economics, elasticity, and the Shared Responsibility Model.',
                },
                {
                  titleAr: 'خدمات الحوسبة والتخزين وإدارة الهوية IAM',
                  titleEn: 'Compute, Storage & IAM Fundamentals',
                  contentAr: 'استخدام الخوادم الافتراضية وتخزين الكائنات وضبط الصلاحيات عبر IAM.',
                  contentEn: 'Provision virtual compute, object storage, and least-privilege IAM policies.',
                },
              ],
            },
          ],
        },
        {
          titleAr: 'المستوى التطبيقي: التحضير للشهادات السحابية',
          titleEn: 'Applied Level: Practitioner Readiness',
          stages: [
            {
              titleAr: 'المرحلة 2: مقارنة AWS و Azure و GCP',
              titleEn: 'Stage 2: Multi-Cloud Architecture & Pricing',
              lessons: [
                {
                  titleAr: 'حساب التكلفة والموثوقية للتحضير لـ CLF-C02 و AZ-900',
                  titleEn: 'Cloud Pricing & High Availability (CLF-C02 / AZ-900)',
                  contentAr: 'اختيار خطط التشغيل والتسعير المناسبة وبناء بنية متوفرة عبر مناطق التوفر.',
                  contentEn: 'Evaluate pricing calculators, SLAs, and multi-zone high availability.',
                },
              ],
            },
          ],
        },
      ]
    );
    pathLookup.set('cloud', cloudPathId);

    const fieldIdByKey: Record<string, number> = {
      prog: progFieldId,
      web: webFieldId,
      uiux: uiuxFieldId,
      data: dataFieldId,
      db: dbFieldId,
      mkt: mktFieldId,
      cyber: cyberFieldId,
      net: netFieldId,
      cloud: cloudFieldId,
    };

    const opportunities = getExploreOpportunities();
    let oppsInserted = 0;

    for (const opp of opportunities) {
      const fId = fieldIdByKey[opp.fieldKey];
      const pId = pathLookup.get(opp.pathKey) ?? null;

      const existingOpp = db
        .prepare('SELECT id FROM professional_opportunities WHERE external_url = ? AND title_en = ? LIMIT 1')
        .get(opp.externalUrl, opp.titleEn) as { id: number } | undefined;

      if (existingOpp) continue;

      db.prepare(
        `INSERT INTO professional_opportunities
         (field_id, path_id, type, title_ar, title_en, provider_name, description_ar, description_en, external_url, language, level, cost_type, price, currency, last_verified_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`
      ).run(
        fId,
        pId,
        opp.type,
        opp.titleAr,
        opp.titleEn,
        opp.providerName,
        opp.descriptionAr,
        opp.descriptionEn,
        opp.externalUrl,
        opp.language,
        opp.level,
        opp.costType,
        opp.price,
        opp.currency,
        nowIso
      );
      oppsInserted++;
    }

    const post = {
      universities: (db.prepare('SELECT COUNT(*) AS c FROM universities').get() as { c: number }).c,
      colleges: (db.prepare('SELECT COUNT(*) AS c FROM colleges').get() as { c: number }).c,
      programs: (db.prepare('SELECT COUNT(*) AS c FROM programs').get() as { c: number }).c,
      courses: (db.prepare('SELECT COUNT(*) AS c FROM courses').get() as { c: number }).c,
      resources: (db.prepare('SELECT COUNT(*) AS c FROM resources').get() as { c: number }).c,
      books: (db.prepare("SELECT COUNT(*) AS c FROM resources WHERE resource_type = 'book'").get() as { c: number }).c,
      skillFields: (db.prepare('SELECT COUNT(*) AS c FROM skill_fields').get() as { c: number }).c,
      learningPaths: (db.prepare('SELECT COUNT(*) AS c FROM learning_paths').get() as { c: number }).c,
      opportunities: (db.prepare('SELECT COUNT(*) AS c FROM professional_opportunities').get() as { c: number }).c,
    };

    return { pre, post, booksInserted, coursesInserted, oppsInserted, coversSaved: downloadedCount };
  });

  console.log('Enrichment completed successfully:', JSON.stringify(stats, null, 2));
  closeDb();
}

runEnrichment().catch((err) => {
  console.error('Enrichment failed:', err);
  closeDb();
  process.exit(1);
});
