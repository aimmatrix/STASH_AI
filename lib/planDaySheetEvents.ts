/**
 * How anything asks the "Plan a bigger day" sheet (components/PlanDaySheet.tsx,
 * mounted once in app/_layout.tsx) to open. The "Why this number" sheet opens it
 * empty; Atlas's plan_day card opens it pre-filled for "Change amount"; the hero's
 * plan line opens it on an existing plan so it can be changed or cancelled.
 *
 * Same shape as lib/quickExpenseEvents.ts: one pending request, taken once by the
 * sheet as it opens, and expired quickly so a request nobody took can't leak into a
 * later, unrelated open.
 */

export type PlanDaySheetSource = 'manual' | 'atlas' | 'hero';

export interface PlanDaySheetRequest {
    /** Local calendar day 'YYYY-MM-DD'. Absent = today. */
    date?: string;
    /** Pre-filled amount in the home currency. */
    amount?: number;
    /** Pre-filled "What's it for?". */
    label?: string;
    /** An existing active big day being viewed / changed / cancelled. */
    planId?: string;
    source: PlanDaySheetSource;
}

type PlanDaySheetListener = () => void;

const REQUEST_TTL_MS = 15_000;

const listeners = new Set<PlanDaySheetListener>();
let pending: { request: PlanDaySheetRequest; at: number } | null = null;

export function requestPlanDaySheet(request: PlanDaySheetRequest, now = Date.now()): void {
    pending = { request: { ...request }, at: now };
    for (const listener of Array.from(listeners)) {
        listener();
    }
}

/** The request for the open happening now, at most once, and only while fresh. */
export function takePlanDaySheetRequest(now = Date.now()): PlanDaySheetRequest | null {
    const current = pending;
    pending = null;
    if (!current || now - current.at > REQUEST_TTL_MS) return null;
    return current.request;
}

export function subscribeToPlanDaySheetRequests(listener: PlanDaySheetListener): () => void {
    listeners.add(listener);
    if (pending) {
        setTimeout(listener, 0);
    }
    return () => {
        listeners.delete(listener);
    };
}
