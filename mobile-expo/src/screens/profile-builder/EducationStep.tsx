import { useState } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import { LocalizedText as Text } from '../../components/LocalizedText';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { queueOrSend } from '../../lib/offlineQueue';
import type { Education, EducationLevel } from '../../types/profile';
import { Field, Card, Button, MutationNotice } from '../../components/ui';
import { DateField } from '../../components/DateField';
import { educationDateBounds, parseIso } from '../../lib/date';
import { useTheme, fonts, spacing, radius } from '../../theme';
import { StepFooter } from './ProfileBuilderScreen';

const LEVELS: { value: EducationLevel; label: string }[] = [
  { value: 'general_school', label: 'General school' },
  { value: 'vocational', label: 'Vocational' },
  { value: 'professional_training', label: 'Professional training' },
  { value: 'bachelor', label: "Bachelor's" },
  { value: 'master', label: "Master's" },
  { value: 'other', label: 'Other' },
];

function LevelPicker({ value, onChange }: { value: EducationLevel; onChange: (v: EducationLevel) => void }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {LEVELS.map((l) => {
        const active = l.value === value;
        return (
          <Pressable
            key={l.value}
            onPress={() => onChange(l.value)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: active ? theme.accent : theme.line,
              backgroundColor: active ? theme.accentSoft : theme.card,
            }}
          >
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: active ? theme.accent : theme.inkMuted }}>
              {l.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function EducationStep({
  educations,
  onSaved,
  onNext,
  onBack,
}: {
  educations: Education[];
  onSaved: () => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const theme = useTheme();
  const [level, setLevel] = useState<EducationLevel>('bachelor');
  const [field, setField] = useState('');
  const [institution, setInstitution] = useState('');
  const [startedAt, setStartedAt] = useState('');
  const [endedAt, setEndedAt] = useState('');
  const schoolBounds = educationDateBounds();

  const addMutation = useMutation({
    mutationFn: () =>
      queueOrSend('post', '/candidate/educations', {
        level,
        field: field || null,
        institution: institution || null,
        started_at: startedAt || null,
        ended_at: endedAt || null,
      }),
    onSuccess: () => {
      setField('');
      setInstitution('');
      setStartedAt('');
      setEndedAt('');
      onSaved();
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: number) =>
      queueOrSend('delete', `/candidate/educations/${id}`, undefined, { label: 'Removed an education entry' }),
    onSuccess: onSaved,
  });

  return (
    <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xxl * 2 }}>

      {educations.map((edu) => (
        <Card key={edu.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodySemiBold, fontSize: 14, color: theme.ink }}>
              {LEVELS.find((l) => l.value === edu.level)?.label}
              {edu.field ? ` · ${edu.field}` : ''}
            </Text>
            {edu.institution && (
              <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>{edu.institution}</Text>
            )}
          </View>
          <Pressable onPress={() => removeMutation.mutate(edu.id)}>
            <Text style={{ color: theme.error, fontFamily: fonts.bodyMedium }}>Remove</Text>
          </Pressable>
        </Card>
      ))}

      <View
        style={{
          borderWidth: 1,
          borderColor: theme.line,
          borderRadius: radius.lg,
          padding: spacing.md,
          gap: spacing.sm,
        }}
      >
        <Text style={{ fontFamily: fonts.bodySemiBold, fontSize: 14, color: theme.ink }}>Add education</Text>
        <LevelPicker value={level} onChange={setLevel} />
        <Field label="Field of study" value={field} onChangeText={setField} placeholder="e.g. Nursing" />
        <Field label="Institution" value={institution} onChangeText={setInstitution} />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <DateField
              label="Started"
              value={startedAt}
              onChange={setStartedAt}
              minimumDate={schoolBounds.min}
              maximumDate={parseIso(endedAt) ?? schoolBounds.max}
              display="short"
              clearable
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <DateField
              label="Ended"
              value={endedAt}
              onChange={setEndedAt}
              // Empty means still studying, so this one stays clearable.
              minimumDate={parseIso(startedAt) ?? schoolBounds.min}
              maximumDate={schoolBounds.max}
              display="short"
              clearable
            />
          </View>
        </View>
        <MutationNotice error={addMutation.error} />
        <Button title="Add" variant="ghost" onPress={() => addMutation.mutate()} loading={addMutation.isPending} />
      </View>

      <StepFooter onNext={onNext} onBack={onBack} />
    </ScrollView>
  );
}
