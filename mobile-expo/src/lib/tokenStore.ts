import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'auth_token';

/** Migrate old installations once; native credentials live in Keychain/Keystore. */
export async function getToken(): Promise<string | null> {
  const token = await SecureStore.getItemAsync(KEY);
  if (token) return token;
  const legacy = await AsyncStorage.getItem(KEY);
  if (legacy) {
    await SecureStore.setItemAsync(KEY, legacy);
    await AsyncStorage.removeItem(KEY);
  }
  return legacy;
}
export async function setToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, token);
  await AsyncStorage.removeItem(KEY);
}
export async function deleteToken(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
  await AsyncStorage.removeItem(KEY);
}
