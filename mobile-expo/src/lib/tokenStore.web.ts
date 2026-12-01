import AsyncStorage from '@react-native-async-storage/async-storage';

// The browser target has no Keychain. Native builds resolve tokenStore.ts instead.
export const getToken = () => AsyncStorage.getItem('auth_token');
export const setToken = (token: string) => AsyncStorage.setItem('auth_token', token);
export const deleteToken = () => AsyncStorage.removeItem('auth_token');
