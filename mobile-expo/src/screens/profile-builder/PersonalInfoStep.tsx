import { useState } from 'react';
import { View, ScrollView } from 'react-native';
import { LocalizedText as Text } from '../../components/LocalizedText';
import { useMutation } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { queueOrSend } from '../../lib/offlineQueue';
import type { CandidateProfile } from '../../types/profile';
import { Field, MutationNotice } from '../../components/ui';
import { DateField } from '../../components/DateField';
import { birthDateBounds } from '../../lib/date';
import { useTheme, fonts, spacing } from '../../theme';
import { StepFooter } from './ProfileBuilderScreen';

export default function PersonalInfoStep({
  profile,
  onSaved,
}: {
  profile: CandidateProfile;
  onSaved: () => void;
}) {
  const theme = useTheme();
  const [firstName, setFirstName] = useState(profile.first_name ?? '');
  const [lastName, setLastName] = useState(profile.last_name ?? '');
  const [profession, setProfession] = useState(profile.profession ?? '');
  const [specialization, setSpecialization] = useState(profile.specialization ?? '');
  const [experience, setExperience] = useState(profile.years_of_experience?.toString() ?? '');
  const [dob, setDob] = useState(profile.date_of_birth?.slice(0, 10) ?? '');

  const mutation = useMutation({
    mutationFn: () =>
      queueOrSend('put', '/candidate/profile', {
        first_name: firstName,
        last_name: lastName,
        profession: profession || null,
        specialization: specialization || null,
        years_of_experience: experience ? Number(experience) : null,
        date_of_birth: dob || undefined,
        // What this edit was composed against, so a copy of the dossier
        // edited elsewhere is not silently overwritten on reconnect.
        base_updated_at: profile.updated_at,
      }, { label: 'Personal details' }),
    onSuccess: () => {
      Haptics.selectionAsync();
      onSaved();
    },
  });

  const birthBounds = birthDateBounds();
  const canContinue = firstName.trim().length > 0 && lastName.trim().length > 0;

  return (
    // No heading here — the ledger above already names the step, and repeating
    // it pushed the form down a line for nothing.
    <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xxl * 2 }}>
      <Field label="First name" value={firstName} onChangeText={setFirstName} />
      <Field label="Last name" value={lastName} onChangeText={setLastName} />
      <DateField
        label="Date of birth"
        value={dob}
        onChange={setDob}
        minimumDate={birthBounds.min}
        maximumDate={birthBounds.max}
      />
      <Field label="Profession" value={profession} onChangeText={setProfession} placeholder="e.g. Nurse" />
      <Field
        label="Specialization"
        value={specialization}
        onChangeText={setSpecialization}
        placeholder="e.g. ICU"
      />
      <Field
        label="Years of experience"
        value={experience}
        onChangeText={setExperience}
        keyboardType="number-pad"
      />
      <MutationNotice error={mutation.error} />
      <StepFooter
        onNext={() => mutation.mutate()}
        nextDisabled={!canContinue}
        nextLoading={mutation.isPending}
      />
    </ScrollView>
  );
}
