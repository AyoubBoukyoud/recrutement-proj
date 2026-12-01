import { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { conflictCount, flushQueue, pendingCount, subscribeToConnectivityRestored } from '../lib/offlineQueue';
import { useTheme, fonts, spacing } from '../theme';

export function OfflineBanner() {
  const theme = useTheme();
  const { t } = useTranslation();
  const [pending, setPending] = useState(0);
  const [conflicts, setConflicts] = useState(0);

  useEffect(() => {
    const read = () => {
      setPending(pendingCount());
      setConflicts(conflictCount());
    };

    read();

    const unsubscribe = subscribeToConnectivityRestored(async () => {
      await flushQueue();
      read();
    });

    const interval = setInterval(read, 3000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, []);

  if (pending === 0 && conflicts === 0) return null;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.sm,
        backgroundColor: theme.attentionSoft,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
      }}
    >
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.attention }} />
      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 12, color: '#6b4d13', flexShrink: 1 }}>
        {conflicts > 0 ? t('sync_needs_you', { count: conflicts }) : t('pending_sync', { count: pending })}
      </Text>
    </View>
  );
}
