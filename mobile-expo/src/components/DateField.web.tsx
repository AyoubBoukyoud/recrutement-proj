import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme, fonts, radius } from '../theme';
import { toIso } from '../lib/date';
import { DateFieldLabel } from './DateFieldLabel';
import type { DateFieldProps } from './DateField';

/**
 * Web build of DateField.
 *
 * @react-native-community/datetimepicker is native-only, and the browser
 * already has a good date control. Under react-native-web the tree is plain
 * React DOM, so a real <input type="date"> can be rendered directly — it
 * brings the OS calendar, keyboard entry, and locale formatting for free.
 * Its value format is `YYYY-MM-DD`, the same contract the native file keeps.
 *
 * `display` is accepted for API parity but unused: the browser picks the
 * numeric format from the user's locale and it already fits a narrow column.
 */
export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  error,
  clearable = false,
}: DateFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={{ gap: 6 }}>
      <DateFieldLabel label={label} onClear={clearable && value ? () => onChange('') : undefined} />
      <input
        type="date"
        aria-label={label}
        value={value}
        min={minimumDate ? toIso(minimumDate) : undefined}
        max={maximumDate ? toIso(maximumDate) : undefined}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          height: 52,
          boxSizing: 'border-box',
          borderRadius: radius.md,
          // The default outline is suppressed, so focus has to be carried by
          // the border instead — matching Field's accent ring.
          borderWidth: error || focused ? 1.5 : 1,
          borderStyle: 'solid',
          borderColor: error ? theme.error : focused ? theme.accent : theme.line,
          backgroundColor: theme.card,
          paddingLeft: 14,
          paddingRight: 10,
          fontFamily: value ? fonts.mono : fonts.body,
          fontSize: 15,
          color: value ? theme.ink : theme.inkMuted,
          width: '100%',
          minWidth: 0,
          outline: 'none',
        }}
      />
      {error && <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.error }}>{error}</Text>}
    </View>
  );
}
