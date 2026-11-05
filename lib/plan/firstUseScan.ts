/**
 * lib/plan/firstUseScan.ts
 *
 * The first-use screenshot scan's reconciliation (vNext onboarding, brief S7).
 *
 * The balance a person types when they set up their plan ALREADY reflects
 * everything they spent before that moment. Scanning those transactions in
 * afterwards must not take them off a second time. So each scanned row is
 * placed against the balance anchor — when that balance was last stated:
 *
 *  · dated BEFORE the anchor's day → already in the balance (saved as history,
 *    no balance move);
 *  · dated AFTER the anchor's day → new spending (saved as usual);
 *  · dated ON the anchor's day → we cannot know from a date alone whether it
 *    happened before or after the balance was typed, so the person is asked
 *    once, for those rows only. Nothing is guessed.
 *
 * The anchor is the later of when the plan's balance was STATED (the draft's
 * balanceAt, carried on the marker as openingBalanceAt; the save time when this
 * device doesn't know it) and the last balance check-in (which sets the wallet
 * absolutely, so it re-anchors). Not the marker's savedAt alone: Home's date
 * change rewrites that, and a draft can be saved days after its balance was typed.
 */

import type { ApplyResult } from '../scanTransactions';

export interface BalanceAnchor {
    /** Local calendar day (YYYY-MM-DD) the balance was stated. */
    day: string;
    /** When, as an ISO timestamp. */
    at: string;
    /** The balance typed then, when this device knows it; null otherwise. */
    amount: number | null;
    source: 'plan' | 'check_in';
}

function localDay(iso: string): string | null {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The later of two anchors (pure; exported for tests). */
export function pickAnchor(plan: { at: string; amount: number | null } | null, checkInAt: string | null): BalanceAnchor | null {
    const planDay = plan ? localDay(plan.at) : null;
    const checkDay = checkInAt ? localDay(checkInAt) : null;
    const planOk = !!plan && planDay !== null;
    const checkOk = !!checkInAt && checkDay !== null;
    if (checkOk && (!planOk || Date.parse(checkInAt as string) > Date.parse(plan!.at))) {
        return { day: checkDay as string, at: checkInAt as string, amount: null, source: 'check_in' };
    }
    if (planOk) return { day: planDay as string, at: plan!.at, amount: plan!.amount, source: 'plan' };
    return null;
}

/** Each network read the anchor needs is bounded, so the scanner's wait is too. */
export const ANCHOR_READ_DEADLINE_MS = 8000;

function withDeadline<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
    return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(fallback), ms);
        promise.then(
            (value) => { clearTimeout(timer); resolve(value); },
            () => { clearTimeout(timer); resolve(fallback); },
        );
    });
}

/**
 * Where this account's balance was last stated: the later of the plan's
 * balance and the last balance check-in, the check-in alone when there is no
 * plan marker, or null when neither exists (the scanner then behaves exactly as
 * it always has). Never throws, and settles within about two read deadlines.
 */
export async function loadBalanceAnchor(userId: string): Promise<BalanceAnchor | null> {
    try {
        // Required lazily: these reach Supabase, and the scanner (and its tests)
        // only need the pure helpers below until a first-use scan actually runs.
        /* eslint-disable @typescript-eslint/no-require-imports */
        const { fetchLastCheckInAt } = require('../balanceCheckIn') as typeof import('../balanceCheckIn');
        const { readPlanHome } = require('./planHome') as typeof import('./planHome');
        const { recoverPlanHome } = require('./planRecovery') as typeof import('./planRecovery');
        /* eslint-enable @typescript-eslint/no-require-imports */
        const local = await readPlanHome().catch(() => null);
        const own = local?.userId === userId ? local : null;
        // The server marker wins (another device may have saved since); this
        // phone's copy stands in when the read fails or is too slow.
        const [remote, checkInAt] = await Promise.all([
            withDeadline(recoverPlanHome(userId), ANCHOR_READ_DEADLINE_MS, null),
            withDeadline(fetchLastCheckInAt(userId), ANCHOR_READ_DEADLINE_MS, null),
        ]);
        const marker = remote ?? own;
        // No plan marker (a returning user who never set up a plan, or an unreadable one): the last
        // balance check-in alone still says when the balance was stated (pickAnchor(null, ...)).
        if (!marker || marker.userId !== userId || !marker.savedAt) return pickAnchor(null, checkInAt);
        const stated = marker.openingBalanceAt ?? marker.savedAt;
        return pickAnchor({ at: stated, amount: marker.openingBalance ?? null }, checkInAt);
    } catch {
        return null;
    }
}

export interface AnchorSplit {
    before: string[];
    sameDay: string[];
    after: string[];
}

/** Rows by their place against the anchor day (pure). */
export function splitByAnchor(rows: readonly { id: string; dateISO: string }[], anchorDay: string): AnchorSplit {
    const split: AnchorSplit = { before: [], sameDay: [], after: [] };
    for (const row of rows) {
        if (row.dateISO < anchorDay) split.before.push(row.id);
        else if (row.dateISO === anchorDay) split.sameDay.push(row.id);
        else split.after.push(row.id);
    }
    return split;
}

/**
 * The ids saved as history: rows before the anchor day, plus the anchor-day
 * rows only when the person said they were already in the balance. null =
 * the anchor-day question is still unanswered, so nothing may be saved.
 */
export function alreadyCountedIds(split: AnchorSplit, sameDayIncluded: boolean | null): Set<string> | null {
    if (split.sameDay.length > 0 && sameDayIncluded === null) return null;
    return new Set([...split.before, ...(sameDayIncluded ? split.sameDay : [])]);
}

export type FirstUseOutcomeLine =
    | { kind: 'history_only'; count: number }
    | { kind: 'history_and_new'; history: number; added: number }
    | { kind: 'new_only'; count: number };

/** What the save did to the balance, in the words the done step uses (pure). */
export function firstUseOutcome(result: Pick<ApplyResult, 'inserted' | 'queued' | 'alreadyCounted'>): FirstUseOutcomeLine | null {
    const saved = result.inserted + result.queued;
    if (saved <= 0) return null;
    const history = Math.min(saved, result.alreadyCounted ?? 0);
    if (history === saved) return { kind: 'history_only', count: history };
    if (history > 0) return { kind: 'history_and_new', history, added: saved - history };
    return { kind: 'new_only', count: saved };
}
