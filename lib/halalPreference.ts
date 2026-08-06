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
//    in either the Atlas chat or a group chat — shown once EVER per device
//    (AsyncStorage flag), whatever they answer;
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

/**
 * Read the stored preference. Fail-soft on any error (including a server the
 * migration hasn't reached yet): the feature degrades to "no filter", never to
 * a crash or a blocked send.
 */
export async function fetchHalalPreference(userId: string): Promise<boolean> {
    try {
        const { data, error } = await supabase
            .from('profiles')
            .select('dietary_halal')
            .eq('id', userId)
            .maybeSingle();
        if (error) return false;
        return (data as { dietary_halal?: boolean | null } | null)?.dietary_halal === true;
    } catch {
        return false;
    }
}

/**
 * Persist the preference. Returns whether the write landed, so callers can
 * roll back optimistic UI. `source` distinguishes the one-time pin offer from
 * the settings toggle in analytics.
 */
export async function updateHalalPreference(
    userId: string,
    value: boolean,
    source: 'popup' | 'settings',
): Promise<boolean> {
    try {
        const { error } = await supabase
            .from('profiles')
            .update({ dietary_halal: value })
            .eq('id', userId);
        if (error) return false;
        track('halal_pref_changed', { enabled: value, source });
        return true;
    } catch {
        return false;
    }
}

/**
 * One-time halal opt-in offer, fired right after the user successfully enables
 * the nearby map pin for the first time. Marks itself seen immediately —
 * before the user answers — so a re-render or double-tap can never queue a
 * second alert. `onEnabled` lets the host screen update its own local state
 * without refetching.
 */
export async function maybeOfferHalalPreference(
    userId: string,
    onEnabled?: () => void,
): Promise<void> {
    const seenKey = halalPromptSeenKey(userId);
    try {
        const seen = await AsyncStorage.getItem(seenKey);
        if (seen != null) return;
        // Marked seen BEFORE showing so a re-render/double-tap can't queue two
        // alerts; re-armed below if a "yes" fails to persist.
        await AsyncStorage.setItem(seenKey, 'true');
    } catch {
        // If the flag can't be read/written, skip rather than risk nagging.
        return;
    }
    Alert.alert(
        translateUiString('Halal only?'),
        translateUiString('Want food suggestions to only show halal spots? You can change this anytime in your Profile settings.'),
        [
            { text: translateUiString('Not now'), style: 'cancel' },
            {
                text: translateUiString('Halal only'),
                onPress: () => {
                    void updateHalalPreference(userId, true, 'popup').then((ok) => {
                        if (ok) {
                            onEnabled?.();
                            return;
                        }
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
