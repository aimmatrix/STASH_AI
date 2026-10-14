// Pure queue/dispatcher for one-shot Atlas/Solon questions (starter chips,
// ?ask= deep links, handoff seeds, tap-to-retry). No React, no timers, no I/O.
//
// Why this exists (ISSUE-MATRIX R1/R2/R3): the old flow nulled its ref BEFORE
// calling sendMessage, and sendMessage can refuse (busy / no context / offline /
// another send's preflight) without clearing the queued bubble, so the question
// vanished and "Preparing…" stuck forever. The previous send's `finally` could
// also clear a NEWER queued ask. Here an ask is only ever removed by
// settle(key, outcome) with the SAME key, or explicitly by keepAsDraft.
//
// Lifecycle:  arm -> [canFire] -> begin (in flight, still held) -> settle
//   settle drops on a terminal outcome, or re-queues on a transient refusal.
//
// Invariants (all enforced here and exercised in __tests__/atlasAutoAsk.test.ts):
//  I1 at most one ask is in flight; inFlightKey is null or === queued.key.
//  I2 settle(staleKey, …) never touches a different/newer queued ask.
//  I3 an in-flight ask is never replaced or drafted (no duplicate sends).
//  I4 text and intentId are carried byte-for-byte (never trimmed/normalised here;
//     callers trim before arm).
//  I5 a queued ask only waits on: context (status waiting_context/context_error),
//     offline, busy (bounded by MAX_REQUEUE_ATTEMPTS -> 'stuck'); every waiting
//     status has an exit: keepAsDraft() or retryNow().

export type SendOutcome =
    | 'started'
    | 'busy'
    | 'offline'
    | 'no_context'
    | 'empty'
    | 'refused_quota'
    | 'handled_locally'
    | 'failed';

export type AskSource = 'starter' | 'deep_link' | 'handoff' | 'retry';

export interface QueuedAsk {
    /** Unique per arm, e.g. `${source}:${seq}`. Used to match settle() to its arm. */
    key: string;
    text: string;
    source: AskSource;
    intentId?: string;
    armedAt: number;
    /** Number of 'busy' re-queues so far. */
    attempts: number;
}

export interface AutoAskState {
    queued: QueuedAsk | null;
    inFlightKey: string | null;
}

export interface AutoAskEnv {
    contextReady: boolean;
    online: boolean;
    /** Another send (or roast/check-in preflight) is running. */
    busy: boolean;
}

export type AutoAskStatus =
    | 'idle'
    | 'waiting_context'
    | 'context_error'
    | 'offline'
    | 'sending'
    | 'stuck';

/** After this many 'busy' re-queues the UI should show an actionable state. */
export const MAX_REQUEUE_ATTEMPTS = 20;

export const INITIAL_AUTO_ASK_STATE: AutoAskState = Object.freeze({ queued: null, inFlightKey: null });

export type ArmInput = Omit<QueuedAsk, 'attempts' | 'armedAt'>;

export interface ArmResult {
    state: AutoAskState;
    accepted: boolean;
    /** The unsent ask this arm replaced (so the caller can log/ledger it). */
    replaced: QueuedAsk | null;
    /** Why a rejected arm was refused. */
    reason?: 'empty' | 'in_flight' | 'duplicate_key';
}

/**
 * Queue an ask. The newest UNSENT arm replaces an unsent one. An in-flight ask
 * is never replaced (rejected with reason 'in_flight' -> caller should put the
 * text in the composer or ignore the tap). Empty text is rejected.
 */
export function arm(state: AutoAskState, ask: ArmInput, now: number): ArmResult {
    if (typeof ask.text !== 'string' || ask.text.trim() === '') {
        return { state, accepted: false, replaced: null, reason: 'empty' };
    }
    if (state.inFlightKey !== null) {
        return { state, accepted: false, replaced: null, reason: 'in_flight' };
    }
    if (state.queued && state.queued.key === ask.key) {
        return { state, accepted: false, replaced: null, reason: 'duplicate_key' };
    }
    const next: QueuedAsk = { ...ask, armedAt: now, attempts: 0 };
    return { state: { queued: next, inFlightKey: null }, accepted: true, replaced: state.queued };
}

/** True when the queued ask may be dispatched right now. */
export function canFire(state: AutoAskState, env: AutoAskEnv): boolean {
    const q = state.queued;
    if (!q || state.inFlightKey !== null) return false;
    if (q.attempts >= MAX_REQUEUE_ATTEMPTS) return false;
    return env.contextReady && env.online && !env.busy;
}

/**
 * Mark the queued ask in flight. It is NOT dropped: only settle() drops it.
 * Returns ask=null (state unchanged) when nothing is queued or one is already
 * in flight. Callers must check canFire first.
 */
export function begin(state: AutoAskState): { state: AutoAskState; ask: QueuedAsk | null } {
    if (!state.queued || state.inFlightKey !== null) return { state, ask: null };
    return {
        state: { queued: state.queued, inFlightKey: state.queued.key },
        ask: state.queued,
    };
}

/**
 * Resolve the in-flight ask. Ignored unless `key` is the one currently in
 * flight (stale settles from an earlier send never touch a newer ask).
 *  - started | refused_quota | handled_locally | empty | failed -> dropped
 *    ('refused_quota' = paywall/limit UI took over; 'failed' = the send path
 *    already shows its own error/retry bubble).
 *  - busy | no_context | offline -> back to queued so it fires again when ready
 *    ('busy' counts toward MAX_REQUEUE_ATTEMPTS).
 */
export function settle(state: AutoAskState, key: string, outcome: SendOutcome): AutoAskState {
    if (state.inFlightKey === null || state.inFlightKey !== key || !state.queued || state.queued.key !== key) {
        return state;
    }
    switch (outcome) {
        case 'busy':
        case 'no_context':
        case 'offline':
            // Every requeue counts toward MAX_REQUEUE_ATTEMPTS. 'no_context' and
            // 'offline' should never come back from a fired ask (the fire gate
            // checks the same conditions), so if they do, the screen and the send
            // path disagree; bounding them turns a would-be re-fire loop into the
            // 'stuck' state with its Retry / Keep as draft exits. A genuinely
            // offline period never fires at all, so it never spends attempts.
            return {
                queued: { ...state.queued, attempts: state.queued.attempts + 1 },
                inFlightKey: null,
            };
        case 'started':
        case 'refused_quota':
        case 'handled_locally':
        case 'empty':
        case 'failed':
        default:
            return { queued: null, inFlightKey: null };
    }
}

/**
 * "Keep as draft": hand the queued text back for the composer and clear the
 * queue. Refused while in flight (draft=null, state unchanged) to avoid a
 * duplicate of a send that is already going out.
 */
export function keepAsDraft(state: AutoAskState): { state: AutoAskState; draft: string | null } {
    if (!state.queued || state.inFlightKey !== null) return { state, draft: null };
    return { state: { queued: null, inFlightKey: null }, draft: state.queued.text };
}

/** Explicit "Retry" from the stuck state: reset the busy counter. */
export function retryNow(state: AutoAskState): AutoAskState {
    if (!state.queued || state.inFlightKey !== null) return state;
    return { queued: { ...state.queued, attempts: 0 }, inFlightKey: null };
}

/**
 * What the pending bubble's footer should say.
 * `contextSlow` means the context deadline (createContextDeadline) expired; it
 * is surfaced as 'context_error' (Retry + Keep as draft), and a later success
 * (contextReady) lets the ask fire without user action.
 */
export function statusFor(
    state: AutoAskState,
    env: AutoAskEnv & { contextError: boolean; contextSlow: boolean },
): AutoAskStatus {
    const q = state.queued;
    if (!q) return 'idle';
    if (state.inFlightKey !== null) return 'sending';
    if (!env.online) return 'offline';
    if (!env.contextReady) return env.contextError || env.contextSlow ? 'context_error' : 'waiting_context';
    if (q.attempts >= MAX_REQUEUE_ATTEMPTS) return 'stuck';
    return 'sending'; // ready (or waiting on a short busy send): about to fire
}

export interface DeadlineTimers {
    setTimeout: (fn: () => void, ms: number) => unknown;
    clearTimeout: (handle: unknown) => void;
}

/**
 * Start a one-shot deadline (R3: 15 s context wait). Returns an idempotent
 * cancel function. onExpire runs at most once and never after cancel.
 */
export function createContextDeadline(
    ms: number,
    onExpire: () => void,
    timers: DeadlineTimers = {
        setTimeout: (fn, t) => setTimeout(fn, t),
        clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    },
): () => void {
    let done = false;
    const handle = timers.setTimeout(() => {
        if (done) return;
        done = true;
        onExpire();
    }, ms);
    return () => {
        if (done) return;
        done = true;
        timers.clearTimeout(handle);
    };
}
