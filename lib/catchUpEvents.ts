/**
 * Asks Home to open the daily catch-up sheet (logging habit plan,
 * docs/strategy/logging-habit-plan-2026-11-03.md). Mirrors lib/quickExpenseEvents:
 * a reminder tap, a deep link or the Home row request an open; Home owns the
 * sheet and takes the request once. A request made before Home mounts is kept
 * (pending) and taken on mount, so a cold-start reminder tap still lands.
 */
export type CatchUpEntry = 'home_row' | 'reminder' | 'freshness_line' | 'deep_link';

export interface CatchUpOpenOptions {
    entry: CatchUpEntry;
    /** Local 'YYYY-MM-DD' the catch-up is about (a late reminder names its own day). Defaults to today. */
    day?: string;
}

type Listener = () => void;
const listeners = new Set<Listener>();
const TTL_MS = 60_000;
let pending: { options: CatchUpOpenOptions; at: number } | null = null;

export function requestCatchUpOpen(options: CatchUpOpenOptions, now = Date.now()): void {
    pending = { options: { ...options }, at: now };
    for (const listener of Array.from(listeners)) listener();
}

/** The pending open request, at most once, and only while fresh. */
export function takeCatchUpOpenRequest(now = Date.now()): CatchUpOpenOptions | null {
    const current = pending;
    pending = null;
    if (!current || now - current.at > TTL_MS) return null;
    return current.options;
}

export function subscribeCatchUpOpen(listener: Listener): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
