<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AcademicProgram extends Model
{
    use HasFactory;

    protected $fillable = [
        'university_id',
        'major_id',
        'academic_degree_id',
        'total_credits',
        'study_years',
        'language',
        'verification_status',
        'verified_at',
        'is_active',
        'status',
    ];

    protected $casts = [
        'total_credits' => 'float',
        'study_years' => 'integer',
        'is_active' => 'boolean',
        'verified_at' => 'datetime',
    ];

    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class);
    }

    public function major(): BelongsTo
    {
        return $this->belongsTo(Major::class);
    }

    public function academicDegree(): BelongsTo
    {
        return $this->belongsTo(AcademicDegree::class);
    }

    public function sources(): HasMany
    {
        return $this->hasMany(AcademicProgramSource::class);
    }

    public function scopePublishedActive(Builder $query): Builder
    {
        return $query->where('status', 'published')->where('is_active', true);
    }
}
