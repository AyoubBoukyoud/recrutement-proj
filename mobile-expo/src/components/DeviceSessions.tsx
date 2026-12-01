import { View, Text, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useTheme, fonts, spacing, type } from '../theme';
import { Card, Button, Eyebrow, Notice, MutationNotice } from './ui';

type Session = {
  id: number;
  device_name: string;
  last_used_at: string | null;
  created_at: string;
  current: boolean;
};

/**
 * Every device this candidate is signed in on.
 *
 * Sanctum tokens do not expire, so a sign-in at a cybercafé or on a phone that
 * has since been sold stays valid forever unless it is revoked here. The
 * current device has no revoke button — that is what logging out is.
 */
export function DeviceSessions() {
  const { t } = useTranslation();
  const theme = useTheme();
  const queryClient = useQueryClient();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => (await api.get('/auth/sessions')).data.sessions as Session[],
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['sessions'] });

  const revoke = useMutation({
    mutationFn: (id: number) => api.delete(`/auth/sessions/${id}`),
    onSuccess: refresh,
  });

  const revokeOthers = useMutation({
    mutationFn: () => api.delete('/auth/sessions/others'),
    onSuccess: refresh,
  });

  const sessions = data ?? [];
  const others = sessions.filter((session) => !session.current);
  const failure = revoke.error ?? revokeOthers.error;

  return (
    <Card style={{ gap: spacing.md }}>
      <Eyebrow>{t('account_devices')}</Eyebrow>

      {isLoading && <ActivityIndicator color={theme.accent} />}
      {isError && <Notice>{t('devices_error')}</Notice>}

      {sessions.map((session) => (
        <View key={session.id} style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: theme.ink }}>
                {session.device_name}
              </Text>
              <Text style={{ ...type.body, fontSize: 13, color: theme.inkMuted }}>
                {session.current
                  ? t('device_current')
                  : session.last_used_at
                    ? t('device_last_used', { when: new Date(session.last_used_at).toLocaleString() })
                    : t('device_never_used')}
              </Text>
            </View>

            {!session.current && (
              <View style={{ width: 110 }}>
                <Button
                  title={t('device_revoke')}
                  variant="ghost"
                  onPress={() => revoke.mutate(session.id)}
                  loading={revoke.isPending && revoke.variables === session.id}
                />
              </View>
            )}
          </View>
          <View style={{ height: 1, backgroundColor: theme.line }} />
        </View>
      ))}

      {others.length > 0 ? (
        <Button
          title={t('device_revoke_others')}
          variant="ghost"
          onPress={() => revokeOthers.mutate()}
          loading={revokeOthers.isPending}
        />
      ) : (
        !isLoading && !isError && (
          <Text style={{ ...type.body, fontSize: 13, color: theme.inkMuted }}>{t('devices_none_other')}</Text>
        )
      )}

      <MutationNotice error={failure} fallback={t('devices_error')} />
    </Card>
  );
}
