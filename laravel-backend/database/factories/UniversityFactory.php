<?php

namespace Database\Factories;

use App\Models\University;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class UniversityFactory extends Factory
{
    protected $model = University::class;

    public function definition(): array
    {
        $name = fake()->unique()->company().' University';

        return [
            'name_ar' => 'جامعة '.$name,
            'name_en' => $name,
            'slug' => Str::slug($name),
            'region' => fake()->randomElement(['gaza', 'west_bank']),
            'city' => fake()->city(),
            'official_website' => 'https://example.edu.ps',
            'is_active' => true,
            'status' => 'published',
        ];
    }
}
