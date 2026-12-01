<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\OtpCode;
use App\Models\User;
use App\Services\AuthSession;
use App\Services\OtpService;
use App\Support\PhoneNumber;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Self-service phone number: adding one, confirming one, or moving onto a new one.
 *
 * Adding or confirming a number is how an account opened with Google (no
 * number, or one nobody confirmed) gets past EnsurePhoneIsVerified.
 *
 * Moving onto a new number is self-service account recovery, the path for
 * the common loss — the SIM is gone but the phone still
 * has a session — and it is why logout does not drop other devices. A
 * candidate with no session left anywhere cannot use this and has to be
 * recovered by an administrator; see AdminAccountRecoveryController.
 *
 * Proof runs one way only: a code to the *new* number. The old number is by
 * assumption unreachable, so asking it to confirm would defeat the purpose;
 * possession of a signed-in device stands in for it.
 */
class PhoneChangeController extends Controller
{
    public function __construct(
        private readonly OtpService $otpService,
        private readonly AuthSession $authSession,
    ) {}

    public function request(Request $request): JsonResponse
    {
        $request->merge(['phone' => PhoneNumber::normalize((string) $request->input('phone', ''))]);

        $data = $request->validate([
            'phone' => ['required', 'string', 'max:20', PhoneNumber::E164_RULE],
        ], [
            'phone.regex' => 'Enter your number in international format, for example +212600000000.',
        ]);

        $user = $request->user();

        // Refused before a code is paid for, when confirming it could only fail.
        $this->claim($user, $data['phone']);

        $dispatch = $this->otpService->send($data['phone'], OtpCode::PURPOSE_PHONE_CHANGE, $user);

        return response()->json([
            'message' => 'Verification code sent to the new number.',
            ...$dispatch->toArray(),
        ]);
    }

    public function confirm(Request $request): JsonResponse
    {
        $request->merge(['phone' => PhoneNumber::normalize((string) $request->input('phone', ''))]);

        $data = $request->validate([
            'phone' => ['required', 'string', PhoneNumber::E164_RULE],
            'code' => ['required', 'string', 'size:'.config('otp.code_length', 6)],
        ]);

        $user = $request->user();
        $claim = $this->claim($user, $data['phone']);
        $record = $this->otpService->verify($data['phone'], $data['code'], OtpCode::PURPOSE_PHONE_CHANGE);

        // The code was sent to this number for somebody else's account.
        if ($record->user_id !== $user->id) {
            throw ValidationException::withMessages([
                'code' => 'That code was not issued for this account.',
            ]);
        }

        if ($claim['action'] === 'merge') {
            return $this->mergeInto($user, $claim['owner']);
        }

        $previous = $user->phone;
        $wasVerified = $user->phone_verified_at !== null;

        DB::transaction(function () use ($user, $data, $claim) {
            if ($claim['action'] === 'replace') {
                $this->discardShell($user, $claim['owner']);
            }

            $user->forceFill([
                'phone' => $data['phone'],
                'phone_verified_at' => Carbon::now(),
            ])->save();
        });

        // Whoever ends up with the old number must not inherit a session, and
        // the device driving this change is the one the candidate is holding.
        // Confirming a first number replaces nothing, so it signs nobody out.
        $revoked = $wasVerified && $previous !== $user->phone
            ? $user->tokens()->whereKeyNot($user->currentAccessToken()->getKey())->delete()
            : 0;

        Log::info($wasVerified ? 'Candidate changed their phone number.' : 'Account confirmed its phone number.', [
            'user_id' => $user->id,
            'from' => $previous,
            'to' => $user->phone,
            'sessions_revoked' => $revoked,
            'shell_replaced' => $claim['action'] === 'replace' ? $claim['owner']->id : null,
        ]);

        return response()->json([
            'message' => 'Phone number updated.',
            'user' => [
                'id' => $user->id,
                'phone' => $user->phone,
                'phone_verified' => true,
                'roles' => $user->getRoleNames(),
            ],
            'sessions_revoked' => $revoked,
            'account_switched' => false,
        ]);
    }

    /**
     * What confirming this number would do, or a validation error when it
     * cannot be done. The number is the caller's own, or free:
     *
     *  - `set`: just take it.
     *  - `replace`: it sits on a shell — an account an OTP request created
     *    and nobody ever signed into. Proving the number is proving the
     *    shell was ours, so it is dropped and the number moves here.
     *  - `merge`: it belongs to a real account, and the caller is a Google
     *    sign-in that has not confirmed a number yet and holds nothing of its
     *    own. Proving the number is proving that account is the caller's:
     *    that Google account is linked to it (as a further one if it already
     *    has one — a second Gmail of the same person) and the empty account
     *    goes away, otherwise the same person would end up with two.
     *
     * @return array{action: 'set'|'replace'|'merge', owner: ?User}
     */
    private function claim(User $user, string $phone): array
    {
        $owner = User::where('phone', $phone)->whereKeyNot($user->id)->first();

        if (! $owner) {
            return ['action' => 'set', 'owner' => null];
        }

        if ($this->isShell($owner)) {
            return ['action' => 'replace', 'owner' => $owner];
        }

        if ($this->canMergeInto($user, $owner)) {
            return ['action' => 'merge', 'owner' => $owner];
        }

        throw ValidationException::withMessages([
            'phone' => 'That number already belongs to an account.',
        ]);
    }

    /** Created by an OTP request, never signed into, nothing attached. */
    private function isShell(User $owner): bool
    {
        return $owner->phone_verified_at === null
            && $owner->google_id === null
            && $owner->email === null
            && $owner->isActive()
            && $owner->deletion_requested_at === null
            && $this->holdsNothing($owner);
    }

    private function canMergeInto(User $user, User $owner): bool
    {
        return $user->phone_verified_at === null
            && $user->deletion_requested_at === null
            && $this->holdsNothing($user)
            && $owner->isActive();
    }

    /** No dossier, no recruiter or billing identity, no history, no staff role. */
    private function holdsNothing(User $user): bool
    {
        return $user->getRoleNames()->diff(['User'])->isEmpty()
            && ! $user->candidateProfile()->exists()
            && ! $user->companyProfile()->exists()
            && ! $user->employerProfile()->exists()
            && ! $user->subscriptions()->exists()
            && ! $user->complaints()->exists();
    }

    private function discardShell(User $user, User $shell): void
    {
        // A referral link the shell was opened with still counts.
        if ($shell->pending_referral_agent_id && ! $user->pending_referral_agent_id && ! $user->candidateProfile()->exists()) {
            $user->forceFill(['pending_referral_agent_id' => $shell->pending_referral_agent_id])->save();
        }

        $shell->tokens()->delete();
        $shell->delete();
    }

    /**
     * Moves the caller's Google identity onto the account that owns the
     * number, drops the caller's empty account, and opens a session on the
     * owner in place of the one that made this call.
     */
    private function mergeInto(User $user, User $owner): JsonResponse
    {
        $deviceName = $user->currentAccessToken()->name ?? null;

        DB::transaction(function () use ($user, $owner) {
            $identity = [
                'google_id' => $user->google_id,
                'email' => $user->email,
                'email_verified' => $user->email_verified_at !== null,
                'name' => $user->name,
            ];

            // Deleted first: google_id and email are unique.
            $user->tokens()->delete();
            $user->delete();

            $attributes = ['phone_verified_at' => Carbon::now()];

            if ($identity['google_id'] && ! $owner->google_id) {
                $attributes['google_id'] = $identity['google_id'];
            } elseif ($identity['google_id'] && $owner->google_id !== $identity['google_id']) {
                $owner->googleIdentities()->firstOrCreate(
                    ['google_id' => $identity['google_id']],
                    ['email' => $identity['email']],
                );
            }

            if ($identity['email'] && $identity['email_verified']) {
                $sameEmail = $owner->email !== null && Str::lower($owner->email) === Str::lower($identity['email']);
                $emailFree = ! User::whereRaw('LOWER(email) = ?', [Str::lower($identity['email'])])->exists();

                if ($owner->email === null && $emailFree) {
                    $attributes['email'] = $identity['email'];
                    $attributes['email_verified_at'] = Carbon::now();
                } elseif ($sameEmail) {
                    $attributes['email_verified_at'] = Carbon::now();
                }
            }

            if (! $owner->name && $identity['name']) {
                $attributes['name'] = $identity['name'];
            }

            $owner->forceFill($attributes)->save();
        });

        Log::info('Google sign-in merged into the account that owns the confirmed number.', [
            'removed_user_id' => $user->id,
            'user_id' => $owner->id,
        ]);

        return response()->json([
            'message' => 'Phone number confirmed. You are now signed in to the account that uses it.',
            ...$this->authSession->issue($owner->fresh(), $deviceName),
            'account_switched' => true,
        ]);
    }
}
