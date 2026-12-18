<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

class Faculty extends Model
{
    use HasFactory;

    protected $fillable = [
        'university_id',
        'name_ar',
        'name_en',
        'slug',
        'verification_status',
        'source_name',
        'source_url',
        'verified_at',
        'is_active',
        'status',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'verified_at' => 'datetime',
    ];

    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class);
    }

    public function departments(): HasMany
    {
        return $this->hasMany(Department::class);
    }

    public function majors(): HasManyThrough
    {
        return $this->hasManyThrough(Major::class, Department::class);
    }

    public function scopePublishedActive(Builder $query): Builder
    {
        return $query->where('status', 'published')->where('is_active', true);
    }
}
