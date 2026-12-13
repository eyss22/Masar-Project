<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Major extends Model
{
    use HasFactory;

    protected $fillable = [
        'department_id',
        'name_ar',
        'name_en',
        'slug',
        'is_active',
        'status',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function academicPrograms(): HasMany
    {
        return $this->hasMany(AcademicProgram::class);
    }

    public function scopePublishedActive(Builder $query): Builder
    {
        return $query->where('status', 'published')->where('is_active', true);
    }
}
