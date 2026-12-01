import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { setAppLanguage } from '../lib/language';
import type { AppLanguage } from '../i18n';
import { Notice } from './ui';
import { useTheme, radius, spacing, type } from '../theme';

const OPTIONS: { code: AppLanguage; label: string }[] = [
  { code: 'fr', label: 'FR' },
  { code: 'ar', label: 'AR' },
  { code: 'en', label: 'EN' },
  { code: 'de', label: 'DE' },
];

/** A segmented control rather than four loose pills — the languages are one
 *  choice, and the group reads as a single control on a form. */
export function LanguageSwitcher() {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  // Switching to or from Arabic flips the whole layout, which only takes
  // effect on the next launch. Said here rather than from inside
  // setAppLanguage, which used an Alert that never appeared on web.
  const [restartNeeded, setRestartNeeded] = useState(false);

  return (
    <View style={{ gap: spacing.sm }}>
      <View
        style={{
          flexDirection: 'row',
          borderWidth: 1,
          borderColor: theme.line,
          borderRadius: radius.sm,
          backgroundColor: theme.card,
          overflow: 'hidden',
        }}
      >
        {OPTIONS.map((opt) => {
          const active = i18n.language === opt.code;
          return (
            <Pressable
              key={opt.code}
              onPress={async () => setRestartNeeded(await setAppLanguage(opt.code))}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={{
                paddingHorizontal: 9,
                paddingVertical: 6,
                backgroundColor: active ? theme.accent : 'transparent',
              }}
            >
              <Text
                style={{
                  ...type.index,
                  fontSize: 10,
                  color: active ? theme.card : theme.inkMuted,
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {restartNeeded && <Notice tone="pending">{t('rtl_restart')}</Notice>}
    </View>
  );
}
