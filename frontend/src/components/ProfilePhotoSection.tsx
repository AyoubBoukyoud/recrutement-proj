'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/shared/Button';
import { ApiError } from '@/lib/api';
import { CANDIDATE_PROFILE_QUERY_KEY } from '@/lib/useCandidateProfile';
import {
  candidateOnboardingQueryKey,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  onboardingApi,
  type OnboardingState,
} from '@/lib/candidateOnboarding';
import type { TranslationKey } from '@/lib/i18n';

/**
 * « Mon compte » : ajouter, changer ou retirer la photo de profil — y compris
 * celle remise à plus tard dans la fenêtre « Complétez votre compte ». Même
 * requête que cette fenêtre, donc les deux restent d'accord.
 */
export function ProfilePhotoSection() {
  const { token, user } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<TranslationKey | null>(null);

  const state = useQuery({
    queryKey: candidateOnboardingQueryKey(user?.id),
    queryFn: () => onboardingApi.get(token as string),
    enabled: Boolean(token),
    // The photo URL is signed for 10 minutes: fetch a fresh one on every visit.
    refetchOnMount: 'always',
  });

  const settle = (next: OnboardingState) => {
    queryClient.setQueryData(candidateOnboardingQueryKey(user?.id), next);
    void queryClient.invalidateQueries({ queryKey: CANDIDATE_PROFILE_QUERY_KEY });
  };
  const onError = (err: unknown) => {
    if (err instanceof ApiError && err.isNetworkFailure) setError('otp_error_network');
    else if (err instanceof ApiError && err.status === 422) setError('onboarding_photo_error_type');
    else setError('onboarding_error_generic');
  };

  const upload = useMutation({
    mutationFn: (file: File) => onboardingApi.uploadPhoto(file, token as string),
    onSuccess: settle,
    onError,
  });
  const remove = useMutation({
    mutationFn: () => onboardingApi.deletePhoto(token as string),
    onSuccess: settle,
    onError,
  });

  const pick = (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return setError('onboarding_photo_error_type');
    if (file.size > PHOTO_MAX_BYTES) return setError('onboarding_photo_error_size');
    upload.mutate(file);
  };

  const photoUrl = state.data?.photo_url ?? null;
  const busy = upload.isPending || remove.isPending;

  return (
    <section className="rounded-xl border border-outline-variant p-5" data-testid="profile-photo-section">
      <h2 className="font-bold">{t('account_photo_title')}</h2>
      <p className="mt-1 text-sm text-onSurface-variant">{t('account_photo_hint')}</p>
      <div className="mt-4 flex items-center gap-4">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-outline-variant bg-surface-container-low">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from the API
            <img src={photoUrl} alt={t('account_photo_alt')} className="h-full w-full object-cover" />
          ) : (
            <span className="material-symbols-outlined text-outline" aria-hidden="true" style={{ fontSize: 36 }}>
              person
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={PHOTO_TYPES.join(',')}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="account-photo-input"
            onChange={(event) => {
              pick(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <Button variant="outline" size="sm" className="!border-outline" disabled={busy || state.isLoading} onClick={() => inputRef.current?.click()}>
            {upload.isPending ? t('onboarding_saving') : photoUrl ? t('account_photo_change') : t('account_photo_add')}
          </Button>
          {photoUrl && (
            <Button variant="destructive-ghost" size="sm" disabled={busy} onClick={() => remove.mutate()}>
              {t('account_photo_remove')}
            </Button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-error">
          {t(error)}
        </p>
      )}
    </section>
  );
}
