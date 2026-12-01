import { useState } from 'react';
import { View, ScrollView, Pressable, ActivityIndicator, Linking } from 'react-native';
import { LocalizedText as Text } from '../../components/LocalizedText';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { api } from '../../lib/api';
import { formatLong } from '../../lib/date';
import type {
  CandidateProfile,
  CompletenessSectionKey,
  ProfilePreview,
} from '../../types/profile';
import { Card, Button, CheckMark, Notice, Eyebrow, MutationNotice } from '../../components/ui';
import { useTheme, fonts, spacing, radius, type } from '../../theme';
import { StepFooter } from './ProfileBuilderScreen';

/**
 * Which builder step fixes a given section. `cv` and `certificates` live on
 * the Documents tab instead, so they point nowhere and say so.
 */
const SECTION_STEP: Partial<Record<CompletenessSectionKey, number>> = {
  personal: 0,
  education: 1,
  languages: 2,
  availability: 3,
  consents: 4,
  video: 5,
};

function ProgressMeter({ percent }: { percent: number }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const done = percent === 100;

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Eyebrow tone={done ? 'accent' : 'muted'}>
          {done ? t('progress_complete') : t('progress_in_progress')}
        </Eyebrow>
        <Text style={{ fontFamily: fonts.mono, fontSize: 15, color: done ? theme.accent : theme.attention }}>
          {percent}%
        </Text>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.line, overflow: 'hidden' }}>
        <View
          style={{
            height: '100%',
            width: `${percent}%`,
            backgroundColor: done ? theme.accent : theme.attention,
          }}
        />
      </View>
    </View>
  );
}

function ChecklistRow({
  sectionKey,
  complete,
  required,
  onJumpTo,
}: {
  sectionKey: CompletenessSectionKey;
  complete: boolean;
  required: boolean;
  onJumpTo: (step: number) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const step = SECTION_STEP[sectionKey];

  return (
    <Pressable
      onPress={() => step !== undefined && onJumpTo(step)}
      disabled={step === undefined}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8 }}
    >
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: radius.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: complete ? theme.accent : 'transparent',
          borderWidth: complete ? 0 : 1,
          borderColor: theme.line,
        }}
      >
        {complete && <CheckMark color={theme.card} size={10} />}
      </View>

      <Text
        style={{
          flex: 1,
          fontFamily: complete ? fonts.body : fonts.bodyMedium,
          fontSize: 14,
          color: complete ? theme.inkMuted : theme.ink,
        }}
      >
        {t(`section_${sectionKey}`)}
        {!required && (
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}>
            {`  ${t('section_optional')}`}
          </Text>
        )}
      </Text>

      {!complete && step !== undefined && (
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 12, color: theme.accentDim }}>{t('fix')}</Text>
      )}
      {!complete && step === undefined && (
        <Text style={{ fontFamily: fonts.body, fontSize: 11, color: theme.inkMuted }}>
          {t('section_on_documents_tab')}
        </Text>
      )}
    </Pressable>
  );
}

/** Read-only rendering of the recruiter payload — the same JSON a company gets. */
function RecruiterPreview() {
  const theme = useTheme();
  const { t } = useTranslation();

  const { data, isLoading, error } = useQuery({
    queryKey: ['candidate-profile-preview'],
    queryFn: () => api.get('/candidate/profile/preview').then((r) => r.data as ProfilePreview),
  });

  if (isLoading) return <ActivityIndicator style={{ marginVertical: spacing.md }} />;
  if (error || !data) return <Notice>{t('preview_error')}</Notice>;

  const p = data.profile;
  const name = [p.first_name, p.last_name].filter(Boolean).join(' ');

  return (
    <View style={{ gap: spacing.md }}>
      {!data.visible_to_recruiters && <Notice tone="pending">{t('preview_hidden')}</Notice>}

      <Card style={{ gap: spacing.sm }}>
        <Text style={{ ...type.subtitle, color: theme.ink }}>{name || t('preview_no_name')}</Text>

        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
          {[
            p.profession,
            p.specialization,
            p.years_of_experience != null ? t('preview_years', { years: p.years_of_experience }) : null,
          ]
            .filter(Boolean)
            .join(' · ') || t('preview_no_profession')}
        </Text>

        {p.date_of_birth && (
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
            {formatLong(p.date_of_birth.slice(0, 10))}
          </Text>
        )}

        {p.availability_status && (
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: theme.ink }}>
            {t(`availability_${p.availability_status}`)}
          </Text>
        )}
      </Card>

      <PreviewSection title={t('step_languages')}>
        {p.languages.length === 0 ? (
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>{t('preview_empty')}</Text>
        ) : (
          p.languages.map((lang) => (
            <View key={lang.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: theme.ink, width: 32 }}>
                {lang.language.toUpperCase()}
              </Text>
              <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: theme.ink, width: 32 }}>
                {lang.cefr_level ?? '—'}
              </Text>
              <Text
                style={{
                  flex: 1,
                  fontFamily: fonts.body,
                  fontSize: 12,
                  color: lang.source === 'certified' ? theme.accent : theme.inkMuted,
                }}
              >
                {t(`source_${lang.source}`)}
              </Text>
              {lang.certificate_document?.url && (
                <Text
                  onPress={() => Linking.openURL(lang.certificate_document!.url as string)}
                  style={{ fontFamily: fonts.bodyMedium, fontSize: 12, color: theme.accentDim }}
                >
                  {t('certificate_view')}
                </Text>
              )}
            </View>
          ))
        )}
      </PreviewSection>

      <PreviewSection title={t('step_education')}>
        {p.educations.length === 0 ? (
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>{t('preview_empty')}</Text>
        ) : (
          p.educations.map((edu) => (
            <Text key={edu.id} style={{ fontFamily: fonts.body, fontSize: 13, color: theme.ink }}>
              {[edu.field ?? t(`education_${edu.level}`), edu.institution, edu.ended_at?.slice(0, 4)]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ))
        )}
      </PreviewSection>

      <PreviewSection title={t('tab_documents')}>
        {p.documents.length === 0 ? (
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>{t('preview_empty')}</Text>
        ) : (
          p.documents.map((doc) => (
            <Text key={doc.id} style={{ fontFamily: fonts.body, fontSize: 13, color: theme.ink }}>
              {t(`document_${doc.type}`)}
            </Text>
          ))
        )}
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
          {p.presentation_video_path ? t('preview_video_yes') : t('preview_video_no')}
        </Text>
      </PreviewSection>
    </View>
  );
}

function PreviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ ...type.eyebrow, color: theme.inkMuted }}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

export default function ReviewStep({
  profile,
  onSaved,
  onBack,
  onJumpTo,
}: {
  profile: CandidateProfile;
  onSaved: () => void;
  onBack: () => void;
  onJumpTo: (step: number) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [showPreview, setShowPreview] = useState(false);
  const { completeness } = profile;

  // The one write in the builder that is deliberately *not* queued. Submitting
  // is a declaration the server answers — it refuses an incomplete dossier and
  // names the sections — and a queued submission would swallow that answer and
  // replay hours later against a dossier that has since changed. Everything
  // that fills the dossier works offline; announcing it is finished does not.
  const submit = useMutation({
    mutationFn: () => api.post('/candidate/profile/submit'),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSaved();
    },
  });


  return (
    <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl * 2 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
        {t('review_intro')}
      </Text>

      <Card style={{ gap: spacing.md }}>
        <ProgressMeter percent={completeness.percent} />

        <View style={{ borderTopWidth: 1, borderTopColor: theme.line, paddingTop: spacing.xs }}>
          {completeness.sections.map((section) => (
            <ChecklistRow
              key={section.key}
              sectionKey={section.key}
              complete={section.complete}
              required={section.required}
              onJumpTo={onJumpTo}
            />
          ))}
        </View>
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Button
          title={showPreview ? t('preview_hide') : t('preview_show')}
          variant="ghost"
          onPress={() => setShowPreview((v) => !v)}
        />
        {showPreview && <RecruiterPreview />}
      </View>

      {completeness.submitted_at && !submit.isPending && (
        <Notice tone="pending">
          {t('review_submitted_on', { date: formatLong(completeness.submitted_at.slice(0, 10)) })}
        </Notice>
      )}

      <MutationNotice error={submit.error} fallback={t('review_submit_error')} offlineMessage={t('review_submit_offline')} />

      <StepFooter
        onBack={onBack}
        onNext={() => submit.mutate()}
        nextLabel={completeness.submitted_at ? t('review_resubmit') : t('review_submit')}
        nextDisabled={!completeness.can_submit}
        nextLoading={submit.isPending}
      />

      {!completeness.can_submit && (
        <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted, textAlign: 'center' }}>
          {t('review_blocked', {
            sections: completeness.missing_required.map((key) => t(`section_${key}`)).join(', '),
          })}
        </Text>
      )}
    </ScrollView>
  );
}
