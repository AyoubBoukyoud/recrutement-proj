import { useState } from 'react';
import { View, ScrollView, ActivityIndicator } from 'react-native';
import { LocalizedText as Text } from '../components/LocalizedText';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { queueOrSendFile } from '../lib/offlineQueue';
import { pickDocumentFile, type PickedFile } from '../lib/pickDocumentFile';
import { fieldLabel } from '../lib/profileFieldLabels';
import type { CandidateDocument, DocumentType, ProfileUpdateResult } from '../types/profile';
import { ScreenContainer, Card, Button, Field, Notice, MutationNotice, Loading } from '../components/ui';
import { useTheme, fonts, spacing, type } from '../theme';

const TYPES: { value: DocumentType; label: string }[] = [
  { value: 'cv', label: 'CV' },
  { value: 'certificate', label: 'Language certificate' },
  { value: 'diploma', label: 'Diploma' },
];

function StatusLabel({ status }: { status: CandidateDocument['ocr_status'] }) {
  const theme = useTheme();
  const map = {
    pending: { text: 'Queued for scanning…', color: theme.inkMuted },
    processing: { text: 'Scanning…', color: theme.accent },
    completed: { text: 'Scanned ✓', color: theme.success },
    needs_review: { text: 'Scanned, but check the details below', color: theme.attention },
    failed: { text: 'Could not read this page', color: theme.error },
  } as const;
  const { text, color } = map[status];
  return <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color }}>{text}</Text>;
}

/**
 * What to do when the page itself defeated the scanner.
 *
 * The two remedies are genuinely different, and used to be neither: a
 * transient API failure needs the same file run again, a blurry photo needs a
 * better one. Both are offered, with the advice that makes the second attempt
 * more likely to work.
 */
function UnreadablePrompt({ doc }: { doc: CandidateDocument }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['candidate-documents'] });

  const retry = useMutation({
    mutationFn: () => api.post(`/candidate/documents/${doc.id}/retry`),
    onSuccess: invalidate,
  });

  const rescan = useMutation({
    mutationFn: (file: PickedFile) =>
      queueOrSendFile(
        'post',
        `/candidate/documents/${doc.id}/rescan`,
        { uri: file.uri, name: file.name, type: file.type, field: 'file', blob: file.blob },
        {},
        { label: 'Replacement page' },
      ),
    onSuccess: invalidate,
  });

  const failure = retry.error ?? rescan.error;

  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted, lineHeight: 19 }}>
        Nothing readable came off this page. A new photo usually fixes it: lay the document flat, fill
        the frame with it, avoid shadows and flash, and keep the whole page in shot.
      </Text>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button title="Try again" variant="ghost" onPress={() => retry.mutate()} loading={retry.isPending} />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            title="Replace file"
            onPress={async () => {
              const file = await pickDocumentFile();
              if (file) rescan.mutate(file);
            }}
            loading={rescan.isPending}
          />
        </View>
      </View>

      <MutationNotice error={failure} fallback="That did not work. Try again." />
    </View>
  );
}

/**
 * The review form. Confirming it is what writes the values onto the profile —
 * until that path existed, this screen collected the candidate's corrections
 * and dropped them into the extraction row, where nothing ever read them.
 *
 * Every profile field is editable here, not only the four the old form had:
 * when confidence is low the point is to let the candidate *complete* what the
 * scanner half-read, which needs somewhere to type the rest.
 */
function ExtractionReview({ doc }: { doc: CandidateDocument }) {
  const queryClient = useQueryClient();
  const fields = doc.extraction?.extracted_fields;
  const uncertain = doc.ocr_status === 'needs_review';

  // Gemini returns a real name; Tesseract only ever guessed one from a line
  // of OCR text. Read whichever the pipeline produced.
  const [name, setName] = useState(fields?.full_name ?? fields?.probable_name ?? '');
  const [email, setEmail] = useState(fields?.email ?? '');
  const [phone, setPhone] = useState(fields?.phone ?? '');
  const [profession, setProfession] = useState(fields?.profession ?? '');
  const [specialization, setSpecialization] = useState(fields?.specialization ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(fields?.date_of_birth ?? '');
  const [years, setYears] = useState(
    fields?.years_of_experience != null ? String(fields.years_of_experience) : '',
  );

  const [result, setResult] = useState<ProfileUpdateResult | null>(null);

  const reviewMutation = useMutation({
    mutationFn: (overwrite: boolean) =>
      api.patch(`/candidate/documents/${doc.id}/review`, {
        overwrite,
        extracted_fields: {
          ...fields,
          full_name: name,
          email,
          phone,
          profession,
          specialization,
          date_of_birth: dateOfBirth,
          years_of_experience: years === '' ? null : Number(years),
        },
      }),
    onSuccess: async (response) => {
      setResult(response.data.profile_update as ProfileUpdateResult);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['candidate-documents'] }),
        // The profile itself just changed — the builder and its completeness
        // indicator are looking at stale data until they refetch.
        queryClient.invalidateQueries({ queryKey: ['candidate-profile'] }),
        queryClient.invalidateQueries({ queryKey: ['candidate-profile-preview'] }),
      ]);
    },
  });

  if (doc.ocr_status === 'pending' || doc.ocr_status === 'processing') {
    return <ActivityIndicator style={{ marginTop: spacing.sm }} />;
  }

  const alreadyReviewed = Boolean(doc.extraction?.reviewed_at);
  const educations = fields?.educations ?? [];
  const languages = fields?.languages ?? [];

  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
      {uncertain && (
        <Notice tone="pending">
          Some of this was hard to read. Correct anything wrong and fill in what is missing — what you
          confirm here is what goes onto your profile.
        </Notice>
      )}

      <Field label="Name on document" value={name} onChangeText={setName} />
      <Field
        label="Date of birth"
        hint="YYYY-MM-DD"
        value={dateOfBirth}
        onChangeText={setDateOfBirth}
        placeholder="1996-04-02"
      />
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
      <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field label="Profession" value={profession} onChangeText={setProfession} />
      <Field label="Specialisation" value={specialization} onChangeText={setSpecialization} />
      <Field label="Years of experience" value={years} onChangeText={setYears} keyboardType="number-pad" />

      {/* Read-only: these are richer than the review form's edits, so showing
          them confirms the document was understood without pretending each row
          is editable here. They are applied on confirm all the same. */}
      {educations.length > 0 && (
        <SummaryList
          title="Education found"
          items={educations.map((e) =>
            [e.field ?? e.level, e.institution, e.started_at?.slice(0, 4)].filter(Boolean).join(' · '),
          )}
        />
      )}
      {languages.length > 0 && (
        <SummaryList
          title="Languages found"
          items={languages.map((l) => `${l.language.toUpperCase()}${l.cefr_level ? ` · ${l.cefr_level}` : ''}`)}
        />
      )}

      <Button
        title={alreadyReviewed ? 'Reviewed ✓ — apply again' : 'Confirm and add to my profile'}
        variant="ghost"
        onPress={() => reviewMutation.mutate(false)}
        loading={reviewMutation.isPending}
      />

      <MutationNotice error={reviewMutation.error} fallback="We could not save that." />
      {result && <AppliedSummary result={result} onOverwrite={() => reviewMutation.mutate(true)} />}
    </View>
  );
}

/**
 * Says what actually landed on the profile. Anything the candidate had already
 * typed is kept by default, so the skipped list is not a failure — it is the
 * one place where replacing their own entry is offered explicitly, instead of
 * happening behind their back.
 */
function AppliedSummary({
  result,
  onOverwrite,
}: {
  result: ProfileUpdateResult;
  onOverwrite: () => void;
}) {
  const theme = useTheme();
  const nothing = result.applied.length === 0 && result.skipped.length === 0;

  return (
    <View style={{ gap: spacing.sm }}>
      {result.applied.length > 0 && (
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: theme.success }}>
          {`Added to your profile: ${result.applied.map(fieldLabel).join(', ')}.`}
        </Text>
      )}

      {nothing && (
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
          Nothing new to add — your profile already has everything this document says.
        </Text>
      )}

      {result.skipped.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted, lineHeight: 19 }}>
            {`Kept what you already entered for: ${result.skipped.map(fieldLabel).join(', ')}.`}
          </Text>
          <Button title="Use the document's version instead" variant="ghost" onPress={onOverwrite} />
        </View>
      )}
    </View>
  );
}

function SummaryList({ title, items }: { title: string; items: string[] }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ ...type.eyebrow, color: theme.inkMuted }}>{title.toUpperCase()}</Text>
      {items.map((item, i) => (
        <Text key={i} style={{ fontFamily: fonts.body, fontSize: 13, color: theme.ink }}>
          {item}
        </Text>
      ))}
    </View>
  );
}

function DocumentRow({ doc }: { doc: CandidateDocument }) {
  const theme = useTheme();
  const reviewable = doc.ocr_status === 'completed' || doc.ocr_status === 'needs_review';
  // An unconfirmed scan is the one thing on this screen still needing the
  // candidate's attention, so it opens itself rather than hiding behind a link.
  const [expanded, setExpanded] = useState(reviewable && !doc.extraction?.reviewed_at);

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
        <Text style={{ fontFamily: fonts.bodySemiBold, fontSize: 14, color: theme.ink }}>
          {TYPES.find((t) => t.value === doc.type)?.label}
        </Text>
        <StatusLabel status={doc.ocr_status} />
      </View>

      {reviewable && (
        <Text
          onPress={() => setExpanded((v) => !v)}
          style={{ fontFamily: fonts.body, fontSize: 12, color: theme.accentDim, marginTop: 4 }}
        >
          {expanded ? 'Hide details' : 'Review extracted details'}
        </Text>
      )}

      {reviewable && expanded && <ExtractionReview doc={doc} />}
      {doc.ocr_status === 'failed' && <UnreadablePrompt doc={doc} />}
    </Card>
  );
}

export default function DocumentsScreen() {
  const theme = useTheme();
  const queryClient = useQueryClient();

  const { data: documents = [], isLoading } = useQuery({
    queryKey: ['candidate-documents'],
    queryFn: () => api.get('/candidate/documents').then((r) => r.data as CandidateDocument[]),
    refetchInterval: (query) =>
      (query.state.data ?? []).some((d) => d.ocr_status === 'pending' || d.ocr_status === 'processing')
        ? 2000
        : false,
  });

  const uploadMutation = useMutation({
    mutationFn: ({ type, file }: { type: DocumentType; file: PickedFile }) =>
      queueOrSendFile(
        'post',
        '/candidate/documents',
        { uri: file.uri, name: file.name, type: file.type, field: 'file', blob: file.blob },
        { type },
        { label: `${type} upload` },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['candidate-documents'] }),
  });

  /**
   * A CV is nearly always a PDF, so this uses the document picker rather than
   * the photo library — the old image-only path could not select one, and
   * hardcoded every upload as document.jpg regardless of what it was.
   */
  async function pickAndUpload(type: DocumentType) {
    const file = await pickDocumentFile();
    if (file) uploadMutation.mutate({ type, file });
  }

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xxl }}>
        <Text style={{ ...type.title, fontSize: 22, color: theme.ink }}>Documents</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
          Upload your CV, language certificates and diplomas. What you confirm after a scan is added
          straight to your profile.
        </Text>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {TYPES.map((t) => (
            <View key={t.value} style={{ flexGrow: 1 }}>
              <Button title={`Add ${t.label}`} variant="ghost" onPress={() => pickAndUpload(t.value)} />
            </View>
          ))}
        </View>

        {isLoading && <Loading />}
        {documents.map((doc) => (
          <DocumentRow key={doc.id} doc={doc} />
        ))}
      </ScrollView>
    </ScreenContainer>
  );
}
