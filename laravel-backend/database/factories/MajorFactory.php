<?php

namespace Database\Factories;

use App\Models\Department;
use App\Models\Major;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class MajorFactory extends Factory
{
    protected $model = Major::class;

    public function definition(): array
    {
        $name = ucwords(fake()->unique()->words(2, true));

        return [
            'department_id' => Department::factory(),
            'name_ar' => 'تخصص '.$name,
            'name_en' => $name,
            'slug' => Str::slug($name),
            'is_active' => true,
            'status' => 'published',
        ];
    }
}
