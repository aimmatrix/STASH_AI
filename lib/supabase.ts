import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { LogBox, Platform } from 'react-native';
import 'react-native-url-polyfill/auto';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * `EXPO_PUBLIC_*` vars are inlined by babel-preset-expo at *transform* time, so a
 * bundle built without a `.env` gets `undefined` rather than a build failure.
 * `createClient` then throws "supabaseUrl is required." from inside supabase-js at
 * module scope — and because expo-router eagerly imports every route, that single
 * throw fans out into one redbox per route (64 of them on 2026-07-20), all pointing
 * at this file instead of at the actual cause.
 *
 * The usual actual cause: Metro was started from a git worktree, which never has a
 * `.env` because it's gitignored. Fail here instead, naming the fix. Also lets the
 * two reads above drop their `!` assertions, which were lying about the real type.
 */
if (!supabaseUrl || !supabaseAnonKey) {
    const missing = [
        supabaseUrl ? null : 'EXPO_PUBLIC_SUPABASE_URL',
        supabaseAnonKey ? null : 'EXPO_PUBLIC_SUPABASE_ANON_KEY',
    ].filter((name): name is string => name !== null);

    throw new Error(
        `Missing ${missing.join(' and ')}. The bundler had no .env when it built ` +
        'this bundle. If Metro is running from a git worktree, copy .env into it ' +
        'and restart with `--clear` — .env is gitignored, so worktrees never ' +
        'inherit it.',
    );
}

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
        // PKCE is required for the native Google OAuth flow. Without this,
        // supabase-js defaults to `'implicit'` (GoTrueClient.ts:173), so
        // `signInWithOAuth` never stores a code_verifier and the subsequent
        // `exchangeCodeForSession` call fails server-side with:
        //   "invalid request: both auth code and code verifier should be non-empty"
        // (bug-207 — fix lived on `main` 52c1e1c but pro-tier branched before it.)
        flowType: 'pkce',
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
