import { Text, type TextProps } from 'react-native';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';

export function translateCopy(text: string): string {
  const key = text.replace(/\s+/g, ' ').trim();
  return i18n.t(key, { ns: 'copy', defaultValue: text, keySeparator: false, nsSeparator: false });
}
export function LocalizedText({ children, ...props }: TextProps) {
  useTranslation();
  const translate = (child: typeof children) => typeof child === 'string' ? translateCopy(child) : child;
  return <Text {...props}>{Array.isArray(children) ? children.map(translate) : translate(children)}</Text>;
}
