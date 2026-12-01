'use client';

// Confirmation du numéro de mobile, obligatoire pour tout compte. Un compte
// ouvert avec Google (ou dont le numéro n'a jamais été confirmé) arrive ici
// après sa connexion, et y est renvoyé par PhoneVerificationGate tant que ce
// n'est pas fait : l'API lui refuse tout le reste (EnsurePhoneIsVerified).

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useProfile } from '@/context/ProfileContext';
import { useLanguage } from '@/context/LanguageContext';
import { AuthShell } from '@/components/AuthShell';
import { AuthBrandBanner } from '@/components/AuthBrandPanel';
import { Button } from '@/components/shared/Button';
import { CountryPicker } from '@/components/shared/CountryPicker';
import { ApiError } from '@/lib/api';
import { accountApi } from '@/lib/candidateAccount';
import { DEFAULT_COUNTRY, countryByIso, detectCountry } from '@/lib/countries';
import { toInternationalPhone } from '@/lib/phoneNumber';
import { destinationForRole } from '@/lib/roleDestination';
import type { TranslationKey } from '@/lib/i18n';

const DEFAULT_RESEND_SECONDS = 60;

/** Même lecture des refus que l'écran OTP, à partir de la réponse Laravel. */
function failureKey(error: unknown): TranslationKey {
  if (!(error instanceof ApiError)) return 'error_generic';
  if (error.isNetworkFailure) return 'otp_error_network';

  const errors = (error.payload.errors ?? {}) as Record<string, string[]>;
  if ((errors.phone ?? []).some((message) => /already belongs/i.test(message))) return 'verify_phone_error_taken';
  if (errors.phone) return 'phone_error_invalid';

  switch (error.payload.reason) {
    case 'expired':
    case 'not_requested':
      return 'otp_error_expired';
    case 'invalid':
      return 'otp_error_invalid';
    case 'too_many_attempts':
      return 'otp_error_too_many_attempts';
    case 'cooldown':
    case 'send_limit':
      return 'otp_error_throttled';
  }

  if (errors.code) return 'otp_error_invalid';
  if (error.status === 429) return 'otp_error_throttled';
  if (error.status === 502 || error.status === 503) return 'otp_error_delivery';
  return 'error_generic';
}

export default function VerifyPhonePage() {
  const router = useRouter();
  const { user, token, isLoading, impersonator, updateUser, adoptSession, logout } = useAuth();
  const { getIncompleteStep } = useProfile();
  const { t } = useLanguage();

  const [stage, setStage] = useState<'phone' | 'code'>('phone');
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Le numéro appartenait déjà à un compte : la session a basculé dessus.
  const [mergedDestination, setMergedDestination] = useState<string | null>(null);
  // Posé dès la confirmation, pour que l'effet ci-dessous ne double pas la redirection.
  const done = useRef(false);
  const prefilled = useRef(false);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);

  const countryCode = countryByIso(country).dial;
  const hasExistingNumber = !!user?.phone;

  // Pas de session : rien à confirmer. Numéro déjà confirmé (ou session
  // empruntée) : direction l'espace du rôle.
  useEffect(() => {
    if (isLoading || done.current) return;
    if (!user || !token) {
      router.replace('/auth-phone');
      return;
    }
    if (user.phoneVerified !== false || impersonator) {
      router.replace(destinationForRole(user.role, getIncompleteStep()));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, user, token, impersonator]);

  // Un numéro déjà inscrit sur le compte (jamais confirmé) est proposé tel quel.
  useEffect(() => {
    if (prefilled.current || !user?.phone) return;
    prefilled.current = true;
    setPhone(user.phone);
    const typed = detectCountry(user.phone, DEFAULT_COUNTRY);
    if (typed) setCountry(typed.iso);
  }, [user?.phone]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  useEffect(() => {
    if (stage === 'code') codeInputRef.current?.focus();
  }, [stage]);

  const changePhone = (value: string) => {
    setPhone(value);
    setError(null);
    const typed = detectCountry(value, country);
    if (typed && typed.iso !== country) setCountry(typed.iso);
  };

  const chooseCountry = (iso: string) => {
    setCountry(iso);
    if (/^\s*(\+|00)/.test(phone)) setPhone('');
    phoneInputRef.current?.focus();
  };

  const sendCode = async (target: string) => {
    if (!token) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await accountApi.requestPhone(target, token);
      setSentTo(target);
      setDebugCode(result.debug_otp_code ?? null);
      setSecondsLeft(result.resend_available_in ?? DEFAULT_RESEND_SECONDS);
      setCode('');
      setStage('code');
    } catch (failure) {
      setError(t(failureKey(failure)));
      if (failure instanceof ApiError && failure.retryAfter) setSecondsLeft(failure.retryAfter);
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitPhone = () => {
    const fullPhone = toInternationalPhone(phone, countryCode);
    if (!/^\+[1-9]\d{7,14}$/.test(fullPhone)) {
      setError(t('phone_error_invalid'));
      return;
    }
    void sendCode(fullPhone);
  };

  const submitCode = async () => {
    if (!token || code.length !== 6) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await accountApi.confirmPhone(sentTo, code, token);
      done.current = true;

      if (result.account_switched) {
        const session = adoptSession(result);
        if (session.ok) {
          setMergedDestination(destinationForRole(session.role, getIncompleteStep()));
        }
        return;
      }

      updateUser({ phone: result.user.phone, phoneVerified: true });
      if (user) router.replace(destinationForRole(user.role, getIncompleteStep()));
    } catch (failure) {
      setError(t(failureKey(failure)));
      setCode('');
      codeInputRef.current?.focus();
    } finally {
      setIsSubmitting(false);
    }
  };

  const signOut = () => {
    logout();
    router.replace('/auth-phone');
  };

  const errorBanner = error && (
    <div role="alert" className="mb-4 flex items-center gap-2 rounded-pillar bg-error-light p-3 text-xs font-medium text-error">
      <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 16 }}>
        error
      </span>
      {error}
    </div>
  );

  if (mergedDestination) {
    return (
      <AuthShell split>
        <main id="main-content" tabIndex={-1} className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-10 text-center outline-none">
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-surface-container-low text-primary shadow-subtle">
            <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 44 }}>
              how_to_reg
            </span>
          </div>
          <h1 className="mb-2 text-2xl font-extrabold text-onSurface">{t('verify_phone_merged_title')}</h1>
          <p className="mx-auto mb-8 max-w-[320px] text-sm leading-relaxed text-onSurface-variant">{t('verify_phone_merged_body')}</p>
          <Button size="lg" onClick={() => router.replace(mergedDestination)} className="w-full max-w-[340px] shadow-sm">
            {t('verify_phone_continue_cta')}
          </Button>
        </main>
      </AuthShell>
    );
  }

  if (isLoading || !user || !token || user.phoneVerified !== false) {
    return (
      <AuthShell>
        <main id="main-content" className="flex min-h-screen items-center justify-center">
          <span aria-hidden="true" className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </main>
      </AuthShell>
    );
  }

  return (
    <AuthShell split>
      <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <AuthBrandBanner />

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-6 lg:max-w-[440px] lg:justify-center lg:px-0 lg:py-24">
          {user.email && (
            <p className="mb-4 flex items-center gap-2 text-xs font-semibold text-onSurface-variant">
              <span className="material-symbols-outlined text-primary" aria-hidden="true" style={{ fontSize: 18 }}>
                account_circle
              </span>
              <span className="break-all">{user.email}</span>
            </p>
          )}

          {stage === 'phone' ? (
            <form
              id="verify-phone-form"
              onSubmit={(event) => {
                event.preventDefault();
                submitPhone();
              }}
            >
              <div className="mb-6">
                <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight text-primary lg:text-[2rem]">
                  {t('verify_phone_title')}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-onSurface-variant">
                  {hasExistingNumber ? t('verify_phone_existing_subtitle') : t('verify_phone_subtitle')}
                </p>
              </div>

              <div className="mb-2 space-y-2">
                <label htmlFor="verify-phone-number" className="block text-[10px] font-bold uppercase tracking-widest text-onSurface-variant">
                  {t('phone_field_label')}
                </label>
                <div className="flex h-14 items-center gap-2 rounded-pillar border border-outline-variant bg-surface-container-lowest px-4 shadow-sm transition-all focus-within:border-primary focus-within:ring-2 focus-within:ring-primary-light">
                  <span className="material-symbols-outlined text-primary" style={{ fontSize: 20 }} aria-hidden="true">
                    phone
                  </span>
                  <CountryPicker value={country} onChange={chooseCountry} label={t('phone_country_label')} />
                  <div className="h-6 w-px bg-outline-variant" aria-hidden="true" />
                  <input
                    ref={phoneInputRef}
                    id="verify-phone-number"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    autoFocus
                    value={phone}
                    onChange={(event) => changePhone(event.target.value)}
                    placeholder={country === 'MA' ? '6 12 34 56 78' : t('phone_number_placeholder')}
                    className="min-w-0 flex-1 border-none bg-transparent p-0 text-base font-semibold text-onSurface placeholder:text-outline outline-none focus:ring-0"
                  />
                </div>
              </div>
              <p className="mb-6 text-[11px] leading-normal text-onSurface-variant">{t('phone_field_hint')}</p>

              {errorBanner}

              <Button
                type="submit"
                size="lg"
                fullWidth
                disabled={isSubmitting || !phone.trim() || secondsLeft > 0}
                isLoading={isSubmitting}
                loadingLabel={t('phone_sending')}
                className="shadow-sm"
              >
                {isSubmitting
                  ? t('phone_sending')
                  : secondsLeft > 0
                    ? `${t('verify_phone_send_cta')} (${secondsLeft}s)`
                    : t('verify_phone_send_cta')}
              </Button>
            </form>
          ) : (
            <form
              id="verify-code-form"
              onSubmit={(event) => {
                event.preventDefault();
                void submitCode();
              }}
            >
              <div className="mb-6">
                <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight text-primary lg:text-[2rem]">
                  {t('otp_title')}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-onSurface-variant">
                  {debugCode ? t('otp_local_subtitle_prefix') : t('verify_phone_code_title')}{' '}
                  <span dir="ltr" className="font-bold text-primary">{sentTo}</span>
                </p>
              </div>

              {debugCode && (
                <div role="status" className="mb-4 flex flex-col items-center gap-1 rounded-pillar border border-primary/30 bg-primary-light px-5 py-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-onSurface-variant">{t('otp_local_code_label')}</span>
                  <span className="font-mono text-2xl font-bold tracking-[0.3em] text-primary">{debugCode}</span>
                </div>
              )}

              <label htmlFor="verify-phone-code" className="sr-only">
                {t('otp_title')}
              </label>
              <input
                ref={codeInputRef}
                id="verify-phone-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                disabled={isSubmitting}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                  setError(null);
                }}
                placeholder="••••••"
                className="mb-4 h-14 w-full rounded-pillar border border-outline-variant bg-surface-container-lowest text-center font-mono text-2xl font-extrabold tracking-[0.5em] text-primary shadow-sm outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              />

              {errorBanner}

              <Button
                type="submit"
                size="lg"
                fullWidth
                disabled={isSubmitting || code.length !== 6}
                isLoading={isSubmitting}
                loadingLabel={t('otp_verifying')}
                className="shadow-sm"
              >
                {t('verify_phone_confirm_cta')}
              </Button>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="link"
                  size="sm"
                  onClick={() => {
                    setStage('phone');
                    setError(null);
                  }}
                >
                  {t('verify_phone_change_number')}
                </Button>
                <Button variant="link" size="sm" disabled={secondsLeft > 0 || isSubmitting} onClick={() => void sendCode(sentTo)}>
                  {secondsLeft > 0 ? `${t('otp_resend_cta')} (${secondsLeft}s)` : t('otp_resend_cta')}
                </Button>
              </div>
            </form>
          )}

          <div className="mt-8 border-t border-outline-variant pt-4 pb-10 lg:pb-0">
            <Button variant="ghost" size="md" fullWidth onClick={signOut}>
              {t('logout')}
            </Button>
          </div>
        </div>
      </main>
    </AuthShell>
  );
}
