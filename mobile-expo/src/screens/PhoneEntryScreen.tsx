import { useState } from 'react';
import { View, KeyboardAvoidingView, Platform } from 'react-native';
import { LocalizedText as Text } from '../components/LocalizedText';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { parseApiError } from '../lib/apiError';
import { useTheme, spacing, type } from '../theme';
import { ScreenContainer, Wordmark, Button, Field, StepLedger, Notice } from '../components/ui';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';

type Props = NativeStackScreenProps<RootStackParamList, 'PhoneEntry'>;

export default function PhoneEntryScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { requestOtp } = useAuth();
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const referralToken = route.params?.ref;

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      const dispatch = await requestOtp(phone, referralToken);
      navigation.navigate('OtpVerify', {
        phone,
        debugCode: dispatch.debugCode,
        resendIn: dispatch.resendAvailableIn,
        channel: dispatch.channel,
      });
    } catch (e) {
      // The server has more to say than "that failed": a badly formatted
      // number, or how long until another code may be requested.
      const failure = parseApiError(e);
      setError(failure.offline ? t('offline_error') : (failure.message ?? t('phone_error')));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenContainer>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Wordmark />
          <LanguageSwitcher />
        </View>

        <View style={{ flex: 1, gap: spacing.xl, paddingTop: spacing.xxl }}>
          <View style={{ gap: spacing.sm }}>
            <Text style={{ ...type.title, color: theme.ink }}>{t('tagline')}</Text>
            <Text style={{ ...type.body, color: theme.inkMuted }}>{t('phone_intro')}</Text>
          </View>

          {referralToken && <Notice tone="pending">{t('referral_notice')}</Notice>}

          <View style={{ gap: spacing.md }}>
            <Field
              label={t('phone_prompt')}
              keyboardType="phone-pad"
              placeholder={t('phone_placeholder')}
              value={phone}
              onChangeText={(v) => {
                setPhone(v);
                if (error) setError(null);
              }}
              autoFocus
            />
            {error && <Notice>{error}</Notice>}
            <Button title={t('send_code')} onPress={handleSubmit} disabled={!phone} loading={submitting} />
            {/* The other way in: an agent's QR code, which the app now scans
                itself rather than relying on the phone's camera app catching
                the deep link. */}
            {!referralToken && (
              <Button title={t('scan_cta')} variant="ghost" onPress={() => navigation.navigate('ScanReferral')} />
            )}
          </View>
        </View>

        <StepLedger step={0} total={2} label={t('step_phone')} />
      </ScreenContainer>
    </KeyboardAvoidingView>
  );
}
