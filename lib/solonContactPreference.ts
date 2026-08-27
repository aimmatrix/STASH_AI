// lib/solonContactPreference.ts
//
// Remembers how the user wants to talk to Solon when they tap a flagged
// spending item on the dashboard: voice call, Atlas text chat, or ask each
// time (no stored value). Written by SolonMethodSheet's "Always use my choice"
// toggle and the Profile → App settings row; read by handleSolonFlagPress in
// app/(tabs)/index.tsx before routing.
//
// Device-local by design (like the coach-mark/tutorial keys): it's an
// interaction preference, not account data, so it needs no profiles column.

import AsyncStorage from '@react-native-async-storage/async-storage';

export type SolonContactMethod = 'call' | 'text';

const KEY = 'stash_solon_contact_method_v1';

/**
 * The remembered contact method, or null when the user should be asked
 * (never chose, cleared it in settings, or storage failed — asking again is
 * the safe fallback for every error path).
 */
export async function getSolonContactPreference(): Promise<SolonContactMethod | null> {
    try {
        const raw = await AsyncStorage.getItem(KEY);
        return raw === 'call' || raw === 'text' ? raw : null;
    } catch {
        return null;
    }
}

/**
 * Persist the chosen method. Passing null clears the preference (back to
 * "ask each time"). Best-effort: a storage failure just means the sheet asks
 * again next time.
 */
export async function setSolonContactPreference(value: SolonContactMethod | null): Promise<void> {
    try {
        if (value === null) await AsyncStorage.removeItem(KEY);
        else await AsyncStorage.setItem(KEY, value);
    } catch {
        // best-effort — worst case the sheet shows again
    }
}
