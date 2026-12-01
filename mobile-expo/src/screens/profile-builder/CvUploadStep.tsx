import { useEffect, useRef, useState } from 'react';
import { View, ScrollView, ActivityIndicator } from 'react-native';
import { LocalizedText as Text } from '../../components/LocalizedText';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { uploadFile } from '../../lib/offlineQueue';
import { pickDocumentFile } from '../../lib/pickDocumentFile';
import { fieldLabel } from '../../lib/profileFieldLabels';
import type { CandidateDocument, ProfileUpdateResult } from '../../types/profile';
import { Card, Button, Notice, MutationNotice } from '../../components/ui';
import { useTheme, fonts, spacing } from '../../theme';
import { StepFooter } from './ProfileBuilderScreen';

/**
 * First thing a candidate sees: upload a CV and let it fill the rest of the
 * form, or skip straight to typing it by hand. Entirely optional — the
 * section it feeds (`cv`) is not in `ProfileCompleteness::REQUIRED`, so
 * nothing here blocks moving on.
 *
 * The heavy lifting — OCR, structured extraction, deciding which fields are
 * safe to write onto a blank profile — already exists for the Documents tab.
 * This step is just that same pipeline, entered a step earlier and applied
 * automatically instead of waiting for the candidate to go review it later.
 */
export default function CvUploadStep({ onNext }: { onNext: () => void }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [documentId, setDocumentId] = useState<number | null>(null);
  const [applied, setApplied] = useState<ProfileUpdateResult | null>(null);
  // Guards the auto-apply effect below so it fires once per scan, not once
  // per poll tick while the status sits at `completed`/`needs_review`.
  const appliedFor = useRef<number | null>(null);

  const invalidateProfile = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['candidate-profile'] }),
      queryClient.invalidateQueries({ queryKey: ['candidate-profile-preview'] }),
    ]);

  const upload = useMutation({
    mutationFn: async () => {
      const file = await pickDocumentFile();
      if (!file) return null;

      const created = await uploadFile(
        'post',
        '/candidate/documents',
        { uri: file.uri, name: file.name, type: file.type, field: 'file', blob: file.blob },
        { type: 'cv' },
      );
      return created as CandidateDocument;
    },
    onSuccess: (document) => {
      if (document) setDocumentId(document.id);
    },
  });

  const { data: document } = useQuery({
    queryKey: ['candidate-documents', documentId],
    queryFn: () => api.get(`/candidate/documents/${documentId}`).then((r) => r.data as CandidateDocument),
    enabled: documentId != null,
    refetchInterval: (query) => {
      const status = query.state.data?.ocr_status;
      return status === 'pending' || status === 'processing' ? 2000 : false;
    },
  });

  const apply = useMutation({
    mutationFn: (id: number) => api.patch(`/candidate/documents/${id}/review`, { apply: true, overwrite: false }),
    onSuccess: async (response) => {
      setApplied(response.data.profile_update as ProfileUpdateResult);
      await invalidateProfile();
    },
  });

  // The scan finished — fill the form from it, without making the candidate
  // open the Documents tab to confirm what is already unambiguous. Corrections
  // are still possible there afterwards; this just saves the trip for the
  // common case where the CV read cleanly.
  useEffect(() => {
    if (!document || !documentId) return;
    if (document.ocr_status !== 'completed' && document.ocr_status !== 'needs_review') return;
    if (appliedFor.current === documentId) return;
    appliedFor.current = documentId;
    apply.mutate(documentId);
  }, [document, documentId]);

  const status = document?.ocr_status;
  const scanning = status === 'pending' || status === 'processing';
  const failed = status === 'failed';

  return (
    <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xxl * 2 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted, lineHeight: 19 }}>
        Add your CV and we will pre-fill your name, profession, education and languages from it. Entirely
        optional — you can just as well fill everything in yourself on the next steps.
      </Text>

      {!documentId && (
        <Button
          title="Add my CV"
          onPress={() => upload.mutate()}
          loading={upload.isPending}
        />
      )}

      <MutationNotice error={upload.error} fallback="We could not read that file. Try again." />

      {documentId && (
        <Card style={{ gap: spacing.sm }}>
          {scanning && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <ActivityIndicator color={theme.accent} />
              <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: theme.inkMuted }}>
                Reading your CV…
              </Text>
            </View>
          )}

          {apply.isPending && (
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: theme.inkMuted }}>
              Filling in your form…
            </Text>
          )}

          {applied && (
            <View style={{ gap: 4 }}>
              <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: theme.success }}>
                {applied.applied.length > 0
                  ? `Pre-filled: ${applied.applied.map(fieldLabel).join(', ')}.`
                  : 'Read your CV, but found nothing new to fill in.'}
              </Text>
              {status === 'needs_review' && (
                <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}>
                  Some of it was hard to read — check the next steps and correct anything that looks off.
                </Text>
              )}
            </View>
          )}

          {failed && (
            <View style={{ gap: spacing.sm }}>
              <Notice>We could not read that file. You can try another one, or just fill the form in yourself.</Notice>
              <Button
                title="Try a different file"
                variant="ghost"
                onPress={() => {
                  setDocumentId(null);
                  setApplied(null);
                  upload.mutate();
                }}
              />
            </View>
          )}

          <MutationNotice error={apply.error} fallback="We could not apply those details to your profile." />
        </Card>
      )}

      <StepFooter onNext={onNext} nextDisabled={scanning || apply.isPending} />
    </ScrollView>
  );
}
