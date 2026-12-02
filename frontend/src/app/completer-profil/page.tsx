'use client';

/*
 * "Complétez votre profil" — where a candidate lands after signing in while
 * their profile is not 100 % complete (see destinationForRole), and after the
 * last step of the profile wizard. Required sections still go through the
 * wizard first; this page shows the percentage and what is left, and the
 * candidate may carry on or go to their space.
 */

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { AuthShell } from '@/components/AuthShell';
import { Button } from '@/components/shared/Button';
import { LoadingState } from '@/components/amud/ui';
import { AvatarCompletionRing, CompletionBar, CompletionChecklist } from '@/components/ProfileCompletion';
import { REQUIRED_SECTION_TO_STEP } from '@/lib/candidateProfile';
import { missingSections } from '@/lib/profileCompletion';
import { useCandidateProfile } from '@/lib/useCandidateProfile';

const WHY = [
  { icon: 'visibility', key: 'completion_page_why_1' },
  { icon: 'work', key: 'completion_page_why_2' },
  { icon: 'task_alt', key: 'completion_page_why_3' },
] as const;

export default function CompleteProfilePage() {
  const router = useRouter();
  const { isLoading: authLoading } = useAuth();
  const { t } = useLanguage();
  const { data: profile, isLoading, isError } = useCandidateProfile();

  const completeness = profile?.completeness;
  const requiredStep = completeness ? REQUIRED_SECTION_TO_STEP[completeness.missing_required[0] ?? ''] : undefined;
  const finished = (completeness?.percent ?? 0) >= 100;

  useEffect(() => {
    if (requiredStep) router.replace(`/profile-creation?step=${requiredStep}`);
    else if (finished || isError) router.replace('/dashboard');
  }, [requiredStep, finished, isError, router]);

  if (authLoading || isLoading || !profile || !completeness || requiredStep || finished) {
    return (
      <main className="min-h-screen bg-surface p-6">
        <LoadingState label={t('loading')} />
      </main>
    );
  }

  const missing = missingSections(completeness);
  const next = missing[0];
  const initials = `${profile.first_name?.[0] ?? ''}${profile.last_name?.[0] ?? ''}`.toUpperCase();
  const hello = profile.first_name
    ? t('completion_page_hello').replace('{name}', profile.first_name)
    : t('completion_page_hello_fallback');
  const remaining =
    missing.length === 1
      ? t('completion_page_remaining_one')
      : t('completion_page_remaining_many').replace('{count}', String(missing.length));

  return (
    <AuthShell>
      <main data-testid="complete-profile-page" className="flex min-h-[100dvh] flex-col bg-surface lg:min-h-0">
        <div className="relative overflow-hidden bg-gradient-to-b from-primary-light via-surface to-surface px-6 pb-6 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-secondary-light opacity-70 blur-2xl" aria-hidden="true" />
          <div className="relative flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/images/logo-mark.png" alt="" className="h-7 w-7 object-contain" />
            <span className="text-sm font-extrabold text-primary-dark">Amud Skills</span>
          </div>

          <div className="relative mt-6 flex flex-col items-center text-center">
            <AvatarCompletionRing percent={completeness.percent} photoUrl={profile.photo_url} initials={initials} />
            {!profile.photo_url && (
              <Link
                href="/compte"
                className="mt-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold text-primary hover:bg-primary-light"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  photo_camera
                </span>
                {t('completion_add_photo')}
              </Link>
            )}
            <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-onSurface">{hello}</h1>
            <span className="mt-2 inline-flex items-center rounded-full bg-primary px-3 py-1 text-xs font-bold text-onPrimary">
              {remaining}
            </span>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-onSurface-variant">
              {t('completion_page_body').replace('{percent}', String(completeness.percent))}
            </p>
          </div>
        </div>

        <div className="flex-1 space-y-5 px-6 pb-44 lg:pb-6">
          <section className="rounded-card border border-outline-variant bg-surface-container-lowest p-5 shadow-soft">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-onSurface">{t('completion_page_title')}</h2>
              <span className="text-sm font-black tabular-nums text-primary">{completeness.percent}%</span>
            </div>
            <CompletionBar percent={completeness.percent} className="mt-3" />
            <CompletionChecklist completeness={completeness} />
          </section>

          <section className="rounded-card bg-surface-container-low p-5">
            <h2 className="text-sm font-extrabold text-onSurface">{t('completion_page_why')}</h2>
            <ul className="mt-3 space-y-3">
              {WHY.map(({ icon, key }) => (
                <li key={key} className="flex items-start gap-3 text-sm text-onSurface-variant">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-container-lowest text-primary shadow-soft">
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                      {icon}
                    </span>
                  </span>
                  <span className="pt-1.5">{t(key)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-outline-variant bg-surface-container-lowest px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-floating lg:static lg:max-w-none lg:border-t-0 lg:bg-transparent lg:pb-6 lg:pt-0 lg:shadow-none">
          {next && (
            <Button className="w-full" size="lg" onClick={() => router.push(next.meta.href)}>
              {t('completion_page_start').replace('{section}', t(next.meta.label))}
              <span className="material-symbols-outlined rtl:rotate-180" style={{ fontSize: 20 }}>
                arrow_forward
              </span>
            </Button>
          )}
          <Button variant="ghost" className="mt-2 w-full" onClick={() => router.replace('/dashboard')}>
            {t('completion_page_later')}
          </Button>
        </div>
      </main>
    </AuthShell>
  );
}
