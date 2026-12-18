<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\MasarDomainService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;

class AccountController extends Controller
{
    public function __construct(private readonly MasarDomainService $domainService)
    {
    }

    public function dashboard(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        $profile = DB::table('academic_profiles')->where('user_id', $userId)->where('status', 'current')->first();
        $subscription = $this->domainService->evaluateSubscription($userId);

        $upcomingEvents = DB::table('calendar_events')
            ->where('user_id', $userId)->whereNull('completed_at')
            ->orderByRaw('COALESCE(start_at, due_at, created_at) ASC')
            ->limit(5)->get();

        $gpaHistory = DB::table('gpa_calculations')->where('user_id', $userId)->orderByDesc('id')->limit(6)->get();
        $totalXp = (int) DB::table('activity_log')->where('user_id', $userId)->sum('xp_awarded');
        $unreadNotifications = (int) DB::table('notifications')->where('user_id', $userId)->whereNull('read_at')->count();

        return response()->json([
            'academicProfile' => $profile,
            'subscription' => $subscription,
            'upcomingEvents' => $upcomingEvents,
            'gpaHistory' => $gpaHistory,
            'totalXp' => $totalXp,
            'unreadNotificationsCount' => $unreadNotifications,
        ]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'fullName' => ['sometimes', 'string', 'min:2', 'max:160'],
            'locale' => ['sometimes', 'in:ar,en'],
            'timezone' => ['sometimes', 'string', 'max:64'],
            'notifyReminders' => ['sometimes', 'boolean'],
            'notifyDailyGoal' => ['sometimes', 'boolean'],
            'notifySubscription' => ['sometimes', 'boolean'],
            'interests' => ['sometimes', 'array'],
        ]);

        $now = now();
        $userUpdate = ['updated_at' => $now];
        if (isset($data['fullName'])) $userUpdate['full_name'] = trim($data['fullName']);
        if (isset($data['locale'])) $userUpdate['locale'] = $data['locale'];
        if (isset($data['timezone'])) $userUpdate['timezone'] = $data['timezone'];
        User::where('id', $user->id)->update($userUpdate);

        $prefUpdate = ['updated_at' => $now];
        if (isset($data['notifyReminders'])) $prefUpdate['notify_reminders'] = $data['notifyReminders'];
        if (isset($data['notifyDailyGoal'])) $prefUpdate['notify_daily_goal'] = $data['notifyDailyGoal'];
        if (isset($data['notifySubscription'])) $prefUpdate['notify_subscription'] = $data['notifySubscription'];
        if (isset($data['interests'])) $prefUpdate['interests_json'] = json_encode($data['interests']);
        DB::table('user_preferences')->where('user_id', $user->id)->update($prefUpdate);

        return response()->json(['ok' => true]);
    }

    public function changePassword(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'new_password' => ['required', 'string', Password::min(8)->letters()->numbers()->symbols()],
        ]);

        if (! Hash::check($data['current_password'], $user->password)) {
            return response()->json(['error' => 'invalid_current_password'], 400);
        }

        User::where('id', $user->id)->update([
            'password' => Hash::make($data['new_password']),
            'must_change_password' => false,
            'password_changed_at' => now(),
            'session_version' => DB::raw('session_version + 1'),
        ]);

        return response()->json(['ok' => true]);
    }

    public function exportData(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        return response()->json([
            'exportedAt' => now()->toIso8601String(),
            'user' => ['id' => $userId, 'fullName' => $request->user()->full_name, 'email' => $request->user()->email],
            'academicProfiles' => DB::table('academic_profiles')->where('user_id', $userId)->get(),
            'gpaCalculations' => DB::table('gpa_calculations')->where('user_id', $userId)->get(),
            'calendarEvents' => DB::table('calendar_events')->where('user_id', $userId)->get(),
            'activityLog' => DB::table('activity_log')->where('user_id', $userId)->get(),
        ]);
    }

    public function listRequests(Request $request): JsonResponse
    {
        $requests = DB::table('user_requests')->where('user_id', $request->user()->id)->orderByDesc('id')->get();
        return response()->json(['requests' => $requests]);
    }

    public function storeRequest(Request $request): JsonResponse
    {
        $data = $request->validate([
            'requestType' => ['required', 'in:missing_content,broken_resource,support,data_export,account_deletion'],
            'subject' => ['required', 'string', 'max:200'],
            'description' => ['required', 'string', 'max:3000'],
        ]);

        $now = now();
        $id = DB::table('user_requests')->insertGetId([
            'user_id' => $request->user()->id,
            'request_type' => $data['requestType'],
            'subject' => trim($data['subject']),
            'description' => trim($data['description']),
            'status' => 'open',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['ok' => true, 'id' => $id], 201);
    }

    public function subscriptionIndex(Request $request): JsonResponse
    {
        $sub = DB::table('subscriptions')->where('user_id', $request->user()->id)->first();
        $txns = $sub ? DB::table('payment_transactions')->where('subscription_id', $sub->id)->orderByDesc('id')->get() : collect();

        return response()->json([
            'subscription' => $this->domainService->evaluateSubscription($request->user()->id),
            'transactions' => $txns,
            'monthlyPriceUsd' => (float) (DB::table('platform_settings')->where('setting_key', 'monthly_price_usd')->value('setting_value') ?? 6),
        ]);
    }

    public function simulatedCheckout(Request $request): JsonResponse
    {
        $enabled = DB::table('platform_settings')->where('setting_key', 'simulated_payment_enabled')->value('setting_value') === 'true';
        if (! $enabled && app()->isProduction()) {
            return response()->json(['error' => 'simulated_payments_disabled'], 403);
        }

        $data = $request->validate([
            'idempotencyKey' => ['required', 'string', 'max:120'],
            'amount' => ['required', 'numeric', 'min:1'],
            'currency' => ['sometimes', 'string', 'max:10'],
            'explicitConsent' => ['required', 'accepted'],
        ]);

        $existing = DB::table('payment_transactions')->where('idempotency_key', $data['idempotencyKey'])->first();
        if ($existing) {
            return response()->json([
                'ok' => true,
                'deduplicated' => true,
                'subscription' => $this->domainService->evaluateSubscription($request->user()->id),
            ]);
        }

        $sub = DB::table('subscriptions')->where('user_id', $request->user()->id)->first();
        $now = now();
        $nextPaid = $sub && $sub->paid_until && $sub->paid_until > $now
            ? \Carbon\Carbon::parse($sub->paid_until)->addDays(30)
            : $now->copy()->addDays(30);

        DB::transaction(function () use ($sub, $data, $now, $nextPaid, $request): void {
            $subId = $sub ? $sub->id : DB::table('subscriptions')->insertGetId([
                'user_id' => $request->user()->id,
                'trial_started_at' => $now,
                'trial_ends_at' => $now,
                'paid_until' => $nextPaid,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            DB::table('subscriptions')->where('id', $subId)->update(['paid_until' => $nextPaid, 'updated_at' => $now]);
            DB::table('payment_transactions')->insert([
                'subscription_id' => $subId,
                'provider' => 'simulated',
                'idempotency_key' => $data['idempotencyKey'],
                'transaction_type' => 'charge',
                'amount' => $data['amount'],
                'currency' => $data['currency'] ?? 'USD',
                'status' => 'succeeded',
                'is_simulated' => true,
                'paid_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        });

        return response()->json([
            'ok' => true,
            'deduplicated' => false,
            'subscription' => $this->domainService->evaluateSubscription($request->user()->id),
        ]);
    }
}
