import { useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { LocalizedText as Text } from '../../components/LocalizedText';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { CandidateProfile, CompletenessSectionKey } from '../../types/profile';
import { ScreenContainer, StepLedger, Button, Eyebrow, Loading } from '../../components/ui';
import { useTheme, fonts, spacing } from '../../theme';
import CvUploadStep from './CvUploadStep';
import PersonalInfoStep from './PersonalInfoStep';
import EducationStep from './EducationStep';
import LanguagesStep from './LanguagesStep';
import AvailabilityStep from './AvailabilityStep';
import ConsentsStep from './ConsentsStep';
import VideoStep from './VideoStep';
import ReviewStep from './ReviewStep';

const STEP_KEYS = [
  'step_cv',
  'step_personal',
  'step_education',
  'step_languages',
  'step_availability',
  'step_consents',
  'step_video',
  'step_review',
] as const;

/**
 * Builder step that fills each section, in step order — drives resume.
 * Index-aligned to `STEP_KEYS` starting at 1: the CV step at index 0 has no
 * section of its own to be "missing", since it is never required.
 */
const STEP_SECTIONS: CompletenessSectionKey[] = [
  'personal',
  'education',
  'languages',
  'availability',
  'consents',
  'video',
];

const REVIEW_STEP = STEP_KEYS.length - 1;

/**
 * Where to drop a returning candidate: the first step that still has nothing
 * required in it, or the review step once the dossier is submittable. Landing
 * on step 0 every time made a half-finished dossier feel like it had been lost.
 *
 * A dossier with nothing in it at all gets offered the CV step first —
 * filling the rest of the form from a scan beats typing every field by hand.
 * Once anything has been started, by hand or from a CV, that offer is done
 * and resuming goes straight to the first incomplete required step.
 */
function resumeStep(profile: CandidateProfile): number {
  const missing = profile.completeness.missing_required;
  if (missing.length === 0) return REVIEW_STEP;

  const started =
    Boolean(profile.first_name || profile.last_name) ||
    profile.educations.length > 0 ||
    profile.languages.some((language) => language.cefr_level !== null) ||
    profile.documents.some((document) => document.type === 'cv');
  if (!started) return 0;

  const first = STEP_SECTIONS.findIndex((section) => missing.includes(section));
  return first === -1 ? 1 : first + 1;
}

export default function ProfileBuilderScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [step, setStep] = useState(0);
  // Every step up to here has been seen, so the ledger can navigate back to
  // any of them. Resuming deep into the form seeds this, which is the point:
  // a returning candidate lands on step 4 and can still reach steps 1-3.
  const [furthest, setFurthest] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const queryClient = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['candidate-profile'],
    queryFn: () => api.get('/candidate/profile').then((r) => r.data as CandidateProfile),
  });

  // Resume once per mount. Re-running on every refetch would yank the
  // candidate out of the step they are currently typing into.
  const resumed = useRef(false);
  useEffect(() => {
    if (!profile || resumed.current) return;
    resumed.current = true;
    const resume = resumeStep(profile);
    setStep(resume);
    setFurthest(resume);
  }, [profile]);

  function animateTo(next: number) {
    if (next === step) return;
    Animated.sequence([
      Animated.timing(fade, { toValue: 0, duration: 120, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
    setStep(next);
    setFurthest((f) => Math.max(f, next));
  }

  function invalidate() {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ['candidate-profile'] }),
      // The review step's recruiter preview is derived from the same data.
      queryClient.invalidateQueries({ queryKey: ['candidate-profile-preview'] }),
    ]);
  }

  const goNext = () => animateTo(Math.min(step + 1, REVIEW_STEP));
  const goBack = () => animateTo(Math.max(step - 1, 0));

  if (isLoading || !profile) {
    return (
      <ScreenContainer>
        <Loading fill />
      </ScreenContainer>
    );
  }

  const { percent, submitted_at: submittedAt } = profile.completeness;

  return (
    <ScreenContainer>
      <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Eyebrow tone="accent">{t('your_dossier')}</Eyebrow>
          {/* The candidate's own completeness indicator — until now only the
              admin dashboard could see how far along a dossier was. */}
          <Text
            style={{
              fontFamily: fonts.mono,
              fontSize: 12,
              color: submittedAt ? theme.accent : theme.attention,
            }}
          >
            {submittedAt ? t('dossier_submitted') : t('dossier_percent', { percent })}
          </Text>
        </View>
        {/* Navigable, not just a read-out: tapping a cell jumps back to that
            step. Nothing is lost by doing so — each step saves on Continue. */}
        <StepLedger
          step={step}
          total={STEP_KEYS.length}
          label={t(STEP_KEYS[step])}
          onStepPress={animateTo}
          furthestStep={furthest}
          stepLabels={STEP_KEYS.map((key) => t(key))}
        />
      </View>

      <Animated.View style={{ flex: 1, opacity: fade }}>
        {step === 0 && <CvUploadStep onNext={goNext} />}
        {step === 1 && (
          <PersonalInfoStep profile={profile} onSaved={async () => { await invalidate(); goNext(); }} />
        )}
        {step === 2 && (
          <EducationStep
            educations={profile.educations}
            onSaved={invalidate}
            onNext={goNext}
            onBack={goBack}
          />
        )}
        {step === 3 && (
          <LanguagesStep
            languages={profile.languages}
            onSaved={invalidate}
            onNext={goNext}
            onBack={goBack}
          />
        )}
        {step === 4 && (
          <AvailabilityStep
            profile={profile}
            onSaved={async () => { await invalidate(); goNext(); }}
            onBack={goBack}
          />
        )}
        {step === 5 && (
          <ConsentsStep
            profile={profile}
            onSaved={async () => { await invalidate(); goNext(); }}
            onBack={goBack}
          />
        )}
        {step === 6 && (
          <VideoStep
            profile={profile}
            onSaved={async () => { await invalidate(); goNext(); }}
            onBack={goBack}
          />
        )}
        {step === REVIEW_STEP && (
          <ReviewStep profile={profile} onSaved={invalidate} onBack={goBack} onJumpTo={animateTo} />
        )}
      </Animated.View>
    </ScreenContainer>
  );
}

export function StepFooter({
  onNext,
  onBack,
  nextLabel,
  nextDisabled,
  nextLoading,
}: {
  onNext?: () => void;
  onBack?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  nextLoading?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg }}>
      {onBack && (
        <View style={{ flex: 1 }}>
          <Button title={t('back')} variant="ghost" onPress={onBack} />
        </View>
      )}
      {onNext && (
        <View style={{ flex: 2 }}>
          <Button
            title={nextLabel ?? t('continue_label')}
            onPress={onNext}
            disabled={nextDisabled}
            loading={nextLoading}
          />
        </View>
      )}
    </View>
  );
}
