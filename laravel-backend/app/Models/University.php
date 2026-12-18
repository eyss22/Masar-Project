<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

class University extends Model
{
    use HasFactory;

    protected $fillable = [
        'name_ar',
        'name_en',
        'slug',
        'region',
        'city',
        'governorate_ar',
        'governorate_en',
        'institution_type',
        'official_website',
        'source_note',
        'source_url',
        'verification_status',
        'verified_at',
        'is_active',
        'status',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'verified_at' => 'datetime',
    ];

    public function faculties(): HasMany
    {
        return $this->hasMany(Faculty::class);
    }

    public function academicPrograms(): HasMany
    {
        return $this->hasMany(AcademicProgram::class);
    }

    public function departments(): HasManyThrough
    {
        return $this->hasManyThrough(Department::class, Faculty::class);
    }

    public function scopePublishedActive(Builder $query): Builder
    {
        return $query->where('status', 'published')->where('is_active', true);
    }
}
