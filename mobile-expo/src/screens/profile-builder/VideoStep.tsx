import { useRef, useState } from 'react';
import { View } from 'react-native';
import { LocalizedText as Text } from '../../components/LocalizedText';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { useMutation } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { queueOrSendFile } from '../../lib/offlineQueue';
import type { CandidateProfile } from '../../types/profile';
import { Button, Card, Notice, MutationNotice } from '../../components/ui';
import { useTheme, fonts, spacing, radius } from '../../theme';
import { StepFooter } from './ProfileBuilderScreen';

export default function VideoStep({
  profile,
  onSaved,
  onBack,
}: {
  profile: CandidateProfile;
  onSaved: () => void;
  onBack: () => void;
}) {
  const theme = useTheme();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();
  const cameraRef = useRef<CameraView>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!recordedUri) return;
      // A one-minute video recorded where there is no signal is the single
      // most expensive thing to lose in this app: it is queued, and the file
      // is copied somewhere the OS will not reclaim it before it uploads.
      return queueOrSendFile(
        'post',
        '/candidate/profile/video',
        { uri: recordedUri, name: 'presentation.mp4', type: 'video/mp4', field: 'video' },
        {},
        { label: 'Presentation video' },
      );
    },
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSaved();
    },
  });

  async function handleRecordToggle() {
    if (!cameraPermission?.granted) {
      const r = await requestCameraPermission();
      if (!r.granted) return;
    }
    if (!micPermission?.granted) {
      const r = await requestMicPermission();
      if (!r.granted) return;
    }

    if (isRecording) {
      cameraRef.current?.stopRecording();
      return;
    }

    setIsRecording(true);
    setRecordError(null);
    try {
      const video = await cameraRef.current?.recordAsync({ maxDuration: 60 });
      if (video?.uri) setRecordedUri(video.uri);
    } catch {
      // Inline rather than Alert.alert, which does nothing at all on
      // react-native-web — the failure used to look like the app ignoring
      // the tap.
      setRecordError('We could not record that. Check camera access and try again.');
    } finally {
      setIsRecording(false);
    }
  }

  const hasSavedVideo = Boolean(profile.presentation_video_path) && !recordedUri;

  return (
    <View style={{ gap: spacing.md, flex: 1 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
        Optional. Up to 60 seconds — recruiters see this alongside your profile.
      </Text>

      {hasSavedVideo && (
        <Card>
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: theme.success }}>
            A presentation video is already on your profile ✓
          </Text>
        </Card>
      )}

      {!recordedUri ? (
        cameraPermission?.granted && micPermission?.granted ? (
          <View style={{ height: 320, borderRadius: radius.lg, overflow: 'hidden' }}>
            <CameraView ref={cameraRef} style={{ flex: 1 }} mode="video" facing="front" />
          </View>
        ) : (
          <Card>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
              Camera and microphone access are needed to record.
            </Text>
          </Card>
        )
      ) : (
        <Card>
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: theme.ink }}>
            Recorded ✓ — ready to upload.
          </Text>
        </Card>
      )}

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {!recordedUri && (
          <Button
            title={isRecording ? 'Stop recording' : 'Record'}
            variant={isRecording ? 'primary' : 'ghost'}
            onPress={handleRecordToggle}
          />
        )}
        {recordedUri && (
          <Button title="Re-record" variant="ghost" onPress={() => setRecordedUri(null)} />
        )}
      </View>

      {recordError && <Notice>{recordError}</Notice>}
      <MutationNotice error={uploadMutation.error} fallback="We could not upload that video. Try again." />

      <View style={{ flex: 1 }} />

      <StepFooter
        onBack={onBack}
        onNext={recordedUri ? () => uploadMutation.mutate() : onSaved}
        nextLabel={recordedUri ? 'Upload & continue' : 'Continue'}
        nextLoading={uploadMutation.isPending}
      />
    </View>
  );
}
