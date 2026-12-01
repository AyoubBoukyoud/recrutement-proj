import { Pressable, Text, TextInput, View } from 'react-native';
import { useRef } from 'react';
import { useTheme, fonts, radius } from '../theme';

const LENGTH = 6;

export function OtpInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const theme = useTheme();
  const inputRef = useRef<TextInput>(null);

  return (
    <Pressable onPress={() => inputRef.current?.focus()}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {Array.from({ length: LENGTH }).map((_, i) => {
          const digit = value[i];
          const isNext = i === value.length;
          const isFilled = digit !== undefined;
          return (
            <View
              key={i}
              style={{
                flex: 1,
                height: 56,
                borderRadius: radius.md,
                borderWidth: isNext || isFilled ? 1.5 : 1,
                borderColor: isNext ? theme.accent : isFilled ? theme.accentDim : theme.line,
                backgroundColor: theme.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontFamily: fonts.mono, fontSize: 22, color: theme.ink }}>{digit ?? ''}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(t) => onChange(t.replace(/[^0-9]/g, '').slice(0, LENGTH))}
        keyboardType="number-pad"
        maxLength={LENGTH}
        autoFocus
        style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
      />
    </Pressable>
  );
}
