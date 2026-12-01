import axios from 'axios';

/**
 * The parts of a failed API call a screen might want to show.
 *
 * The auth endpoints answer with more than a message: a refused resend carries
 * the seconds left, and a wrong code carries how many guesses remain. Showing
 * "something went wrong" over the top of that would throw away the only
 * information that tells the candidate what to do next.
 */
export type ApiError = {
  status: number | null;
  /** Server-worded message, already suitable for display. */
  message: string | null;
  /** OTP failure kind: cooldown, send_limit, invalid, expired, too_many_attempts… */
  reason: string | null;
  retryAfter: number | null;
  attemptsRemaining: number | null;
  /** True when nothing reached the server — usually the phone being offline. */
  offline: boolean;
};

export function parseApiError(error: unknown): ApiError {
  const empty: ApiError = {
    status: null,
    message: null,
    reason: null,
    retryAfter: null,
    attemptsRemaining: null,
    offline: false,
  };

  if (!axios.isAxiosError(error)) return empty;
  if (!error.response) return { ...empty, offline: true };

  const data = error.response.data as Record<string, unknown> | undefined;

  // Laravel validation errors nest the useful sentence one level down.
  const validation = data?.errors as Record<string, string[]> | undefined;
  const firstValidation = validation ? Object.values(validation)[0]?.[0] : undefined;

  return {
    status: error.response.status,
    message: firstValidation ?? (typeof data?.message === 'string' ? data.message : null),
    reason: typeof data?.reason === 'string' ? data.reason : null,
    retryAfter: numberOrNull(data?.retry_after) ?? numberOrNull(error.response.headers?.['retry-after']),
    attemptsRemaining: numberOrNull(data?.attempts_remaining),
    offline: false,
  };
}

function numberOrNull(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
