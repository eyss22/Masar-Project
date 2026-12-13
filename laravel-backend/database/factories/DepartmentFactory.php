<?php

namespace Database\Factories;

use App\Models\Department;
use App\Models\Faculty;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class DepartmentFactory extends Factory
{
    protected $model = Department::class;

    public function definition(): array
    {
        $name = 'Department of '.fake()->unique()->words(2, true);

        return [
            'faculty_id' => Faculty::factory(),
            'name_ar' => 'قسم '.$name,
            'name_en' => $name,
            'slug' => Str::slug($name),
            'is_active' => true,
            'status' => 'published',
        ];
    }
}
