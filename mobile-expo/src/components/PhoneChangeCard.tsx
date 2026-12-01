import { useState } from 'react';
import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { parseApiError } from '../lib/apiError';
import { useCountdown } from '../lib/useCountdown';
import { useTheme, spacing, type } from '../theme';
import { Card, Button, Field, Eyebrow, Notice, Badge } from './ui';
import { OtpInput } from './OtpInput';

type Stage = 'idle' | 'number' | 'code' | 'done';

/**
 * Account recovery for the common loss: the SIM is gone but this phone is
 * still signed in. The candidate proves the *new* number — asking the old one
 * to confirm would defeat the point — and every other device is signed out,
 * because whoever ends up with the old number must not inherit a session.
 */
export function PhoneChangeCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { requestPhoneChange, confirmPhoneChange } = useAuth();
  const queryClient = useQueryClient();

  const [stage, setStage] = useState<Stage>('idle');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [cooldown, setCooldown] = useCountdown(0);

  function reset() {
    setStage('idle');
    setPhone('');
    setCode('');
    setError(null);
    setDebugCode(null);
  }

  function describe(e: unknown, fallback: string) {
    const failure = parseApiError(e);
    if (failure.retryAfter) setCooldown(failure.retryAfter);
    setError(failure.offline ? t('offline_error') : (failure.message ?? t(fallback)));
  }

  async function sendCode() {
    setBusy(true);
    setError(null);
    try {
      const dispatch = await requestPhoneChange(phone);
      setDebugCode(dispatch.debugCode);
      setCooldown(dispatch.resendAvailableIn);
      setStage('code');
    } catch (e) {
      describe(e, 'phone_error');
    } finally {
      setBusy(false);
    }
  }

  async function confirm(value: string) {
    setBusy(true);
    setError(null);
    try {
      await confirmPhoneChange(phone, value);
      // The dossier is unchanged, but anything cached against the old session
      // list is now wrong: the other devices have just been signed out.
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      setStage('done');
    } catch (e) {
      setCode('');
      describe(e, 'otp_error');
    } finally {
      setBusy(false);
    }
  }

  if (stage === 'idle') {
    return <Button title={t('change_number')} variant="ghost" onPress={() => setStage('number')} />;
  }

  if (stage === 'done') {
    return (
      <Card style={{ gap: spacing.md }}>
        <Eyebrow>{t('change_number')}</Eyebrow>
        <Notice tone="pending">{t('change_number_done')}</Notice>
        <Button title={t('close')} variant="ghost" onPress={reset} />
      </Card>
    );
  }

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <Text style={{ ...type.subtitle, color: theme.ink }}>{t('change_number')}</Text>
        <Text style={{ ...type.body, color: theme.inkMuted }}>
          {stage === 'number' ? t('change_number_intro') : t('change_number_code_intro', { phone })}
        </Text>
      </View>

      {stage === 'number' ? (
        <Field
          label={t('new_number')}
          keyboardType="phone-pad"
          placeholder={t('phone_placeholder')}
          value={phone}
          onChangeText={(v) => {
            setPhone(v);
            if (error) setError(null);
          }}
          autoFocus
        />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {debugCode && <Badge>{`DEV CODE · ${debugCode}`}</Badge>}
          <OtpInput
            value={code}
            onChange={(v) => {
              setCode(v);
              if (error) setError(null);
              if (v.length === 6) confirm(v);
            }}
          />
        </View>
      )}

      {error && <Notice>{error}</Notice>}

      {stage === 'number' ? (
        <Button title={t('send_code')} onPress={sendCode} disabled={!phone} loading={busy} />
      ) : (
        <>
          <Button title={t('change_number_confirm')} onPress={() => confirm(code)} disabled={code.length !== 6} loading={busy} />
          <Button
            title={cooldown > 0 ? t('otp_resend_in', { seconds: cooldown }) : t('resend_code')}
            variant="ghost"
            onPress={sendCode}
            disabled={cooldown > 0 || busy}
          />
        </>
      )}

      <Button title={t('cancel')} variant="ghost" onPress={reset} disabled={busy} />
    </Card>
  );
}
