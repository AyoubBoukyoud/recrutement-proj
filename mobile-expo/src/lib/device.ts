import { Platform } from 'react-native';

/**
 * The name this device is registered under, shown to the candidate in their
 * session list. It has to be recognisable from another phone — "Android 14" is
 * enough to tell your own handset from the cybercafé PC you signed in on once.
 *
 * Deliberately built from what React Native already knows rather than pulling
 * in expo-device: the real hardware model would be nicer, but not at the price
 * of a native module and a rebuild.
 */
export function deviceLabel(): string {
  if (Platform.OS === 'web') return 'Web browser';

  const os = Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS;

  return `${os} ${Platform.Version}`;
}
