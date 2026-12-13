<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreStudentAcademicProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null && $this->user()->role === 'student';
    }

    public function rules(): array
    {
        return [
            'university_id' => ['nullable', 'integer', 'exists:universities,id'],
            'faculty_id' => ['nullable', 'integer', 'exists:faculties,id'],
            'department_id' => ['nullable', 'integer', 'exists:departments,id'],
            'major_id' => ['nullable', 'integer', 'exists:majors,id'],
            'academic_degree_id' => ['nullable', 'integer', 'exists:academic_degrees,id'],
            'academic_program_id' => ['nullable', 'integer', 'exists:academic_programs,id'],
            'university_custom' => ['nullable', 'string', 'max:200'],
            'college_custom' => ['nullable', 'string', 'max:200'],
            'major_custom' => ['nullable', 'string', 'max:200'],
            'admission_year' => ['nullable', 'integer', 'min:2000', 'max:2035'],
            'current_level' => ['nullable', 'integer', 'min:1', 'max:8'],
            'current_term' => ['nullable', 'integer', 'min:1', 'max:3'],
            'switch_context' => ['sometimes', 'boolean'],
        ];
    }
}
