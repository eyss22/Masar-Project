<?php

namespace App\Policies;

use App\Models\User;

class AcademicCatalogPolicy
{
    public function viewAny(?User $user): bool
    {
        return $user !== null && $user->status === 'active';
    }

    public function manage(User $user): bool
    {
        return $user->role === 'super_admin' && $user->status === 'active';
    }
}
