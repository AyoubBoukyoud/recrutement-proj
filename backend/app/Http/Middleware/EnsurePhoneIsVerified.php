<?php

namespace App\Http\Middleware;

use App\Http\Controllers\Api\AdminUserController;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Every account must have proved a phone number before it can use the app.
 *
 * The phone code proves one at sign-in, but "Continue with Google" opens a
 * session on an account that may have no number at all (a first Google
 * sign-in), or one an administrator typed in and nobody confirmed. Those
 * sessions are real — the person proved who they are to Google — but they
 * only reach what is needed to add and confirm a number: the `auth/*`
 * routes (who am I, sign out, devices, phone change), plus the deletion
 * screen an account awaiting deletion must keep. Everything else answers
 * 403 with `reason: phone_unverified`, which the app turns into its
 * "verify your number" screen.
 *
 * An administrator's impersonation session is let through: it is the
 * administrator acting, and the test candidates it opens have no phone.
 */
class EnsurePhoneIsVerified
{
    public const REASON = 'phone_unverified';

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user || $user->phone_verified_at !== null) {
            return $next($request);
        }

        if ($request->is('api/auth/*') || $request->routeIs('candidate.account.show', 'candidate.account.cancel')) {
            return $next($request);
        }

        $token = $user->currentAccessToken();
        if ($token instanceof PersonalAccessToken && AdminUserController::isImpersonationToken($token)) {
            return $next($request);
        }

        return response()->json([
            'message' => 'Verify your phone number to continue.',
            'reason' => self::REASON,
        ], 403);
    }
}
