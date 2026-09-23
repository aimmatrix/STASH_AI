/**
 * lib/appliedProposals.ts
 *
 * Which Atlas action cards the user already confirmed, per user + message.
 *
 * The card's own "done" state lives in component state, and the chat list
 * remounts rows (a conversation switch reloads the thread, the FlatList
 * unmounts rows far off screen). A remounted card used to come back with
 * Confirm live, and contribute_to_goal has no idempotency key on the server,
 * so a second tap moved the money again. This remembers each applied card
 * for the session, and on the device across restarts (the newest 200).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'atlas_applied_proposals_v1';
const MAX_KEPT = 200;

const applied = new Set<string>();
let hydration: Promise<void> | null = null;

export function appliedProposalKey(userId: string, proposalRef: string): string {
    return `${userId}:${proposalRef}`;
}

/** Loads the stored list once; never throws. */
export function hydrateAppliedProposals(): Promise<void> {
    if (!hydration) {
        hydration = (async () => {
            try {
                const raw = await AsyncStorage.getItem(STORAGE_KEY);
                const list = raw ? JSON.parse(raw) : [];
                if (Array.isArray(list)) {
                    for (const key of list) if (typeof key === 'string') applied.add(key);
                }
            } catch {
                // Storage unreadable: the in-memory set still covers this session.
            }
        })();
    }
    return hydration;
}

export function isProposalApplied(key: string): boolean {
    return applied.has(key);
}

export function markProposalApplied(key: string): void {
    applied.delete(key);
    applied.add(key);
    while (applied.size > MAX_KEPT) {
        const oldest = applied.values().next().value;
        if (oldest === undefined) break;
        applied.delete(oldest);
    }
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...applied])).catch(() => {});
}

/** Tests only. */
export function __resetAppliedProposalsForTests(): void {
    applied.clear();
    hydration = null;
}
