// lib/catchUpJourney.ts
//
// What the catch-up sheet and Home's catch-up row SHOW, as pure functions of facts
// the app already has. No React, no storage, no network: the components render
// what these return, and the tests pin each state to its one primary action.
//
// Spec: docs/strategy/logging-habit-plan-2026-11-03.md, 4 November brief, §3
// (screen contract + state table) and §1 (first session / returning / after a gap).
//
// Rules this encodes:
//   - ONE primary action per state (docs/design/PRINCIPLES.md rule 2); everything
//     else is a secondary text action.
//   - Success is never claimed before a durable result: while a write is in flight
//     the only action is "Saving…", and a completed state exists only with an outcome.
//   - A partial save (rows still unresolved) is NEVER "All caught up".
//   - Offline: scanning needs internet, so typing a spend becomes the primary action.
//   - Scan restricted: say so, offer the manual path, never grant scanning.
//   - After a gap: "Start with today, or scan recent spending". No backlog wall.
//
// Copy is English-source-keyed (translated at render; no template-literal labels).

import { addDaysToKey, isDayKey } from './catchUp/days';
import type { CatchUpTodayState } from './catchUp/types';
import type { CatchUpOutcome } from './catchUpSession';
import { dayNumberFromKey } from '../utils/calendarDays';

export type CatchUpActionId =
    | 'scan'
    | 'type'
    | 'no_spend'
    | 'balance'
    | 'statement'
    | 'resume'
    | 'discard_draft'
    | 'review_remaining'
    | 'undo'
    | 'add_more'
    | 'close'
    | 'retry'
    | 'set_reminder';

export type CatchUpSheetViewId =
    | 'first_use'
    | 'default'
    | 'after_gap'
    | 'draft'
    | 'offline'
    | 'restricted'
    | 'saving'
    | 'error'
    | 'completed'
    | 'partial';

/** The English source of every label the sheet draws. Translated by the component. */
export const CATCHUP_COPY = {
    title: 'Catch up on your spending',
    titleAddMore: 'Add more spending',
    taskLabel: 'Add what you have spent',
    firstUseHint: 'Choose a screenshot that shows dates, amounts and the currency.',
    afterGap: 'Start with today, or scan recent spending.',
    scanNeedsInternet: 'Scanning needs internet.',
    scanUsedUp: 'You have used your free scans.',
    scanUnavailable: 'Scanning is not available right now.',
    stillType: 'You can still type a spend.',
    allSpendingAdded: 'All spending added',
    noSpendScope: 'Nothing spent across the accounts and cash you track in Stash.',
    draftTitle: 'Pick up where you left off',
    draftOne: '1 expense is waiting to be saved.',
    draftMany: '{count} expenses are waiting to be saved.',
    draftKept: 'Your unsaved review stays here until you save or discard it.',
    saving: 'Saving…',
    retryTitle: 'That did not save',
    retryBody: 'Nothing was recorded. Check your connection and try again.',
    savedOne: '1 expense saved',
    savedMany: '{count} expenses saved',
    partial: '{saved} saved, {left} still to review',
    upToDate: 'Already up to date',
    upToDateBody: 'Everything you scanned was already saved.',
    noSpendDone: 'Nothing spent today',
    noSpendDoneBody: 'Counts the accounts and cash you track in Stash.',
    onPhone: 'Saved on this phone, will sync.',
    summaryUpdating: 'Your summary is updating.',
    progressNotSaved: 'The expenses are saved. Your progress will catch up.',
    scan: 'Scan a screenshot',
    type: 'Type a spend',
    noSpend: 'Nothing today',
    balance: 'Update balance',
    statement: 'Import a statement',
    statementBody: 'Add a whole statement at once.',
    statementAction: 'Choose a statement',
    resume: 'Resume review',
    scanNew: 'Scan something new',
    discard: 'Discard draft',
    reviewRemaining: 'Review remaining',
    undo: 'Undo',
    addMore: 'Add more',
    close: 'Back to Home',
    retry: 'Try again',
    setReminder: 'Set a reminder',
} as const;

export interface CatchUpSheetInputs {
    /** The phone is online (the app's own network state). */
    online: boolean;
    /** Scan access under the existing rules. 'checking' = not known yet (the scanner re-checks anyway). */
    scan: 'allowed' | 'checking' | 'restricted';
    /** Why scanning is restricted, when it is. */
    restrictedReason?: 'used' | 'unavailable';
    /** Rows waiting in the scanner's saved review. */
    draftCount: number;
    /** Distinct days with a credited catch-up so far. 0 = first use. */
    creditedDayCount: number;
    /** Whole local days since the last credited day, or null when none. */
    daysSinceLastCredit: number | null;
    /** Nothing-today may be offered: no known spending on the displayed day. */
    noSpendOfferable: boolean;
    /** There IS known spending on the displayed day (so say "All spending added"). */
    spendKnownToday: boolean;
    today: Pick<CatchUpTodayState, 'status'>;
    /** A write is in flight (the no-spend save). */
    saving: boolean;
    /** The last write failed and nothing was recorded. */
    writeFailed: boolean;
    /** What the visit produced, when it produced something. */
    outcome: CatchUpOutcome | null;
    /** The quiet "Set a reminder" may show (nothing else owns attention). */
    reminderAllowed: boolean;
}

export interface CatchUpSheetView {
    id: CatchUpSheetViewId;
    /** English source of the heading. */
    title: string;
    /** English source of the one supporting line, or null. */
    body: string | null;
    /** A second line (the scan hint, the sync note). */
    note: string | null;
    primary: { id: CatchUpActionId; label: string; busy: boolean; disabled: boolean };
    /** Quiet actions, in order. */
    secondary: CatchUpActionId[];
    /** Show the "Import a statement" named option. */
    showStatement: boolean;
    /** Show the "All spending added" line instead of Nothing today. */
    showAllSpendingAdded: boolean;
}

const GAP_DAYS = 3;

/** Whole local days between two 'YYYY-MM-DD' keys (later - earlier), exact day-number arithmetic. */
export function daysBetweenKeys(earlier: string, later: string): number | null {
    if (!isDayKey(earlier) || !isDayKey(later)) return null;
    const a = dayNumberFromKey(earlier);
    const b = dayNumberFromKey(later);
    return a === null || b === null ? null : b - a;
}

/** Whole days since the newest credited day, or null with none. */
export function daysSinceLastCredit(creditedDays: readonly string[], todayKey: string): number | null {
    if (creditedDays.length === 0) return null;
    const sorted = [...creditedDays].sort();
    const newest = sorted[sorted.length - 1];
    const diff = daysBetweenKeys(newest, todayKey);
    return diff === null ? null : Math.max(0, diff);
}

/** True when the person has been away long enough for the gap message (not a backlog, a kind start). */
export function isAfterGap(creditedDayCount: number, sinceLast: number | null): boolean {
    return creditedDayCount > 0 && sinceLast !== null && sinceLast >= GAP_DAYS;
}

function primary(id: CatchUpActionId, label: string, extra?: { busy?: boolean; disabled?: boolean }) {
    return { id, label, busy: extra?.busy === true, disabled: extra?.disabled === true };
}

/** The ways to add spending for a given access state, minus the primary. */
function addSecondaries(input: CatchUpSheetInputs, exclude: CatchUpActionId): CatchUpActionId[] {
    const out: CatchUpActionId[] = [];
    if (exclude !== 'type') out.push('type');
    if (input.noSpendOfferable && !input.spendKnownToday && input.today.status !== 'no_spend') out.push('no_spend');
    if (input.online) out.push('balance');
    return out;
}

/**
 * The sheet's one view for the current facts. Order of precedence is the order a
 * person would expect: a result first, then a failed write, then a write in flight,
 * then an unsaved review, then how they can add spending right now.
 */
export function deriveSheetView(input: CatchUpSheetInputs): CatchUpSheetView {
    const base = {
        showStatement: false,
        showAllSpendingAdded: false,
        note: null as string | null,
        body: null as string | null,
    };
    const outcome = input.outcome;

    if (outcome) {
        // A partial save is never "all caught up": the rows left are named and the one action finishes them.
        if (outcome.unresolvedRows > 0) {
            return {
                ...base,
                id: 'partial',
                title: CATCHUP_COPY.partial,
                body: outcome.queuedRows > 0 || outcome.factSynced === false ? CATCHUP_COPY.onPhone : null,
                primary: primary('review_remaining', CATCHUP_COPY.reviewRemaining),
                secondary: ['close'],
            };
        }
        const secondary: CatchUpActionId[] = [];
        if (outcome.txnId !== null || outcome.kind === 'no_spend' || (outcome.txnExternalIds?.length ?? 0) > 0) secondary.push('undo');
        secondary.push('add_more');
        if (input.reminderAllowed) secondary.push('set_reminder');
        const queued = outcome.queuedRows > 0 || !outcome.factSynced;
        return {
            ...base,
            id: 'completed',
            title: outcome.kind === 'no_spend'
                ? CATCHUP_COPY.noSpendDone
                : outcome.kind === 'up_to_date'
                    ? CATCHUP_COPY.upToDate
                    : outcome.savedRows === 1 ? CATCHUP_COPY.savedOne : CATCHUP_COPY.savedMany,
            body: outcome.kind === 'no_spend'
                ? CATCHUP_COPY.noSpendDoneBody
                : outcome.kind === 'up_to_date' ? CATCHUP_COPY.upToDateBody : null,
            note: outcome.factFailed ? CATCHUP_COPY.progressNotSaved : queued ? CATCHUP_COPY.onPhone : null,
            primary: primary('close', CATCHUP_COPY.close),
            secondary,
        };
    }

    if (input.writeFailed) {
        return {
            ...base,
            id: 'error',
            title: CATCHUP_COPY.retryTitle,
            body: CATCHUP_COPY.retryBody,
            primary: primary('retry', CATCHUP_COPY.retry),
            secondary: ['close'],
        };
    }

    if (input.saving) {
        return {
            ...base,
            id: 'saving',
            title: CATCHUP_COPY.title,
            body: null,
            primary: primary('no_spend', CATCHUP_COPY.saving, { busy: true, disabled: true }),
            secondary: [],
        };
    }

    if (input.draftCount > 0) {
        const scanAllowed = input.online && input.scan === 'allowed';
        return {
            ...base,
            id: 'draft',
            title: CATCHUP_COPY.draftTitle,
            body: input.draftCount === 1 ? CATCHUP_COPY.draftOne : CATCHUP_COPY.draftMany,
            note: CATCHUP_COPY.draftKept,
            primary: primary('resume', CATCHUP_COPY.resume),
            secondary: [...(scanAllowed ? (['scan'] as CatchUpActionId[]) : []), 'type', 'discard_draft'],
        };
    }

    const addMore = input.today.status !== 'none';
    const title = addMore ? CATCHUP_COPY.titleAddMore : CATCHUP_COPY.title;
    const allAdded = input.spendKnownToday;

    if (!input.online) {
        return {
            ...base,
            id: 'offline',
            title,
            body: CATCHUP_COPY.scanNeedsInternet,
            primary: primary('type', CATCHUP_COPY.type),
            // Everything that works with no connection: the zero-spend claim saves on this phone.
            secondary: addSecondaries(input, 'type').filter((id) => id !== 'balance'),
            showAllSpendingAdded: allAdded,
        };
    }

    if (input.scan === 'restricted') {
        return {
            ...base,
            id: 'restricted',
            title,
            body: `${input.restrictedReason === 'used' ? CATCHUP_COPY.scanUsedUp : CATCHUP_COPY.scanUnavailable} ${CATCHUP_COPY.stillType}`,
            primary: primary('type', CATCHUP_COPY.type),
            secondary: addSecondaries(input, 'type'),
            showAllSpendingAdded: allAdded,
        };
    }

    const scanPrimary = primary('scan', CATCHUP_COPY.scan, { disabled: input.scan === 'checking' });
    const common = {
        ...base,
        title,
        primary: scanPrimary,
        secondary: addSecondaries(input, 'scan'),
        showStatement: true,
        showAllSpendingAdded: allAdded,
    };
    if (isAfterGap(input.creditedDayCount, input.daysSinceLastCredit)) {
        return { ...common, id: 'after_gap', body: CATCHUP_COPY.afterGap };
    }
    if (input.creditedDayCount === 0) {
        return { ...common, id: 'first_use', body: CATCHUP_COPY.taskLabel, note: CATCHUP_COPY.firstUseHint };
    }
    return { ...common, id: 'default', body: CATCHUP_COPY.taskLabel };
}

/** Result of reviewing a batch: the one place "all caught up" is decided (never with rows left). */
export function isAllCaughtUp(outcome: Pick<CatchUpOutcome, 'unresolvedRows' | 'factFailed'> | null): boolean {
    return !!outcome && outcome.unresolvedRows === 0;
}

// ─── Home row ───────────────────────────────────────────────────────────────────

export type CatchUpRowKind = 'start' | 'draft' | 'done' | 'no_spend' | 'queued' | 'gap';

export interface CatchUpRowInputs {
    enabled: boolean;
    ready: boolean;
    draftCount: number;
    today: Pick<CatchUpTodayState, 'status'>;
    creditedDayCount: number;
    daysSinceLastCredit: number | null;
}

export interface CatchUpRowModel {
    kind: CatchUpRowKind;
    /** English source. */
    title: string;
    /** English source of the quiet second line. */
    sub: string;
}

/**
 * Home's one neutral catch-up row, or null (flag off, not ready, nothing to say).
 * It is a navigation row, not a card, and never a second dominant action.
 */
export function deriveCatchUpRow(input: CatchUpRowInputs): CatchUpRowModel | null {
    if (!input.enabled || !input.ready) return null;
    if (input.draftCount > 0) {
        return {
            kind: 'draft',
            title: CATCHUP_COPY.resume,
            sub: input.draftCount === 1 ? CATCHUP_COPY.draftOne : CATCHUP_COPY.draftMany,
        };
    }
    switch (input.today.status) {
        case 'checked_in':
            return { kind: 'done', title: 'Added today', sub: CATCHUP_COPY.addMore };
        case 'no_spend':
            return { kind: 'no_spend', title: CATCHUP_COPY.noSpendDone, sub: CATCHUP_COPY.addMore };
        case 'queued':
            return { kind: 'queued', title: 'Added today', sub: CATCHUP_COPY.onPhone };
        default:
            break;
    }
    if (isAfterGap(input.creditedDayCount, input.daysSinceLastCredit)) {
        return { kind: 'gap', title: CATCHUP_COPY.title, sub: CATCHUP_COPY.afterGap };
    }
    return { kind: 'start', title: CATCHUP_COPY.title, sub: 'Scan a screenshot or type a spend.' };
}

/** Date helper for the sheet header: the key N days back. */
export function keyDaysAgo(todayKey: string, n: number): string | null {
    return addDaysToKey(todayKey, -n);
}
