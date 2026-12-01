import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  ActivityIndicator,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { translateCopy } from './LocalizedText';
import { parseApiError } from '../lib/apiError';
import { useTheme, fonts, spacing, radius, type } from '../theme';

export function ScreenContainer({
  children,
  scroll = false,
}: {
  children: React.ReactNode;
  scroll?: boolean;
}) {
  const theme = useTheme();
  const padding = { paddingHorizontal: spacing.lg + spacing.xs, paddingVertical: spacing.lg };

  if (scroll) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.paper }}
        contentContainerStyle={{ ...padding, paddingBottom: spacing.xxl }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    );
  }

  return <View style={{ flex: 1, backgroundColor: theme.paper, ...padding }}>{children}</View>;
}

/** Mono, caps, tracked out — the voice of the form itself rather than the app. */
export function Eyebrow({ children, tone = 'muted' }: { children: string; tone?: 'muted' | 'accent' }) {
  const theme = useTheme();
  return (
    <Text style={{ ...type.eyebrow, color: tone === 'accent' ? theme.accent : theme.inkMuted }}>
      {children.toUpperCase()}
    </Text>
  );
}

export function ScreenHeader({ eyebrow, title, subtitle }: { eyebrow?: string; title: string; subtitle?: string }) {
  useTranslation();
  const theme = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {eyebrow && <Eyebrow tone="accent">{translateCopy(eyebrow)}</Eyebrow>}
      <Text style={{ ...type.title, color: theme.ink }}>{translateCopy(title)}</Text>
      {subtitle && (
        <Text style={{ ...type.body, color: theme.inkMuted, marginTop: spacing.xs }}>{translateCopy(subtitle)}</Text>
      )}
    </View>
  );
}

export function Wordmark() {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <SealDot />
      <Text style={{ fontFamily: fonts.display, fontSize: 17, letterSpacing: -0.3, color: theme.ink }}>
        Recruitment Platform
      </Text>
    </View>
  );
}

/** A stamped dot — the mark that shows up again on every completed step. */
function SealDot() {
  const theme = useTheme();
  return (
    <View
      style={{
        width: 20,
        height: 20,
        borderRadius: radius.sm,
        backgroundColor: theme.accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <CheckMark color={theme.card} size={11} />
    </View>
  );
}

/** An L-shape rotated 45° — a checkmark that renders identically everywhere,
 *  unlike the ✓ glyph, which varies by platform font. */
export function CheckMark({ color, size = 12 }: { color: string; size?: number }) {
  return (
    <View
      style={{
        width: size * 0.48,
        height: size * 0.82,
        borderRightWidth: 1.8,
        borderBottomWidth: 1.8,
        borderColor: color,
        transform: [{ rotate: '45deg' }],
        marginTop: -size * 0.14,
      }}
    />
  );
}

export function Button({
  title,
  onPress,
  disabled,
  loading,
  variant = 'primary',
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'ghost';
}) {
  const theme = useTheme();
  useTranslation();
  const isPrimary = variant === 'primary';
  const isInert = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isInert}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isInert, busy: !!loading }}
      style={({ pressed }) => ({
        height: 52,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        // A disabled primary reads as neutral rather than a dimmer green —
        // a tinted accent still looks tappable.
        backgroundColor: isPrimary ? (isInert ? theme.line : theme.accent) : 'transparent',
        borderWidth: isPrimary ? 0 : 1,
        borderColor: theme.line,
        opacity: isInert && !isPrimary ? 0.5 : 1,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? theme.card : theme.ink} />
      ) : (
        <Text
          style={{
            fontFamily: fonts.bodySemiBold,
            fontSize: 15,
            letterSpacing: 0.1,
            color: isPrimary ? (isInert ? theme.inkMuted : theme.card) : theme.ink,
          }}
        >
          {translateCopy(title)}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  style,
  ...props
}: TextInputProps & { label: string; hint?: string; error?: string; style?: ViewStyle }) {
  const theme = useTheme();
  useTranslation();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? theme.error : focused ? theme.accent : theme.line;

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={{ ...type.label, color: theme.ink }}>{translateCopy(label)}</Text>
        {hint && <Text style={{ ...type.eyebrow, fontSize: 10, color: theme.inkMuted }}>{translateCopy(hint).toUpperCase()}</Text>}
      </View>
      <TextInput
        placeholderTextColor={theme.inkMuted}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          {
            height: 52,
            borderRadius: radius.md,
            borderWidth: focused || error ? 1.5 : 1,
            borderColor,
            backgroundColor: theme.card,
            paddingHorizontal: 14,
            fontFamily: fonts.body,
            fontSize: 16,
            color: theme.ink,
          },
          style,
        ]}
        {...props}
        placeholder={props.placeholder ? translateCopy(props.placeholder) : undefined}
      />
      {error && <Text style={{ fontFamily: fonts.body, fontSize: 13, color: theme.error }}>{error}</Text>}
    </View>
  );
}

/**
 * Inline, in-place failure. Replaces Alert.alert, which silently does nothing
 * on react-native-web — the reason a failed request used to look like the app
 * had simply ignored the tap.
 */
export function Notice({ tone = 'error', children }: { tone?: 'error' | 'pending'; children: string }) {
  const theme = useTheme();
  const isError = tone === 'error';
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.md,
        backgroundColor: isError ? '#fdf1ef' : theme.attentionSoft,
        borderLeftWidth: 3,
        borderLeftColor: isError ? theme.error : theme.attention,
      }}
    >
      <Text style={{ ...type.body, fontSize: 14, flex: 1, color: isError ? theme.error : '#6b4d13' }}>
        {children}
      </Text>
    </View>
  );
}

/**
 * Waiting, shown the same way everywhere. Several list screens rendered an
 * empty list while their first fetch was in flight, which reads as "you have
 * nothing here" rather than "not loaded yet".
 */
export function Loading({ fill = false }: { fill?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={
        fill
          ? { flex: 1, alignItems: 'center', justifyContent: 'center' }
          : { paddingVertical: spacing.lg, alignItems: 'center' }
      }
    >
      <ActivityIndicator color={theme.accent} />
    </View>
  );
}

/**
 * The one way a failed mutation is shown, anywhere in the app.
 *
 * Screens used to each invent their own: some parsed the error inline, some
 * used Alert.alert (which silently does nothing on react-native-web), and
 * several showed nothing at all — a tap that just didn't work. Passing a
 * react-query `error` straight in keeps every call site to one line.
 */
export function MutationNotice({
  error,
  fallback,
  offlineMessage,
}: {
  error: unknown;
  fallback?: string;
  /** For the few actions that genuinely need a connection, rather than the
   *  generic "you are offline" — see the submit step. */
  offlineMessage?: string;
}) {
  const { t } = useTranslation();

  if (!error) return null;

  const parsed = parseApiError(error);

  return (
    <Notice>
      {parsed.offline
        ? (offlineMessage ?? t('offline_error'))
        : (parsed.message ?? fallback ?? t('generic_error'))}
    </Notice>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: theme.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: theme.line,
          padding: spacing.lg,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Badge({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: theme.attentionSoft,
        borderRadius: radius.sm,
        paddingHorizontal: 10,
        paddingVertical: 5,
      }}
    >
      <Text style={{ ...type.index, color: '#6b4d13' }}>{children}</Text>
    </View>
  );
}

/**
 * The dossier ledger — the app's signature element.
 *
 * A candidate's file is assembled section by section and each section gets
 * signed off, so the tracker is a row of numbered cells rather than a bar:
 * upcoming steps show their index, the current one is outlined in seal green,
 * and finished ones are stamped. It reads as a form being completed, which is
 * exactly what is happening.
 */
export function StepLedger({
  step,
  total,
  label,
  onStepPress,
  furthestStep,
  stepLabels,
}: {
  step: number;
  total: number;
  label?: string;
  /**
   * Makes the cells navigable. Omitted, the ledger renders exactly as before —
   * which is what the two auth screens want, where there is nothing to go back
   * to and the ledger is only reporting where you are.
   */
  onStepPress?: (step: number) => void;
  /** Highest cell that can be jumped to. Defaults to the current step. */
  furthestStep?: number;
  /** Per-cell names, for the screen reader and the long-press tooltip. */
  stepLabels?: readonly string[];
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reachableTo = Math.max(step, furthestStep ?? step);

  return (
    <View style={{ gap: spacing.sm }}>
      {/* Cells and connectors are flat siblings on purpose: wrapping each pair
          in a flex:1 container overflows on web, where RN's `flex: 0` lowers to
          `flex-basis: 0%` and the final cell stops being counted. */}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {Array.from({ length: total * 2 - 1 }).map((_, slot) => {
          if (slot % 2 === 1) {
            const i = (slot - 1) / 2;
            return (
              <View
                key={`line-${i}`}
                style={{
                  flex: 1,
                  height: 1,
                  marginHorizontal: 5,
                  backgroundColor: i < step ? theme.accent : theme.line,
                }}
              />
            );
          }

          const i = slot / 2;
          const done = i < step;
          const current = i === step;
          // A step further along than you have ever reached is not a
          // destination — the form behind it has not been filled in yet.
          const navigable = Boolean(onStepPress) && i <= reachableTo && !current;

          const cellStyle = {
            width: 28,
            height: 28,
            borderRadius: radius.sm,
            alignItems: 'center' as const,
            justifyContent: 'center' as const,
            backgroundColor: done ? theme.accent : current ? theme.card : 'transparent',
            borderWidth: current ? 1.5 : 1,
            borderColor: done || current ? theme.accent : theme.line,
          };

          const contents = done ? (
            <CheckMark color={theme.card} size={12} />
          ) : (
            <Text style={{ ...type.index, fontSize: 11, color: current ? theme.accent : theme.inkMuted }}>
              {String(i + 1).padStart(2, '0')}
            </Text>
          );

          if (!navigable) {
            return (
              <View
                key={`cell-${i}`}
                style={cellStyle}
                accessibilityRole={onStepPress ? 'button' : undefined}
                accessibilityState={onStepPress ? { selected: current, disabled: !current } : undefined}
                accessibilityLabel={stepLabels?.[i]}
              >
                {contents}
              </View>
            );
          }

          return (
            <Pressable
              key={`cell-${i}`}
              onPress={() => onStepPress?.(i)}
              accessibilityRole="button"
              accessibilityState={{ selected: false }}
              accessibilityLabel={stepLabels?.[i] ?? `${t('step_counter', { current: i + 1, total })}`}
              // The cells are 28pt; the hit area needs to clear 44.
              hitSlop={8}
              style={({ pressed }) => ({ ...cellStyle, opacity: pressed ? 0.6 : 1 })}
            >
              {contents}
            </Pressable>
          );
        })}
      </View>
      {label && (
        <Eyebrow>
          {`${t('step_counter', {
            current: String(step + 1).padStart(2, '0'),
            total: String(total).padStart(2, '0'),
          })} · ${label}`}
        </Eyebrow>
      )}
    </View>
  );
}
