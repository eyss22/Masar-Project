<?php

namespace App\Http\Middleware;

use App\Services\MasarDomainService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureActiveSubscription
{
    public function __construct(private readonly MasarDomainService $domainService)
    {
    }

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user || $user->role !== 'student' || $user->status !== 'active') {
            return response()->json(['error' => 'student_required'], 403);
        }

        $sub = $this->domainService->evaluateSubscription((int) $user->id);
        if (! $sub['hasToolAccess']) {
            return response()->json([
                'error' => 'subscription_expired',
                'subscription' => $sub,
            ], 402);
        }

        return $next($request);
    }
}
