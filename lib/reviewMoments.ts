/**
 * Win moments that ask for an App Store review (see lib/reviewPrompt).
 *
 * Kept apart from reviewPrompt on purpose: that module imports expo-store-review
 * (-> expo-constants), which crashes under jest, and several suites partially
 * mock it. Callers on the expense and split-bill paths import THIS file, which
 * requires reviewPrompt lazily inside the function bodies. Everything here is
 * fire-and-forget and never throws.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { getCurrentRoute } from './currentRoute';
import { getActiveAccountId } from './firstDaysGate';
import type { ReviewTrigger } from './reviewPrompt';

/** Per-user count of expenses logged: `${EXPENSE_COUNT_KEY}:${userId}`. */
export const EXPENSE_COUNT_KEY = '@stashai:review_expense_count_v1';
/** Per-user flag, set only once the 10th-expense ask has actually fired. */
export const EXPENSE_ASKED_KEY = '@stashai:review_expense_asked_v1';
export const EXPENSES_FOR_REVIEW = 10;
/**
 * Quick Expense shows a top toast with Undo for LOGGED_TOAST_MS (6s,
 * components/ExpenseLoggedToast). The ask waits past it so the review sheet
 * never lands on the toast. Duplicated, not imported: that file is a component.
 */
export const EXPENSE_REVIEW_DELAY_MS = 6500;
/** Same beat the goal-completed ask uses: let the win land first. */
export const SPLIT_PAID_BACK_REVIEW_DELAY_MS = 1800;

/**
 * Outcomes that spend the 10th-expense moment: asked, or an intentional no.
 * Anything else (recent_error, os_unavailable, storage_error, in_flight,
 * too_new) is transient: the flag stays unset so a later log retries. A retry
 * can't double-ask: single-flight in reviewPrompt plus its seen-trigger rule.
 */
const SPENT_OUTCOMES: ReadonlySet<string> = new Set(['asked', 'within_90d', 'already_acted', 'trigger_already_used']);

/**
 * A win that was skipped only because the user was too new (lib/reviewPrompt keeps it for
 * 14 days). It is never asked from an app launch: it waits for the NEXT qualifying success
 * event (a logged expense, a split paid back), which asks for it with the same post-toast delay,
 * so the sheet always lands right after something good. Never throws.
 */
async function pendingWinFor(userId: string): Promise<ReviewTrigger | null> {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { getPendingReviewTrigger } = require('./reviewPrompt') as typeof import('./reviewPrompt');
        return await getPendingReviewTrigger(userId);
    } catch {
        return null;
    }
}

/**
 * Users whose pending win was tried this app session and was still too new. Another try in the
 * same session cannot pass (it takes a later day), and each try is a skipped-ask event, so it is
 * once per session per user. A new session (a later day) tries again.
 */
const pendingTriedThisSession = new Set<string>();

/**
 * Cancellation marks. An ask can be stopped while it is only a log still writing
 * its count (no timer to clear yet) or after its timer fired and it is mid-check,
 * so each ask compares the mark it saw when it began against the live one right
 * before it reaches the store.
 *  - signOutEpoch: bumped by a sign-out (cancelAllPendingReviewAsks); every ask checks it.
 *  - undoEpoch: bumped when an Undo starts (cancelPendingExpenseAskForReview); only the
 *    expense ask checks it (the Undo is about an expense, not a split payment).
 */
let signOutEpoch = 0;
let undoEpoch = 0;

/** Every scheduled, not-yet-fired ask, so a sign-out can drop them all at once. */
const scheduledAsks = new Set<ReturnType<typeof setTimeout>>();

/**
 * The user id of the session the app is signed in with RIGHT NOW (null when
 * signed out or unreadable). getSession, never getUser: that is a network call
 * that returns null on any fetch failure. Lazy require: lib/supabase is not
 * wanted at import time on the expense and split-bill paths.
 */
async function liveSessionUserId(): Promise<string | null> {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { supabase } = require('./supabase') as typeof import('./supabase');
        const { data } = await supabase.auth.getSession();
        return data?.session?.user?.id ?? null;
    } catch {
        return null;
    }
}

/**
 * Fires the ask after a delay, for the user who initiated it. Skipped (no
 * outcome reported) if the app left the foreground, another account is now the
 * active one, the live session is not this user's (a sign-out inside the delay
 * must never show a sheet to a signed-out or different person), or an Undo or
 * sign-out has cancelled it since it was scheduled, or the user is no longer on the route the win
 * happened on (kept pending instead): a sheet over a backgrounded app is lost, and the moment
 * belongs to the account that earned it.
 */
function askLater(
    trigger: ReviewTrigger | (() => Promise<ReviewTrigger>),
    delayMs: number,
    userId: string,
    /** The route the win happened on (lib/currentRoute), taken when the event happened. */
    routeAtWin: string | null,
    hooks: {
        onTimer?: () => void;
        onOutcome?: (outcome: string, trigger: ReviewTrigger) => Promise<void>;
        /** True when something else (an Undo) has cancelled this ask since it was scheduled. */
        cancelled?: () => boolean;
    } = {},
): ReturnType<typeof setTimeout> {
    const epoch = signOutEpoch;
    const timer = setTimeout(() => {
        scheduledAsks.delete(timer);
        hooks.onTimer?.();
        void (async () => {
            try {
                if (AppState.currentState !== 'active') return;
                if ((await getActiveAccountId()) !== userId) return;
                if ((await liveSessionUserId()) !== userId) return;
                // A sign-out or Undo that landed while the checks above awaited.
                if (signOutEpoch !== epoch || hooks.cancelled?.()) return;
                // Lazy require, not import(): jest has no dynamic-import support here.
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                const { maybeRequestReview } = require('./reviewPrompt') as typeof import('./reviewPrompt');
                // A resolver decides WHICH trigger at fire time (a split paid back may carry a pending win).
                const resolved = typeof trigger === 'function' ? await trigger() : trigger;
                if (signOutEpoch !== epoch || hooks.cancelled?.()) return;
                // The user has moved on (a scan, a payment, any other screen opened since the win):
                // a native sheet over it would be an interruption, not a reward. Do not ask now; keep
                // the win pending so the next qualifying success asks instead (14 days, once per session).
                if (getCurrentRoute() !== routeAtWin) {
                    // eslint-disable-next-line @typescript-eslint/no-require-imports
                    const { holdPendingReviewTrigger } = require('./reviewPrompt') as typeof import('./reviewPrompt');
                    await holdPendingReviewTrigger(resolved, userId);
                    return;
                }
                const outcome = await maybeRequestReview(resolved, {
                    userId,
                    // The final say, IMMEDIATELY before the native sheet and after every await of the
                    // gates (availability, active days, storage): the async reads first, the synchronous
                    // state checks last, so nothing can change between the last check and the request.
                    // The user may have navigated, backgrounded the app, signed out or Undone the expense
                    // while those awaited. If so the win is kept pending (holdPendingReviewTrigger).
                    stillValid: async () => {
                        if ((await getActiveAccountId()) !== userId) return false;
                        if ((await liveSessionUserId()) !== userId) return false;
                        if (AppState.currentState !== 'active') return false;
                        if (signOutEpoch !== epoch || hooks.cancelled?.()) return false;
                        return getCurrentRoute() === routeAtWin;
                    },
                });
                await hooks.onOutcome?.(outcome, resolved);
            } catch {
                // best effort
            }
        })();
    }, delayMs);
    scheduledAsks.add(timer);
    return timer;
}

// Per-user serialisation (overlapping saves must not lose a count or double-schedule)
// and the pending expense ask, so Undo can cancel it.
const chains = new Map<string, Promise<void>>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function serialised(userId: string, work: () => Promise<void>): void {
    const next = (chains.get(userId) ?? Promise.resolve()).then(work).catch(() => {});
    chains.set(userId, next);
    void next.then(() => { if (chains.get(userId) === next) chains.delete(userId); });
}

async function readCount(userId: string): Promise<number> {
    return Number(await AsyncStorage.getItem(`${EXPENSE_COUNT_KEY}:${userId}`)) || 0;
}

/**
 * Count one logged EXPENSE (never income) for this user and, once they have
 * 10 and we have not yet asked, ask for a review. Call only after the row is
 * committed. `suppressAsk` counts without scheduling (the split-bill create flow
 * and its share sheet are about to open); the next normal log picks it up.
 */
export function noteExpenseLoggedForReview(
    userId: string | null | undefined,
    opts: { suppressAsk?: boolean } = {},
): void {
    if (!userId) return;
    // Taken NOW, synchronously, before the (async) count write: an Undo tapped (or a
    // sign-out) while that write is still in flight bumps a mark, and this log must
    // then not schedule an ask for an expense that is being removed / an account that left.
    const epochAtLog = undoEpoch;
    const signOutAtLog = signOutEpoch;
    const routeAtLog = getCurrentRoute();
    serialised(userId, async () => {
        const next = (await readCount(userId)) + 1;
        await AsyncStorage.setItem(`${EXPENSE_COUNT_KEY}:${userId}`, String(next));
        if (opts.suppressAsk || timers.has(userId)) return;
        // What this committed expense may ask for: a win that was held back as too_new comes first
        // (this is the next qualifying success event), else the 10th expense itself.
        let trigger: ReviewTrigger | null = null;
        const pending = pendingTriedThisSession.has(userId) ? null : await pendingWinFor(userId);
        if (pending) {
            trigger = pending;
        } else if (next >= EXPENSES_FOR_REVIEW && !(await AsyncStorage.getItem(`${EXPENSE_ASKED_KEY}:${userId}`))) {
            trigger = 'expenses_logged_10';
        }
        if (!trigger || timers.has(userId)) return;
        // Last await is behind us: this check and timers.set are one synchronous step.
        if (undoEpoch !== epochAtLog || signOutEpoch !== signOutAtLog) return;
        timers.set(userId, askLater(trigger, EXPENSE_REVIEW_DELAY_MS, userId, routeAtLog, {
            cancelled: () => undoEpoch !== epochAtLog,
            // Free the slot whether or not the ask runs (a skipped fire leaves
            // the asked flag unset, so a later log schedules again).
            onTimer: () => { timers.delete(userId); },
            onOutcome: async (outcome, asked) => {
                if (outcome === 'too_new') pendingTriedThisSession.add(userId);
                // Only the 10th-expense moment spends the expense flag; a pending win has its own slot.
                if (asked === 'expenses_logged_10' && SPENT_OUTCOMES.has(outcome)) {
                    await AsyncStorage.setItem(`${EXPENSE_ASKED_KEY}:${userId}`, '1');
                }
            },
        }));
    });
}

/**
 * Undo STARTED: drop the pending ask now, synchronously, before the delete is
 * awaited, so the sheet can't land mid-Undo. Also bumps undoEpoch, which covers a
 * log whose count write has not finished (no timer exists to clear yet) and an
 * ask whose timer already fired but is still checking. If the delete then fails the flag is
 * still unset and the next log schedules the ask again.
 */
export function cancelPendingExpenseAskForReview(userId: string | null | undefined): void {
    if (!userId) return;
    undoEpoch += 1;
    const t = timers.get(userId);
    if (t) {
        clearTimeout(t);
        scheduledAsks.delete(t);
        timers.delete(userId);
    }
}

/**
 * Sign-out: nothing scheduled for the account that just left may show a sheet,
 * whoever is signed in next. Called from the SIGNED_OUT handler in AuthContext.
 * Counts stay (they are per user); only the pending asks go, and a log that was
 * still writing its count will not schedule one.
 */
export function cancelAllPendingReviewAsks(): void {
    signOutEpoch += 1;
    for (const t of scheduledAsks) clearTimeout(t);
    scheduledAsks.clear();
    timers.clear();
}

/** The delete SUCCEEDED: take the expense off the count. */
export function undoExpenseLoggedForReview(userId: string | null | undefined): void {
    if (!userId) return;
    serialised(userId, async () => {
        const next = Math.max(0, (await readCount(userId)) - 1);
        await AsyncStorage.setItem(`${EXPENSE_COUNT_KEY}:${userId}`, String(next));
    });
}

/**
 * The organiser's money came back. Call after markParticipantPaid RESOLVES, on
 * a bill the viewer is owed (not an i_owe_them bill).
 */
export function noteSplitPaidBackForReview(userId: string | null | undefined): void {
    if (!userId) return;
    askLater(
        async () => {
            // A win held back as too_new is this event's to ask (once per session); else the split win itself.
            const pending = pendingTriedThisSession.has(userId) ? null : await pendingWinFor(userId);
            return pending ?? 'first_split_paid_back';
        },
        SPLIT_PAID_BACK_REVIEW_DELAY_MS,
        userId,
        getCurrentRoute(),
        { onOutcome: async (outcome) => { if (outcome === 'too_new') pendingTriedThisSession.add(userId); } },
    );
}
