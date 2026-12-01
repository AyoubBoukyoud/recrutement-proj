import { useState } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import { LocalizedText as Text } from '../components/LocalizedText';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { api } from '../lib/api';
import { formatLong } from '../lib/date';
import type { DailyTasks, Engagement, TaskAssignment } from '../types/task';
import {
  ScreenContainer,
  Card,
  Button,
  Field,
  Eyebrow,
  Notice,
  CheckMark,
  Loading,
  MutationNotice,
} from '../components/ui';
import { useTheme, fonts, spacing, radius, type } from '../theme';

/**
 * How the hour is going. Deliberately says nothing accusing when no work has
 * been assigned: that is an administrator not having set anything, and telling
 * the candidate they are at 0% would blame them for it.
 */
function EngagementCard({ engagement }: { engagement: Engagement }) {
  const theme = useTheme();
  const { minutes_last_7_days: minutes, daily_target_minutes: target } = engagement;
  const weeklyTarget = target * 7;
  const progress = weeklyTarget === 0 ? 0 : Math.min(1, minutes / weeklyTarget);

  if (engagement.completion_rate === null) {
    return (
      <Card>
        <Text style={{ fontFamily: fonts.body, fontSize: 14, color: theme.inkMuted, lineHeight: 20 }}>
          Nothing has been set for you yet. Your advisor assigns about an hour of preparation a day —
          it will appear here.
        </Text>
      </Card>
    );
  }

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Eyebrow tone={engagement.streak_days > 0 ? 'accent' : 'muted'}>
          {engagement.streak_days > 0 ? `${engagement.streak_days}-day streak` : 'Get started'}
        </Eyebrow>
        <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: theme.inkMuted }}>
          {`${minutes} / ${weeklyTarget} min this week`}
        </Text>
      </View>

      <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.line, overflow: 'hidden' }}>
        <View
          style={{
            height: '100%',
            width: `${progress * 100}%`,
            backgroundColor: progress >= 1 ? theme.accent : theme.attention,
          }}
        />
      </View>

      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
        {`${engagement.completed} of ${engagement.assigned} activities done`}
        {engagement.overdue > 0 ? ` · ${engagement.overdue} to catch up on` : ''}
      </Text>
    </Card>
  );
}

/**
 * One activity. Completing it asks how long it actually took — the number an
 * advisor uses to tell whether the estimates are honest, and the one that
 * makes the hour feel counted rather than assumed.
 */
function AssignmentCard({ assignment, onChanged }: { assignment: TaskAssignment; onChanged: () => void }) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [minutes, setMinutes] = useState(
    assignment.minutes_spent?.toString() ?? assignment.task?.estimated_minutes?.toString() ?? '',
  );
  const [note, setNote] = useState(assignment.candidate_note ?? '');

  const mutation = useMutation({
    mutationFn: (status: TaskAssignment['status']) =>
      api.patch(`/candidate/tasks/${assignment.id}`, {
        status,
        minutes_spent: status === 'completed' && minutes ? Number(minutes) : null,
        candidate_note: note || null,
      }),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setExpanded(false);
      onChanged();
    },
  });

  const done = assignment.status === 'completed';

  return (
    <Card style={{ gap: spacing.sm, borderColor: assignment.is_overdue ? theme.attention : theme.line }}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}
      >
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: radius.sm,
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 1,
            backgroundColor: done ? theme.accent : 'transparent',
            borderWidth: done ? 0 : 1.5,
            borderColor: theme.line,
          }}
        >
          {done && <CheckMark color={theme.card} size={11} />}
        </View>

        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={{
              fontFamily: fonts.bodySemiBold,
              fontSize: 15,
              color: done ? theme.inkMuted : theme.ink,
            }}
          >
            {assignment.task?.title ?? 'Activity'}
          </Text>
          <Text style={{ ...type.eyebrow, fontSize: 10, color: theme.inkMuted }}>
            {[
              assignment.task ? `${assignment.task.estimated_minutes} MIN` : null,
              assignment.task?.category.toUpperCase(),
              assignment.is_overdue ? formatLong(assignment.assigned_for.slice(0, 10)).toUpperCase() : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </Pressable>

      {assignment.task?.description && expanded && (
        <Text style={{ fontFamily: fonts.body, fontSize: 14, color: theme.ink, lineHeight: 20 }}>
          {assignment.task.description}
        </Text>
      )}

      {/* An advisor wrote back about this piece of work. */}
      {assignment.admin_feedback && (
        <Notice tone="pending">{assignment.admin_feedback}</Notice>
      )}

      {expanded && !done && (
        <View style={{ gap: spacing.sm }}>
          <Field
            label="How long did it take?"
            hint="minutes"
            value={minutes}
            onChangeText={setMinutes}
            keyboardType="number-pad"
          />
          <Field
            label="Anything to flag?"
            value={note}
            onChangeText={setNote}
            placeholder="Optional — your advisor reads this."
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 2 }}>
              <Button
                title="Mark done"
                onPress={() => mutation.mutate('completed')}
                loading={mutation.isPending}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Skip" variant="ghost" onPress={() => mutation.mutate('skipped')} />
            </View>
          </View>
        </View>
      )}

      {expanded && done && (
        <Button title="Reopen" variant="ghost" onPress={() => mutation.mutate('assigned')} />
      )}

      <MutationNotice error={mutation.error} fallback="We could not save that. Try again." />
    </Card>
  );
}

function Group({ title, assignments, onChanged }: { title: string; assignments: TaskAssignment[]; onChanged: () => void }) {
  if (assignments.length === 0) return null;

  return (
    <View style={{ gap: spacing.sm }}>
      <Eyebrow>{title}</Eyebrow>
      {assignments.map((assignment) => (
        <AssignmentCard key={assignment.id} assignment={assignment} onChanged={onChanged} />
      ))}
    </View>
  );
}

export default function DailyTasksScreen() {
  const theme = useTheme();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['candidate-tasks'],
    queryFn: () => api.get('/candidate/tasks').then((r) => r.data as DailyTasks),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['candidate-tasks'] });

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xxl }}>
        <Text style={{ ...type.title, fontSize: 22, color: theme.ink }}>Daily preparation</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.inkMuted }}>
          About an hour a day of guided work towards a German placement.
        </Text>

        {isLoading && <Loading />}

        {data && (
          <>
            <EngagementCard engagement={data.engagement} />

            <Group title="Today" assignments={data.today} onChanged={refresh} />
            <Group title="Catch up" assignments={data.overdue} onChanged={refresh} />
            <Group title="Coming up" assignments={data.upcoming} onChanged={refresh} />
            <Group title="Recently done" assignments={data.recently_completed} onChanged={refresh} />

            {data.today.length === 0 &&
              data.overdue.length === 0 &&
              data.upcoming.length === 0 &&
              data.engagement.completion_rate !== null && (
                <Card>
                  <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: theme.success }}>
                    Nothing outstanding — you are up to date.
                  </Text>
                </Card>
              )}
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}
