<?php

namespace App\Services;

use App\Models\Major;

class DuplicateMajorDetectorService
{
    public function __construct(private readonly AcademicCatalogService $catalogService)
    {
    }

    public function scan(): array
    {
        $majors = Major::with(['department.faculty.university'])->orderBy('id')->get();
        $withinUniBuckets = [];
        $globalBuckets = [];

        foreach ($majors as $major) {
            $uni = $major->department?->faculty?->university;
            if (! $uni) {
                continue;
            }
            $norm = $this->catalogService->normalizeArabicEnglish($major->name_en ?: $major->name_ar);
            $uniKey = $uni->id.'::'.$norm;
            $withinUniBuckets[$uniKey][] = $major;
            $globalBuckets[$norm][] = $major;
        }

        $withinUniversityDuplicates = [];
        foreach ($withinUniBuckets as $items) {
            if (count($items) > 1) {
                $firstUni = $items[0]->department->faculty->university;
                $withinUniversityDuplicates[] = [
                    'scope' => 'same_university',
                    'university_id' => $firstUni->id,
                    'university_name_ar' => $firstUni->name_ar,
                    'university_name_en' => $firstUni->name_en,
                    'count' => count($items),
                    'items' => array_map(fn (Major $m) => [
                        'id' => $m->id,
                        'name_ar' => $m->name_ar,
                        'name_en' => $m->name_en,
                        'department_name_ar' => $m->department->name_ar,
                        'department_name_en' => $m->department->name_en,
                    ], $items),
                ];
            }
        }

        $sharedAcrossUniversities = [];
        foreach ($globalBuckets as $norm => $items) {
            $uniIds = array_unique(array_map(fn (Major $m) => $m->department->faculty->university->id, $items));
            if (count($uniIds) > 1) {
                $sharedAcrossUniversities[] = [
                    'scope' => 'cross_university',
                    'normalized_name' => $norm,
                    'university_count' => count($uniIds),
                    'sample_name_ar' => $items[0]->name_ar,
                    'sample_name_en' => $items[0]->name_en,
                ];
            }
        }

        return [
            'within_university_duplicates' => $withinUniversityDuplicates,
            'shared_across_universities' => $sharedAcrossUniversities,
            'total_majors_scanned' => $majors->count(),
        ];
    }
}
