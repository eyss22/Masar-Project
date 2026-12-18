<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory;

    protected $fillable = [
        'full_name',
        'email',
        'password',
        'role',
        'status',
        'locale',
        'timezone',
        'session_version',
        'must_change_password',
        'password_changed_at',
        'password_reset_by',
        'terms_version',
        'email_verified_at',
        'terms_accepted_at',
    ];

    protected $hidden = [
        'password',
    ];

    protected $casts = [
        'must_change_password' => 'boolean',
        'email_verified_at' => 'datetime',
        'password_changed_at' => 'datetime',
        'terms_accepted_at' => 'datetime',
    ];

    public function academicProfiles(): HasMany
    {
        return $this->hasMany(AcademicProfile::class);
    }

    public function isSuperAdmin(): bool
    {
        return $this->role === 'super_admin' && $this->status === 'active';
    }
}
