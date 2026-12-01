import { useState } from 'react';
import { View } from 'react-native';
import { LocalizedText as Text } from '../components/LocalizedText';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { parseApiError } from '../lib/apiError';
import { useCountdown } from '../lib/useCountdown';
import { useTheme, fonts, spacing, type } from '../theme';
import { ScreenContainer, Button, Badge, StepLedger, Notice, Eyebrow } from '../components/ui';
import { OtpInput } from '../components/OtpInput';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../App';

type Props = NativeStackScreenProps<RootStackParamList, 'OtpVerify'>;

export default function OtpVerifyScreen({ route }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { phone, debugCode, resendIn, channel } = route.params;
  const { verifyOtp, requestOtp } = useAuth();
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // A code that ran out of attempts is dead — only a resend revives it.
  const [locked, setLocked] = useState(false);
  const [currentDebugCode, setCurrentDebugCode] = useState(debugCode);
  const [currentChannel, setCurrentChannel] = useState(channel ?? 'log');
  const [cooldown, setCooldown] = useCountdown(resendIn ?? 0);

  async function handleSubmit(value: string) {
    if (locked) return;
    setSubmitting(true);
    setError(null);
    try {
      await verifyOtp(phone, value);
      // App.tsx swaps to the app stack automatically once `user` is set.
    } catch (e) {
      const failure = parseApiError(e);
      setCode('');

      if (failure.offline) {
        setError(t('offline_error'));
      } else if (failure.reason === 'too_many_attempts') {
        setLocked(true);
        setError(t('otp_locked'));
      } else if (failure.attemptsRemaining !== null) {
        setError(`${t('otp_error')} ${t('otp_attempts_left', { count: failure.attemptsRemaining })}`);
      } else {
        setError(failure.message ?? t('otp_error'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0) return;
    setResending(true);
    setError(null);
    setNotice(null);
    setCode('');
    try {
      const dispatch = await requestOtp(phone);
      setCurrentDebugCode(dispatch.debugCode);
      setCurrentChannel(dispatch.channel);
      setCooldown(dispatch.resendAvailableIn);
      setLocked(false);
      setNotice(t('otp_resent'));
    } catch (e) {
      const failure = parseApiError(e);
      // A refused resend still tells us when the next one is allowed, so the
      // countdown resumes rather than the button simply failing again.
      if (failure.retryAfter) setCooldown(failure.retryAfter);
      setError(failure.offline ? t('offline_error') : (failure.message ?? t('phone_error')));
    } finally {
      setResending(false);
    }
  }

  return (
    <ScreenContainer>
      <View style={{ flex: 1, gap: spacing.xl, paddingTop: spacing.xxl }}>
        <View style={{ gap: spacing.sm }}>
          <Text style={{ ...type.title, color: theme.ink }}>{t('otp_prompt')}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Eyebrow>{t(currentChannel === 'whatsapp' ? 'otp_sent_whatsapp' : currentChannel === 'sms' ? 'otp_sent_sms' : 'otp_sent_to')}</Eyebrow>
            <Text style={{ fontFamily: fonts.mono, fontSize: 14, color: theme.ink }}>{phone}</Text>
          </View>
          {currentDebugCode && <Badge>{`DEV CODE · ${currentDebugCode}`}</Badge>}
        </View>

        <OtpInput
          value={code}
          onChange={(v) => {
            setCode(v);
            if (error) setError(null);
            if (v.length === 6) handleSubmit(v);
          }}
        />

        {error && <Notice>{error}</Notice>}
        {!error && notice && <Notice tone="pending">{notice}</Notice>}

        <View style={{ gap: spacing.sm }}>
          <Button
            title={t('verify')}
            onPress={() => handleSubmit(code)}
            disabled={code.length !== 6 || locked}
            loading={submitting}
          />
          <Button
            title={cooldown > 0 ? t('otp_resend_in', { seconds: cooldown }) : t('resend_code')}
            variant="ghost"
            onPress={handleResend}
            disabled={cooldown > 0}
            loading={resending}
          />
        </View>
      </View>

      <StepLedger step={1} total={2} label={t('step_verify')} />
    </ScreenContainer>
  );
}
