import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { LocalizedText as Text } from '../../components/LocalizedText';
import { useMutation } from '@tanstack/react-query';
import { queueOrSend } from '../../lib/offlineQueue';
import type { CandidateProfile } from '../../types/profile';
import { MutationNotice } from '../../components/ui';
import { useTheme, fonts, spacing, radius } from '../../theme';
import { StepFooter } from './ProfileBuilderScreen';

function Checkbox({ checked, onPress, label }: { checked: boolean; onPress: () => void; label: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.sm,
        borderWidth: 1,
        borderColor: theme.line,
        borderRadius: radius.md,
        padding: spacing.md,
        backgroundColor: theme.card,
      }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 5,
          borderWidth: 2,
          borderColor: checked ? theme.accent : theme.line,
          backgroundColor: checked ? theme.accent : 'transparent',
          marginTop: 2,
        }}
      />
      <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 14, color: theme.ink }}>{label}</Text>
    </Pressable>
  );
}

export default function ConsentsStep({
  profile,
  onSaved,
  onBack,
}: {
  profile: CandidateProfile;
  onSaved: () => void;
  onBack: () => void;
}) {
  const theme = useTheme();
  const [terms, setTerms] = useState(Boolean(profile.terms_consent_at));
  const [cndp, setCndp] = useState(Boolean(profile.cndp_consent_at));

  const mutation = useMutation({
    mutationFn: () =>
      queueOrSend(
        'put',
        '/candidate/profile',
        { terms_accepted: terms, cndp_accepted: cndp, base_updated_at: profile.updated_at },
        { label: 'Consents' },
      ),
    onSuccess: onSaved,
  });

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
        Required before your profile can be shown to recruiters.
      </Text>

      <Checkbox checked={terms} onPress={() => setTerms((v) => !v)} label="I accept the Terms of Use." />
      <Checkbox
        checked={cndp}
        onPress={() => setCndp((v) => !v)}
        label="I consent to the processing of my personal data under Moroccan data protection law (CNDP)."
      />

      <MutationNotice error={mutation.error} />
      <StepFooter
        onNext={() => mutation.mutate()}
        onBack={onBack}
        nextDisabled={!terms || !cndp}
        nextLoading={mutation.isPending}
        nextLabel="Continue"
      />
    </View>
  );
}
