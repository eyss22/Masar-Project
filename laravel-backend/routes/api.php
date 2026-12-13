<?php

use App\Http\Controllers\Api\V1\AcademicDegreeController;
use App\Http\Controllers\Api\V1\AcademicProgramController;
use App\Http\Controllers\Api\V1\AcademicSourceController;
use App\Http\Controllers\Api\V1\CatalogImportController;
use App\Http\Controllers\Api\V1\DepartmentController;
use App\Http\Controllers\Api\V1\FacultyController;
use App\Http\Controllers\Api\V1\MajorController;
use App\Http\Controllers\Api\V1\StudentAcademicProfileController;
use App\Http\Controllers\Api\V1\UniversityController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->middleware(['auth:sanctum', 'throttle:api'])->group(function (): void {
    // Palestinian Academic Hierarchy Public-Authenticated Read Endpoints
    Route::get('/universities', [UniversityController::class, 'index']);
    Route::get('/universities/{university}', [UniversityController::class, 'show']);
    Route::get('/universities/{university}/faculties', [FacultyController::class, 'byUniversity']);
    Route::get('/faculties/{faculty}/departments', [DepartmentController::class, 'byFaculty']);
    Route::get('/departments/{department}/majors', [MajorController::class, 'byDepartment']);
    Route::get('/majors', [MajorController::class, 'index']);
    Route::get('/academic-degrees', [AcademicDegreeController::class, 'index']);
    Route::get('/academic-programs', [AcademicProgramController::class, 'index']);

    // Student Academic Onboarding & Context Binding
    Route::get('/student/academic-profiles', [StudentAcademicProfileController::class, 'index']);
    Route::post('/student/academic-profile', [StudentAcademicProfileController::class, 'store']);

    // Protected Admin CRUD, Sources Verification, Duplicate Detection & Bulk Import
    Route::prefix('admin')->middleware('super_admin')->group(function (): void {
        Route::get('/overview', [AcademicProgramController::class, 'overview']);

        Route::post('/universities', [UniversityController::class, 'store']);
        Route::patch('/universities/{university}', [UniversityController::class, 'update']);
        Route::delete('/universities/{university}', [UniversityController::class, 'destroy']);

        Route::post('/faculties', [FacultyController::class, 'store']);
        Route::patch('/faculties/{faculty}', [FacultyController::class, 'update']);
        Route::delete('/faculties/{faculty}', [FacultyController::class, 'destroy']);

        Route::post('/departments', [DepartmentController::class, 'store']);
        Route::patch('/departments/{department}', [DepartmentController::class, 'update']);
        Route::delete('/departments/{department}', [DepartmentController::class, 'destroy']);

        Route::get('/majors/duplicates', [MajorController::class, 'duplicates']);
        Route::post('/majors', [MajorController::class, 'store']);
        Route::patch('/majors/{major}', [MajorController::class, 'update']);
        Route::delete('/majors/{major}', [MajorController::class, 'destroy']);

        Route::post('/academic-degrees', [AcademicDegreeController::class, 'store']);
        Route::patch('/academic-degrees/{academicDegree}', [AcademicDegreeController::class, 'update']);

        Route::post('/academic-programs', [AcademicProgramController::class, 'store']);
        Route::patch('/academic-programs/{academicProgram}/toggle', [AcademicProgramController::class, 'toggle']);
        Route::delete('/academic-programs/{academicProgram}', [AcademicProgramController::class, 'destroy']);

        Route::get('/sources', [AcademicSourceController::class, 'index']);
        Route::post('/sources', [AcademicSourceController::class, 'store']);
        Route::patch('/sources/{source}', [AcademicSourceController::class, 'update']);

        Route::post('/catalog/import', [CatalogImportController::class, 'store'])
            ->middleware('throttle:catalog-import');
    });
});
