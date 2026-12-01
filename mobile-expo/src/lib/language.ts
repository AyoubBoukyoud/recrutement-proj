import { I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n, { RTL_LANGUAGES, type AppLanguage } from '../i18n';

const STORAGE_KEY = 'app_language';

export async function loadStoredLanguage(): Promise<void> {
  const stored = (await AsyncStorage.getItem(STORAGE_KEY)) as AppLanguage | null;
  if (stored) await i18n.changeLanguage(stored);
}

/**
 * Arabic needs a full RTL layout flip, which React Native only applies after
 * a native restart (I18nManager.forceRTL takes effect on next launch, not
 * this render pass) — so the user has to reopen the app rather than us
 * pretending a hot reload can do it.
 *
 * Whether to say so is the caller's business: this used to raise an
 * Alert.alert from inside a lib function, which is both the wrong layer and
 * a no-op on react-native-web, so the one language that needs the message
 * was the one that never saw it.
 *
 * @returns whether the app must be restarted for the change to take effect
 */
export async function setAppLanguage(lang: AppLanguage): Promise<boolean> {
  await i18n.changeLanguage(lang);
  await AsyncStorage.setItem(STORAGE_KEY, lang);

  const shouldBeRTL = RTL_LANGUAGES.includes(lang);
  if (shouldBeRTL === I18nManager.isRTL) return false;

  I18nManager.allowRTL(shouldBeRTL);
  I18nManager.forceRTL(shouldBeRTL);

  return true;
}
