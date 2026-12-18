<?php

use App\Http\Controllers\Api\AcademicPlanController;
use App\Http\Controllers\Api\AcademicProgressGpaController;
use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\AdminWorkspaceController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\LearningController;
use App\Http\Controllers\Api\ProductivityController;
use App\Http\Controllers\Api\V1\AcademicDegreeController;
use App\Http\Controllers\Api\V1\AcademicProgramController;
use App\Http\Controllers\Api\V1\AcademicSourceController;
use App\Http\Controllers\Api\V1\CatalogGovernanceController;
use App\Http\Controllers\Api\V1\CatalogImportController;
use App\Http\Controllers\Api\V1\DepartmentController;
use App\Http\Controllers\Api\V1\FacultyController;
use App\Http\Controllers\Api\V1\MajorController;
use App\Http\Controllers\Api\V1\StudentAcademicProfileController;
use App\Http\Controllers\Api\V1\UniversityController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    return response()->json([
        'ok' => true,
        'service' => 'masar-laravel-13',
        'db' => DB::connection()->getDriverName(),
    ]);
});

// Authentication & Account Lifecycle (Sanctum SPA + Bearer)
Route::prefix('auth')->middleware('throttle:api')->group(function (): void {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
    Route::post('/reset-password', [AuthController::class, 'resetPassword']);
    Route::post('/verify-email', [AuthController::class, 'verifyEmail']);
    Route::get('/dev-helpers', [AuthController::class, 'devHelpers']);
    Route::get('/bootstrap-status', [AuthController::class, 'bootstrapStatus']);
    Route::post('/bootstrap-admin', [AuthController::class, 'bootstrapAdmin']);

    Route::get('/me', [AuthController::class, 'me'])->middleware('auth:sanctum');
    Route::post('/resend-verification', [AuthController::class, 'resendVerification'])->middleware('auth:sanctum');
});

// Palestinian Academic Hierarchy API v1 (Open Public Read + Protected Student/Admin Write)
Route::prefix('v1')->middleware('throttle:api')->group(function (): void {
    Route::get('/', [CatalogGovernanceController::class, 'discovery']);
    Route::get('/catalog/export', [CatalogGovernanceController::class, 'exportCatalog']);
    Route::get('/universities', [UniversityController::class, 'index']);
    Route::get('/universities/{university}', [UniversityController::class, 'show']);
    Route::get('/universities/{university}/faculties', [FacultyController::class, 'byUniversity']);
    Route::get('/faculties/{faculty}/departments', [DepartmentController::class, 'byFaculty']);
    Route::get('/faculties/{faculty}/majors', [MajorController::class, 'byFaculty']);
    Route::get('/departments/{department}/majors', [MajorController::class, 'byDepartment']);
    Route::get('/majors', [MajorController::class, 'index']);
    Route::get('/academic-degrees', [AcademicDegreeController::class, 'index']);
    Route::get('/academic-programs', [AcademicProgramController::class, 'index']);

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::get('/student/academic-profiles', [StudentAcademicProfileController::class, 'index']);
        Route::post('/student/academic-profile', [StudentAcademicProfileController::class, 'store']);

        Route::prefix('admin')->middleware('super_admin')->group(function (): void {
            Route::get('/overview', [AcademicProgramController::class, 'overview']);
            Route::get('/verification-report', [CatalogGovernanceController::class, 'verificationReport']);
            Route::post('/verification/approve', [CatalogGovernanceController::class, 'approveVerification']);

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
});

// Unified Student & Admin Workspace Endpoints
Route::middleware(['auth:sanctum', 'throttle:api'])->group(function (): void {
    Route::get('/directory/catalog', [AcademicPlanController::class, 'directoryCatalog']);
    Route::get('/onboarding/profiles', [AcademicPlanController::class, 'onboardingProfiles']);
    Route::post('/onboarding/skip', [AcademicPlanController::class, 'skipOnboarding']);
    Route::post('/onboarding/profile', [AcademicPlanController::class, 'saveOnboardingProfile']);

    Route::get('/dashboard', [AccountController::class, 'dashboard']);
    Route::put('/profile', [AccountController::class, 'updateProfile']);
    Route::post('/profile/change-password', [AccountController::class, 'changePassword']);
    Route::get('/profile/export', [AccountController::class, 'exportData']);
    Route::get('/requests', [AccountController::class, 'listRequests']);
    Route::post('/requests', [AccountController::class, 'storeRequest']);
    Route::get('/subscription', [AccountController::class, 'subscriptionIndex']);
    Route::post('/subscription/simulated-checkout', [AccountController::class, 'simulatedCheckout']);

    Route::get('/notifications', [ProductivityController::class, 'notificationsIndex']);
    Route::post('/notifications/{id}/read', [ProductivityController::class, 'markNotificationRead']);
    Route::post('/notifications/read-all', [ProductivityController::class, 'markAllNotificationsRead']);

    // Subscription-gated Student Academic Tools
    Route::middleware('active_subscription')->group(function (): void {
        Route::get('/plans', [AcademicPlanController::class, 'index']);
        Route::post('/plans/clone-reference', [AcademicPlanController::class, 'cloneReference']);
        Route::post('/plans/terms', [AcademicPlanController::class, 'storeTerm']);
        Route::patch('/plans/terms/{id}', [AcademicPlanController::class, 'updateTerm']);
        Route::delete('/plans/terms/{id}', [AcademicPlanController::class, 'destroyTerm']);
        Route::post('/plans/courses', [AcademicPlanController::class, 'storeCourse']);
        Route::patch('/plans/courses/{id}', [AcademicPlanController::class, 'updateCourse']);
        Route::delete('/plans/courses/{id}', [AcademicPlanController::class, 'destroyCourse']);

        Route::get('/progress', [AcademicProgressGpaController::class, 'progressIndex']);
        Route::put('/progress/settings', [AcademicProgressGpaController::class, 'updateSettings']);
        Route::post('/progress/terms', [AcademicProgressGpaController::class, 'storeTerm']);
        Route::patch('/progress/terms/{id}', [AcademicProgressGpaController::class, 'updateTerm']);
        Route::delete('/progress/terms/{id}', [AcademicProgressGpaController::class, 'destroyTerm']);

        Route::get('/gpa/history', [AcademicProgressGpaController::class, 'gpaHistory']);
        Route::post('/gpa/calculate', [AcademicProgressGpaController::class, 'calculateGpa']);
        Route::delete('/gpa/history/{id}', [AcademicProgressGpaController::class, 'destroyGpaHistory']);

        Route::get('/calendar', [ProductivityController::class, 'calendarIndex']);
        Route::post('/calendar', [ProductivityController::class, 'storeEvent']);
        Route::patch('/calendar/{id}', [ProductivityController::class, 'updateEvent']);
        Route::delete('/calendar/{id}', [ProductivityController::class, 'destroyEvent']);
        Route::post('/calendar/{id}/complete', [ProductivityController::class, 'completeEvent']);

        Route::get('/daily', [ProductivityController::class, 'dailyIndex']);
        Route::put('/daily/goal', [ProductivityController::class, 'updateDailyGoal']);

        Route::get('/intelligence/overview', [ProductivityController::class, 'intelligenceOverview']);
        Route::post('/intelligence/study-plan/preview', [ProductivityController::class, 'studyPlanPreview']);
        Route::post('/intelligence/study-plan/commit', [ProductivityController::class, 'studyPlanCommit']);
        Route::get('/intelligence/quizzes', [ProductivityController::class, 'listQuizzes']);
        Route::post('/intelligence/quizzes/start', [ProductivityController::class, 'startQuiz']);
        Route::post('/intelligence/quizzes/{attemptId}/submit', [ProductivityController::class, 'submitQuiz']);
        Route::post('/intelligence/generative/{any?}', [ProductivityController::class, 'generativeBlocked'])->where('any', '.*');

        Route::get('/library', [LearningController::class, 'libraryIndex']);
        Route::post('/library/favorites/{resourceId}', fn (Illuminate\Http\Request $r, int $resourceId) => app(LearningController::class)->toggleFavorite($r, $resourceId, true));
        Route::delete('/library/favorites/{resourceId}', fn (Illuminate\Http\Request $r, int $resourceId) => app(LearningController::class)->toggleFavorite($r, $resourceId, false));
        Route::post('/library/topics/{topicId}/complete', [LearningController::class, 'completeTopic']);
        Route::get('/library/resources/{id}/view', fn (int $id) => app(LearningController::class)->streamResource($id, 'view'));
        Route::get('/library/resources/{id}/cover', fn (int $id) => app(LearningController::class)->streamResource($id, 'cover'));
        Route::get('/library/resources/{id}/download', fn (int $id) => app(LearningController::class)->streamResource($id, 'download'));

        Route::get('/explore', [LearningController::class, 'exploreIndex']);
        Route::post('/explore/paths/{pathId}/enroll', [LearningController::class, 'enrollPath']);
        Route::post('/explore/lessons/{lessonId}/complete', [LearningController::class, 'completeLesson']);
        Route::get('/guidance', [LearningController::class, 'guidanceIndex']);
    });

    // Super Admin Core Governance Endpoints
    Route::prefix('admin')->middleware('super_admin')->group(function (): void {
        Route::get('/reports', [AdminWorkspaceController::class, 'reports']);
        Route::get('/users', [AdminWorkspaceController::class, 'listUsers']);
        Route::patch('/users/{id}/status', [AdminWorkspaceController::class, 'updateUserStatus']);
        Route::post('/users/{id}/password', [AdminWorkspaceController::class, 'resetUserPassword']);
        Route::post('/users/{id}/subscription', [AdminWorkspaceController::class, 'overrideSubscription']);
        Route::delete('/users/{id}', [AdminWorkspaceController::class, 'deleteUser']);

        Route::get('/catalog', [AdminWorkspaceController::class, 'catalog']);
        Route::post('/catalog/seed-palestine', [AdminWorkspaceController::class, 'seedPalestineCatalog']);
        Route::get('/universities', [AdminWorkspaceController::class, 'listUniversities']);
        Route::post('/universities', [AdminWorkspaceController::class, 'storeUniversity']);
        Route::patch('/universities/{id}/status', [AdminWorkspaceController::class, 'updateUniversityStatus']);
        Route::delete('/universities/{id}', [AdminWorkspaceController::class, 'destroyUniversity']);
        Route::get('/colleges', [AdminWorkspaceController::class, 'listColleges']);
        Route::post('/colleges', [AdminWorkspaceController::class, 'storeCollege']);
        Route::patch('/colleges/{id}/status', [AdminWorkspaceController::class, 'updateCollegeStatus']);
        Route::delete('/colleges/{id}', [AdminWorkspaceController::class, 'destroyCollege']);
        Route::post('/programs', [AdminWorkspaceController::class, 'storeProgram']);

        Route::get('/courses', [AdminWorkspaceController::class, 'listCourses']);
        Route::post('/courses', [AdminWorkspaceController::class, 'storeCourse']);
        Route::patch('/courses/{id}/status', [AdminWorkspaceController::class, 'updateCourseStatus']);
        Route::delete('/courses/{id}', [AdminWorkspaceController::class, 'destroyCourse']);

        Route::get('/library-categories', [AdminWorkspaceController::class, 'listLibraryCategories']);
        Route::post('/library-categories', [AdminWorkspaceController::class, 'storeLibraryCategory']);
        Route::put('/library-categories/{id}', [AdminWorkspaceController::class, 'updateLibraryCategory']);
        Route::delete('/library-categories/{id}', [AdminWorkspaceController::class, 'destroyLibraryCategory']);

        Route::get('/books', [AdminWorkspaceController::class, 'listBooks']);
        Route::post('/books', [AdminWorkspaceController::class, 'storeBook']);
        Route::put('/books/{id}', [AdminWorkspaceController::class, 'updateBook']);
        Route::delete('/books/{id}', [AdminWorkspaceController::class, 'destroyBook']);
        Route::get('/books/{id}/view', [AdminWorkspaceController::class, 'viewBook']);
        Route::get('/books/{id}/cover', [AdminWorkspaceController::class, 'coverBook']);
        Route::post('/resources/{id}/upload', [AdminWorkspaceController::class, 'uploadResourceFile']);

        Route::get('/explore-and-guidance', [AdminWorkspaceController::class, 'exploreAndGuidance']);
        Route::post('/opportunities', [AdminWorkspaceController::class, 'storeOpportunity']);
        Route::delete('/opportunities/{id}', [AdminWorkspaceController::class, 'destroyOpportunity']);
        Route::get('/subscriptions', [AdminWorkspaceController::class, 'listSubscriptions']);

        Route::get('/feature-flags', [AdminWorkspaceController::class, 'featureFlags']);
        Route::patch('/feature-flags/{key}', [AdminWorkspaceController::class, 'toggleFeatureFlag']);

        Route::get('/requests', [AdminWorkspaceController::class, 'listRequests']);
        Route::patch('/requests/{id}', [AdminWorkspaceController::class, 'updateRequest']);
        Route::delete('/requests/{id}', [AdminWorkspaceController::class, 'destroyRequest']);
        Route::get('/audit-logs', [AdminWorkspaceController::class, 'auditLogs']);
    });
});
