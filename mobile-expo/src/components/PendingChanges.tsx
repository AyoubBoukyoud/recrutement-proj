import { useCallback, useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import {
  flushQueue,
  pendingItems,
  resolveConflict,
  subscribeToConnectivityRestored,
} from '../lib/offlineQueue';
import type { PendingItem } from '../lib/offlineQueue.types';
import { Card, Button, Eyebrow, Notice } from './ui';
import { useTheme, fonts, spacing, type } from '../theme';

/**
 * What the app is still holding on this device, and the one thing it cannot
 * decide alone.
 *
 * Changes waiting for a connection need no input — they go by themselves. The
 * list exists so "3 changes not synced" in the logout warning is a set of
 * named things rather than a number. Anything the server refused as a
 * conflict, or a file that vanished before it could be sent, stops here and
 * waits for the candidate, because both outcomes destroy work if guessed at.
 */
export function PendingChanges() {
  const theme = useTheme();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [items, setItems] = useState<PendingItem[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);

  const refresh = useCallback(() => setItems(pendingItems()), []);

  useEffect(() => {
    refresh();

    const unsubscribe = subscribeToConnectivityRestored(async () => {
      await flushQueue();
      refresh();
    });
    const interval = setInterval(refresh, 3000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [refresh]);

  async function resolve(item: PendingItem, resolution: 'keep' | 'discard') {
    setBusyId(item.id);
    try {
      await resolveConflict(item.id, resolution);
      // The dossier on screen may now be the other device's version.
      await queryClient.invalidateQueries({ queryKey: ['candidate-profile'] });
    } finally {
      setBusyId(null);
      refresh();
    }
  }

  if (items.length === 0) return null;

  const waiting = items.filter((item) => !item.conflicted);
  const stuck = items.filter((item) => item.conflicted);

  return (
    <Card style={{ gap: spacing.md }}>
      <Eyebrow>{t('sync_title')}</Eyebrow>

      {waiting.length > 0 && (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ ...type.body, fontSize: 13, color: theme.inkMuted }}>{t('sync_waiting')}</Text>
          {waiting.map((item) => (
            <Text key={item.id} style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: theme.ink }}>
              · {item.label}
            </Text>
          ))}
        </View>
      )}

      {stuck.map((item) => (
        <View key={item.id} style={{ gap: spacing.sm }}>
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: theme.ink }}>{item.label}</Text>
          <Notice>{item.error ?? t('sync_conflict_default')}</Notice>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                title={t('sync_keep_mine')}
                onPress={() => resolve(item, 'keep')}
                loading={busyId === item.id}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title={t('sync_discard_mine')}
                variant="ghost"
                onPress={() => resolve(item, 'discard')}
                disabled={busyId === item.id}
              />
            </View>
          </View>
        </View>
      ))}
    </Card>
  );
}
