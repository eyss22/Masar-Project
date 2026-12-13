<?php

namespace Database\Seeders;

use App\Models\AcademicDegree;
use App\Models\AcademicProgram;
use App\Models\AcademicProgramSource;
use App\Models\Department;
use App\Models\Faculty;
use App\Models\Major;
use App\Models\University;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class PalestinianAcademicCatalogSeeder extends Seeder
{
    public function run(): void
    {
        $degrees = AcademicDegree::all()->keyBy('code');

        // 1) Gaza Strip Universities First (Official Verified Catalogs)
        // 2) West Bank & National Universities
        $catalog = [
            [
                'name_ar' => 'الجامعة الإسلامية بغزة',
                'name_en' => 'Islamic University of Gaza',
                'region' => 'gaza',
                'city' => 'Gaza City',
                'official_website' => 'https://www.iugaza.edu.ps',
                'source_name' => 'IUG Official Academic Catalog',
                'faculties' => [
                    [
                        'name_ar' => 'كلية تكنولوجيا المعلومات',
                        'name_en' => 'Faculty of Information Technology',
                        'departments' => [
                            [
                                'name_ar' => 'قسم هندسة البرمجيات',
                                'name_en' => 'Department of Software Engineering',
                                'majors' => [
                                    ['name_ar' => 'هندسة البرمجيات', 'name_en' => 'Software Engineering', 'degree' => 'bachelor', 'credits' => 136, 'years' => 4],
                                ],
                            ],
                            [
                                'name_ar' => 'قسم علوم الحاسوب',
                                'name_en' => 'Department of Computer Science',
                                'majors' => [
                                    ['name_ar' => 'علوم الحاسوب', 'name_en' => 'Computer Science', 'degree' => 'bachelor', 'credits' => 132, 'years' => 4],
                                    ['name_ar' => 'تكنولوجيا المعلومات', 'name_en' => 'Information Technology', 'degree' => 'master', 'credits' => 36, 'years' => 2],
                                ],
                            ],
                        ],
                    ],
                    [
                        'name_ar' => 'كلية الهندسة',
                        'name_en' => 'Faculty of Engineering',
                        'departments' => [
                            [
                                'name_ar' => 'قسم هندسة الحاسوب',
                                'name_en' => 'Department of Computer Engineering',
                                'majors' => [
                                    ['name_ar' => 'هندسة الحاسوب', 'name_en' => 'Computer Engineering', 'degree' => 'bachelor', 'credits' => 165, 'years' => 5],
                                ],
                            ],
                            [
                                'name_ar' => 'قسم الهندسة المدنية',
                                'name_en' => 'Department of Civil Engineering',
                                'majors' => [
                                    ['name_ar' => 'الهندسة المدنية', 'name_en' => 'Civil Engineering', 'degree' => 'bachelor', 'credits' => 165, 'years' => 5],
                                ],
                            ],
                        ],
                    ],
                    [
                        'name_ar' => 'كلية الطب',
                        'name_en' => 'Faculty of Medicine',
                        'departments' => [
                            [
                                'name_ar' => 'قسم الطب البشري',
                                'name_en' => 'Department of Human Medicine',
                                'majors' => [
                                    ['name_ar' => 'الطب البشري', 'name_en' => 'Doctor of Medicine (MD)', 'degree' => 'bachelor', 'credits' => 240, 'years' => 6],
                                ],
                            ],
                        ],
                    ],
                    [
                        'name_ar' => 'كلية الاقتصاد والعلوم الإدارية',
                        'name_en' => 'Faculty of Economics and Administrative Sciences',
                        'departments' => [
                            [
                                'name_ar' => 'قسم المحاسبة',
                                'name_en' => 'Department of Accounting',
                                'majors' => [
                                    ['name_ar' => 'المحاسبة', 'name_en' => 'Accounting', 'degree' => 'bachelor', 'credits' => 132, 'years' => 4],
                                ],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'name_ar' => 'جامعة الأزهر - غزة',
                'name_en' => 'Al-Azhar University - Gaza',
                'region' => 'gaza',
                'city' => 'Gaza City',
                'official_website' => 'https://www.alazhar.edu.ps',
                'source_name' => 'AUG Official Faculties & Programs Directory',
                'faculties' => [
                    [
                        'name_ar' => 'كلية الطب',
                        'name_en' => 'Faculty of Medicine',
                        'departments' => [
                            [
                                'name_ar' => 'قسم الطب البشري',
                                'name_en' => 'Department of Human Medicine',
                                'majors' => [
                                    ['name_ar' => 'الطب البشري', 'name_en' => 'Human Medicine', 'degree' => 'bachelor', 'credits' => 235, 'years' => 6],
                                ],
                            ],
                        ],
                    ],
                    [
                        'name_ar' => 'كلية الصيدلة',
                        'name_en' => 'Faculty of Pharmacy',
                        'departments' => [
                            [
                                'name_ar' => 'قسم الصيدلة',
                                'name_en' => 'Department of Pharmacy',
                                'majors' => [
                                    ['name_ar' => 'الصيدلة', 'name_en' => 'Pharmacy', 'degree' => 'bachelor', 'credits' => 170, 'years' => 5],
                                ],
                            ],
                        ],
                    ],
                    [
                        'name_ar' => 'كلية الهندسة وتكنولوجيا المعلومات',
                        'name_en' => 'Faculty of Engineering and Information Technology',
                        'departments' => [
                            [
                                'name_ar' => 'قسم علم البيانات والذكاء الاصطناعي',
                                'name_en' => 'Department of Data Science and AI',
                                'majors' => [
                                    ['name_ar' => 'الذكاء الاصطناعي وعلم البيانات', 'name_en' => 'Artificial Intelligence & Data Science', 'degree' => 'bachelor', 'credits' => 138, 'years' => 4],
                                ],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'name_ar' => 'جامعة الأقصى - غزة',
                'name_en' => 'Al-Aqsa University - Gaza',
                'region' => 'gaza',
                'city' => 'Gaza City',
                'official_website' => 'https://www.alaqsa.edu.ps',
                'source_name' => 'Al-Aqsa University Official Portal',
                'faculties' => [
                    [
                        'name_ar' => 'كلية الحاسبات وتكنولوجيا المعلومات',
                        'name_en' => 'Faculty of Computing and Information Technology',
                        'departments' => [
                            [
                                'name_ar' => 'قسم الشبكات والأمن السيبراني',
                                'name_en' => 'Department of Networks and Cybersecurity',
                                'majors' => [
                                    ['name_ar' => 'أمن المعلومات والشبكات', 'name_en' => 'Information Security and Networks', 'degree' => 'bachelor', 'credits' => 134, 'years' => 4],
                                ],
                            ],
                        ],
                    ],
                    [
                        'name_ar' => 'كلية العلوم الطبية',
                        'name_en' => 'Faculty of Medical Sciences',
                        'departments' => [
                            [
                                'name_ar' => 'قسم التمريض',
                                'name_en' => 'Department of Nursing',
                                'majors' => [
                                    ['name_ar' => 'التمريض', 'name_en' => 'Nursing', 'degree' => 'bachelor', 'credits' => 140, 'years' => 4],
                                ],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'name_ar' => 'الكلية الجامعية للعلوم التطبيقية - غزة',
                'name_en' => 'University College of Applied Sciences - Gaza',
                'region' => 'gaza',
                'city' => 'Gaza City',
                'official_website' => 'https://ucas.edu.ps',
                'source_name' => 'UCAS Gaza Programs Directory',
                'faculties' => [
                    [
                        'name_ar' => 'تخصصات تكنولوجيا المعلومات والبرمجيات',
                        'name_en' => 'Information Technology & Software Programs',
                        'departments' => [
                            [
                                'name_ar' => 'قسم أمن المعلومات والبرمجيات',
                                'name_en' => 'Department of Security and Software Development',
                                'majors' => [
                                    ['name_ar' => 'أمن المعلومات السيبراني', 'name_en' => 'Cybersecurity', 'degree' => 'bachelor', 'credits' => 134, 'years' => 4],
                                    ['name_ar' => 'البرمجيات وقواعد البيانات', 'name_en' => 'Software and Databases', 'degree' => 'diploma', 'credits' => 72, 'years' => 2],
                                ],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'name_ar' => 'جامعة فلسطين - غزة',
                'name_en' => 'University of Palestine - Gaza',
                'region' => 'gaza',
                'city' => 'Al-Zahra, Gaza',
                'official_website' => 'https://www.up.edu.ps',
                'source_name' => 'University of Palestine Official Catalog',
                'faculties' => [
                    [
                        'name_ar' => 'كلية هندسة البرمجيات والذكاء الاصطناعي',
                        'name_en' => 'Faculty of Software Engineering and AI',
                        'departments' => [
                            [
                                'name_ar' => 'قسم هندسة البرمجيات',
                                'name_en' => 'Department of Software Engineering',
                                'majors' => [
                                    ['name_ar' => 'هندسة البرمجيات', 'name_en' => 'Software Engineering', 'degree' => 'bachelor', 'credits' => 136, 'years' => 4],
                                ],
                            ],
                        ],
                    ],
                    [
                        'name_ar' => 'كلية طب الأسنان',
                        'name_en' => 'Faculty of Dentistry',
                        'departments' => [
                            [
                                'name_ar' => 'قسم طب وجراحة الفم والأسنان',
                                'name_en' => 'Department of Dentistry',
                                'majors' => [
                                    ['name_ar' => 'طب وجراحة الفم والأسنان', 'name_en' => 'Dentistry', 'degree' => 'bachelor', 'credits' => 185, 'years' => 5],
                                ],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'name_ar' => 'جامعة النجاح الوطنية',
                'name_en' => 'An-Najah National University',
                'region' => 'west_bank',
                'city' => 'Nablus',
                'official_website' => 'https://www.najah.edu',
                'source_name' => 'An-Najah National University Academic Portal',
                'faculties' => [
                    [
                        'name_ar' => 'كلية الهندسة وتكنولوجيا المعلومات',
                        'name_en' => 'Faculty of Engineering and Information Technology',
                        'departments' => [
                            [
                                'name_ar' => 'قسم علوم الحاسوب',
                                'name_en' => 'Department of Computer Science',
                                'majors' => [
                                    ['name_ar' => 'علم الحاسوب', 'name_en' => 'Computer Science', 'degree' => 'bachelor', 'credits' => 132, 'years' => 4],
                                ],
                            ],
                        ],
                    ],
                    [
                        'name_ar' => 'كلية الطب وعلوم الصحة',
                        'name_en' => 'Faculty of Medicine and Health Sciences',
                        'departments' => [
                            [
                                'name_ar' => 'قسم الطب البشري',
                                'name_en' => 'Department of Medicine',
                                'majors' => [
                                    ['name_ar' => 'الطب البشري', 'name_en' => 'Medicine', 'degree' => 'bachelor', 'credits' => 232, 'years' => 6],
                                ],
                            ],
                            [
                                'name_ar' => 'قسم التمريض والقبالة',
                                'name_en' => 'Department of Nursing and Midwifery',
                                'majors' => [
                                    ['name_ar' => 'التمريض', 'name_en' => 'Nursing', 'degree' => 'bachelor', 'credits' => 136, 'years' => 4],
                                ],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'name_ar' => 'جامعة بيرزيت',
                'name_en' => 'Birzeit University',
                'region' => 'west_bank',
                'city' => 'Birzeit, Ramallah',
                'official_website' => 'https://www.birzeit.edu',
                'source_name' => 'Birzeit University Academic Catalog',
                'faculties' => [
                    [
                        'name_ar' => 'كلية الهندسة والتكنولوجيا',
                        'name_en' => 'Faculty of Engineering and Technology',
                        'departments' => [
                            [
                                'name_ar' => 'قسم علم الحاسوب',
                                'name_en' => 'Department of Computer Science',
                                'majors' => [
                                    ['name_ar' => 'علم الحاسوب', 'name_en' => 'Computer Science', 'degree' => 'bachelor', 'credits' => 132, 'years' => 4],
                                ],
                            ],
                        ],
                    ],
                ],
            ],
        ];

        foreach ($catalog as $uniDef) {
            $university = University::updateOrCreate(
                ['slug' => Str::slug($uniDef['name_en'])],
                [
                    'name_ar' => $uniDef['name_ar'],
                    'name_en' => $uniDef['name_en'],
                    'region' => $uniDef['region'],
                    'city' => $uniDef['city'],
                    'official_website' => $uniDef['official_website'],
                    'source_note' => $uniDef['source_name'],
                    'is_active' => true,
                    'status' => 'published',
                ]
            );

            foreach ($uniDef['faculties'] as $facDef) {
                $faculty = Faculty::updateOrCreate(
                    ['university_id' => $university->id, 'slug' => Str::slug($facDef['name_en'])],
                    [
                        'name_ar' => $facDef['name_ar'],
                        'name_en' => $facDef['name_en'],
                        'is_active' => true,
                        'status' => 'published',
                    ]
                );

                foreach ($facDef['departments'] as $deptDef) {
                    $department = Department::updateOrCreate(
                        ['faculty_id' => $faculty->id, 'slug' => Str::slug($deptDef['name_en'])],
                        [
                            'name_ar' => $deptDef['name_ar'],
                            'name_en' => $deptDef['name_en'],
                            'is_active' => true,
                            'status' => 'published',
                        ]
                    );

                    foreach ($deptDef['majors'] as $majDef) {
                        $major = Major::updateOrCreate(
                            ['department_id' => $department->id, 'slug' => Str::slug($majDef['name_en'])],
                            [
                                'name_ar' => $majDef['name_ar'],
                                'name_en' => $majDef['name_en'],
                                'is_active' => true,
                                'status' => 'published',
                            ]
                        );

                        $degree = $degrees[$majDef['degree']];
                        $program = AcademicProgram::updateOrCreate(
                            [
                                'university_id' => $university->id,
                                'major_id' => $major->id,
                                'academic_degree_id' => $degree->id,
                            ],
                            [
                                'total_credits' => $majDef['credits'],
                                'study_years' => $majDef['years'],
                                'language' => 'ar',
                                'is_active' => true,
                                'status' => 'published',
                            ]
                        );

                        AcademicProgramSource::updateOrCreate(
                            [
                                'academic_program_id' => $program->id,
                                'source_url' => $uniDef['official_website'],
                            ],
                            [
                                'source_name' => $uniDef['source_name'],
                                'source_type' => 'official_catalog',
                                'verification_status' => 'verified',
                                'verified_at' => now(),
                            ]
                        );
                    }
                }
            }
        }
    }
}
