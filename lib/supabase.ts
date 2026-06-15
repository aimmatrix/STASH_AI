import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { LogBox, Platform } from 'react-native';
import 'react-native-url-polyfill/auto';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

/**
 * Secure storage adapter that uses expo-secure-store on native platforms
 * and falls back to AsyncStorage on web. SecureStore encrypts data at rest,
 * which is critical for auth tokens in a finance app.
 */
const SecureStorageAdapter = {
    getItem: async (key: string): Promise<string | null> => {
        if (Platform.OS === 'web') return AsyncStorage.getItem(key);
        return SecureStore.getItemAsync(key);
    },
    setItem: async (key: string, value: string): Promise<void> => {
        if (Platform.OS === 'web') {
            await AsyncStorage.setItem(key, value);
            return;
        }
        await SecureStore.setItemAsync(key, value);
    },
    removeItem: async (key: string): Promise<void> => {
        if (Platform.OS === 'web') {
            await AsyncStorage.removeItem(key);
            return;
        }
        await SecureStore.deleteItemAsync(key);
    },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        storage: SecureStorageAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
    },
});

if (__DEV__) {
    console.log('Supabase Initialized with URL:', supabaseUrl);

    // On cold start, GoTrueClient._recoverAndRefresh() tries to refresh any
    // persisted session. When the stored refresh token has been invalidated
    // server-side (e.g. a stale session left in SecureStore from a prior build
    // or a deleted/expired account), the refresh is rejected with
    // "Invalid Refresh Token: Refresh Token Not Found", which supabase-js logs
    // via its own console.error before correctly clearing the session and
    // signing the user out. The handling is right — the only artifact is a
    // noisy LogBox redbox in dev (LogBox is __DEV__-only, so production users
    // never see it). Suppress just this one known-benign message so genuine
    // auth errors still surface. Registered synchronously here so it's in place
    // before the async refresh fires.
    LogBox.ignoreLogs([/Invalid Refresh Token/]);
}
