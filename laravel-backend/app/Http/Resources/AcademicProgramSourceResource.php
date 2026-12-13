<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AcademicProgramSourceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'academic_program_id' => $this->academic_program_id,
            'source_name' => $this->source_name,
            'source_url' => $this->source_url,
            'source_type' => $this->source_type,
            'verification_status' => $this->verification_status,
            'verified_at' => $this->verified_at?->toIso8601String(),
            'notes' => $this->notes,
        ];
    }
}
