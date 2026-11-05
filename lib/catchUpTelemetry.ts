// lib/catchUpTelemetry.ts
//
// The adapter between the catch-up journey (sheet, recorder, controller) and the typed analytics helpers in
// lib/catchUpAnalytics.ts (docs/metrics/catch-up/EVENTS.md, "Which helper, when"). The journey calls these with what
// it already has (an operation id, a fact kind, a session method); this works out the rest of the event: the one
// `catchUpId` per offer, first-use, cadence, persistence, and what a retry must not send twice.
//
// Rules (EVENTS.md, brief §8):
// - Never throws, never blocks a save: every export is synchronous for the caller and wrapped, and the slow part
//   (a look at this phone's own facts and reminder) runs after the caller has moved on.
// - Flag off = nothing. An unreadable flag means off.
// - Enums, counts and ids only. No amount, merchant, date or free text is ever read here.
// - `catchUpCompleted` once, when the completion is first recorded locally; never from offline-queue replay (this is
//   called by the recorder / sheet after their own `recordCatchUp`, never by the queue). `catchUpSynced` when a queued
//   completion is later confirmed (CatchUpHomeController observes the foundation's pending count).
//
// The helpers module, the flag and the on-device readers are required lazily: this file is imported by pure modules
// and by suites that run without the native modules, and a failed require simply means no event.

import type { CatchUpKind } from './catchUp';
import type { CatchUpMethod as SessionMethod } from './catchUpSession';

type Helpers = typeof import('./catchUpAnalytics');
type Surface = import('./catchUpAnalytics').CatchUpSurface;
type AMethod = import('./catchUpAnalytics').CatchUpMethod;
type Cadence = import('./catchUpAnalytics').CatchUpCadence;

interface AccountView {
    cadence: Cadence;
    /** Some credited check-in other than the one being reported already existed. */
    hasCredit: boolean;
}

interface Offer {
    userId: string;
    catchUpId: string;
    account: Promise<AccountView>;
    method: AMethod | null;
}

interface Completion {
    userId: string;
    catchUpId: string;
    kind: CatchUpKind;
    /** The server has it. false = on this phone's queue only. */
    synced: boolean;
    queuedAt: number;
    undone: boolean;
}

const MAX_TRACKED = 60;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** bare op uuid -> the offer it belongs to (one offer per visit/round, so one catchUpId). */
const offers = new Map<string, Offer>();
/** bare op uuid -> what was reported as completed. */
const completions = new Map<string, Completion>();
/** Operations held back because the batch was partial; a later full resolution may still report them. */
const heldPartial = new Set<string>();

function trim<K, V>(map: Map<K, V>): void {
    while (map.size > MAX_TRACKED) {
        const oldest = map.keys().next();
        if (oldest.done) break;
        map.delete(oldest.value);
    }
}

function guard(fn: () => void): void {
    try {
        fn();
    } catch {
        // analytics never reaches the product path
    }
}

function enabled(): boolean {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return (require('./catchUpPilotFlag') as typeof import('./catchUpPilotFlag')).catchUpPilotOn();
    } catch {
        return false;
    }
}

function helpers(): Helpers | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('./catchUpAnalytics') as Helpers;
    } catch {
        return null;
    }
}

/**
 * The bare uuid inside an operation id: the scanner's `catchup:<uuid>` and a typed spend's `catchup:x:<uuid>` both carry
 * one. An id with none (never minted by the app) is not reported rather than reported wrongly.
 */
function bareOp(operationId: unknown): string | null {
    if (typeof operationId !== 'string') return null;
    const match = UUID_RE.exec(operationId);
    return match ? match[0].toLowerCase() : null;
}

/** This phone's own view of the account: reminder cadence and whether any credited check-in exists. Never rejects. */
async function readAccount(userId: string, exceptOperationId?: string): Promise<AccountView> {
    let cadence: Cadence = 'unset';
    let hasCredit = false;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { loadLoggingReminder } = require('./loggingReminder') as typeof import('./loggingReminder');
        const stored = await loadLoggingReminder(userId);
        if (stored) cadence = !stored.enabled ? 'off' : stored.cadence ?? 'daily';
    } catch {
        // unset
    }
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { loadState } = require('./catchUp/storage') as typeof import('./catchUp/storage');
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { isCreditingFact } = require('./catchUp/derive') as typeof import('./catchUp/derive');
        const state = await loadState(userId);
        const except = exceptOperationId ? exceptOperationId.toLowerCase() : null;
        hasCredit = state.facts.some(f => isCreditingFact(f) && (except === null || bareOp(f.operation_id) !== except));
    } catch {
        // unknown: treated as a first use, which only labels the event
    }
    return { cadence, hasCredit };
}

const METHOD: Partial<Record<SessionMethod, AMethod>> = {
    scan: 'scan',
    type: 'manual',
    statement: 'import',
    no_spend: 'no_spend',
    // 'balance' is a separate observation, not a way to catch up.
};

const KIND_DEFAULT_METHOD: Record<CatchUpKind, AMethod> = {
    expense_save: 'manual',
    reviewed_import: 'scan',
    up_to_date: 'up_to_date',
    no_spend: 'no_spend',
};

/** The catch-up offer became visible. Once per visit/round (one `catchUpId` per offer). */
export function trackCatchUpShown(info: { userId: string; operationId: string; surface?: Surface; hasDraft?: boolean }): void {
    guard(() => {
        if (!enabled()) return;
        const op = bareOp(info.operationId);
        const h = helpers();
        if (!op || !h || !info.userId || offers.has(op)) return;
        const catchUpId = h.newCatchUpId();
        if (!catchUpId) return;
        const account = readAccount(info.userId);
        offers.set(op, { userId: info.userId, catchUpId, account, method: null });
        trim(offers);
        const surface = info.surface ?? 'unknown';
        void account.then(a => guard(() => h.catchUpShown({
            catchUpId, surface, firstUse: !a.hasCredit, cadence: a.cadence, hasDraft: info.hasDraft,
        })));
    });
}

/** The person chose a way to add spending. A balance check is not one. */
export function trackCatchUpMethod(info: { operationId: string; method: SessionMethod }): void {
    guard(() => {
        if (!enabled()) return;
        const op = bareOp(info.operationId);
        const offer = op ? offers.get(op) : undefined;
        const method = METHOD[info.method];
        const h = helpers();
        if (!offer || !method || !h) return;
        const switched = offer.method !== null && offer.method !== method;
        offer.method = method;
        void offer.account.then(a => guard(() => h.catchUpMethodSelected({
            catchUpId: offer.catchUpId, method, firstUse: !a.hasCredit, switched,
        })));
    });
}

/**
 * A catch-up was durably recorded (on this phone at least). Not a completion: a partial batch (rows still unresolved),
 * a retry of one already reported, or a flag-off run.
 */
export function trackCatchUpComplete(info: {
    userId: string;
    kind: CatchUpKind;
    savedRows: number;
    unresolvedRows: number;
    /** The server has it (false = "Saved on this phone, will sync"). */
    synced: boolean;
    operationId: string;
    /** The record was already there (retry, double tap): nothing new was written. */
    duplicate?: boolean;
    /**
     * The open visit this save belongs to, when the person came through the catch-up sheet. The scanner and Quick
     * Expense mint their own fact ids, so this is how their completion joins the offer's `catchUpId`.
     */
    offerOperationId?: string;
}): void {
    guard(() => {
        if (!enabled()) return;
        const op = bareOp(info.operationId);
        const h = helpers();
        if (!op || !h || !info.userId) return;
        if (info.unresolvedRows > 0) {
            heldPartial.add(op);
            return;
        }
        if (completions.has(op)) return;
        if (info.duplicate === true && !heldPartial.has(op)) return;
        heldPartial.delete(op);

        const offerOp = bareOp(info.offerOperationId);
        let offer = offers.get(op) ?? (offerOp ? offers.get(offerOp) : undefined);
        if (offer && !offers.has(op)) offers.set(op, offer);
        if (!offer) {
            // Saved with no offer open (a plain Add expense, a scan from Home): still one deliberate catch-up.
            const catchUpId = h.newCatchUpId();
            if (!catchUpId) return;
            offer = { userId: info.userId, catchUpId, account: readAccount(info.userId, op), method: null };
            offers.set(op, offer);
            trim(offers);
        }
        const done: Completion = {
            userId: info.userId, catchUpId: offer.catchUpId, kind: info.kind, synced: info.synced, queuedAt: Date.now(), undone: false,
        };
        completions.set(op, done);
        trim(completions);
        const method = offer.method ?? KIND_DEFAULT_METHOD[info.kind];
        const { catchUpId } = offer;
        void offer.account.then(a => guard(() => h.catchUpCompleted({
            catchUpId,
            operationId: op,
            kind: info.kind,
            method,
            persistence: info.synced ? 'server_confirmed' : 'local_queued',
            firstCompletion: !a.hasCredit,
            cadence: a.cadence,
            itemsSaved: info.kind === 'expense_save' || info.kind === 'reviewed_import' ? info.savedRows : undefined,
        })));
    });
}

/** The person took a catch-up back. Counts once; an undone fact is not a completion and is never "synced" afterwards. */
export function trackCatchUpUndo(info: { operationId: string; kind?: CatchUpKind }): void {
    guard(() => {
        if (!enabled()) return;
        const op = bareOp(info.operationId);
        const h = helpers();
        if (!op || !h) return;
        const done = completions.get(op);
        const kind = done?.kind ?? info.kind;
        if (!kind) return;
        if (done) done.undone = true;
        h.catchUpUndone({
            operationId: op,
            kind,
            persistence: done && !done.synced ? 'local_queued' : 'server_confirmed',
            catchUpId: done?.catchUpId ?? offers.get(op)?.catchUpId,
        });
    });
}

/**
 * The foundation has nothing left to send for this account. Every completion that was reported as queued and whose
 * fact is now stored as synced is confirmed. A fact the server refused (parked, `sync: 'rejected'`) is not
 * "confirmed" and sends nothing. Called by CatchUpHomeController when its pending count falls to zero.
 */
export function trackCatchUpQueueDrained(userId: string): void {
    guard(() => {
        if (!enabled()) return;
        const h = helpers();
        const waiting = [...completions].filter(([, done]) => done.userId === userId && !done.synced && !done.undone);
        if (!h || waiting.length === 0) return;
        void (async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { loadState } = require('./catchUp/storage') as typeof import('./catchUp/storage');
            const state = await loadState(userId);
            const now = Date.now();
            for (const [op, done] of waiting) {
                if (done.synced || done.undone) continue;
                const fact = state.facts.find(f => bareOp(f.operation_id) === op);
                if (!fact || fact.sync !== 'synced') continue;
                done.synced = true;
                h.catchUpSynced({ operationId: op, kind: done.kind, catchUpId: done.catchUpId, queuedForMs: now - done.queuedAt });
            }
        })().catch(() => { /* a failed read reports nothing; the queries count distinct operation ids anyway */ });
    });
}

/** The money summary became visible. `afterCompletion` only when it opened straight after a completion. */
export function trackCatchUpSummaryViewed(info: { operationId: string; afterCompletion: boolean }): void {
    guard(() => {
        if (!enabled()) return;
        const h = helpers();
        if (!h) return;
        const op = bareOp(info.operationId);
        const done = op ? completions.get(op) : undefined;
        const catchUpId = (op ? offers.get(op)?.catchUpId : undefined) ?? done?.catchUpId;
        h.catchUpSummaryViewed({ afterCompletion: info.afterCompletion, catchUpId });
    });
}

/**
 * The purpose notice's "Turn it off": EVENTS.md has no notice event, so the choice is a reminder schedule change with
 * source `migration` (the reminder was migrated to the catch-up). "Keep it" sends nothing.
 */
export function trackCatchUpReminderTurnedOff(previousCadence: 'daily' | 'weekly'): void {
    guard(() => {
        if (!enabled()) return;
        helpers()?.catchUpReminderScheduled({ cadence: 'off', outcome: 'cancelled', source: 'migration', previousCadence });
    });
}

/** A catch-up reminder was tapped (`catchup_reminder_response`). `cadence` is the payload's; anything else is 'unset'. */
export function trackCatchUpReminderTap(cadence: unknown): void {
    guard(() => {
        if (!enabled()) return;
        helpers()?.catchUpReminderResponse({
            cadence: cadence === 'daily' || cadence === 'weekly' ? cadence : 'unset',
            response: 'tapped',
        });
    });
}

/** Forget everything held for this runtime (tests; sign-out already clears the helpers' own dedupe). */
export function resetCatchUpTelemetryForTests(): void {
    offers.clear();
    completions.clear();
    heldPartial.clear();
}

try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { registerBeforeResetHook } = require('./analyticsBus') as typeof import('./analyticsBus');
    registerBeforeResetHook(resetCatchUpTelemetryForTests);
} catch {
    // best-effort: nothing of the outgoing account is sent from here anyway (every entry is keyed by user id)
}
