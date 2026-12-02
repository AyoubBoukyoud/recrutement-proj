<?php

namespace App\Services;

use App\Models\CandidateProfile;
use App\Models\User;
use Illuminate\Support\Str;

/**
 * The "complete your account" steps a candidate is asked for right after
 * signing in, one at a time, in a modal that cannot be dismissed:
 *
 *  - name  (required) — first and last name on the dossier, mirrored to
 *    `users.name`; a Google sign-in pre-fills it from the Google profile.
 *  - email (required) — a phone sign-in has none; a Google one already does.
 *  - photo (optional) — may be skipped, and added later from "Mon compte".
 *
 * Only missing steps are pending. Everything is derived from stored data or
 * stored on the candidate profile (`photo_skipped_at`,
 * `onboarding_completed_at`), so the answer is the same on every device and
 * never depends on browser storage.
 *
 * Once every step is settled the profile is stamped `onboarding_completed_at`.
 * After that the optional photo step never comes back (removing the photo
 * later from settings is fine), while a required field that somehow went
 * missing again is still asked for.
 */
class CandidateOnboarding
{
    public const STEPS = ['name', 'email', 'photo'];

    private const OPTIONAL = ['photo'];

    /**
     * @return array{
     *     steps: array<int, array{key: string, required: bool, done: bool, skipped: bool}>,
     *     pending: array<int, string>,
     *     complete: bool,
     *     completed_at: string|null,
     *     prefill: array{first_name: string|null, last_name: string|null, email: string|null},
     *     photo_url: string|null,
     *     deletion_pending: bool,
     * }
     */
    public static function for(User $user, ?CandidateProfile $profile = null): array
    {
        $profile ??= CandidateProfileResolver::resolve($user);

        $done = [
            'name' => filled($profile->first_name) && filled($profile->last_name),
            'email' => filled($user->email),
            'photo' => filled($profile->photo_path),
        ];
        $skipped = ['name' => false, 'email' => false, 'photo' => $profile->photo_skipped_at !== null];

        $steps = [];
        $pending = [];
        foreach (self::STEPS as $key) {
            $required = ! in_array($key, self::OPTIONAL, true);
            $steps[] = ['key' => $key, 'required' => $required, 'done' => $done[$key], 'skipped' => $skipped[$key]];

            $settled = $done[$key] || $skipped[$key] || (! $required && $profile->onboarding_completed_at !== null);
            if (! $settled) {
                $pending[] = $key;
            }
        }

        if ($pending === [] && $profile->onboarding_completed_at === null) {
            $profile->forceFill(['onboarding_completed_at' => now()])->save();
        }

        return [
            'steps' => $steps,
            'pending' => $pending,
            'complete' => $pending === [],
            'completed_at' => $profile->onboarding_completed_at?->toJSON(),
            'prefill' => self::prefill($user, $profile),
            'photo_url' => $profile->photo_url,
            // An account awaiting deletion only sees the screen that cancels it.
            'deletion_pending' => $user->deletion_requested_at !== null,
        ];
    }

    /**
     * What the name step starts from: the dossier if it has a name, else the
     * name Google gave (first word / the rest).
     *
     * @return array{first_name: string|null, last_name: string|null, email: string|null}
     */
    private static function prefill(User $user, CandidateProfile $profile): array
    {
        $first = $profile->first_name;
        $last = $profile->last_name;

        if (! $first && ! $last && filled($user->name)) {
            $parts = preg_split('/\s+/u', trim((string) $user->name)) ?: [];
            $first = $parts[0] ?? null;
            $last = count($parts) > 1 ? implode(' ', array_slice($parts, 1)) : null;
        }

        return [
            'first_name' => $first ? Str::limit($first, 60, '') : null,
            'last_name' => $last ? Str::limit($last, 60, '') : null,
            'email' => $user->email,
        ];
    }
}
