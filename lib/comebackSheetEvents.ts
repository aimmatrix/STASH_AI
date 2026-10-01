/**
 * How anything asks the comeback sheet (components/ComebackSheet.tsx, mounted once in
 * app/_layout.tsx) to open: the hero's comeback line, the logged-expense toast's
 * "tap for your comeback plan", and Atlas. The sheet loads its own fresh state when it
 * opens, so a request carries only where it came from and which half the caller is
 * talking about.
 *
 * Same shape as lib/planDaySheetEvents.ts and lib/quickExpenseEvents.ts: one pending
 * request, taken once by the sheet as it opens, expired quickly so a request nobody
 * took can't leak into a later, unrelated open.
 */

export type ComebackSheetSource = 'hero' | 'toast' | 'atlas';

export interface ComebackSheetRequest {
    source: ComebackSheetSource;
    /** 'offer': the "Let's get you back on track" deal. 'tracker': the days so far.
     *  Absent = the offer when there is one, else the tracker. */
    view?: 'offer' | 'tracker';
}

type ComebackSheetListener = () => void;

const REQUEST_TTL_MS = 15_000;

const listeners = new Set<ComebackSheetListener>();
let pending: { request: ComebackSheetRequest; at: number } | null = null;

export function requestComebackSheet(request: ComebackSheetRequest, now = Date.now()): void {
    pending = { request: { ...request }, at: now };
    for (const listener of Array.from(listeners)) {
        listener();
    }
}

/** The request for the open happening now, at most once, and only while fresh. */
export function takeComebackSheetRequest(now = Date.now()): ComebackSheetRequest | null {
    const current = pending;
    pending = null;
    if (!current || now - current.at > REQUEST_TTL_MS) return null;
    return current.request;
}

export function subscribeToComebackSheetRequests(listener: ComebackSheetListener): () => void {
    listeners.add(listener);
    if (pending) {
        setTimeout(listener, 0);
    }
    return () => {
        listeners.delete(listener);
    };
}
