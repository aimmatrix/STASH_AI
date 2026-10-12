import type { LogSheetEntry } from './analytics';
import type { EntryPoint } from './analyticsCatalogue';

/**
 * How the Quick Expense sheet was asked to open. It is the one expense form
 * (launch review 2026-09-27, 5.2): Home, the plan card, the weekly recap, a
 * shake, a push, Siri and the widget all open it, so each caller says where it
 * came from (`log_sheet_opened` / `transaction_logged` carry it), and Home adds
 * its "Add money" switch.
 */
export interface QuickExpenseOpenOptions {
    entry?: LogSheetEntry;
    /**
     * Analytics only (schema 2): the journey's entry point where the legacy
     * `entry` is too coarse (feature tour vs What's New vs the Home button all
     * send `home`; a check-in's automatic redirect vs its link). Omitted, it is
     * mapped from `entry` (lib/expenseJourney entryPointFromLegacy).
     */
    entryPoint?: EntryPoint;
    /** Shows an Expense | Add money switch; tapping Add money closes the sheet and calls this. */
    onAddMoney?: () => void;
}

type QuickExpenseListener = () => void;

const listeners = new Set<QuickExpenseListener>();
let pendingOpen = false;

/** Options live only briefly, so a request the sheet never took can't leak into a later open. */
const OPTIONS_TTL_MS = 15_000;
let pendingOptions: { options: QuickExpenseOpenOptions; at: number } | null = null;

/**
 * Say where the next open comes from without requesting it: for a path that
 * opens the sheet itself (a shake, a notification tap, a restored deep link).
 */
export function noteQuickExpenseOpen(options: QuickExpenseOpenOptions, now = Date.now()): void {
    pendingOptions = { options: { ...options }, at: now };
}

/** The options for the open that is happening now, at most once, and only while fresh. */
export function takeQuickExpenseOpenOptions(now = Date.now()): QuickExpenseOpenOptions {
    const current = pendingOptions;
    pendingOptions = null;
    if (!current || now - current.at > OPTIONS_TTL_MS) return {};
    return current.options;
}

/**
 * Analytics only (schema 2): the entry point for the next `/quick-expense`
 * route open, noted right before navigating there (the voice screen's "Type an
 * expense" notes `voice_fallback`). It travels in memory, never in the URL, so
 * the route string and its params stay exactly what they were.
 */
let pendingRouteEntryPoint: { ep: EntryPoint; at: number } | null = null;

export function noteQuickExpenseRouteEntryPoint(ep: EntryPoint, now = Date.now()): void {
    pendingRouteEntryPoint = { ep, at: now };
}

/** The noted route entry point, at most once, and only while fresh (15 s). */
export function takeQuickExpenseRouteEntryPoint(now = Date.now()): EntryPoint | undefined {
    const current = pendingRouteEntryPoint;
    pendingRouteEntryPoint = null;
    if (!current || now - current.at > OPTIONS_TTL_MS) return undefined;
    return current.ep;
}

export function requestQuickExpenseOpen(options: QuickExpenseOpenOptions = {}) {
    noteQuickExpenseOpen(options);
    pendingOpen = true;
    for (const listener of Array.from(listeners)) {
        listener();
    }
}

export function clearQuickExpenseOpenRequest() {
    pendingOpen = false;
}

export function subscribeToQuickExpenseRequests(listener: QuickExpenseListener) {
    listeners.add(listener);

    if (pendingOpen) {
        setTimeout(listener, 0);
    }

    return () => {
        listeners.delete(listener);
    };
}
