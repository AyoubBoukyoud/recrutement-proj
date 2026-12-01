import { View } from 'react-native';
import { radius } from '../theme';

/**
 * Tab glyphs drawn from plain Views rather than emoji.
 *
 * Emoji render differently on every platform and carry a casual tone that
 * works against a document the user is submitting to an employer. Each glyph
 * here names the artifact behind the tab: an ID card, a stack of papers, a
 * proficiency meter.
 */

type IconProps = { color: string; size?: number };

export function IdCardIcon({ color, size = 20 }: IconProps) {
  return (
    <View
      style={{
        width: size,
        height: size * 0.76,
        borderWidth: 1.5,
        borderColor: color,
        borderRadius: 4,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 2.5,
        gap: 2.5,
      }}
    >
      <View style={{ width: size * 0.22, height: size * 0.22, borderRadius: 999, backgroundColor: color }} />
      <View style={{ gap: 2 }}>
        <View style={{ width: size * 0.34, height: 1.5, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ width: size * 0.24, height: 1.5, backgroundColor: color, borderRadius: 1 }} />
      </View>
    </View>
  );
}

export function DocumentsIcon({ color, size = 20 }: IconProps) {
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      {/* back sheet, offset up-right */}
      <View
        style={{
          position: 'absolute',
          width: size * 0.6,
          height: size * 0.76,
          borderWidth: 1.5,
          borderColor: color,
          borderRadius: 3,
          opacity: 0.45,
          transform: [{ translateX: size * 0.12 }, { translateY: -size * 0.1 }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          width: size * 0.6,
          height: size * 0.76,
          borderWidth: 1.5,
          borderColor: color,
          borderRadius: 3,
          backgroundColor: 'transparent',
          transform: [{ translateX: -size * 0.1 }, { translateY: size * 0.08 }],
        }}
      />
    </View>
  );
}

/** A pennant on a staff — the "raise an issue" control. */
export function FlagIcon({ color, size = 18 }: IconProps) {
  return (
    <View style={{ width: size, height: size, flexDirection: 'row' }}>
      <View style={{ width: 1.8, height: size, backgroundColor: color, borderRadius: 1 }} />
      <View
        style={{
          width: size * 0.62,
          height: size * 0.5,
          borderTopWidth: 1.8,
          borderRightWidth: 1.8,
          borderBottomWidth: 1.8,
          borderColor: color,
          borderTopRightRadius: 2,
          borderBottomRightRadius: 2,
        }}
      />
    </View>
  );
}

/** A head over shoulders — the account itself, as distinct from the dossier
 *  the ID card icon stands for. */
export function AccountIcon({ color, size = 20 }: IconProps) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size * 0.38,
          height: size * 0.38,
          borderRadius: 999,
          borderWidth: 1.5,
          borderColor: color,
          marginBottom: size * 0.08,
        }}
      />
      {/* Only the top half of a wide circle shows above the icon's baseline,
          which is what makes it read as shoulders rather than a bowl. */}
      <View
        style={{
          width: size * 0.74,
          height: size * 0.37,
          borderTopLeftRadius: size * 0.37,
          borderTopRightRadius: size * 0.37,
          borderWidth: 1.5,
          borderBottomWidth: 0,
          borderColor: color,
        }}
      />
    </View>
  );
}

export function LevelsIcon({ color, size = 20 }: IconProps) {
  const bars = [0.4, 0.68, 1];
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', alignItems: 'flex-end', gap: 2.5 }}>
      {bars.map((h, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: size * 0.82 * h,
            backgroundColor: color,
            borderRadius: radius.sm / 2,
            opacity: i === bars.length - 1 ? 1 : 0.55,
          }}
        />
      ))}
    </View>
  );
}

/** A ticked list — the daily internship is a checklist you work through. */
export function TasksIcon({ color, size = 20 }: IconProps) {
  const row = (width: number) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <View
        style={{
          width: size * 0.2,
          height: size * 0.2,
          borderWidth: 1.5,
          borderColor: color,
          borderRadius: 2,
        }}
      />
      <View style={{ width, height: 1.5, backgroundColor: color, borderRadius: 1 }} />
    </View>
  );

  return (
    <View style={{ width: size, gap: 3.5, alignItems: 'flex-start' }}>
      {row(size * 0.56)}
      {row(size * 0.44)}
      {row(size * 0.52)}
    </View>
  );
}
