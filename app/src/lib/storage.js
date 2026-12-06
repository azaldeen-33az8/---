import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Small persistence helpers for UI preferences (language, theme).
// On web we can read localStorage synchronously, which avoids a flash of the wrong language/theme.

export const KEYS = { lang: 'alfarabi.lang', theme: 'alfarabi.theme' };

export function readSync(key) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    // AsyncStorage on web stores raw strings in localStorage under the same key.
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function read(key) {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function write(key, value) {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // preference persistence is best-effort
  }
}
