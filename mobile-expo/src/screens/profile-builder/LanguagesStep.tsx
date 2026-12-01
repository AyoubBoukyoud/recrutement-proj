import { View, ScrollView, Pressable, Linking } from 'react-native';
import { LocalizedText as Text } from '../../components/LocalizedText';
import * as DocumentPicker from 'expo-document-picker';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import { queueOrSend, queueOrSendFile } from '../../lib/offlineQueue';
import type { CandidateLanguage, CefrLevel, Language } from '../../types/profile';
import { Card, CheckMark, Notice, MutationNotice } from '../../components/ui';
import { useTheme, fonts, spacing, type } from '../../theme';
import { StepFooter } from './ProfileBuilderScreen';

const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'fr', label: 'French' },
  { code: 'ar', label: 'Arabic' },
  { code: 'en', label: 'English' },
  { code: 'de', label: 'German' },
];

const LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const LEVEL_PROGRESS: Record<CefrLevel, number> = { A1: 1 / 6, A2: 2 / 6, B1: 3 / 6, B2: 4 / 6, C1: 5 / 6, C2: 1 };

/**
 * The proof line for one language: attach a certificate, open the one already
 * attached, or remove it. Attaching is the only thing in the app that can make
 * a language `certified` — the level buttons alone are always self-declared.
 */
function CertificateRow({
  code,
  current,
  onChanged,
}: {
  code: Language;
  current: CandidateLanguage | undefined;
  onChanged: () => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const certificate = current?.certificate_document ?? null;

  const attach = useMutation({
    mutationFn: async (file: { uri: string; name: string; type: string; blob?: File | null }) =>
      // Queued like any other write: a certificate photographed in a village
      // with no signal is exactly the upload that must not be lost. The queue
      // knows how to build the form for whichever platform this is.
      queueOrSendFile(
        'post',
        `/candidate/languages/${code}/certificate`,
        { uri: file.uri, name: file.name, type: file.type, field: 'file', blob: file.blob },
        {},
        { label: 'Language certificate' },
      ),
    onSuccess: onChanged,
  });

  const detach = useMutation({
    mutationFn: () =>
      queueOrSend('delete', `/candidate/languages/${code}/certificate`, undefined, {
        label: 'Removed a certificate',
      }),
    onSuccess: onChanged,
  });

  async function pick() {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    attach.mutate({
      uri: asset.uri,
      name: asset.name ?? 'certificate',
      type: asset.mimeType ?? 'application/octet-stream',
      blob: asset.file,
    });
  }

  const busy = attach.isPending || detach.isPending;
  const failure = attach.error ?? detach.error;

  return (
    <View style={{ gap: 6, borderTopWidth: 1, borderTopColor: theme.line, paddingTop: spacing.sm }}>
      {certificate ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 16,
              height: 16,
              borderRadius: 4,
              backgroundColor: theme.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CheckMark color={theme.card} size={9} />
          </View>
          <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: theme.accent }}>
            {t('language_certified')}
          </Text>
          {certificate.url && (
            <Text
              onPress={() => Linking.openURL(certificate.url as string)}
              style={{ fontFamily: fonts.bodyMedium, fontSize: 12, color: theme.accentDim }}
            >
              {t('certificate_view')}
            </Text>
          )}
          <Text
            onPress={() => !busy && detach.mutate()}
            style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}
          >
            {t('certificate_remove')}
          </Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text style={{ flex: 1, ...type.eyebrow, fontSize: 10, color: theme.inkMuted }}>
            {t('language_self_declared').toUpperCase()}
          </Text>
          <Text
            onPress={() => !busy && pick()}
            style={{ fontFamily: fonts.bodyMedium, fontSize: 12, color: theme.accentDim }}
          >
            {busy ? t('certificate_uploading') : t('certificate_attach')}
          </Text>
        </View>
      )}

      <MutationNotice error={failure} fallback={t('certificate_error')} />
    </View>
  );
}

/**
 * Which level a recruiter sees, and where it came from.
 *
 * An assessment no longer overwrites what the candidate declared, so the two
 * can legitimately differ — and saying nothing about that would leave a
 * candidate wondering why the number on their dossier is not the one they
 * picked. A gap of two bands or more is called out rather than smoothed over.
 */
function LevelProvenance({ current }: { current: CandidateLanguage | undefined }) {
  const theme = useTheme();
  const { t } = useTranslation();

  if (!current?.ai_cefr) return null;

  const wins =
    current.source === 'certified'
      ? t('level_source_certificate')
      : current.source === 'ai_assessed'
        ? t('level_source_assessment')
        : t('level_source_declared');

  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Text style={{ ...type.eyebrow, fontSize: 10, color: theme.inkMuted }}>
          {`${t('level_assessed').toUpperCase()} ${current.ai_cefr}`}
        </Text>
        <Text style={{ ...type.eyebrow, fontSize: 10, color: theme.inkMuted }}>
          {`${t('level_shown').toUpperCase()} ${current.cefr_level ?? '—'} · ${wins.toUpperCase()}`}
        </Text>
      </View>
      {current.level_discrepancy && <Notice tone="pending">{t('level_discrepancy')}</Notice>}
    </View>
  );
}

function LanguageRow({
  code,
  label,
  current,
  onChanged,
}: {
  code: Language;
  label: string;
  current: CandidateLanguage | undefined;
  onChanged: () => void;
}) {
  const theme = useTheme();
  const mutation = useMutation({
    mutationFn: (level: CefrLevel) =>
      queueOrSend(
        'put',
        '/candidate/languages',
        { language: code, cefr_level: level },
        { label: `${label} level` },
      ),
    onSuccess: onChanged,
  });

  // Hold the tapped level through the refetch that follows a save, so the pill
  // does not flicker back to the stale one; a failed save reverts to the server's.
  // The pills track the *declared* level — the candidate's own claim — not the
  // effective one, which may have come from an assessment or a certificate.
  const declared = current?.self_declared_cefr ?? current?.cefr_level;
  const activeLevel = mutation.isPending || mutation.isSuccess ? mutation.variables : declared;
  // The bar shows what a recruiter actually sees.
  const effective = mutation.isSuccess ? undefined : current?.cefr_level;
  const progress = effective ? LEVEL_PROGRESS[effective] : activeLevel ? LEVEL_PROGRESS[activeLevel] : 0;

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: fonts.bodySemiBold, fontSize: 15, color: theme.ink }}>{label}</Text>
        <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: theme.inkMuted }}>{activeLevel ?? '—'}</Text>
      </View>

      <View style={{ height: 4, borderRadius: 2, backgroundColor: theme.line, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${progress * 100}%`, backgroundColor: theme.attention }} />
      </View>

      <View style={{ flexDirection: 'row', gap: 6 }}>
        {LEVELS.map((level) => {
          const active = activeLevel === level;
          return (
            <Pressable
              key={level}
              onPress={() => mutation.mutate(level)}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 8,
                alignItems: 'center',
                backgroundColor: active ? theme.accent : theme.paper,
                borderWidth: 1,
                borderColor: active ? theme.accent : theme.line,
              }}
            >
              <Text
                style={{
                  fontFamily: fonts.mono,
                  fontSize: 12,
                  color: active ? theme.card : theme.inkMuted,
                }}
              >
                {level}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <LevelProvenance current={current} />

      <CertificateRow code={code} current={current} onChanged={onChanged} />
    </Card>
  );
}

export default function LanguagesStep({
  languages,
  onSaved,
  onNext,
  onBack,
}: {
  languages: CandidateLanguage[];
  onSaved: () => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xxl * 2 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
        {t('languages_intro')}
      </Text>

      {LANGUAGES.map((lang) => (
        <LanguageRow
          key={lang.code}
          code={lang.code}
          label={lang.label}
          current={languages.find((l) => l.language === lang.code)}
          onChanged={onSaved}
        />
      ))}

      <StepFooter onNext={onNext} onBack={onBack} />
    </ScrollView>
  );
}
