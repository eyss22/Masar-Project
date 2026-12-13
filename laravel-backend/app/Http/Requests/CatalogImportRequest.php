<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CatalogImportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isSuperAdmin() ?? false;
    }

    public function rules(): array
    {
        return [
            'format' => ['required', Rule::in(['csv', 'json'])],
            'payload' => ['required'],
            'default_source_name' => ['nullable', 'string', 'max:200'],
            'default_source_url' => ['nullable', 'url:http,https', 'max:500'],
        ];
    }
}
