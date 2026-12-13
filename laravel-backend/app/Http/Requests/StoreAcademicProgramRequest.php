<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreAcademicProgramRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isSuperAdmin() ?? false;
    }

    public function rules(): array
    {
        return [
            'university_id' => ['required', 'integer', 'exists:universities,id'],
            'major_id' => ['required', 'integer', 'exists:majors,id'],
            'academic_degree_id' => ['required', 'integer', 'exists:academic_degrees,id'],
            'total_credits' => ['nullable', 'numeric', 'min:10', 'max:300'],
            'study_years' => ['nullable', 'integer', 'min:1', 'max:8'],
            'language' => ['sometimes', Rule::in(['ar', 'en', 'bilingual'])],
            'is_active' => ['sometimes', 'boolean'],
            'status' => ['sometimes', Rule::in(['draft', 'published', 'archived'])],
            'source_name' => ['nullable', 'string', 'max:200'],
            'source_url' => ['nullable', 'url:http,https', 'max:500'],
        ];
    }
}
