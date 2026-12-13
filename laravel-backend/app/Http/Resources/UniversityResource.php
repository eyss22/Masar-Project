<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UniversityResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name_ar' => $this->name_ar,
            'name_en' => $this->name_en,
            'slug' => $this->slug,
            'region' => $this->region,
            'city' => $this->city,
            'official_website' => $this->official_website,
            'source_note' => $this->source_note,
            'is_active' => (bool) $this->is_active,
            'status' => $this->status,
            'faculties_count' => $this->whenCounted('faculties'),
            'programs_count' => $this->whenCounted('academicPrograms'),
            'faculties' => FacultyResource::collection($this->whenLoaded('faculties')),
        ];
    }
}
