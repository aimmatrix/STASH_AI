/**
 * Pro welcome celebration — eligibility, one-shot persistence and event bus.
 *
 * Two ways the celebration is due:
 *   1. `purchase`  — the user just subscribed. Fired live from the paywall
 *      success branches. This is *the* moment, so it shows unconditionally.
 *   2. `backfill`  — the user was already Pro before this screen existed (or
 *      became Pro via a referral grant / restore on another device). Surfaced
 *      by ProWelcomeHost on app open, gated on the one-shot flags.
 *
 * One-shot storage is deliberately BELT-AND-BRACES, mirroring lib/featureTour.ts:
 *   - `user_nudge_state.proWelcomeV1` (DB) gives the guarantee across reinstalls
 *     and second devices, but `hasSeenNudge` fails CLOSED (returns "seen" on any
 *     error) so a flaky network can't spam the celebration.
 *   - a device-local AsyncStorage flag, per-user namespaced like
 *     lib/subscription.ts's `@stashai:last_known_pro:<userId>`, covers the
 *     inverse case: the DB write failed after we already showed it.
 * A user must be unseen in BOTH to be eligible for the backfill.
 *
 * Why `purchase` ignores the read: failing closed is right for a tip, and wrong
 * for someone who just paid. A transient Supabase blip must not swallow the
 * celebration they bought. The write still happens, so it stays a one-shot.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { hasSeenNudge, markNudgeSeen, NUDGE_KEYS, type NudgeReason } from './featureNudges';

export type ProWelcomeTrigger = 'purchase' | 'backfill';

/**
 * Which Pro product was bought. Only the celebration COPY reads this — the
 * one-time Lifetime plan must never be congratulated with renewal or trial
 * wording. Absent on the backfill path, where nothing knows what was bought.
 */
export type ProWelcomePlan = 'monthly' | 'annual' | 'student_annual' | 'student_monthly' | 'lifetime';

export type ProWelcomePayload = {
    trigger: ProWelcomeTrigger;
    /** RevenueCat offering identifier, for funnel parity with paywall events. */
    arm?: string | null;
    plan?: ProWelcomePlan;
};

const LOCAL_SEEN_PREFIX = '@stashai:pro_welcome_seen';
/** Set when the celebration is due but no host is mounted to show it yet. */
const UNSEEN_PRO_WELCOME_KEY = 'unseen:pro_welcome';

const listeners = new Set<(payload: ProWelcomePayload) => void>();

function localSeenKey(userId: string): string {
    return `${LOCAL_SEEN_PREFIX}:${userId}`;
}

/** Subscribe to "celebration is due" events. Returns an unsubscribe fn. */
export function onProWelcomeDue(cb: (payload: ProWelcomePayload) => void): () => void {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}

/**
 * Announce that the celebration is due. Called from every purchase-success
 * branch. If no host is mounted (e.g. the purchase completed on a route that
 * unmounted the tree), the payload is persisted so the next host mount replays
 * it — the same deferred-surfacing trick as lib/referral.ts's grant flow.
 */
export async function emitProWelcome(payload: ProWelcomePayload): Promise<void> {
    if (listeners.size === 0) {
        try {
            await AsyncStorage.setItem(UNSEEN_PRO_WELCOME_KEY, JSON.stringify(payload));
        } catch {
            // best-effort persistence for deferred surfacing
        }
        return;
    }
    // ProWelcomeHost is mounted once at the root, but guard anyway: only the
    // first listener presents, so a stray second host can't double-show.
    const [first] = listeners;
    try {
        first(payload);
    } catch {
        // a listener must never break the purchase path
    }
}

/**
 * Read-and-clear any celebration that fired while no host was mounted.
 * Returns null when nothing is pending.
 */
export async function consumeUnseenProWelcome(): Promise<ProWelcomePayload | null> {
    try {
        const raw = await AsyncStorage.getItem(UNSEEN_PRO_WELCOME_KEY);
        if (!raw) return null;
        await AsyncStorage.removeItem(UNSEEN_PRO_WELCOME_KEY);
        const parsed = JSON.parse(raw) as ProWelcomePayload;
        // Defend against a malformed/legacy blob rather than trusting the shape.
        if (parsed?.trigger !== 'purchase' && parsed?.trigger !== 'backfill') return null;
        return parsed;
    } catch {
        return null;
    }
}

/**
 * Is the already-Pro user still owed the celebration? Must be unseen in BOTH
 * the DB nudge and the device-local flag — see the module header for why.
 */
export async function shouldBackfillProWelcome(userId: string): Promise<boolean> {
    if (!userId) return false;
    try {
        const seenLocally = await AsyncStorage.getItem(localSeenKey(userId));
        if (seenLocally) return false;
    } catch {
        // storage unavailable — fall through to the DB, which fails closed
    }
    const seen = await hasSeenNudge(userId, NUDGE_KEYS.proWelcomeV1);
    return !seen;
}

/**
 * Retire the celebration for this user. Writes the device-local flag FIRST so
 * the one-shot holds even if the DB write loses the race with a cold kill, then
 * best-effort upserts the durable row.
 */
export async function markProWelcomeSeen(userId: string, reason: NudgeReason): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.setItem(localSeenKey(userId), '1');
    } catch {
        // best-effort; the DB row below is the durable guarantee
    }
    await markNudgeSeen(userId, NUDGE_KEYS.proWelcomeV1, reason);
}
