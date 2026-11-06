// lib/catchUpSession.ts
//
// The small, in-memory state of ONE catch-up visit: whether the sheet is open,
// which way the person chose to add spending (a screenshot, a typed spend...), and
// what came of it. It exists because the ways in are other screens (the scanner is
// a route, Quick Expense a root overlay): the sheet closes while they run, and the
// result has to find its way back to it.
//
// Not a money store and not a fact store: facts live in lib/catchUp (durable), the
// ledger in transactions. This only remembers "the person is mid-catch-up" so the
// sheet can say what happened. It is per account (a different login sees nothing
// of it), expires, and never holds amounts or merchants.

import type { CatchUpKind } from './catchUp';
import { mintCatchUpOperationId } from './catchUp/ids';

export type CatchUpMethod = 'scan' | 'type' | 'statement' | 'balance' | 'no_spend';

/** What a catch-up produced, in words the sheet can state as fact. */
export interface CatchUpOutcome {
    /** The fact kind that was (or would have been) recorded. */
    kind: CatchUpKind;
    /** Rows durably saved (committed or stored on this phone). 0 for no_spend / up_to_date. */
    savedRows: number;
    /** Of those, rows that are on this phone only so far. */
    queuedRows: number;
    /** Rows still needing an answer. > 0 means this is NOT "all caught up". */
    unresolvedRows: number;
    /** The check-in fact's operation id (what undoCatchUp takes). */
    operationId: string;
    /** The check-in fact reached the server. false = "Saved on this phone — will sync". */
    factSynced: boolean;
    /** The check-in fact could not be written at all; the expense (if any) is still saved. */
    factFailed: boolean;
    /** The committed transaction of a single manual save, so the sheet's Undo can take it back. */
    txnId: string | null;
    /** A scan batch the sheet's Undo can take back: its rows' external_ids (all on the server). */
    txnExternalIds?: string[] | null;
    /** The date a no-spend declaration named ('YYYY-MM-DD'); null otherwise. */
    noSpendDate: string | null;
    at: number;
}

export interface CatchUpSession {
    userId: string;
    open: boolean;
    /** The way in the person chose and has not come back from yet. */
    awaiting: CatchUpMethod | null;
    /** Minted once per visit; every retry of this visit's own writes reuses it. */
    operationId: string;
    outcome: CatchUpOutcome | null;
    startedAt: number;
    /** How this visit was opened (analytics `surface`): Home's row/line, or a reminder tap. */
    surface: CatchUpOpenSurface;
}

/** Where a visit was opened from; a subset of the analytics `surface` values. */
export type CatchUpOpenSurface = 'home' | 'reminder' | 'summary' | 'settings' | 'link' | 'other' | 'unknown';

/** A result older than this no longer reopens the sheet by itself (someone wandered off mid-flow). */
export const SESSION_FRESH_MS = 15 * 60 * 1000;

let current: CatchUpSession | null = null;
const listeners = new Set<() => void>();

function emit(): void {
    for (const listener of Array.from(listeners)) listener();
}

function set(next: CatchUpSession | null): void {
    current = next;
    emit();
}

export function subscribeCatchUpSession(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** The session for this account, or null (none, or another login's). */
export function getCatchUpSession(userId: string | null | undefined): CatchUpSession | null {
    if (!userId || !current || current.userId !== userId) return null;
    return current;
}

/** The raw store, for useSyncExternalStore (a stable reference between changes). */
export function getCatchUpSessionRaw(): CatchUpSession | null {
    return current;
}

/** Open the sheet. Keeps an unfinished visit's id and result; a stale one starts fresh. */
export function openCatchUpSession(userId: string, now: number = Date.now(), surface: CatchUpOpenSurface = 'home'): CatchUpSession {
    const existing = getCatchUpSession(userId);
    if (existing && now - existing.startedAt < SESSION_FRESH_MS) {
        const next = { ...existing, open: true };
        set(next);
        return next;
    }
    const next: CatchUpSession = {
        userId, open: true, awaiting: null, operationId: mintCatchUpOperationId(), outcome: null, startedAt: now, surface,
    };
    set(next);
    return next;
}

/** Close the sheet without ending the visit's result (a closed sheet can still be reopened from Home). */
export function closeCatchUpSession(userId: string): void {
    const s = getCatchUpSession(userId);
    if (!s || !s.open) return;
    set({ ...s, open: false });
}

/** The person chose a way in: the sheet closes, and the result is awaited. */
export function beginCatchUpMethod(userId: string, method: CatchUpMethod): void {
    const s = getCatchUpSession(userId);
    if (!s) return;
    set({ ...s, open: false, awaiting: method, outcome: null });
}

/** A way in ended without a result (back out, nothing found): forget what we were awaiting. */
export function clearAwaitingMethod(userId: string): void {
    const s = getCatchUpSession(userId);
    if (!s || s.awaiting === null) return;
    set({ ...s, awaiting: null });
}

/**
 * A result arrived. While the person is awaiting a way in (or the sheet is open) it
 * becomes the sheet's completed state; a result with no visit in progress (a plain Add
 * expense from Home) records nothing here and never opens anything.
 */
export function setCatchUpOutcome(userId: string, outcome: CatchUpOutcome, now: number = Date.now()): boolean {
    const s = getCatchUpSession(userId);
    if (!s) return false;
    if (now - s.startedAt >= SESSION_FRESH_MS) return false;
    if (s.awaiting === null && !s.open) return false;
    set({ ...s, outcome, awaiting: null, open: true });
    return true;
}

/** Patch the shown outcome (the fact synced later, or it was undone). */
export function patchCatchUpOutcome(userId: string, patch: Partial<CatchUpOutcome>): void {
    const s = getCatchUpSession(userId);
    if (!s || !s.outcome) return;
    set({ ...s, outcome: { ...s.outcome, ...patch } });
}

/** "Add more": a new write-id for the next round, the sheet back to its start. */
export function startNextRound(userId: string, now: number = Date.now()): void {
    const s = getCatchUpSession(userId);
    if (!s) return;
    set({ ...s, open: true, awaiting: null, outcome: null, operationId: mintCatchUpOperationId(), startedAt: now });
}

/** The visit is over. */
export function endCatchUpSession(userId: string): void {
    const s = getCatchUpSession(userId);
    if (!s) return;
    set(null);
}

/** Test helper: forget everything. */
export function resetCatchUpSessionForTests(): void {
    set(null);
}
