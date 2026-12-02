// What each section of ProfileCompleteness (backend) means to the candidate:
// its icon, where it is filled in, and its i18n keys. The profile page, the
// "complete your profile" page shown after sign-in and the dashboard all
// read the same server answer, so they always show the same percentage.

import type { ProfileCompleteness } from '@/lib/candidateProfile';
import type { TranslationKey } from '@/lib/i18n';

export type CompletionSectionKey =
  | 'personal'
  | 'education'
  | 'languages'
  | 'availability'
  | 'consents'
  | 'video'
  | 'cv'
  | 'certificates';

type SectionMeta = { icon: string; href: string; label: TranslationKey; hint: TranslationKey };

export const COMPLETION_SECTIONS: Record<CompletionSectionKey, SectionMeta> = {
  personal: { icon: 'person', href: '/profile-creation?step=1', label: 'completion_section_personal', hint: 'completion_section_personal_hint' },
  education: { icon: 'school', href: '/profile-creation?step=3', label: 'completion_section_education', hint: 'completion_section_education_hint' },
  languages: { icon: 'translate', href: '/profile-creation?step=4', label: 'completion_section_languages', hint: 'completion_section_languages_hint' },
  availability: { icon: 'event_available', href: '/profile-creation?step=5', label: 'completion_section_availability', hint: 'completion_section_availability_hint' },
  consents: { icon: 'verified_user', href: '/profile-creation?step=6', label: 'completion_section_consents', hint: 'completion_section_consents_hint' },
  cv: { icon: 'description', href: '/documents', label: 'completion_section_cv', hint: 'completion_section_cv_hint' },
  certificates: { icon: 'workspace_premium', href: '/documents', label: 'completion_section_certificates', hint: 'completion_section_certificates_hint' },
  video: { icon: 'videocam', href: '/video', label: 'completion_section_video', hint: 'completion_section_video_hint' },
};

export type CompletionSection = ProfileCompleteness['sections'][number] & { meta: SectionMeta };

/** Sections the app knows how to show, required ones first, in the server's order. */
export function completionSections(completeness: ProfileCompleteness): CompletionSection[] {
  return completeness.sections
    .filter((section): section is CompletionSection => section.key in COMPLETION_SECTIONS)
    .map((section) => ({ ...section, meta: COMPLETION_SECTIONS[section.key as CompletionSectionKey] }));
}

/** Optional sections in the order worth asking for: a recruiter reads the CV first. */
const OPTIONAL_ORDER: CompletionSectionKey[] = ['cv', 'certificates', 'video'];

export function missingSections(completeness: ProfileCompleteness): CompletionSection[] {
  const missing = completionSections(completeness).filter((section) => !section.complete);
  const rank = (s: CompletionSection) => OPTIONAL_ORDER.indexOf(s.key as CompletionSectionKey);
  return [...missing.filter((s) => s.required), ...missing.filter((s) => !s.required).sort((a, b) => rank(a) - rank(b))];
}

/** Where a fresh sign-in lands when nothing required is missing. */
export const COMPLETE_PROFILE_PATH = '/completer-profil';
