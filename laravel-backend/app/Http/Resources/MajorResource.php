<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MajorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'department_id' => $this->department_id,
            'name_ar' => $this->name_ar,
            'name_en' => $this->name_en,
            'slug' => $this->slug,
            'is_active' => (bool) $this->is_active,
            'status' => $this->status,
            'department' => new DepartmentResource($this->whenLoaded('department')),
            'programs' => AcademicProgramResource::collection($this->whenLoaded('academicPrograms')),
        ];
    }
}
