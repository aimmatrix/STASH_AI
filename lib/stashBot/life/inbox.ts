// Between the app and the director: what happened, cleaned up.
//
//  - the same event delivered twice (a retry, two listeners, a re-render) is seen once;
//  - stale events expire (a tap from five seconds ago is not worth answering);
//  - bursts become one (six expenses imported in a second are one nod, a flurry of
//    try-ons is the last one);
//  - out of order is fine: events are taken by time, and anything older than what the
//    director already acted on for that topic is dropped.
// Bounded: at most 24 events wait; the oldest, least important go first.

import type { CompanionEvent, CompanionEventKind } from './types';

/** How long each kind stays worth reacting to. */
const TTL_MS: Record<CompanionEventKind, number> = {
    arrive: 15_000,
    tap: 3_000,
    pat: 3_000,
    expense_saved: 90_000,
    goal_progress: 10 * 60_000,
    goal_deposit: 10 * 60_000,
    week_good: 10 * 60_000,
    scan: 5 * 60_000,
    budget: 12 * 3600_000,
    outfit_preview: 6_000,
    purchase: 60_000,
    grew: 10 * 60_000,
    offline: 60 * 60_000,
    focus: 60 * 60_000,
    preference: 60 * 60_000,
};

/** Events of these kinds within this window become one (the latest, with a count). */
const COALESCE_MS: Partial<Record<CompanionEventKind, number>> = {
    expense_saved: 4_000,
    outfit_preview: 1_500,
    tap: 1_200,
    budget: 60_000,
    scan: 500,
};

/** How long a burst may keep growing before it is answered (taps are answered at once). */
const settleMs = (k: CompanionEventKind) => (k === 'tap' ? 0 : k === 'outfit_preview' ? 350 : Math.min(COALESCE_MS[k] ?? 0, 1500));

/** Higher wins when the inbox is full. */
export const EVENT_PRIORITY: Record<CompanionEventKind, number> = {
    focus: 100, offline: 95, tap: 90, pat: 88, goal_progress: 85, purchase: 80, outfit_preview: 75, week_good: 72, grew: 70,
    goal_deposit: 68, scan: 65, expense_saved: 60, preference: 58, budget: 50, arrive: 40,
};

export interface Pending { e: CompanionEvent; n: number }

const MAX_WAITING = 24;
const MAX_SEEN = 300;

export class Inbox {
    private waiting: Pending[] = [];
    private seen: string[] = [];
    private seenSet = new Set<string>();
    /** Newest time handled per topic, so an older event for the same thing arriving late is ignored. */
    private latest = new Map<string, number>();

    /** Add an event. False when it was a duplicate or already stale. */
    push(e: CompanionEvent, now: number): boolean {
        if (!e || !e.id || this.seenSet.has(e.id)) return false;
        this.remember(e.id);
        if (now - e.at > TTL_MS[e.kind]) return false;
        const topic = topicOf(e);
        if ((this.latest.get(topic) ?? -Infinity) > e.at) return false; // out of order: something newer about this already came
        const window = COALESCE_MS[e.kind];
        if (window) {
            const prev = this.waiting.find((p) => p.e.kind === e.kind && topicOf(p.e) === topic && Math.abs(e.at - p.e.at) <= window);
            if (prev) {
                if (e.at >= prev.e.at) prev.e = e;
                prev.n += 1;
                return true;
            }
        }
        this.waiting.push({ e, n: 1 });
        if (this.waiting.length > MAX_WAITING) {
            this.waiting.sort((a, b) => EVENT_PRIORITY[b.e.kind] - EVENT_PRIORITY[a.e.kind] || b.e.at - a.e.at);
            this.waiting.length = MAX_WAITING;
        }
        return true;
    }

    /**
     * Everything still worth answering, most important first (then oldest first). Events whose
     * burst window is still open stay, so a burst is answered once, at its end; so do events
     * `allow` holds back (they wait until allowed, or until they expire).
     */
    take(now: number, allow: (e: CompanionEvent) => boolean = () => true): Pending[] {
        this.waiting = this.waiting.filter((p) => now - p.e.at <= TTL_MS[p.e.kind]);
        const ready = this.waiting.filter((p) => now - p.e.at >= settleMs(p.e.kind) && allow(p.e));
        this.waiting = this.waiting.filter((p) => !ready.includes(p));
        ready.forEach((p) => this.latest.set(topicOf(p.e), Math.max(this.latest.get(topicOf(p.e)) ?? -Infinity, p.e.at)));
        return ready.sort((a, b) => EVENT_PRIORITY[b.e.kind] - EVENT_PRIORITY[a.e.kind] || a.e.at - b.e.at);
    }

    size(): number { return this.waiting.length; }
    clear(): void { this.waiting = []; }

    private remember(id: string) {
        this.seen.push(id); this.seenSet.add(id);
        if (this.seen.length > MAX_SEEN) { const old = this.seen.shift()!; this.seenSet.delete(old); }
    }
}

/** What an event is about, for ordering and bursts: one goal, one scan, the budget… */
export function topicOf(e: CompanionEvent): string {
    switch (e.kind) {
        case 'goal_progress': return `goal:${e.goalId}`;
        case 'outfit_preview': return 'outfit';
        case 'focus': return `focus:${e.why}`;
        case 'preference': return `pref:${e.key}`;
        default: return e.kind;
    }
}

/** Goal milestones crossed by going from `before` to `after` (fractions of the target). */
export function crossedMilestones(before: number, after: number): (25 | 50 | 75 | 100)[] {
    if (!Number.isFinite(before) || !Number.isFinite(after) || after <= before) return [];
    return ([25, 50, 75, 100] as const).filter((m) => before < m / 100 && after >= m / 100 - 1e-9);
}
