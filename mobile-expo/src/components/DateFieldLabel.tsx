import { useTranslation } from 'react-i18next';
import { translateCopy } from './LocalizedText';
import { Pressable, Text, View } from 'react-native';
import { useTheme, type } from '../theme';

/**
 * The label row above a DateField, in its own module so both the native and
 * the web build can import it — `./DateField` would resolve back to itself
 * from DateField.web.tsx.
 */
export function DateFieldLabel({ label, onClear }: { label: string; onClear?: () => void }) {
  useTranslation();
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <Text style={{ ...type.label, color: theme.ink }} numberOfLines={1}>
        {translateCopy(label)}
      </Text>
      {onClear && (
        <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel={`Clear ${translateCopy(label)}`} hitSlop={8}>
          <Text style={{ ...type.eyebrow, fontSize: 10, color: theme.inkMuted }}>{translateCopy('Clear')}</Text>
        </Pressable>
      )}
    </View>
  );
}
