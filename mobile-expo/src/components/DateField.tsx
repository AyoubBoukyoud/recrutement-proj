import { useState } from 'react';
import { Pressable, Text, View, Platform } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useTheme, fonts, radius, spacing, type } from '../theme';
import { toIso, parseIso, formatLong, formatShort } from '../lib/date';
import { DateFieldLabel } from './DateFieldLabel';

export type DateFieldProps = {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  placeholder?: string;
  error?: string;
  /** Offers a Clear action — for dates that are legitimately empty, like an
   *  end date on schooling still in progress. */
  clearable?: boolean;
  /** 'short' for narrow columns, where a spelled-out month overflows. */
  display?: 'long' | 'short';
};

/**
 * A date input backed by the platform picker.
 *
 * `value` is always an ISO `YYYY-MM-DD` string (or empty) because that is what
 * the API stores and what the web build's <input type="date"> speaks — the
 * Date object never leaves this component.
 */
export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  placeholder = 'Select a date',
  error,
  clearable = false,
  display = 'long',
}: DateFieldProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  const selected = parseIso(value) ?? maximumDate ?? new Date();
  const format = display === 'short' ? formatShort : formatLong;

  function handleChange(event: DateTimePickerEvent, date?: Date) {
    // Android fires once and dismisses itself; iOS keeps the spinner mounted
    // until we close it, so only Android auto-closes here.
    if (Platform.OS === 'android') setOpen(false);
    if (event.type === 'dismissed' || !date) return;
    onChange(toIso(date));
  }

  return (
    <View style={{ gap: 6 }}>
      <DateFieldLabel label={label} onClear={clearable && value ? () => onChange('') : undefined} />

      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{
          height: 52,
          borderRadius: radius.md,
          borderWidth: error ? 1.5 : 1,
          borderColor: error ? theme.error : theme.line,
          backgroundColor: theme.card,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            flexShrink: 1,
            fontFamily: value ? fonts.mono : fonts.body,
            fontSize: value ? 15 : 16,
            color: value ? theme.ink : theme.inkMuted,
          }}
        >
          {value ? format(value) : placeholder}
        </Text>
        <CalendarGlyph color={theme.inkMuted} />
      </Pressable>

      {error && <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.error }}>{error}</Text>}

      {open && (
        <>
          <DateTimePicker
            value={selected}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            minimumDate={minimumDate}
            maximumDate={maximumDate}
            onChange={handleChange}
          />
          {Platform.OS === 'ios' && (
            <Pressable
              onPress={() => setOpen(false)}
              style={{ alignSelf: 'flex-end', paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}
            >
              <Text style={{ ...type.label, color: theme.accent }}>Done</Text>
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}

function CalendarGlyph({ color }: { color: string }) {
  return (
    <View style={{ width: 16, height: 16, borderWidth: 1.4, borderColor: color, borderRadius: 3, paddingTop: 3 }}>
      <View style={{ height: 1.4, backgroundColor: color }} />
    </View>
  );
}
