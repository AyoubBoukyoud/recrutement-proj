<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\OtpCode;
use App\Models\ReferralAgent;
use App\Models\User;
use App\Services\AuthSession;
use App\Services\GoogleAuth\GoogleSignIn;
use App\Services\OtpService;
use App\Support\AdminPhones;
use App\Support\PhoneNumber;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class AuthController extends Controller
{
    public function __construct(
        private readonly OtpService $otpService,
        private readonly AuthSession $authSession,
        private readonly GoogleSignIn $googleSignIn,
    ) {}

    public function requestOtp(Request $request): JsonResponse
    {
        // Normalise before validating so "+212 600-000-000" and "00212600000000"
        // reach the same account, the same OTP record and the same throttle
        // bucket as "+212600000000".
        $request->merge(['phone' => PhoneNumber::normalize((string) $request->input('phone', ''))]);

        $data = $request->validate([
            'phone' => ['required', 'string', 'max:20', PhoneNumber::E164_RULE],
            'referral_token' => ['sometimes', 'nullable', 'string'],
        ], [
            'phone.regex' => 'Enter your number in international format, for example +212600000000.',
        ]);

        // `status` is passed explicitly rather than left to the column's DB
        // default: on the create path, the in-memory model returned here
        // would otherwise carry `status === null` until a fresh SELECT — and
        // the isActive() check right below reads this same in-memory object,
        // so every brand-new candidate would be rejected on their first ever
        // OTP request.
        $user = User::firstOrCreate(['phone' => $data['phone']], ['status' => 'active']);

        // Blocked/deactivated accounts don't even get an OTP: no point paying
        // to send one to a number that can't reach `verifyOtp` anyway.
        if (! $user->isActive() && ! $user->deletion_requested_at) {
            return response()->json(['message' => 'This account cannot sign in.'], 403);
        }

        // A number on the ADMIN_PHONES allowlist holds Administrator from its
        // very first sign-in. Without it a fresh deployment has no way in at
        // all: every role is granted from the admin console, and reaching that
        // console requires the role. Re-checked on every request rather than
        // only on the create path above, because a number added to the list
        // later already has an account and would otherwise never be promoted.
        if (AdminPhones::contains($user->phone) && ! $user->hasRole('Administrator')) {
            $user->assignRole('Administrator');
        }

        if (! $user->hasAnyRole(['User', 'Administrator', 'Commercial Agent', 'Company', 'Training Center'])) {
            $user->assignRole('User');
        }

        // Only attach a referral if the candidate doesn't have a profile yet —
        // consumed in CandidateProfileResolver at profile-creation time.
        if (! empty($data['referral_token']) && ! $user->candidateProfile) {
            // Accepts a token an agent has since rotated away from, until the
            // grace period on it runs out — printed QR codes outlive buttons.
            $agent = ReferralAgent::findByToken($data['referral_token']);
            if ($agent) {
                $user->forceFill(['pending_referral_agent_id' => $agent->id])->save();
            }
        }

        // Throttling, delivery failure and channel choice are all raised as
        // exceptions that render themselves — see App\Services\Otp\Exceptions.
        $dispatch = $this->otpService->send($data['phone'], OtpCode::PURPOSE_LOGIN, $user);

        return response()->json([
            'message' => 'OTP sent.',
            ...$dispatch->toArray(),
        ]);
    }

    public function verifyOtp(Request $request): JsonResponse
    {
        $request->merge(['phone' => PhoneNumber::normalize((string) $request->input('phone', ''))]);

        $data = $request->validate([
            'phone' => ['required', 'string', PhoneNumber::E164_RULE],
            'code' => ['required', 'string', 'size:'.config('otp.code_length', 6)],
            // Named so the candidate can recognise it in their device list.
            'device_name' => ['sometimes', 'nullable', 'string', 'max:100'],
            // Set when this code finishes a "Continue with Google" that found
            // no linked account — see GoogleSignIn.
            'google_link_ticket' => ['sometimes', 'nullable', 'string', 'max:128'],
        ]);

        $this->otpService->verify($data['phone'], $data['code']);

        $user = User::where('phone', $data['phone'])->first();

        if (! $user) {
            return response()->json(['message' => 'Invalid or expired code.'], 422);
        }

        // Re-checked here, not only at requestOtp: an admin can block an
        // account in the window between a code being sent and being typed in.
        if (! $user->isActive() && ! $user->deletion_requested_at) {
            return response()->json(['message' => 'This account cannot sign in.'], 403);
        }

        $user->forceFill(['phone_verified_at' => Carbon::now()])->save();

        $googleLink = empty($data['google_link_ticket'])
            ? null
            : $this->googleSignIn->completeLink($user, $data['google_link_ticket']);

        return response()->json([
            ...$this->authSession->issue($user, $data['device_name'] ?? null),
            'google_link' => $googleLink,
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            ...$user->toArray(),
            'phone_verified' => $user->phone_verified_at !== null,
        ]);
    }

    /**
     * Revoke only the token that made this call, so logging out on a phone
     * leaves the same candidate's other devices signed in. The client clears
     * its own storage whether or not this succeeds — a logout that depends on
     * the network would strand a user on a device they want to hand back.
     */
    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Logged out.']);
    }
}
