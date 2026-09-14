import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const KEY = 'creator_promo_installation_v1';
let pending: Promise<string> | null = null;
/** Retained across sign-outs. Resettable by reinstall/storage clearing: weak evidence only. */
export function creatorPromoInstallationId(): Promise<string> {
  if (pending) return pending;
  pending = (async () => {
    const stored = Platform.OS === 'web' ? await AsyncStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    if (stored && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored)) return stored;
    const id = Crypto.randomUUID();
    if (Platform.OS === 'web') await AsyncStorage.setItem(KEY, id);
    else await SecureStore.setItemAsync(KEY, id, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    return id;
  })().catch(error => { pending = null; throw error; });
  return pending;
}
