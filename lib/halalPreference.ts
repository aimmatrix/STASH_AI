// lib/halalPreference.ts
//
// The user's halal-only dietary preference for Atlas venue search.
//
// Stored in profiles.dietary_halal (one boolean, column-granted for client
// UPDATE — see migration 20260806*). The client sends it as `halal_only` with
// atlas_chat / group_chat requests and the SERVER prefixes "halal" onto the
// Places text query itself, so the constraint can never be dropped by the
// model's own query construction. See supabase/functions/gemini-proxy/nearby.ts.
//
// Two entry points set it:
//  - a one-time offer (Alert) the first time the user lights the nearby map pin
//    in either chat — shown once per account on the device;
//  - a Switch in Profile → Region & currency preferences, to change it anytime.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { track } from './analytics';
import { translateUiString } from './i18n/translationStore';
import { supabase } from './supabase';

/**
 * Set once the one-time offer has been shown, whatever the answer was.
 * Scoped per user so a second account on the same device still gets its offer.
 */
export const halalPromptSeenKey = (userId: string): string => `halalPromptSeen:${userId}`;

const cachedPreferences = new Map<string, boolean>();
const revisions = new Map<string, number>();
const pendingWrites = new Map<string, Promise<boolean>>();
const pendingOffers = new Set<string>();

/** Unknown stays null; a failed read must never silently switch halal off. */
export async function fetchHalalPreference(userId: string): Promise<boolean | null> {
    await pendingWrites.get(userId);
    const revision = revisions.get(userId) ?? 0;
    try {
        const { data, error } = await supabase.from('profiles').select('dietary_halal').eq('id', userId).maybeSingle();
        if ((revisions.get(userId) ?? 0) === revision && !error && typeof data?.dietary_halal === 'boolean') {
            cachedPreferences.set(userId, data.dietary_halal);
            return data.dietary_halal;
        }
    } catch { /* Keep the last confirmed value for this account. */ }
    if ((revisions.get(userId) ?? 0) !== revision) await pendingWrites.get(userId);
    return cachedPreferences.get(userId) ?? null;
}

/** Serialize saves and require the database to return the updated row. */
export function updateHalalPreference(
    userId: string,
    value: boolean,
    source: 'popup' | 'settings',
): Promise<boolean> {
    revisions.set(userId, (revisions.get(userId) ?? 0) + 1);
    const previous = pendingWrites.get(userId);
    const operation = (async () => {
        await previous;
        try {
            const { data, error } = await supabase.from('profiles')
                .update({ dietary_halal: value }).eq('id', userId)
                .select('dietary_halal').maybeSingle();
            if (error || data?.dietary_halal !== value) return false;
            cachedPreferences.set(userId, value);
            try { track('halal_pref_changed', { enabled: value, source }); } catch { /* Save already succeeded. */ }
            return true;
        } catch { return false; }
    })();
    pendingWrites.set(userId, operation);
    void operation.finally(() => { if (pendingWrites.get(userId) === operation) pendingWrites.delete(userId); });
    return operation;
}

/**
 * One-time halal opt-in offer, fired right after the user successfully enables
 * the nearby map pin for the first time. Marks itself seen immediately —
 * before the user answers — so a re-render or double-tap can never queue a
 * second alert. `onChange` immediately constrains a search while the opt-in saves,
 * and restores the previous setting if the save fails.
 */
export async function maybeOfferHalalPreference(
    userId: string,
    onChange?: (enabled: boolean) => void,
): Promise<void> {
    if (pendingOffers.has(userId)) return;
    pendingOffers.add(userId);
    const seenKey = halalPromptSeenKey(userId);
    let previous: boolean | null = null;
    try {
        const seen = await AsyncStorage.getItem(seenKey);
        if (seen != null) return;
        previous = await fetchHalalPreference(userId);
        // Don't ask someone who already opted in, or guess after a failed read.
        if (previous == null) return;
        await AsyncStorage.setItem(seenKey, 'true');
        if (previous) { onChange?.(true); return; }
    } catch {
        return;
    } finally {
        pendingOffers.delete(userId);
    }
    Alert.alert(
        translateUiString('Halal only?'),
        translateUiString('Use a halal filter for all food searches, including cafes and bakeries? Search matches are not halal certification. You can change this in Profile settings.'),
        [
            { text: translateUiString('Not now'), style: 'cancel' },
            {
                text: translateUiString('Halal only'),
                onPress: () => {
                    onChange?.(true);
                    void updateHalalPreference(userId, true, 'popup').then((ok) => {
                        if (ok) {
                            return;
                        }
                        onChange?.(false);
                        // The write failed (e.g. the migration hasn't reached
                        // this server yet). Don't burn the one-time offer on a
                        // failure the user said yes to — re-arm it and say so.
                        void AsyncStorage.removeItem(seenKey).catch(() => { /* best-effort */ });
                        Alert.alert(translateUiString("We couldn't save that. Please try again."));
                    });
                },
            },
        ],
    );
}
