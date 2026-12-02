// The "complete your account" steps (backend App\Services\CandidateOnboarding).

import { apiDelete, apiGet, apiPost, apiPut } from "./api";

export type OnboardingStepKey = "name" | "email" | "photo";

export interface OnboardingState {
  steps: { key: OnboardingStepKey; required: boolean; done: boolean; skipped: boolean }[];
  /** Steps still to show, in order. Empty once everything is settled. */
  pending: OnboardingStepKey[];
  complete: boolean;
  completed_at: string | null;
  prefill: { first_name: string | null; last_name: string | null; email: string | null };
  photo_url: string | null;
  deletion_pending: boolean;
}

/** Keyed by account: the cache must not hand one account's answer to the next sign-in on this device. */
export const candidateOnboardingQueryKey = (userId: string | undefined) => ["candidate-onboarding", userId ?? null] as const;

/** Allowed photo types and size, same as the API (CandidateOnboardingController). */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** Same rule as the API's NAME_PATTERN: letters of any script, joined by spaces, hyphens, apostrophes or dots. */
const NAME_PATTERN = /^[\p{L}\p{M}]+(?:[ '’.-]+[\p{L}\p{M}]+)*\.?$/u;

export function isValidName(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 2 && trimmed.length <= 60 && NAME_PATTERN.test(trimmed);
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export const onboardingApi = {
  get: (token: string) => apiGet<OnboardingState>("/candidate/onboarding", token),
  saveName: (firstName: string, lastName: string, token: string) =>
    apiPut<OnboardingState>(
      "/candidate/onboarding/name",
      { first_name: firstName.trim().replace(/\s+/g, " "), last_name: lastName.trim().replace(/\s+/g, " ") },
      token,
    ),
  saveEmail: (email: string, token: string) =>
    apiPut<OnboardingState>("/candidate/onboarding/email", { email: email.trim() }, token),
  uploadPhoto: (file: File, token: string) => {
    const form = new FormData();
    form.append("photo", file);
    return apiPost<OnboardingState>("/candidate/profile/photo", form, token);
  },
  deletePhoto: (token: string) => apiDelete<OnboardingState>("/candidate/profile/photo", token),
  skipPhoto: (token: string) => apiPost<OnboardingState>("/candidate/onboarding/photo/skip", {}, token),
};
