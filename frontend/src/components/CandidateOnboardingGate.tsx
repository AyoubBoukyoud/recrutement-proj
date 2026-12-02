'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { Modal } from '@/components/ui';
import { Button } from '@/components/shared/Button';
import { ApiError } from '@/lib/api';
import { isCandidatePath } from '@/lib/protectedRoutes';
import { CANDIDATE_PROFILE_QUERY_KEY } from '@/lib/useCandidateProfile';
import {
  candidateOnboardingQueryKey,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  isValidEmail,
  isValidName,
  onboardingApi,
  type OnboardingState,
  type OnboardingStepKey,
} from '@/lib/candidateOnboarding';
import type { TranslationKey } from '@/lib/i18n';

/** Help must stay reachable while a candidate is stuck, as in the candidate layout. */
const SUPPORT_PATHS = ['/reclamation', '/faq'];

/**
 * « Complétez votre compte » : juste après la connexion (et la confirmation
 * du numéro), un candidat à qui il manque son nom ou son e-mail les donne ici,
 * une étape à la fois, puis peut ajouter une photo ou la remettre à plus tard.
 * Seules les étapes manquantes sont montrées ; l'état vit côté serveur
 * (GET /candidate/onboarding), donc rien ne se répète d'un appareil à l'autre.
 *
 * La fenêtre ne se ferme pas tant qu'une étape obligatoire manque : pas de
 * croix, ni Échap, ni clic à côté. Elle laisse passer un emprunt de session
 * par un administrateur, un compte en attente de suppression, et les pages
 * d'aide.
 */
export function CandidateOnboardingGate() {
  const { user, token, isLoading, impersonator } = useAuth();
  const pathname = usePathname();

  const eligible =
    !isLoading &&
    !!user &&
    !!token &&
    !impersonator &&
    user.role === 'candidate' &&
    user.phoneVerified !== false &&
    isCandidatePath(pathname) &&
    !SUPPORT_PATHS.includes(pathname);

  const query = useQuery({
    queryKey: candidateOnboardingQueryKey(user?.id),
    queryFn: () => onboardingApi.get(token as string),
    enabled: eligible,
    staleTime: Infinity,
    // Hors ligne ou API indisponible, on ne bloque pas l'app sur une erreur :
    // la fenêtre réapparaîtra au prochain chargement réussi.
    retry: 1,
  });

  const state = query.data;
  const open = eligible && !!state && !state.complete && !state.deletion_pending && state.pending.length > 0;

  if (!open || !state || !token) return null;

  return <OnboardingModal state={state} token={token} userId={user?.id} />;
}

function OnboardingModal({ state, token, userId }: { state: OnboardingState; token: string; userId: string | undefined }) {
  const { t } = useLanguage();
  const { updateUser } = useAuth();
  const queryClient = useQueryClient();
  const containerRef = useRef<HTMLDivElement>(null);

  // The steps shown when the modal opened, so the progress does not shrink as they are done.
  const [shownSteps] = useState<OnboardingStepKey[]>(state.pending);
  const current = state.pending[0];
  const index = Math.max(0, shownSteps.indexOf(current));
  const total = Math.max(shownSteps.length, index + 1);

  // Le fond ne défile pas sous une fenêtre qu'on ne peut pas fermer.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const advance = (next: OnboardingState) => {
    queryClient.setQueryData(candidateOnboardingQueryKey(userId), next);
  };

  // Échap ne ferme rien, et Tab reste dans la fenêtre.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key !== 'Tab' || !containerRef.current) return;
    const focusable = Array.from(
      containerRef.current.querySelectorAll<HTMLElement>('input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => !el.hasAttribute('hidden'));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <Modal open title={t('onboarding_title')}>
      <div ref={containerRef} onKeyDown={onKeyDown} data-testid="candidate-onboarding">
        <ProgressDots index={index} total={total} label={t('onboarding_progress').replace('{current}', String(index + 1)).replace('{total}', String(total))} />
        {current === 'name' && (
          <NameStep
            key="name"
            state={state}
            token={token}
            onSaved={(next, name) => {
              updateUser({ name });
              void queryClient.invalidateQueries({ queryKey: CANDIDATE_PROFILE_QUERY_KEY });
              advance(next);
            }}
          />
        )}
        {current === 'email' && (
          <EmailStep
            key="email"
            token={token}
            onSaved={(next, email) => {
              updateUser({ email });
              advance(next);
            }}
          />
        )}
        {current === 'photo' && (
          <PhotoStep
            key="photo"
            token={token}
            onSaved={(next) => {
              void queryClient.invalidateQueries({ queryKey: CANDIDATE_PROFILE_QUERY_KEY });
              advance(next);
            }}
          />
        )}
      </div>
    </Modal>
  );
}

function ProgressDots({ index, total, label }: { index: number; total: number; label: string }) {
  return (
    <div className="mb-5">
      <div className="flex gap-1.5" aria-hidden="true">
        {Array.from({ length: total }).map((_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= index ? 'bg-primary' : 'bg-surface-container-high'}`} />
        ))}
      </div>
      <p className="mt-2 text-[11px] font-bold uppercase tracking-widest text-onSurface-variant">{label}</p>
    </div>
  );
}

function StepHeading({ title, body }: { title: string; body: string }) {
  return (
    <div className="mb-5">
      <h3 className="text-xl font-extrabold leading-tight text-primary">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-onSurface-variant">{body}</p>
    </div>
  );
}

function TextInput({
  id,
  label,
  value,
  onChange,
  error,
  autoFocus,
  ...rest
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  autoFocus?: boolean;
  type?: string;
  autoComplete?: string;
  inputMode?: 'email' | 'text';
}) {
  return (
    <div className="mb-4 space-y-1.5">
      <label htmlFor={id} className="block text-[10px] font-bold uppercase tracking-widest text-onSurface-variant">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        autoFocus={autoFocus}
        maxLength={255}
        className={`h-12 w-full rounded-pillar border bg-surface-container-lowest px-4 text-base font-semibold text-onSurface shadow-sm outline-none transition-all placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary-light ${
          error ? 'border-error' : 'border-outline-variant'
        }`}
        {...rest}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}

function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mb-4 rounded-pillar bg-error-light p-3 text-xs font-medium text-error">
      {children}
    </p>
  );
}

/** Validation messages from a Laravel 422, by field. */
function fieldErrors(error: unknown): Record<string, string[]> {
  if (error instanceof ApiError && error.status === 422) {
    return (error.payload.errors as Record<string, string[]> | undefined) ?? {};
  }
  return {};
}

function failureKey(error: unknown): TranslationKey {
  if (error instanceof ApiError && error.isNetworkFailure) return 'otp_error_network';
  return 'onboarding_error_generic';
}

function NameStep({
  state,
  token,
  onSaved,
}: {
  state: OnboardingState;
  token: string;
  onSaved: (next: OnboardingState, name: string) => void;
}) {
  const { t } = useLanguage();
  const [firstName, setFirstName] = useState(state.prefill.first_name ?? '');
  const [lastName, setLastName] = useState(state.prefill.last_name ?? '');
  const [errors, setErrors] = useState<{ first?: boolean; last?: boolean }>({});
  const [failure, setFailure] = useState<TranslationKey | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const invalid = { first: !isValidName(firstName), last: !isValidName(lastName) };
    setErrors(invalid);
    setFailure(null);
    if (invalid.first || invalid.last) return;

    setSaving(true);
    try {
      const next = await onboardingApi.saveName(firstName, lastName, token);
      onSaved(next, `${firstName.trim()} ${lastName.trim()}`.replace(/\s+/g, ' '));
    } catch (error) {
      const fields = fieldErrors(error);
      if (fields.first_name || fields.last_name) {
        setErrors({ first: !!fields.first_name, last: !!fields.last_name });
      } else {
        setFailure(failureKey(error));
      }
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <StepHeading title={t('onboarding_name_title')} body={t('onboarding_name_body')} />
      {failure && <FormError>{t(failure)}</FormError>}
      <TextInput
        id="onboarding-first-name"
        label={t('onboarding_first_name')}
        value={firstName}
        onChange={(v) => {
          setFirstName(v);
          setErrors((e) => ({ ...e, first: false }));
        }}
        error={errors.first ? t('onboarding_name_error') : null}
        autoComplete="given-name"
        autoFocus
      />
      <TextInput
        id="onboarding-last-name"
        label={t('onboarding_last_name')}
        value={lastName}
        onChange={(v) => {
          setLastName(v);
          setErrors((e) => ({ ...e, last: false }));
        }}
        error={errors.last ? t('onboarding_name_error') : null}
        autoComplete="family-name"
      />
      <Button type="submit" size="lg" className="mt-2 w-full" disabled={saving}>
        {saving ? t('onboarding_saving') : t('onboarding_continue')}
      </Button>
    </form>
  );
}

function EmailStep({ token, onSaved }: { token: string; onSaved: (next: OnboardingState, email: string) => void }) {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<TranslationKey | null>(null);
  const [failure, setFailure] = useState<TranslationKey | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setFailure(null);
    if (!isValidEmail(email)) {
      setError('onboarding_email_error_invalid');
      return;
    }

    setSaving(true);
    try {
      const next = await onboardingApi.saveEmail(email, token);
      onSaved(next, email.trim().toLowerCase());
    } catch (err) {
      const messages = fieldErrors(err).email;
      if (messages) {
        setError(messages.some((m) => /taken|already/i.test(m)) ? 'onboarding_email_error_taken' : 'onboarding_email_error_invalid');
      } else {
        setFailure(failureKey(err));
      }
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <StepHeading title={t('onboarding_email_title')} body={t('onboarding_email_body')} />
      {failure && <FormError>{t(failure)}</FormError>}
      <TextInput
        id="onboarding-email"
        label={t('onboarding_email_label')}
        value={email}
        onChange={(v) => {
          setEmail(v);
          setError(null);
        }}
        error={error ? t(error) : null}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoFocus
      />
      <Button type="submit" size="lg" className="mt-2 w-full" disabled={saving}>
        {saving ? t('onboarding_saving') : t('onboarding_continue')}
      </Button>
    </form>
  );
}

function PhotoStep({ token, onSaved }: { token: string; onSaved: (next: OnboardingState) => void }) {
  const { t } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [busy, setBusy] = useState<'upload' | 'skip' | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pick = (picked: File | undefined) => {
    setError(null);
    if (!picked) return;
    if (!(PHOTO_TYPES as readonly string[]).includes(picked.type)) {
      setError('onboarding_photo_error_type');
      return;
    }
    if (picked.size > PHOTO_MAX_BYTES) {
      setError('onboarding_photo_error_size');
      return;
    }
    setFile(picked);
  };

  const run = async (action: 'upload' | 'skip') => {
    setError(null);
    setBusy(action);
    try {
      const next = action === 'upload' && file ? await onboardingApi.uploadPhoto(file, token) : await onboardingApi.skipPhoto(token);
      onSaved(next);
    } catch (err) {
      const messages = fieldErrors(err).photo;
      setError(messages ? (messages.some((m) => /kilobytes|greater/i.test(m)) ? 'onboarding_photo_error_size' : 'onboarding_photo_error_type') : failureKey(err));
      setBusy(null);
    }
  };

  return (
    <div>
      <StepHeading title={t('onboarding_photo_title')} body={t('onboarding_photo_body')} />
      {error && <FormError>{t(error)}</FormError>}

      <div className="mb-5 flex flex-col items-center gap-3">
        <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-outline-variant bg-surface-container-low">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
            <img src={preview} alt={t('account_photo_alt')} className="h-full w-full object-cover" />
          ) : (
            <span className="material-symbols-outlined text-outline" aria-hidden="true" style={{ fontSize: 48 }}>
              person
            </span>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={PHOTO_TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="onboarding-photo-input"
          onChange={(event) => {
            pick(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <Button variant="outline" size="sm" className="!border-outline" disabled={busy !== null} onClick={() => inputRef.current?.click()}>
          <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 18 }}>
            photo_camera
          </span>
          {file ? t('onboarding_photo_change') : t('onboarding_photo_choose')}
        </Button>
      </div>

      <Button size="lg" className="w-full" disabled={!file || busy !== null} onClick={() => void run('upload')}>
        {busy === 'upload' ? t('onboarding_saving') : t('onboarding_photo_save')}
      </Button>
      <Button variant="ghost" size="lg" className="mt-2 w-full" disabled={busy !== null} onClick={() => void run('skip')}>
        {busy === 'skip' ? t('onboarding_saving') : t('onboarding_photo_skip')}
      </Button>
      <p className="mt-3 text-center text-xs text-onSurface-variant">{t('onboarding_photo_later_hint')}</p>
    </div>
  );
}
