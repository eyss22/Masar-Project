<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreUniversityRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isSuperAdmin() ?? false;
    }

    public function rules(): array
    {
        return [
            'name_ar' => ['required', 'string', 'max:200'],
            'name_en' => ['required', 'string', 'max:200'],
            'region' => ['required', Rule::in(['gaza', 'west_bank', 'jerusalem', 'national'])],
            'city' => ['nullable', 'string', 'max:120'],
            'governorate_ar' => ['nullable', 'string', 'max:120'],
            'governorate_en' => ['nullable', 'string', 'max:120'],
            'institution_type' => ['sometimes', Rule::in(['university', 'university_college', 'community_college', 'technical_college'])],
            'official_website' => ['nullable', 'url:http,https', 'max:500'],
            'source_note' => ['nullable', 'string', 'max:255'],
            'source_url' => ['nullable', 'url:http,https', 'max:500'],
            'verification_status' => ['sometimes', Rule::in(['verified', 'partial', 'unverified'])],
            'is_active' => ['sometimes', 'boolean'],
            'status' => ['sometimes', Rule::in(['draft', 'published', 'archived'])],
        ];
    }
}
