'use client';

/*
 * Profile completion, as the candidate sees it: a ring (around their photo on
 * the profile page, on its own on the "complete your profile" page) and a
 * card listing what is left, each line linking to where it is filled in.
 * Everything is derived from `completeness` (ProfileCompleteness on the
 * server), so every screen shows the same figure.
 */

import { useEffect, useId, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import type { ProfileCompleteness } from '@/lib/candidateProfile';
import { completionSections, missingSections, type CompletionSection } from '@/lib/profileCompletion';

/** Starts at 0 and eases to the value, so the ring and bar fill in when they appear. */
function useAnimatedPercent(percent: number): number {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(Math.max(0, Math.min(100, percent))));
    return () => cancelAnimationFrame(frame);
  }, [percent]);
  return shown;
}

export function CompletionRing({
  percent,
  size = 160,
  stroke = 12,
  children,
  label,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
  label: string;
}) {
  const gradientId = useId();
  const shown = useAnimatedPercent(percent);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const complete = percent >= 100;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={label}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={complete ? 'var(--success)' : 'var(--primary)'} />
            <stop offset="100%" stopColor={complete ? 'var(--success)' : 'var(--secondary)'} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-high)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - shown / 100)}
          className="transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="relative flex items-center justify-center">{children}</div>
    </div>
  );
}

/** The candidate's photo (or initials) inside the completion ring, with the percentage underneath. */
export function AvatarCompletionRing({
  percent,
  photoUrl,
  initials,
  size = 148,
}: {
  percent: number;
  photoUrl?: string | null;
  initials: string;
  size?: number;
}) {
  const { t } = useLanguage();
  const inner = size - 30;
  const complete = percent >= 100;

  return (
    <div className="relative inline-flex flex-col items-center">
      <CompletionRing percent={percent} size={size} stroke={8} label={t('completion_title')}>
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived private URL
          <img src={photoUrl} alt="" className="rounded-full object-cover" style={{ width: inner, height: inner }} />
        ) : (
          <span
            className="flex items-center justify-center rounded-full bg-primary-light text-4xl font-black text-primary"
            style={{ width: inner, height: inner }}
          >
            {initials || '?'}
          </span>
        )}
      </CompletionRing>
      <span
        className={`relative z-10 -mt-4 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-black tabular-nums shadow-soft ring-4 ring-surface ${
          complete ? 'bg-success text-onPrimary' : 'bg-primary text-onPrimary'
        }`}
      >
        {complete && (
          <span className="material-symbols-outlined fill" style={{ fontSize: 14 }}>
            verified
          </span>
        )}
        {percent}%
      </span>
    </div>
  );
}

/** A slim gradient bar, for cards and list rows. */
export function CompletionBar({ percent, className = '' }: { percent: number; className?: string }) {
  const shown = useAnimatedPercent(percent);
  const complete = percent >= 100;
  return (
    <div className={`h-2.5 w-full overflow-hidden rounded-full bg-surface-container-high ${className}`} aria-hidden="true">
      <div
        className={`h-full rounded-full transition-[width] duration-1000 ease-out motion-reduce:transition-none ${
          complete ? 'bg-success' : 'bg-gradient-to-r from-primary to-secondary'
        }`}
        style={{ width: `${shown}%` }}
      />
    </div>
  );
}

function SectionRow({ section }: { section: CompletionSection }) {
  const { t } = useLanguage();
  return (
    <li>
      <Link
        href={section.meta.href}
        className="group flex items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
          <span className="material-symbols-outlined" style={{ fontSize: 22 }}>
            {section.meta.icon}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-bold text-onSurface">{t(section.meta.label)}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                section.required ? 'bg-primary/10 text-primary' : 'bg-attention-light text-on-attention-container'
              }`}
            >
              {section.required ? t('completion_required') : t('completion_recommended')}
            </span>
          </span>
          <span className="mt-0.5 block text-xs text-onSurface-variant">{t(section.meta.hint)}</span>
        </span>
        <span
          className="material-symbols-outlined text-onSurface-variant transition-transform group-hover:translate-x-0.5 group-hover:text-primary rtl:rotate-180"
          style={{ fontSize: 20 }}
        >
          chevron_right
        </span>
      </Link>
    </li>
  );
}

function DoneList({ sections }: { sections: CompletionSection[] }) {
  const { t } = useLanguage();
  if (sections.length === 0) return null;
  return (
    <details className="group/done mt-2 border-t border-outline-variant pt-3">
      <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-1 py-1 text-xs font-bold text-onSurface-variant hover:text-onSurface">
        {t('completion_done_count').replace('{count}', String(sections.length))}
        <span className="material-symbols-outlined transition-transform group-open/done:rotate-180" style={{ fontSize: 18 }}>
          expand_more
        </span>
      </summary>
      <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {sections.map((section) => (
          <li key={section.key}>
            <Link
              href={section.meta.href}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-onSurface hover:bg-surface-container-low"
            >
              <span className="material-symbols-outlined fill text-success" style={{ fontSize: 18 }}>
                check_circle
              </span>
              {t(section.meta.label)}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** What is left to do, most important first, then what is already done. */
export function CompletionChecklist({ completeness }: { completeness: ProfileCompleteness }) {
  const { t } = useLanguage();
  const missing = missingSections(completeness);
  const done = completionSections(completeness).filter((section) => section.complete);

  return (
    <>
      {missing.length === 0 ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-success-light p-3">
          <span className="material-symbols-outlined fill text-success" style={{ fontSize: 28 }}>
            verified
          </span>
          <div>
            <p className="text-sm font-extrabold text-onSurface">{t('completion_complete_title')}</p>
            <p className="text-xs text-onSurface-variant">{t('completion_complete_body')}</p>
          </div>
        </div>
      ) : (
        <>
          <p className="mb-1 mt-5 px-1 text-[11px] font-bold uppercase tracking-widest text-onSurface-variant">{t('completion_todo')}</p>
          <ul className="-mx-2 divide-y divide-outline-variant/60">
            {missing.map((section) => (
              <SectionRow key={section.key} section={section} />
            ))}
          </ul>
        </>
      )}
      <DoneList sections={done} />
    </>
  );
}

/** The card on the profile page: percentage, bar, and the checklist. */
export function ProfileCompletionCard({ completeness, className = '' }: { completeness: ProfileCompleteness; className?: string }) {
  const { t } = useLanguage();
  const percent = completeness.percent;

  return (
    <section
      data-testid="profile-completion-card"
      className={`rounded-card border border-outline-variant bg-surface-container-lowest p-5 shadow-soft ${className}`}
    >
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-onSurface">{t('completion_title')}</h2>
          <p className="mt-0.5 text-xs font-medium text-onSurface-variant">
            {t('completion_count').replace('{done}', String(completeness.completed)).replace('{total}', String(completeness.total))}
          </p>
        </div>
        <span className={`text-3xl font-black tabular-nums ${percent >= 100 ? 'text-success' : 'text-primary'}`}>{percent}%</span>
      </div>
      <CompletionBar percent={percent} className="mt-3" />
      <CompletionChecklist completeness={completeness} />
    </section>
  );
}
