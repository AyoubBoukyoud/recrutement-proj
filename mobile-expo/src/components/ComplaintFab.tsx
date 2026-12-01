import { useEffect, useState } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, ActivityIndicator } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { api } from '../lib/api';
import { queueOrSend, queueOrSendFile } from '../lib/offlineQueue';
import { formatLong } from '../lib/date';
import type { Complaint, ComplaintStatus } from '../types/complaint';
import { useTheme, fonts, spacing, radius, type } from '../theme';
import { Button, Notice, MutationNotice } from './ui';
import { FlagIcon } from './icons';

const STATUS_LABELS: Record<ComplaintStatus, string> = {
  open: 'Received',
  in_review: 'Being looked at',
  resolved: 'Resolved',
};

/**
 * One past report, and whatever came back. The reply is the point: a complaint
 * used to be write-only — an administrator could resolve it and the person who
 * raised it was never told anything had happened.
 */
function ReportCard({ complaint }: { complaint: Complaint }) {
  const theme = useTheme();
  const resolved = complaint.status === 'resolved';

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: complaint.has_unread_response ? theme.accent : theme.line,
        borderRadius: radius.md,
        padding: spacing.md,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
        <Text style={{ ...type.eyebrow, fontSize: 10, color: theme.inkMuted }}>
          {formatLong(complaint.created_at.slice(0, 10)).toUpperCase()}
        </Text>
        <Text
          style={{
            fontFamily: fonts.bodyMedium,
            fontSize: 12,
            color: resolved ? theme.success : theme.attention,
          }}
        >
          {STATUS_LABELS[complaint.status]}
        </Text>
      </View>

      <Text style={{ fontFamily: fonts.body, fontSize: 14, color: theme.ink }}>
        {complaint.type === 'voice' ? 'Voice note' : complaint.body}
      </Text>

      {complaint.admin_response && (
        <View
          style={{
            marginTop: 4,
            paddingTop: spacing.sm,
            borderTopWidth: 1,
            borderTopColor: theme.line,
            gap: 4,
          }}
        >
          <Text style={{ ...type.eyebrow, fontSize: 10, color: theme.accent }}>
            {complaint.has_unread_response ? 'NEW REPLY' : 'REPLY'}
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 14, color: theme.ink, lineHeight: 20 }}>
            {complaint.admin_response}
          </Text>
        </View>
      )}
    </View>
  );
}

function MyReports({ complaints, isLoading }: { complaints: Complaint[]; isLoading: boolean }) {
  const theme = useTheme();
  const queryClient = useQueryClient();

  const markSeen = useMutation({
    mutationFn: (id: number) => api.post(`/complaints/${id}/seen`),
  });

  // Opening the list is reading it. Marking on mount rather than per-card
  // keeps the badge honest without making the candidate tap each one.
  useEffect(() => {
    const unread = complaints.filter((c) => c.has_unread_response);
    if (unread.length === 0) return;

    Promise.all(unread.map((c) => markSeen.mutateAsync(c.id).catch(() => null))).then(() =>
      queryClient.invalidateQueries({ queryKey: ['complaints'] }),
    );
    // Runs once per open: the query refetch that follows would otherwise
    // re-trigger it with the same ids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isLoading) return <ActivityIndicator style={{ marginVertical: spacing.lg }} />;

  if (complaints.length === 0) {
    return (
      <Text style={{ fontFamily: fonts.body, fontSize: 14, color: theme.inkMuted, paddingVertical: spacing.md }}>
        You have not reported anything yet.
      </Text>
    );
  }

  return (
    <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: spacing.sm }}>
      {complaints.map((complaint) => (
        <ReportCard key={complaint.id} complaint={complaint} />
      ))}
    </ScrollView>
  );
}

export function ComplaintFab() {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'new' | 'mine'>('new');
  const [mode, setMode] = useState<'text' | 'voice'>('text');
  const [body, setBody] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  const { data: complaints = [], isLoading } = useQuery({
    queryKey: ['complaints'],
    queryFn: () => api.get('/complaints').then((r) => r.data as Complaint[]),
    // A reply can arrive at any time and there is no push channel, so the
    // badge is kept current by a cheap poll rather than only on app start.
    refetchInterval: 120_000,
  });

  const unreadCount = complaints.filter((c) => c.has_unread_response).length;

  const submitText = useMutation({
    mutationFn: () =>
      queueOrSend('post', '/complaints', { type: 'text', body }, { label: 'Complaint' }),
    onSuccess: handleSuccess,
  });

  const submitVoice = useMutation({
    mutationFn: async (uri: string) =>
      // A complaint is often *about* being somewhere with no service, so this
      // is the last write that should require a connection.
      queueOrSendFile(
        'post',
        '/complaints',
        { uri, name: 'complaint.m4a', type: 'audio/m4a', field: 'audio' },
        { type: 'voice' },
        { label: 'Voice complaint' },
      ),
    onSuccess: handleSuccess,
  });

  async function handleSuccess() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setBody('');
    await queryClient.invalidateQueries({ queryKey: ['complaints'] });
    // Land on the list rather than closing outright: the report is now a
    // thing with a status, and that is worth seeing once.
    setTab('mine');
  }

  async function handleRecordToggle() {
    if (recorderState.isRecording) {
      await recorder.stop();
      if (recorder.uri) submitVoice.mutate(recorder.uri);
      return;
    }
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      // Alert.alert does nothing on react-native-web, so the refusal is shown
      // in place instead of vanishing.
      setPermissionDenied(true);
      return;
    }
    setPermissionDenied(false);
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  }

  function openSheet() {
    setTab(unreadCount > 0 ? 'mine' : 'new');
    setOpen(true);
  }

  const submitError = submitText.error ?? submitVoice.error;

  return (
    <>
      <Pressable
        onPress={openSheet}
        accessibilityRole="button"
        accessibilityLabel={unreadCount > 0 ? 'Report a problem, you have a reply' : 'Report a problem'}
        style={{
          // A utility strip rather than a floating disc. As a FAB this sat on
          // top of whichever primary button happened to land at that height,
          // and it isn't a primary action in the first place.
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-end',
          gap: 6,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
        }}
      >
        <FlagIcon color={unreadCount > 0 ? theme.accent : theme.inkMuted} size={13} />
        <Text
          style={{
            fontFamily: fonts.bodyMedium,
            fontSize: 12,
            color: unreadCount > 0 ? theme.accent : theme.inkMuted,
          }}
        >
          {unreadCount > 0 ? `Reply to your report (${unreadCount})` : 'Report a problem'}
        </Text>
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000055' }}>
          <View
            style={{
              backgroundColor: theme.card,
              borderTopLeftRadius: radius.lg,
              borderTopRightRadius: radius.lg,
              padding: spacing.lg,
              gap: spacing.md,
            }}
          >
            <Text style={{ fontFamily: fonts.display, fontSize: 18, color: theme.ink }}>Report an issue</Text>

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Button title="New report" variant={tab === 'new' ? 'primary' : 'ghost'} onPress={() => setTab('new')} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title={unreadCount > 0 ? `My reports (${unreadCount})` : 'My reports'}
                  variant={tab === 'mine' ? 'primary' : 'ghost'}
                  onPress={() => setTab('mine')}
                />
              </View>
            </View>

            {tab === 'mine' ? (
              <MyReports complaints={complaints} isLoading={isLoading} />
            ) : (
              <>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  {/* Each takes half the row — unwrapped, they collapsed to their label width. */}
                  <View style={{ flex: 1 }}>
                    <Button title="Text" variant={mode === 'text' ? 'primary' : 'ghost'} onPress={() => setMode('text')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Voice note"
                      variant={mode === 'voice' ? 'primary' : 'ghost'}
                      onPress={() => setMode('voice')}
                    />
                  </View>
                </View>

                {mode === 'text' ? (
                  <>
                    <TextInput
                      value={body}
                      onChangeText={setBody}
                      placeholder="Describe the issue…"
                      placeholderTextColor={theme.inkMuted}
                      multiline
                      numberOfLines={4}
                      style={{
                        borderWidth: 1,
                        borderColor: theme.line,
                        borderRadius: radius.md,
                        padding: spacing.md,
                        minHeight: 100,
                        textAlignVertical: 'top',
                        fontFamily: fonts.body,
                        fontSize: 15,
                        color: theme.ink,
                      }}
                    />
                    <Button
                      title="Send report"
                      onPress={() => submitText.mutate()}
                      disabled={!body.trim()}
                      loading={submitText.isPending}
                    />
                  </>
                ) : (
                  <>
                    <Button
                      title={
                        recorderState.isRecording
                          ? `Stop (${Math.round(recorderState.durationMillis / 1000)}s)`
                          : 'Record voice note'
                      }
                      onPress={handleRecordToggle}
                      loading={submitVoice.isPending}
                    />
                    {permissionDenied && (
                      <Notice>Microphone access is required to record a voice note.</Notice>
                    )}
                  </>
                )}

                <MutationNotice error={submitError} fallback="We could not send that. Try again." />

                <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}>
                  We are told as soon as you send this, and our reply appears under "My reports".
                </Text>
              </>
            )}

            <Button title="Close" variant="ghost" onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}
