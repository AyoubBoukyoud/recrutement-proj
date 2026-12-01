import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { LocalizedText as Text } from '../../components/LocalizedText';
import { useMutation } from '@tanstack/react-query';
import { queueOrSend } from '../../lib/offlineQueue';
import type { AvailabilityStatus, CandidateProfile } from '../../types/profile';
import { MutationNotice } from '../../components/ui';
import { useTheme, fonts, spacing, radius } from '../../theme';
import { StepFooter } from './ProfileBuilderScreen';

const OPTIONS: { value: AvailabilityStatus; label: string; hint: string }[] = [
  { value: 'immediate', label: 'Immediately available', hint: 'Ready to start now' },
  { value: 'within_1_month', label: 'Within 1 month', hint: 'Needs a short notice period' },
  { value: 'within_2_months', label: 'Within 2 months', hint: 'Needs a longer notice period' },
];

export default function AvailabilityStep({
  profile,
  onSaved,
  onBack,
}: {
  profile: CandidateProfile;
  onSaved: () => void;
  onBack: () => void;
}) {
  const theme = useTheme();
  const [selected, setSelected] = useState<AvailabilityStatus | null>(profile.availability_status);

  const mutation = useMutation({
    mutationFn: () =>
      queueOrSend(
        'put',
        '/candidate/profile',
        { availability_status: selected, base_updated_at: profile.updated_at },
        { label: 'Availability' },
      ),
    onSuccess: onSaved,
  });

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
        Recruiters filter candidates by this — be realistic.
      </Text>

      <View style={{ gap: spacing.sm }}>
        {OPTIONS.map((opt) => {
          const active = selected === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => setSelected(opt.value)}
              style={{
                borderWidth: active ? 2 : 1,
                borderColor: active ? theme.accent : theme.line,
                borderRadius: radius.lg,
                padding: spacing.md,
                backgroundColor: theme.card,
              }}
            >
              <Text style={{ fontFamily: fonts.bodySemiBold, fontSize: 15, color: theme.ink }}>{opt.label}</Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>{opt.hint}</Text>
            </Pressable>
          );
        })}
      </View>

      <MutationNotice error={mutation.error} />
      <StepFooter onNext={() => mutation.mutate()} onBack={onBack} nextDisabled={!selected} nextLoading={mutation.isPending} />
    </View>
  );
}
