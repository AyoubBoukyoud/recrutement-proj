import { useState } from 'react';
import { View } from 'react-native';
import { LocalizedText as Text } from '../components/LocalizedText';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { pendingCount } from '../lib/offlineQueue';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { DeviceSessions } from '../components/DeviceSessions';
import { PendingChanges } from '../components/PendingChanges';
import { PhoneChangeCard } from '../components/PhoneChangeCard';
import { ScreenContainer, ScreenHeader, Card, Button, Eyebrow, Notice } from '../components/ui';
import { useTheme, fonts, spacing, type } from '../theme';

/**
 * Everything about the session rather than the dossier: who is signed in, the
 * app language, and the way out. The profile tab is the form the candidate is
 * filling in, so account controls do not belong there.
 */
export default function AccountScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();

  // Two-step rather than Alert.alert, which silently does nothing on
  // react-native-web — the tap would look ignored on the browser target.
  const [confirming, setConfirming] = useState(false);
  const [unsynced, setUnsynced] = useState(0);
  const [busy, setBusy] = useState(false);

  function askToConfirm() {
    // Read it at the moment of asking; the queue drains in the background.
    setUnsynced(pendingCount());
    setConfirming(true);
  }

  async function confirmLogout() {
    setBusy(true);
    await logout();
    // Otherwise the next candidate to sign in on this device sees the previous
    // one's cached profile until each query happens to refetch.
    queryClient.clear();
  }

  return (
    <ScreenContainer scroll>
      <View style={{ gap: spacing.lg }}>
        <ScreenHeader eyebrow={t('account_session')} title={t('tab_account')} />

        <Card style={{ gap: spacing.md }}>
          <View style={{ gap: spacing.xs }}>
            <Eyebrow>{t('signed_in_as')}</Eyebrow>
            <Text style={{ fontFamily: fonts.mono, fontSize: 18, letterSpacing: 0.5, color: theme.ink }}>
              {user?.phone}
            </Text>
          </View>

          <View style={{ height: 1, backgroundColor: theme.line }} />

          <View style={{ gap: spacing.sm }}>
            <Eyebrow>{t('app_language')}</Eyebrow>
            <LanguageSwitcher />
          </View>
        </Card>

        {/* Unsynced work first: it is the one thing on this screen that can
            still be lost, and logging out is directly below. */}
        <PendingChanges />

        {/* Recovery and device control sit above logging out: a candidate who
            has lost their number needs them, and logging out first would make
            both unreachable. */}
        <PhoneChangeCard />

        <DeviceSessions />

        {confirming ? (
          <Card style={{ gap: spacing.md }}>
            <Text style={{ ...type.subtitle, color: theme.ink }}>{t('logout_confirm_title')}</Text>
            <Text style={{ ...type.body, color: theme.inkMuted }}>{t('logout_warning')}</Text>
            {unsynced > 0 && <Notice tone="pending">{t('logout_pending', { count: unsynced })}</Notice>}
            <Button title={t('logout_confirm')} onPress={confirmLogout} loading={busy} />
            <Button title={t('cancel')} variant="ghost" onPress={() => setConfirming(false)} disabled={busy} />
          </Card>
        ) : (
          <Button title={t('logout')} variant="ghost" onPress={askToConfirm} />
        )}
      </View>
    </ScreenContainer>
  );
}
