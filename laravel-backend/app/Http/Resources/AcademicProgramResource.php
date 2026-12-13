<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AcademicProgramResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'university_id' => $this->university_id,
            'major_id' => $this->major_id,
            'academic_degree_id' => $this->academic_degree_id,
            'total_credits' => $this->total_credits,
            'study_years' => $this->study_years,
            'language' => $this->language,
            'is_active' => (bool) $this->is_active,
            'status' => $this->status,
            'university' => new UniversityResource($this->whenLoaded('university')),
            'major' => new MajorResource($this->whenLoaded('major')),
            'degree' => new AcademicDegreeResource($this->whenLoaded('academicDegree')),
            'sources' => AcademicProgramSourceResource::collection($this->whenLoaded('sources')),
        ];
    }
}
