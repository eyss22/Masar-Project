<?php

namespace Database\Factories;

use App\Models\Faculty;
use App\Models\University;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class FacultyFactory extends Factory
{
    protected $model = Faculty::class;

    public function definition(): array
    {
        $name = 'Faculty of '.fake()->unique()->words(2, true);

        return [
            'university_id' => University::factory(),
            'name_ar' => 'كلية '.$name,
            'name_en' => $name,
            'slug' => Str::slug($name),
            'is_active' => true,
            'status' => 'published',
        ];
    }
}
