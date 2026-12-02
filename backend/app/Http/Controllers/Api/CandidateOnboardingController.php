<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\CandidateOnboarding;
use App\Services\CandidateProfileResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * The steps of the "complete your account" modal (see CandidateOnboarding).
 * Every write answers with the new state, so the app moves to the next
 * pending step from what the server stored, not from what it assumed.
 */
class CandidateOnboardingController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json(CandidateOnboarding::for($request->user()));
    }

    public function name(Request $request): JsonResponse
    {
        $data = $request->validate([
            'first_name' => ['required', 'string', 'min:2', 'max:60', 'regex:'.CandidateProfileController::NAME_PATTERN],
            'last_name' => ['required', 'string', 'min:2', 'max:60', 'regex:'.CandidateProfileController::NAME_PATTERN],
        ]);
        $first = trim($data['first_name']);
        $last = trim($data['last_name']);

        $user = $request->user();
        $profile = CandidateProfileResolver::resolve($user);

        DB::transaction(function () use ($user, $profile, $first, $last) {
            $profile->update(['first_name' => $first, 'last_name' => $last]);
            // The account name shown in admin lists and messages.
            $user->forceFill(['name' => "{$first} {$last}"])->save();
        });

        return response()->json(CandidateOnboarding::for($user, $profile->fresh()));
    }

    /**
     * Adds the address an account has none of. It is not marked verified, so
     * typing someone else's Gmail here never lets that Gmail into this
     * account, nor this account into theirs (GoogleSignIn asks the Google
     * user to confirm this account's phone first).
     */
    public function email(Request $request): JsonResponse
    {
        $user = $request->user();

        $request->merge(['email' => Str::lower(trim((string) $request->input('email')))]);
        $data = $request->validate([
            'email' => ['required', 'string', 'email:rfc', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
        ]);

        // Changing an address that is already there is not part of this flow.
        if (filled($user->email)) {
            return response()->json(['message' => 'This account already has an email address.'], 409);
        }

        $user->forceFill(['email' => $data['email'], 'email_verified_at' => null])->save();

        return response()->json(CandidateOnboarding::for($user));
    }

    /** Upload or replace the profile photo — the modal's step and "Mon compte" both use it. */
    public function uploadPhoto(Request $request): JsonResponse
    {
        $request->validate([
            'photo' => ['required', 'file', 'mimetypes:image/jpeg,image/png,image/webp', 'max:5120'],
        ]);

        $profile = CandidateProfileResolver::resolve($request->user());
        $previous = $profile->photo_path;

        $profile->update(['photo_path' => $request->file('photo')->store('profile-photos', 'local')]);

        if ($previous && $previous !== $profile->photo_path) {
            Storage::disk('local')->delete($previous);
        }

        return response()->json(CandidateOnboarding::for($request->user(), $profile->fresh()));
    }

    public function deletePhoto(Request $request): JsonResponse
    {
        $profile = CandidateProfileResolver::resolve($request->user());

        if ($profile->photo_path) {
            Storage::disk('local')->delete($profile->photo_path);
            $profile->update(['photo_path' => null]);
        }

        return response()->json(CandidateOnboarding::for($request->user(), $profile->fresh()));
    }

    /** "Later": remembered on the server, so no other device asks again. */
    public function skipPhoto(Request $request): JsonResponse
    {
        $profile = CandidateProfileResolver::resolve($request->user());

        if (! $profile->photo_path && ! $profile->photo_skipped_at) {
            $profile->update(['photo_skipped_at' => now()]);
        }

        return response()->json(CandidateOnboarding::for($request->user(), $profile->fresh()));
    }
}
