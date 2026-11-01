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
 *
 * A missing "applied" entry is NOT proof that nothing was written: the
 * response of a committed write can be lost, the app can die mid-write, and
 * a multi-log card can land some rows and not others. So a card that started
 * a write also leaves an attempt record (atlas_card_attempts_v1, kept apart
 * from the applied list so older builds still read that list unchanged): set
 * BEFORE the write, then settled with the item positions that came back
 * saved. lib/solonCardPersistence.ts reads both, plus the server receipts,
 * to say what is really known about a card.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'atlas_applied_proposals_v1';
const ATTEMPTS_KEY = 'atlas_card_attempts_v1';
const MAX_KEPT = 200;

const applied = new Set<string>();
let hydration: Promise<void> | null = null;

/**
 * A write this device started for a card. `settled` false after a restart =
 * the app went away mid-write, so the outcome is unknown until the receipts
 * are read. `saved` = item positions a response confirmed (0 for a one-write
 * card), kept across retries.
 */
export interface ProposalAttempt {
    at: number;
    settled: boolean;
    saved: number[];
}

const attempts = new Map<string, ProposalAttempt>();
/** Writes running right now in this JS session (never persisted). */
const inFlight = new Set<string>();
/**
 * Bumped whenever this device learns something about a card (a write starts,
 * settles or is refused, or the card is applied). A receipt read started at an
 * older revision is an older snapshot: its "no rows" cannot overrule what the
 * device learned while it was out (code review, 1 Nov).
 */
const revisions = new Map<string, number>();
function bumpRevision(key: string): void {
    revisions.set(key, (revisions.get(key) ?? 0) + 1);
}

/** The card's revision on this device; compare before and after an await. */
export function proposalStateRevision(key: string): number {
    return revisions.get(key) ?? 0;
}

function cleanIndexes(v: unknown): number[] {
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((n): n is number => Number.isInteger(n) && n >= 0))].sort((a, b) => a - b);
}

function parseAttempt(v: unknown): ProposalAttempt | null {
    if (!v || typeof v !== 'object') return null;
    const r = v as Record<string, unknown>;
    return {
        at: typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : 0,
        settled: r.settled === true,
        saved: cleanIndexes(r.saved),
    };
}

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
            try {
                const raw = await AsyncStorage.getItem(ATTEMPTS_KEY);
                const list = raw ? JSON.parse(raw) : [];
                if (Array.isArray(list)) {
                    for (const entry of list) {
                        if (!Array.isArray(entry) || typeof entry[0] !== 'string') continue;
                        const attempt = parseAttempt(entry[1]);
                        // A record made this session (before the read finished) wins.
                        if (attempt && !attempts.has(entry[0])) attempts.set(entry[0], attempt);
                    }
                }
            } catch {
                // Same: this session's records still count.
            }
        })();
    }
    return hydration;
}

export function isProposalApplied(key: string): boolean {
    return applied.has(key);
}

export function markProposalApplied(key: string): void {
    bumpRevision(key);
    applied.delete(key);
    applied.add(key);
    while (applied.size > MAX_KEPT) {
        const oldest = applied.values().next().value;
        if (oldest === undefined) break;
        applied.delete(oldest);
    }
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...applied])).catch(() => {});
    // Fully applied: the attempt record has nothing left to say.
    inFlight.delete(key);
    if (attempts.delete(key)) persistAttempts();
}

function persistAttempts(): Promise<void> {
    while (attempts.size > MAX_KEPT) {
        const oldest = attempts.keys().next().value;
        if (oldest === undefined) break;
        attempts.delete(oldest);
    }
    return AsyncStorage.setItem(ATTEMPTS_KEY, JSON.stringify([...attempts.entries()])).catch(() => {});
}

/**
 * Call right BEFORE a card's write leaves the device. Awaited, so the record
 * is on disk before the request goes: if the response is lost or the app dies,
 * the card reads as "outcome unknown", never as "nothing was saved".
 */
export async function beginProposalWrite(key: string): Promise<void> {
    await hydrateAppliedProposals();
    bumpRevision(key);
    inFlight.add(key);
    const prev = attempts.get(key);
    attempts.delete(key);
    attempts.set(key, { at: Date.now(), settled: false, saved: prev?.saved ?? [] });
    await persistAttempts();
}

/**
 * The write came back (or threw). `saved` = the item positions a response
 * confirmed; they join any saved by an earlier try. Positions that failed are
 * not recorded as "not saved": a failure response may hide a committed write.
 */
export function settleProposalWrite(key: string, saved: number[] = []): void {
    const wasInFlight = inFlight.delete(key);
    const prev = attempts.get(key);
    if (!prev && !wasInFlight) return;
    bumpRevision(key);
    attempts.set(key, {
        at: prev?.at ?? Date.now(),
        settled: true,
        saved: cleanIndexes([...(prev?.saved ?? []), ...saved]),
    });
    void persistAttempts();
}

/**
 * The server answered that nothing was written (e.g. a plan refused as stale): the card is back to
 * "not confirmed", with no write outstanding. Saved positions from an earlier try are kept.
 */
export function clearProposalWrite(key: string): void {
    bumpRevision(key);
    inFlight.delete(key);
    const prev = attempts.get(key);
    if (!prev) return;
    if (prev.saved.length > 0) attempts.set(key, { ...prev, settled: true });
    else attempts.delete(key);
    void persistAttempts();
}

export function isProposalWriteInFlight(key: string): boolean {
    return inFlight.has(key);
}

/** The write this device started for the card, if any (call after hydrateAppliedProposals). */
export function proposalAttempt(key: string): ProposalAttempt | null {
    const a = attempts.get(key);
    return a ? { ...a, saved: [...a.saved] } : null;
}

/** Tests only. */
export function __resetAppliedProposalsForTests(): void {
    applied.clear();
    attempts.clear();
    inFlight.clear();
    revisions.clear();
    hydration = null;
}
