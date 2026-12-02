/*
 * Profile completion in the admin console: a meter for list rows, a panel
 * with every section for a candidate's page, and the platform-wide
 * breakdown for the dashboard. Same server figures as the candidate sees
 * (App\Services\ProfileCompleteness), admin palette and French labels.
 */

import Link from 'next/link';

export type AdminCompletenessSection = { key: string; complete: boolean; required: boolean };
export type AdminCompleteness = {
  sections: AdminCompletenessSection[];
  completed: number;
  total: number;
  percent: number;
  missing_required: string[];
};
export type CompletionDistribution = { average: number; complete: number; advanced: number; started: number; total: number };

export const SECTION_LABELS: Record<string, { label: string; icon: string }> = {
  personal: { label: 'Informations personnelles', icon: 'person' },
  education: { label: 'Formation', icon: 'school' },
  languages: { label: 'Langues', icon: 'translate' },
  availability: { label: 'Disponibilité', icon: 'event_available' },
  consents: { label: 'Consentements', icon: 'verified_user' },
  cv: { label: 'CV', icon: 'description' },
  certificates: { label: 'Diplômes et certificats', icon: 'workspace_premium' },
  video: { label: 'Vidéo de présentation', icon: 'videocam' },
};

/** Red under 50 %, amber until complete, green at 100 %. */
function tone(percent: number) {
  if (percent >= 100) return { bar: 'bg-success', text: 'text-success' };
  if (percent >= 50) return { bar: 'bg-amud-tertiary', text: 'text-amud-tertiary' };
  return { bar: 'bg-amud-primary', text: 'text-amud-primary' };
}

export function CompletionMeter({ percent, className = '' }: { percent: number; className?: string }) {
  const t = tone(percent);
  return (
    <div className={`flex items-center gap-2 ${className}`} title={`Profil complété à ${percent} %`}>
      <div className="h-2 w-20 overflow-hidden rounded-full bg-amud-surface-container-high" aria-hidden="true">
        <div className={`h-full rounded-full ${t.bar}`} style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
      </div>
      <span className={`w-10 text-right text-label-md font-semibold tabular-nums ${t.text}`}>{percent}%</span>
    </div>
  );
}

/** The candidate page's panel: big percentage, bar, then every section. */
export function CompletionPanel({ completeness }: { completeness: AdminCompleteness }) {
  const t = tone(completeness.percent);
  const sections = [...completeness.sections].sort((a, b) => Number(b.required) - Number(a.required));

  return (
    <div data-testid="admin-completion-panel" className="rounded-xl border border-amud-outline-variant/30 bg-amud-surface-container-lowest p-lg">
      <div className="flex items-start justify-between gap-md">
        <div>
          <h3 className="text-title-lg text-amud-on-surface">Complétion du profil</h3>
          <p className="mt-0.5 text-label-md text-amud-on-surface-variant">
            {completeness.completed} étapes sur {completeness.total}
          </p>
        </div>
        <span className={`text-headline-md font-bold tabular-nums ${t.text}`}>{completeness.percent}%</span>
      </div>
      <div className="mt-md flex h-2.5 gap-1" aria-hidden="true">
        {sections.map((section) => (
          <span key={section.key} className={`flex-1 rounded-full ${section.complete ? t.bar : 'bg-amud-surface-container-high'}`} />
        ))}
      </div>
      {completeness.missing_required.length > 0 ? (
        <p className="mt-md rounded-lg bg-amud-error-container px-md py-sm text-label-md text-amud-on-error-container">
          {completeness.missing_required.length === 1 ? 'Une étape obligatoire manque' : `${completeness.missing_required.length} étapes obligatoires manquent`} : le dossier ne peut pas être soumis.
        </p>
      ) : null}
      <ul className="mt-md flex flex-col gap-1">
        {sections.map((section) => {
          const meta = SECTION_LABELS[section.key] ?? { label: section.key, icon: 'radio_button_unchecked' };
          return (
            <li key={section.key} className="flex items-center gap-sm rounded-lg px-1 py-1.5">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                  section.complete ? 'bg-success-light text-success' : 'bg-amud-surface-container text-amud-outline'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">{section.complete ? 'check' : meta.icon}</span>
              </span>
              <span className={`flex-1 text-body-md ${section.complete ? 'text-amud-on-surface' : 'text-amud-on-surface-variant'}`}>{meta.label}</span>
              {!section.complete ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-label-sm ${
                    section.required ? 'bg-amud-error-container text-amud-on-error-container' : 'bg-amud-tertiary-fixed text-amud-on-tertiary-fixed'
                  }`}
                >
                  {section.required ? 'Obligatoire' : 'Facultatif'}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Dashboard card: average completion and how many candidates sit in each band. */
export function CompletionDistributionCard({ distribution }: { distribution: CompletionDistribution }) {
  const { total } = distribution;
  const bands = [
    { key: 'complete', label: 'Complet (100 %)', value: distribution.complete, bar: 'bg-success' },
    { key: 'advanced', label: 'Bien avancé (50–99 %)', value: distribution.advanced, bar: 'bg-amud-tertiary' },
    { key: 'started', label: 'À compléter (< 50 %)', value: distribution.started, bar: 'bg-amud-primary' },
  ];

  return (
    <section
      data-testid="admin-completion-distribution"
      className="rounded-card border border-outline-variant bg-surface-container-lowest p-5 shadow-soft"
      aria-label="Complétion des profils candidats"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-bold">Complétion des profils candidats</h2>
          <p className="helper-text mt-0.5">Toutes les étapes, obligatoires et facultatives</p>
        </div>
        <div className="sm:text-right">
          <p className="text-3xl font-bold tabular-nums">{distribution.average}%</p>
          <p className="helper-text">moyenne sur {total} candidat{total > 1 ? 's' : ''}</p>
        </div>
      </div>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-amud-surface-container-high" aria-hidden="true">
        {total > 0 &&
          bands.map((band) =>
            band.value > 0 ? <span key={band.key} className={`h-full ${band.bar}`} style={{ width: `${(band.value / total) * 100}%` }} /> : null,
          )}
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-3">
        {bands.map((band) => (
          <li key={band.key} className="flex items-center gap-2 rounded-lg bg-surface-container-low px-3 py-2">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${band.bar}`} />
            <span className="flex-1 text-[13px] text-on-surface-variant">{band.label}</span>
            <span className="text-sm font-bold tabular-nums">{band.value}</span>
          </li>
        ))}
      </ul>
      <Link href="/admin/candidats" className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
        Voir les candidats
        <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
      </Link>
    </section>
  );
}
