import { useEffect, useRef, useState } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import { LocalizedText as Text } from '../components/LocalizedText';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { queueOrSendFile } from '../lib/offlineQueue';
import type { Language, LanguageAssessmentResult, ScoreComponent } from '../types/profile';
import { ScreenContainer, Card, Button, Badge, Notice, Eyebrow, MutationNotice, Loading } from '../components/ui';
import { useTheme, fonts, spacing, type } from '../theme';

/** The spec asks for about a minute. Both bounds are enforced server-side too. */
const MAX_SECONDS = 60;
const MIN_SECONDS = 20;

const LANGUAGES: { code: Language; label: string; prompt: string }[] = [
  { code: 'fr', label: 'French', prompt: 'Parlez pendant environ une minute de votre parcours professionnel et de vos objectifs.' },
  { code: 'ar', label: 'Arabic', prompt: 'تحدث لمدة دقيقة تقريبًا عن مسارك المهني وأهدافك.' },
  { code: 'en', label: 'English', prompt: 'Speak for about one minute about your professional background and goals.' },
  { code: 'de', label: 'German', prompt: 'Sprechen Sie etwa eine Minute lang über Ihren beruflichen Werdegang und Ihre Ziele.' },
];

const FAILURE_COPY: Record<string, string> = {
  too_short: `We need at least ${MIN_SECONDS} seconds of speech to estimate a level. Record again and keep going a little longer.`,
  unintelligible: 'We could not make out enough speech in that recording. Try somewhere quieter, closer to the microphone.',
  transcription_unavailable: 'Our speech engine was unavailable. Your recording is saved — please try again shortly.',
};

function seconds(millis: number) {
  return Math.floor(millis / 1000);
}

/** A filled bar for a metric with a natural maximum. */
function Meter({ value, max, tone }: { value: number; max: number; tone: string }) {
  const theme = useTheme();
  const filled = Math.max(0, Math.min(1, max === 0 ? 0 : value / max));

  return (
    <View style={{ height: 4, borderRadius: 2, backgroundColor: theme.line, overflow: 'hidden' }}>
      <View style={{ height: '100%', width: `${filled * 100}%`, backgroundColor: tone }} />
    </View>
  );
}

/**
 * Record → listen back → send, or start over.
 *
 * The listen-back step is the point of this rewrite: a candidate who cannot
 * hear what they recorded has no way to know the microphone was muffled or
 * that they trailed off, and the first they learn of it is a level on their
 * dossier. Nothing is uploaded until they choose to send it.
 */
function AssessmentRecorder({ language, prompt }: { language: Language; prompt: string }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);

  const [takeUri, setTakeUri] = useState<string | null>(null);
  const [takeSeconds, setTakeSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const player = useAudioPlayer(takeUri ?? undefined);
  const playerStatus = useAudioPlayerStatus(player);

  const elapsed = seconds(recorderState.durationMillis);
  const remaining = Math.max(0, MAX_SECONDS - elapsed);

  // The recorder's duration is not guaranteed to survive the stop that ends a
  // take, and the take's length is needed after it ends — for the minimum
  // check and for the playback scrubber. Remember the last live reading.
  const recordedSeconds = useRef(0);
  if (recorderState.isRecording && elapsed > recordedSeconds.current) {
    recordedSeconds.current = elapsed;
  }

  const upload = useMutation({
    mutationFn: async (uri: string) =>
      // The result arrives minutes later through polling anyway, so a queued
      // upload changes nothing the candidate can perceive except that a
      // recording made offline is not thrown away.
      queueOrSendFile(
        'post',
        '/candidate/language-assessments',
        { uri, name: 'assessment.m4a', type: 'audio/m4a', field: 'audio' },
        { language },
        { label: `${language.toUpperCase()} assessment recording` },
      ),
    onSuccess: () => {
      setTakeUri(null);
      setTakeSeconds(0);
      queryClient.invalidateQueries({ queryKey: ['language-assessments'] });
    },
  });

  // `forDuration` stops the recorder for us at the cap, so a take can end
  // without anyone pressing Stop. This is where a stopped take — however it
  // ended — becomes something to listen to.
  useEffect(() => {
    if (recorderState.isRecording || takeUri || upload.isPending) return;

    const uri = recorder.uri ?? recorderState.url;
    const length = recordedSeconds.current;
    if (!uri || length === 0) return;

    recordedSeconds.current = 0;

    if (length < MIN_SECONDS) {
      setError(`That was ${length}s. We need at least ${MIN_SECONDS} seconds — try again.`);
      return;
    }

    setTakeUri(uri);
    setTakeSeconds(length);
  }, [recorderState.isRecording]);

  async function startRecording() {
    setError(null);

    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      // Inline rather than Alert.alert, which does nothing on react-native-web.
      setError('Microphone access is required to record.');
      return;
    }

    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    // Hard cap, so forgetting to stop does not upload ten minutes of audio.
    recorder.record({ forDuration: MAX_SECONDS });
  }

  function discardTake() {
    if (playerStatus.playing) player.pause();
    setTakeUri(null);
    setTakeSeconds(0);
    recordedSeconds.current = 0;
    setError(null);
  }

  function togglePlayback() {
    if (playerStatus.playing) {
      player.pause();
      return;
    }
    // Replaying after it has run to the end needs an explicit rewind.
    if (playerStatus.currentTime >= (playerStatus.duration || takeSeconds) - 0.1) player.seekTo(0);
    player.play();
  }

  return (
    <Card style={{ gap: spacing.md }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 14, color: theme.ink }}>{prompt}</Text>

      {recorderState.isRecording ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={{ fontFamily: fonts.mono, fontSize: 22, color: theme.ink }}>{elapsed}s</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}>
              {elapsed < MIN_SECONDS
                ? `${MIN_SECONDS - elapsed}s more needed`
                : `stops automatically in ${remaining}s`}
            </Text>
          </View>
          <Meter value={elapsed} max={MAX_SECONDS} tone={elapsed < MIN_SECONDS ? theme.attention : theme.accent} />
          <Button title="Stop" onPress={() => recorder.stop()} />
        </View>
      ) : takeUri ? (
        <View style={{ gap: spacing.sm }}>
          <Eyebrow>Listen back before you send it</Eyebrow>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Pressable
              onPress={togglePlayback}
              accessibilityRole="button"
              accessibilityLabel={playerStatus.playing ? 'Pause' : 'Play'}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.accent,
              }}
            >
              <Text style={{ color: theme.card, fontFamily: fonts.bodySemiBold, fontSize: 14 }}>
                {playerStatus.playing ? '❙❙' : '▶'}
              </Text>
            </Pressable>
            <View style={{ flex: 1, gap: 6 }}>
              <Meter
                value={playerStatus.currentTime}
                max={playerStatus.duration || takeSeconds}
                tone={theme.accentDim}
              />
              <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: theme.inkMuted }}>
                {Math.floor(playerStatus.currentTime)}s / {takeSeconds}s
              </Text>
            </View>
          </View>
          <Button title="Send for assessment" onPress={() => upload.mutate(takeUri)} loading={upload.isPending} />
          <Button title="Record again" variant="ghost" onPress={discardTake} disabled={upload.isPending} />
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <Button title="Start recording" onPress={startRecording} loading={upload.isPending} />
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}>
            Between {MIN_SECONDS} and {MAX_SECONDS} seconds. You can listen back and re-record before sending.
          </Text>
        </View>
      )}

      {error && <Notice>{error}</Notice>}
      <MutationNotice error={upload.error} fallback="Upload failed." />
    </Card>
  );
}

function BreakdownRow({ component }: { component: ScoreComponent }) {
  const theme = useTheme();
  const isPenalty = component.contribution < 0;

  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: theme.ink }}>{component.label}</Text>
        <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: isPenalty ? theme.error : theme.inkMuted }}>
          {component.contribution > 0 ? '+' : ''}
          {component.contribution.toFixed(2)}
        </Text>
      </View>
      <Meter
        value={Math.abs(component.contribution)}
        max={Math.abs(component.max)}
        tone={isPenalty ? theme.error : theme.accent}
      />
      <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}>{component.detail}</Text>
    </View>
  );
}

/**
 * Everything the estimate rested on. The level itself is the least useful
 * part: "B1" tells a candidate nothing they can act on, where "you spoke at 70
 * words per minute and a fifth of your words were unclear" tells them what to
 * practise — and lets them judge whether the estimate was fair.
 */
function ResultCard({ result }: { result: LanguageAssessmentResult }) {
  const theme = useTheme();
  const [showTranscript, setShowTranscript] = useState(false);
  const breakdown = result.score_breakdown;

  if (result.status === 'pending' || result.status === 'processing') {
    return (
      <Card style={{ gap: spacing.xs }}>
        <Eyebrow>Assessment</Eyebrow>
        <Text style={{ ...type.body, color: theme.inkMuted }}>
          Listening to your recording… this usually takes under a minute.
        </Text>
      </Card>
    );
  }

  if (result.status === 'failed') {
    return (
      <Card style={{ gap: spacing.sm }}>
        <Eyebrow>Assessment</Eyebrow>
        <Notice tone="pending">
          {FAILURE_COPY[result.failure_reason ?? ''] ?? 'That recording could not be assessed. Please try again.'}
        </Notice>
      </Card>
    );
  }

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ gap: 2 }}>
          <Eyebrow>Estimated level</Eyebrow>
          <Text style={{ ...type.title, fontSize: 28, color: theme.ink }}>{result.predicted_cefr}</Text>
        </View>
        {result.duration_seconds !== null && (
          <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: theme.inkMuted }}>
            {Math.round(result.duration_seconds)}s recorded
          </Text>
        )}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {result.words_per_minute !== null && <Badge>{`${result.words_per_minute} WPM`}</Badge>}
        {result.pronunciation_score !== null && <Badge>{`CLARITY ${result.pronunciation_score}/100`}</Badge>}
        {result.filler_word_ratio !== null && (
          <Badge>{`FILLERS ${(result.filler_word_ratio * 100).toFixed(1)}%`}</Badge>
        )}
      </View>

      {breakdown && (
        <View style={{ gap: spacing.sm }}>
          <Eyebrow>How this was estimated</Eyebrow>
          {breakdown.components.map((component) => (
            <BreakdownRow key={component.key} component={component} />
          ))}
          <BreakdownRow component={breakdown.penalty} />
          <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: theme.inkMuted }}>
            {`TOTAL ${breakdown.total.toFixed(2)} / ${breakdown.max_total.toFixed(2)}`}
          </Text>
          {!breakdown.estimated_from_clarity && (
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}>
              Pronunciation clarity could not be measured for this recording, so the level rests on pace and
              vocabulary alone.
            </Text>
          )}
        </View>
      )}

      {breakdown?.pronunciation && breakdown.pronunciation.unclear_words.length > 0 && (
        <View style={{ gap: spacing.xs }}>
          <Eyebrow>Words we struggled to make out</Eyebrow>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.ink }}>
            {breakdown.pronunciation.unclear_words.map((w) => w.word).join(' · ')}
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}>
            Clarity measures how confidently our speech engine recognised each word. It is a guide, not a
            pronunciation exam.
          </Text>
        </View>
      )}

      {result.transcript && (
        <View style={{ gap: spacing.xs }}>
          <Text
            onPress={() => setShowTranscript((v) => !v)}
            style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: theme.accentDim }}
          >
            {showTranscript ? 'Hide what we heard' : 'Show what we heard'}
          </Text>
          {showTranscript && (
            <Text style={{ ...type.body, fontSize: 13, color: theme.inkMuted }}>{result.transcript}</Text>
          )}
        </View>
      )}
    </Card>
  );
}

export default function LanguageAssessmentScreen() {
  const theme = useTheme();
  const [selected, setSelected] = useState<Language>('de');

  const { data: assessments = [], isLoading } = useQuery({
    queryKey: ['language-assessments'],
    queryFn: () => api.get('/candidate/language-assessments').then((r) => r.data as LanguageAssessmentResult[]),
    refetchInterval: (query) =>
      (query.state.data ?? []).some((a) => a.status === 'pending' || a.status === 'processing') ? 2000 : false,
  });

  const active = LANGUAGES.find((l) => l.code === selected)!;
  // The endpoint returns newest first, so the first match is the current take
  // and the rest are earlier attempts worth keeping visible.
  const forLanguage = assessments.filter((a) => a.language === selected);
  const latest = forLanguage[0];
  const earlier = forLanguage.slice(1);

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xxl }}>
        <Text style={{ ...type.title, fontSize: 22, color: theme.ink }}>Language assessment</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
          Speak for about a minute. We estimate a CEFR level from your pace, vocabulary and how clearly the
          recording came through — and show you exactly how we got there.
        </Text>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {LANGUAGES.map((l) => {
            const result = assessments.find((a) => a.language === l.code && a.status === 'completed');
            const isActive = selected === l.code;
            return (
              <View key={l.code} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Button title={l.label} variant={isActive ? 'primary' : 'ghost'} onPress={() => setSelected(l.code)} />
                {result?.predicted_cefr && <Badge>{result.predicted_cefr}</Badge>}
              </View>
            );
          })}
        </View>

        <AssessmentRecorder language={active.code} prompt={active.prompt} />

        {isLoading && <Loading />}
        {latest && <ResultCard result={latest} />}

        {earlier.length > 0 && (
          <Card style={{ gap: spacing.xs }}>
            <Eyebrow>Earlier attempts</Eyebrow>
            {earlier.map((attempt) => (
              <Text key={attempt.id} style={{ fontFamily: fonts.mono, fontSize: 12, color: theme.inkMuted }}>
                {new Date(attempt.created_at).toLocaleDateString()} ·{' '}
                {attempt.status === 'completed' ? attempt.predicted_cefr : attempt.status}
              </Text>
            ))}
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}>
              Re-recording never lowers a level you have already declared or certified.
            </Text>
          </Card>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}
