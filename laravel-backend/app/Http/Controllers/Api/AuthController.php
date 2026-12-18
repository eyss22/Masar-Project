<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\MasarDomainService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class AuthController extends Controller
{
    public function __construct(private readonly MasarDomainService $domainService)
    {
    }

    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'full_name' => ['required', 'string', 'min:2', 'max:160'],
            'email' => ['required', 'email', 'max:190'],
            'password' => ['required', 'string', Password::min(8)->letters()->numbers()->symbols()],
            'locale' => ['sometimes', 'in:ar,en'],
            'timezone' => ['sometimes', 'string', 'max:64'],
            'accept_terms' => ['required', 'accepted'],
        ]);

        $email = strtolower(trim($data['email']));
        if (User::where('email', $email)->exists()) {
            return response()->json(['error' => 'email_already_registered'], 409);
        }

        $now = now();
        $trialDays = (int) (DB::table('platform_settings')->where('setting_key', 'trial_days')->value('setting_value') ?? 21);

        $user = DB::transaction(function () use ($data, $email, $now, $trialDays): User {
            $user = User::create([
                'full_name' => trim($data['full_name']),
                'email' => $email,
                'password' => Hash::make($data['password']),
                'role' => 'student',
                'status' => 'active',
                'locale' => $data['locale'] ?? 'ar',
                'timezone' => $data['timezone'] ?? 'Asia/Gaza',
                'session_version' => 1,
                'must_change_password' => false,
                'terms_version' => '1.0',
                'terms_accepted_at' => $now,
            ]);

            DB::table('user_preferences')->insert([
                'user_id' => $user->id,
                'notify_reminders' => true,
                'notify_daily_goal' => true,
                'notify_subscription' => true,
                'interests_json' => json_encode([]),
                'onboarding_skipped' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('subscriptions')->insert([
                'user_id' => $user->id,
                'trial_started_at' => $now,
                'trial_ends_at' => $now->copy()->addDays($trialDays),
                'auto_renew' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $rawToken = Str::random(48);
            DB::table('account_tokens')->insert([
                'user_id' => $user->id,
                'purpose' => 'email_verify',
                'token_hash' => hash('sha256', $rawToken),
                'expires_at' => $now->copy()->addHours(24),
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('test_mailbox')->insert([
                'recipient_email' => $email,
                'purpose' => 'email_verify',
                'subject' => 'Verify your MASAR account',
                'body_text' => "Verification token: {$rawToken}",
                'action_token' => $rawToken,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $this->domainService->audit($user->id, 'user_registered', 'user', $user->id, ['role' => 'student']);

            return $user;
        });

        Auth::login($user);
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        return response()->json([
            'user' => $this->serializeUser($user),
            'token' => $user->createToken('masar-web')->plainTextToken,
        ], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', strtolower(trim($data['email'])))->first();
        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return response()->json(['error' => 'invalid_credentials'], 401);
        }
        if ($user->status === 'suspended') {
            return response()->json(['error' => 'account_suspended'], 403);
        }

        // Direct login for both student and super_admin (TOTP MFA removed)
        Auth::login($user);
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        $this->domainService->audit($user->id, 'user_login', 'user', $user->id, ['role' => $user->role, 'mfaPending' => false]);

        return response()->json([
            'requiresMfa' => false,
            'user' => $this->serializeUser($user),
            'token' => $user->createToken('masar-web')->plainTextToken,
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user && method_exists($user, 'currentAccessToken') && $user->currentAccessToken()) {
            $user->currentAccessToken()->delete();
        }
        Auth::guard('web')->logout();
        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json(['ok' => true]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            return response()->json(['authenticated' => false, 'user' => null]);
        }
        if ($user->status === 'suspended') {
            return response()->json(['authenticated' => false, 'error' => 'account_suspended'], 403);
        }

        $prefs = DB::table('user_preferences')->where('user_id', $user->id)->first();
        $profile = DB::table('academic_profiles as ap')
            ->leftJoin('universities as u', 'u.id', '=', 'ap.university_id')
            ->leftJoin('faculties as f', 'f.id', '=', 'ap.faculty_id')
            ->leftJoin('departments as d', 'd.id', '=', 'ap.department_id')
            ->leftJoin('majors as m', 'm.id', '=', 'ap.major_id')
            ->leftJoin('academic_degrees as deg', 'deg.id', '=', 'ap.academic_degree_id')
            ->where('ap.user_id', $user->id)
            ->where('ap.status', 'current')
            ->orderByDesc('ap.id')
            ->select([
                'ap.*',
                'u.name_ar as university_name_ar',
                'u.name_en as university_name_en',
                'f.name_ar as faculty_name_ar',
                'f.name_en as faculty_name_en',
                'd.name_ar as department_name_ar',
                'd.name_en as department_name_en',
                'm.name_ar as major_name_ar',
                'm.name_en as major_name_en',
                'deg.code as degree_code',
                'deg.name_ar as degree_name_ar',
                'deg.name_en as degree_name_en',
            ])
            ->first();

        $subscription = $user->role === 'student' ? $this->domainService->evaluateSubscription($user->id) : null;
        $unreadCount = (int) DB::table('notifications')->where('user_id', $user->id)->whereNull('read_at')->count();

        return response()->json([
            'authenticated' => true,
            'user' => $this->serializeUser($user),
            'preferences' => $prefs ? [
                'notifyReminders' => (bool) $prefs->notify_reminders,
                'notifyDailyGoal' => (bool) $prefs->notify_daily_goal,
                'notifySubscription' => (bool) $prefs->notify_subscription,
                'interests' => json_decode((string) ($prefs->interests_json ?? '[]'), true) ?: [],
                'onboardingSkipped' => (bool) $prefs->onboarding_skipped,
            ] : null,
            'academicProfile' => $profile ? [
                'id' => $profile->id,
                'universityId' => $profile->university_id,
                'facultyId' => $profile->faculty_id,
                'departmentId' => $profile->department_id,
                'majorId' => $profile->major_id,
                'degreeId' => $profile->academic_degree_id,
                'academicProgramId' => $profile->academic_program_id,
                'programId' => $profile->academic_program_id,
                'universityCustom' => $profile->university_custom,
                'collegeCustom' => $profile->college_custom,
                'majorCustom' => $profile->major_custom,
                'universityNameAr' => $profile->university_name_ar,
                'universityNameEn' => $profile->university_name_en,
                'collegeNameAr' => $profile->faculty_name_ar,
                'collegeNameEn' => $profile->faculty_name_en,
                'departmentNameAr' => $profile->department_name_ar,
                'departmentNameEn' => $profile->department_name_en,
                'programNameAr' => $profile->major_name_ar,
                'programNameEn' => $profile->major_name_en,
                'degreeCode' => $profile->degree_code,
                'degreeNameAr' => $profile->degree_name_ar,
                'degreeNameEn' => $profile->degree_name_en,
                'admissionYear' => $profile->admission_year,
                'currentLevel' => $profile->current_level,
                'currentTerm' => $profile->current_term,
            ] : null,
            'subscription' => $subscription,
            'unreadNotificationsCount' => $unreadCount,
            'needsOnboarding' => $user->role === 'student' && ! $profile && ! ($prefs->onboarding_skipped ?? false),
        ]);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $email = strtolower(trim((string) $request->input('email', '')));
        $user = User::where('email', $email)->first();
        if ($user) {
            $rawToken = Str::random(48);
            $now = now();
            DB::table('account_tokens')->insert([
                'user_id' => $user->id,
                'purpose' => 'password_reset',
                'token_hash' => hash('sha256', $rawToken),
                'expires_at' => $now->copy()->addMinutes(30),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            DB::table('test_mailbox')->insert([
                'recipient_email' => $email,
                'purpose' => 'password_reset',
                'subject' => 'Reset your MASAR password',
                'body_text' => "Reset token: {$rawToken}",
                'action_token' => $rawToken,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        return response()->json(['ok' => true]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'new_password' => ['required', 'string', Password::min(8)->letters()->numbers()->symbols()],
        ]);

        $tokenRow = DB::table('account_tokens')
            ->where('token_hash', hash('sha256', $data['token']))
            ->where('purpose', 'password_reset')
            ->whereNull('used_at')
            ->where('expires_at', '>', now())
            ->first();

        if (! $tokenRow) {
            return response()->json(['error' => 'invalid_or_expired_token'], 400);
        }

        DB::transaction(function () use ($tokenRow, $data): void {
            DB::table('account_tokens')->where('id', $tokenRow->id)->update(['used_at' => now()]);
            User::where('id', $tokenRow->user_id)->update([
                'password' => Hash::make($data['new_password']),
                'session_version' => DB::raw('session_version + 1'),
                'must_change_password' => false,
                'password_changed_at' => now(),
            ]);
        });

        return response()->json(['ok' => true]);
    }

    public function verifyEmail(Request $request): JsonResponse
    {
        $token = trim((string) $request->input('token', ''));
        $tokenRow = DB::table('account_tokens')
            ->where('token_hash', hash('sha256', $token))
            ->where('purpose', 'email_verify')
            ->whereNull('used_at')
            ->where('expires_at', '>', now())
            ->first();

        if (! $tokenRow) {
            return response()->json(['error' => 'invalid_or_expired_token'], 400);
        }

        DB::transaction(function () use ($tokenRow): void {
            DB::table('account_tokens')->where('id', $tokenRow->id)->update(['used_at' => now()]);
            User::where('id', $tokenRow->user_id)->update(['email_verified_at' => now()]);
        });

        return response()->json(['ok' => true]);
    }

    public function resendVerification(Request $request): JsonResponse
    {
        $user = $request->user();
        $rawToken = Str::random(48);
        $now = now();
        DB::table('account_tokens')->insert([
            'user_id' => $user->id,
            'purpose' => 'email_verify',
            'token_hash' => hash('sha256', $rawToken),
            'expires_at' => $now->copy()->addHours(24),
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['ok' => true]);
    }

    public function devHelpers(Request $request): JsonResponse
    {
        if (app()->isProduction() && env('ALLOW_DEMO_SEED', 'false') !== 'true') {
            return response()->json(['error' => 'disabled_in_production'], 404);
        }

        $email = strtolower(trim((string) $request->query('email', '')));
        $mailbox = $email !== ''
            ? DB::table('test_mailbox')->where('recipient_email', $email)->orderByDesc('id')->limit(5)->get()
            : [];

        return response()->json(['mailbox' => $mailbox]);
    }

    public function bootstrapStatus(): JsonResponse
    {
        $hasAdmin = User::where('role', 'super_admin')->exists();
        return response()->json(['needsAdminSetup' => ! $hasAdmin]);
    }

    public function bootstrapAdmin(Request $request): JsonResponse
    {
        if (User::where('role', 'super_admin')->exists()) {
            return response()->json(['error' => 'admin_already_exists'], 409);
        }

        $data = $request->validate([
            'full_name' => ['required', 'string', 'min:2', 'max:160'],
            'email' => ['required', 'email', 'max:190'],
            'password' => ['required', 'string', Password::min(8)->letters()->numbers()->symbols()],
        ]);

        $now = now();
        $user = User::create([
            'full_name' => trim($data['full_name']),
            'email' => strtolower(trim($data['email'])),
            'password' => Hash::make($data['password']),
            'role' => 'super_admin',
            'status' => 'active',
            'email_verified_at' => $now,
            'locale' => 'ar',
            'timezone' => 'Asia/Gaza',
            'session_version' => 1,
            'terms_version' => '1.0',
            'terms_accepted_at' => $now,
        ]);

        Auth::login($user);

        return response()->json([
            'ok' => true,
            'user' => $this->serializeUser($user),
            'token' => $user->createToken('masar-admin')->plainTextToken,
        ], 201);
    }

    private function serializeUser(User $user): array
    {
        return [
            'id' => $user->id,
            'fullName' => $user->full_name,
            'email' => $user->email,
            'role' => $user->role,
            'locale' => $user->locale,
            'timezone' => $user->timezone,
            'emailVerified' => $user->email_verified_at !== null,
            'mustChangePassword' => (bool) $user->must_change_password,
        ];
    }
}
