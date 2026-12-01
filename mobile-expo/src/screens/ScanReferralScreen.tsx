import { useState } from 'react';
import { View } from 'react-native';
import { LocalizedText as Text } from '../components/LocalizedText';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useTranslation } from 'react-i18next';
import * as Haptics from 'expo-haptics';
import { parseReferralToken } from '../lib/referralToken';
import { useTheme, fonts, spacing, radius, type } from '../theme';
import { ScreenContainer, Button, Notice, Eyebrow } from '../components/ui';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';

type Props = NativeStackScreenProps<RootStackParamList, 'ScanReferral'>;

/**
 * Scans an agent's referral QR code.
 *
 * `app.json` has been telling candidates the camera is needed to "scan
 * referral QR codes" since the first release, while the only way to be
 * attributed to an agent was for the phone's own camera app to catch the deep
 * link. On a phone whose camera does not do that — or where the agent is
 * showing the code on their own screen — there was no way in at all. This is
 * the screen that permission prompt was describing.
 */
export default function ScanReferralScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState<string | null>(null);
  // Scanning is not throttled by the camera: without this the same code fires
  // the handler dozens of times a second.
  const [handled, setHandled] = useState(false);

  function handleScan(data: string) {
    if (handled) return;

    const token = parseReferralToken(data);

    if (!token) {
      setError(t('scan_invalid'));
      return;
    }

    setHandled(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Back to sign-in with the token attached, which is exactly the state the
    // deep link produces — one path, not two.
    navigation.navigate('PhoneEntry', { ref: token });
  }

  return (
    <ScreenContainer>
      <View style={{ flex: 1, gap: spacing.lg, paddingTop: spacing.xl }}>
        <View style={{ gap: spacing.sm }}>
          <Eyebrow>{t('scan_eyebrow')}</Eyebrow>
          <Text style={{ ...type.title, color: theme.ink }}>{t('scan_title')}</Text>
          <Text style={{ ...type.body, color: theme.inkMuted }}>{t('scan_hint')}</Text>
        </View>

        {permission?.granted ? (
          <View
            style={{
              flex: 1,
              maxHeight: 380,
              borderRadius: radius.lg,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: theme.line,
            }}
          >
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handled ? undefined : ({ data }) => handleScan(data)}
            />
          </View>
        ) : (
          <View style={{ gap: spacing.md }}>
            <Text style={{ ...type.body, color: theme.inkMuted }}>{t('scan_permission')}</Text>
            <Button title={t('scan_allow')} onPress={() => requestPermission()} />
          </View>
        )}

        {error && <Notice>{error}</Notice>}

        <View style={{ gap: spacing.sm }}>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: theme.inkMuted }}>
            {t('scan_optional')}
          </Text>
          <Button title={t('scan_skip')} variant="ghost" onPress={() => navigation.navigate('PhoneEntry')} />
        </View>
      </View>
    </ScreenContainer>
  );
}
