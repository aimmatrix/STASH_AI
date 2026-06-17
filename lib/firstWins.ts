// lib/firstWins.ts
//
// State for the first-run "First Wins" checklist (components/FirstWinsCard.tsx),
// the persistent getting-started card that replaced the passive 5-slide tutorial.
//
// Three wins: account created (always done), get your first money read (an Atlas
// message), log your first expense (derived from the dashboard's transactions).
// The "first money read" is action-gated — it only counts once the user has
// actually sent an Atlas message, so "finished the checklist" == session-1 AI
// activation by construction.
//
// Persistence:
//   - First read: a local AsyncStorage flag set at the Atlas send point, with a
//     one-time back-fill from the `conversations` table so users who messaged
//     Atlas before this shipped are credited too.
//   - Retirement: DB-backed nudge `firstWinsV1` (survives reinstall / 2nd device,
//     fail-closed on read error), so the card never re-appears once complete.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { NUDGE_KEYS, hasSeenNudge, markNudgeSeen } from './featureNudges';

const firstReadKey = (userId: string) => `stash_first_read_done_${userId}`;

/** Persist that the user has sent their first Atlas message ("first money read"). Idempotent, best-effort. */
export async function markFirstReadDone(userId: string | undefined | null): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.setItem(firstReadKey(userId), '1');
    } catch {
        // best-effort: worst case the read row stays unchecked until the conversations back-fill
    }
}

/**
 * Has the user had their first money read? Checks the local flag first; if absent,
 * falls back to whether an Atlas conversation already exists (covers users who
 * messaged Atlas before this feature shipped) and back-fills the flag so the
 * remote check only runs once. Fail-closed → false (row stays actionable).
 */
export async function detectFirstReadDone(userId: string | undefined | null): Promise<boolean> {
    if (!userId) return false;
    try {
        const local = await AsyncStorage.getItem(firstReadKey(userId));
        if (local === '1') return true;
    } catch {
        // fall through to the remote back-fill
    }
    try {
        const { data, error } = await supabase
            .from('conversations')
            .select('id')
            .eq('user_id', userId)
            .eq('persona', 'atlas')
            .limit(1)
            .maybeSingle();
        if (!error && data) {
            void markFirstReadDone(userId);
            return true;
        }
    } catch {
        // best-effort
    }
    return false;
}

/** Has the First Wins checklist retired (all three done, or already-active user)? Fail-closed → true (hidden). */
export async function hasRetiredFirstWins(userId: string | undefined | null): Promise<boolean> {
    if (!userId) return true;
    return hasSeenNudge(userId, NUDGE_KEYS.firstWinsV1);
}

/** Retire the checklist so it never re-appears (until "Reset feature tips"). */
export async function markFirstWinsRetired(userId: string | undefined | null): Promise<void> {
    if (!userId) return;
    await markNudgeSeen(userId, NUDGE_KEYS.firstWinsV1, 'acted');
}
