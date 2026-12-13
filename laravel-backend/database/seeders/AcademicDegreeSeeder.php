<?php

namespace Database\Seeders;

use App\Models\AcademicDegree;
use Illuminate\Database\Seeder;

class AcademicDegreeSeeder extends Seeder
{
    public function run(): void
    {
        $degrees = [
            ['code' => 'diploma', 'name_ar' => 'دبلوم متوسط / مهني', 'name_en' => 'Diploma', 'sort_order' => 1],
            ['code' => 'bachelor', 'name_ar' => 'بكالوريوس', 'name_en' => 'Bachelor', 'sort_order' => 2],
            ['code' => 'master', 'name_ar' => 'ماجستير', 'name_en' => 'Master', 'sort_order' => 3],
        ];

        foreach ($degrees as $row) {
            AcademicDegree::updateOrCreate(
                ['code' => $row['code']],
                [
                    'name_ar' => $row['name_ar'],
                    'name_en' => $row['name_en'],
                    'sort_order' => $row['sort_order'],
                    'is_active' => true,
                ]
            );
        }
    }
}
