<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class NormalizeApiInputMiddleware
{
    private const KEY_MAP = [
        'perPage' => 'per_page',
        'includeInactive' => 'include_inactive',
        'activeOnly' => 'active_only',
        'universityId' => 'university_id',
        'facultyId' => 'faculty_id',
        'departmentId' => 'department_id',
        'majorId' => 'major_id',
        'degreeId' => 'academic_degree_id',
        'academicDegreeId' => 'academic_degree_id',
        'academicProgramId' => 'academic_program_id',
        'nameAr' => 'name_ar',
        'nameEn' => 'name_en',
        'officialWebsite' => 'official_website',
        'governorateAr' => 'governorate_ar',
        'governorateEn' => 'governorate_en',
        'institutionType' => 'institution_type',
        'verificationStatus' => 'verification_status',
        'sourceName' => 'source_name',
        'sourceUrl' => 'source_url',
        'sourceNote' => 'source_note',
        'isActive' => 'is_active',
        'totalCredits' => 'total_credits',
        'studyYears' => 'study_years',
        'fullName' => 'full_name',
        'acceptTerms' => 'accept_terms',
        'currentPassword' => 'current_password',
        'newPassword' => 'new_password',
        'switchContext' => 'switch_context',
        'universityCustom' => 'university_custom',
        'collegeCustom' => 'college_custom',
        'majorCustom' => 'major_custom',
        'admissionYear' => 'admission_year',
        'currentLevel' => 'current_level',
        'currentTerm' => 'current_term',
        'defaultSourceName' => 'default_source_name',
        'defaultSourceUrl' => 'default_source_url',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $merged = [];
        foreach (self::KEY_MAP as $camel => $snake) {
            if ($request->has($camel) && ! $request->has($snake)) {
                $merged[$snake] = $request->input($camel);
            }
        }
        if ($merged !== []) {
            $request->merge($merged);
        }

        return $next($request);
    }
}
