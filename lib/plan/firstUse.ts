/**
 * lib/plan/firstUse.ts
 *
 * The vNext first-use journey's memory, per account, on this device: the
 * one-shot "Plan saved." line, the first genuine money action (and what it did
 * to the balance), the reminder answer and whether the card was closed.
 *
 * Owner-scoped by key, so a second account on the same phone never inherits
 * another person's card. Best-effort like every AsyncStorage store here: a
 * failed read is "nothing recorded", never a crash and never a false success.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const key = (userId: string) => `first_use_v1:${userId}`;

/**
 * The morning card's time (BUILD-SPEC H5): visible on the card, set by one tap.
 * It is the same daily balance reminder as every other (lib/loggingReminder), so
 * the notification asks for the balance and the tap opens the check-in; the card's
 * words promise exactly that and no more. (Here, not in firstUseReminder.ts, so a
 * test can read it without loading the notification modules.)
 */
export const MORNING_REMINDER = { hour: 8, minute: 0 } as const;

export type FirstActionKind = 'scan' | 'manual';
/**
 * `off` (catch-up pilot only) = the person chose "Off" on the reminder sheet: a deliberate answer, stored as Off. It is not
 * `denied`, which means the OS refused notifications.
 */
export type ReminderAnswer = 'set' | 'not_now' | 'denied' | 'off';

export interface FirstAction {
    kind: FirstActionKind;
    /** Expenses saved (or queued to save) by that action. */
    count: number;
    /** Of those, rows that were already in the balance the plan started from. */
    alreadyCounted: number;
    /** The wallet after the action, when the save reported it. */
    balanceAfter: number | null;
    at: string;
}

export interface FirstUseState {
    /** The plan was just saved by the vNext onboarding: Home says "Plan saved." once. */
    savedNoticePending?: boolean;
    /** Home reported the saved plan visible (analytics), once. */
    homeSeenAt?: string;
    /**
     * The daily number Home last showed before the first action (its currency
     * unit), kept so that action can say "£33.28 → £30.10 a day". Taken by
     * snapshotDailyBefore on the first plan figure of every Home visit until a
     * first action exists, so "before" is what the person saw just before they
     * acted and not a figure from the day the plan was saved. Only for a plan
     * that has a daily figure.
     */
    dailyBefore?: number;
    /** When dailyBefore was taken (ISO). The aha only compares it with an action on the same local day. */
    dailyBeforeAt?: string;
    firstAction?: FirstAction;
    reminder?: ReminderAnswer;
    dismissedAt?: string;
    /** When the done card was first drawn (ISO). It is read once: a later visit does not draw it again. */
    doneShownAt?: string;
}

export async function readFirstUse(userId: string): Promise<FirstUseState> {
    if (!userId) return {};
    try {
        const raw = await AsyncStorage.getItem(key(userId));
        if (!raw) return {};
        const parsed = JSON.parse(raw) as Record<string, unknown> | null;
        if (!parsed || typeof parsed !== 'object') return {};
        const state: FirstUseState = {};
        if (parsed.savedNoticePending === true) state.savedNoticePending = true;
        if (typeof parsed.homeSeenAt === 'string') state.homeSeenAt = parsed.homeSeenAt;
        if (typeof parsed.dismissedAt === 'string') state.dismissedAt = parsed.dismissedAt;
        if (typeof parsed.doneShownAt === 'string') state.doneShownAt = parsed.doneShownAt;
        if (typeof parsed.dailyBefore === 'number' && Number.isFinite(parsed.dailyBefore) && parsed.dailyBefore >= 0) state.dailyBefore = parsed.dailyBefore;
        if (typeof parsed.dailyBeforeAt === 'string' && Number.isFinite(Date.parse(parsed.dailyBeforeAt))) state.dailyBeforeAt = parsed.dailyBeforeAt;
        if (parsed.reminder === 'set' || parsed.reminder === 'not_now' || parsed.reminder === 'denied' || parsed.reminder === 'off') state.reminder = parsed.reminder;
        const action = parsed.firstAction as Partial<FirstAction> | undefined;
        if (action && (action.kind === 'scan' || action.kind === 'manual') && typeof action.count === 'number' && action.count > 0) {
            state.firstAction = {
                kind: action.kind,
                count: Math.floor(action.count),
                alreadyCounted: typeof action.alreadyCounted === 'number' && action.alreadyCounted >= 0 ? Math.floor(action.alreadyCounted) : 0,
                balanceAfter: typeof action.balanceAfter === 'number' && Number.isFinite(action.balanceAfter) ? action.balanceAfter : null,
                at: typeof action.at === 'string' ? action.at : '',
            };
        }
        return state;
    } catch {
        return {};
    }
}

/** Every read-modify-write runs after the one before it: two updates in the same tick cannot drop each other's field. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * The stored state once every write already queued has landed. A reload that read
 * the disk while a snapshot or the first action was still being written would hand
 * Home an older picture than the one it had just merged in (and the day-1 aha needs
 * the "before" and the action together), so Home's reload reads through the queue.
 */
export function readFirstUseSettled(userId: string): Promise<FirstUseState> {
    return queue.then(() => readFirstUse(userId));
}

/** Merge a change in. The first money action is never overwritten by a later one. */
export async function updateFirstUse(userId: string, change: FirstUseState): Promise<FirstUseState> {
    if (!userId) return {};
    const run = queue.then(async () => {
        const current = await readFirstUse(userId);
        const next: FirstUseState = { ...current, ...change, ...(current.firstAction ? { firstAction: current.firstAction } : {}) };
        try {
            await AsyncStorage.setItem(key(userId), JSON.stringify(next));
        } catch { /* best-effort */ }
        return next;
    });
    queue = run.catch(() => undefined);
    return run;
}

/**
 * Re-take the "before" number: what Home shows right now, while no first money
 * action exists. Overwrites the earlier snapshot (the plan moves a little every
 * day, and the aha must compare against the figure the person saw just before
 * acting), and does nothing once a first action is on disk: it runs inside the
 * same queue as every other update, so a snapshot that lost the race against the
 * scanner's write is dropped instead of replacing the "before" with an "after".
 * Resolves with the stored state.
 */
export async function snapshotDailyBefore(userId: string, daily: number, atIso: string): Promise<FirstUseState> {
    if (!userId || !Number.isFinite(daily) || daily < 0 || !Number.isFinite(Date.parse(atIso))) return {};
    const run = queue.then(async () => {
        const current = await readFirstUse(userId);
        if (current.firstAction) return current;
        const next: FirstUseState = { ...current, dailyBefore: daily, dailyBeforeAt: atIso };
        try {
            await AsyncStorage.setItem(key(userId), JSON.stringify(next));
        } catch { /* best-effort */ }
        return next;
    });
    queue = run.catch(() => undefined);
    return run;
}

/**
 * Expenses the person logged themselves since the plan was saved, from Home's
 * recent feed (pure). Only `type: 'expense'` rows count: a downward balance
 * check-in, a pot or goal move is a negative 'transfer', not spending; a
 * statement backfill (`source: 'statement_import'`) is history; and an
 * overdrawn plan's own "Starting Balance" row is the plan, not a log.
 */
export function countLoggedSince(
    rows: readonly { amount: number; created_at?: string | null; description?: string | null; type?: string | null; source?: string | null }[],
    savedAt: string,
): number {
    const since = Date.parse(savedAt);
    if (!Number.isFinite(since)) return 0;
    return rows.filter((tx) => tx.amount < 0 && tx.type === 'expense' && tx.source !== 'statement_import'
        && tx.description !== 'Starting Balance' && Date.parse(String(tx.created_at ?? '')) >= since).length;
}
