// lib/blockingOverlayWatchdog.ts
//
// Structural backstop against "the screen is frozen and I can't scroll".
//
// The 2026-07-25 incident was NOT a render problem. A full-screen TRANSPARENT
// coach-mark modal mounted over the dashboard ~900ms after login (existing-user
// walkthrough). It dimmed the screen, showed the user's REAL Safe-to-Spend ring
// through its spotlight hole, and swallowed every scroll drag — so the dashboard
// looked completely normal but nothing moved, and the tab bar was covered too.
// The only exit was a 14px grey "Skip" link. Analytics from the incident:
//
//   12:57:55  coach_walkthrough_shown
//             ...46 seconds, zero touch events...
//   12:58:41  coach_walkthrough_skipped  (at_step = 0 — never advanced)
//
// The root cause (auto-launching that tour over returning users) is fixed at
// its source. This module is the defence-in-depth: ANY full-screen surface that
// blocks interaction is one bug away from reproducing that trap, so blocking
// surfaces register here while mounted and get force-dismissed once the user is
// measurably stuck — with an analytics event naming the culprit, so the next
// occurrence arrives already diagnosed instead of as "the app froze again".
//
// Two triggers, because a trapped user presents in two different ways:
//
//   A. FIGHTING it — repeated touches that land on the blocking surface but hit
//      no control (taps at dead pixels, scroll drags that go nowhere). This is
//      the signature of the incident above and of the 2026-07-24 livelock
//      (identical sub-pixel taps at a machine-regular cadence).
//   B. ABANDONED — a blocking surface that has been up past a hard ceiling with
//      no successful interaction at all. Covers the case where the user simply
//      stops touching a screen they believe is dead.
//
// Trigger A resets on genuine progress (a control press), so a user reading a
// tour at their own pace is never interrupted; only dead input accumulates.
//
// StuckOverlayDetector takes its clock from the CALLER, so it owns no timers or
// globals and is fully deterministic in tests. The module-level registry below
// supplies the real clock and the one interval that drives trigger B.

import { Analytics } from './analytics';

/** Dead backdrop touches within the window that mean "user is stuck". */
export const STUCK_TOUCH_THRESHOLD = 3;
/** Rolling window for trigger A, ms. */
export const STUCK_WINDOW_MS = 6_000;
/**
 * Trigger B ceiling: a blocking overlay with NO successful interaction for this
 * long is presumed to have trapped the user. Generous on purpose — long enough
 * to read a tour slide several times over, short enough that nobody sits in
 * front of a dead screen for a minute.
 */
export const BLOCKING_OVERLAY_CEILING_MS = 45_000;
/** How often the registry re-checks mounted overlays for trigger B. */
export const WATCHDOG_TICK_MS = 5_000;

export interface StuckVerdict {
    /** Which trigger fired. */
    reason: 'fighting' | 'abandoned';
    /** Dead backdrop touches counted in the window (trigger A). */
    deadTouches: number;
    /** How long the overlay had been up when the verdict landed, ms. */
    msVisible: number;
}

/**
 * Stuck-detection bookkeeping for ONE mounted blocking overlay. Timer-free:
 * `noteDeadTouch` and `checkAbandoned` are both driven by a caller-supplied
 * clock, so the whole decision surface is unit-testable without fake timers.
 */
export class StuckOverlayDetector {
    private deadTouches: number[] = [];
    private lastProgressAt: number;

    constructor(private readonly mountedAt: number) {
        this.lastProgressAt = mountedAt;
    }

    /**
     * The user successfully interacted with a control on this overlay (pressed
     * Next/Skip/a chip). Clears accumulated dead input — they are making
     * progress, not trapped — and restarts the abandoned ceiling.
     */
    noteProgress(at: number): void {
        this.lastProgressAt = at;
        this.deadTouches = [];
    }

    /**
     * A touch landed on the blocking surface but hit no control. Returns a
     * verdict once enough dead touches pile up inside the rolling window.
     */
    noteDeadTouch(at: number): StuckVerdict | null {
        this.deadTouches.push(at);
        const cutoff = at - STUCK_WINDOW_MS;
        while (this.deadTouches.length > 0 && this.deadTouches[0] < cutoff) {
            this.deadTouches.shift();
        }
        if (this.deadTouches.length < STUCK_TOUCH_THRESHOLD) return null;
        return {
            reason: 'fighting',
            deadTouches: this.deadTouches.length,
            msVisible: at - this.mountedAt,
        };
    }

    /**
     * Trigger B. Returns a verdict when the overlay has been up past the
     * ceiling with no successful interaction since mount (or since the last
     * genuine progress).
     */
    checkAbandoned(now: number): StuckVerdict | null {
        if (now - this.lastProgressAt < BLOCKING_OVERLAY_CEILING_MS) return null;
        return {
            reason: 'abandoned',
            deadTouches: this.deadTouches.length,
            msVisible: now - this.mountedAt,
        };
    }
}

// ─── Registry of currently-mounted blocking overlays ───────────────────────

interface RegisteredOverlay {
    id: string;
    detector: StuckOverlayDetector;
    onForceDismiss: () => void;
}

const mounted = new Map<string, RegisteredOverlay>();
let tickHandle: ReturnType<typeof setInterval> | null = null;
/** Injectable clock — real time in the app, a stub in tests. */
let clock: () => number = () => Date.now();

function startTicking(): void {
    if (tickHandle !== null) return;
    tickHandle = setInterval(() => {
        const now = clock();
        // Snapshot: forceDismiss mutates `mounted` via release().
        for (const entry of [...mounted.values()]) {
            const verdict = entry.detector.checkAbandoned(now);
            if (verdict) forceDismiss(entry, verdict);
        }
    }, WATCHDOG_TICK_MS);
    // Never hold the event loop open on Node/test runners.
    (tickHandle as unknown as { unref?: () => void }).unref?.();
}

function stopTickingIfIdle(): void {
    if (mounted.size > 0 || tickHandle === null) return;
    clearInterval(tickHandle);
    tickHandle = null;
}

function forceDismiss(entry: RegisteredOverlay, verdict: StuckVerdict): void {
    // Unregister FIRST so a dismiss handler that itself triggers a re-render (or
    // throws) can't leave the entry live and re-fire on the next tick.
    mounted.delete(entry.id);
    stopTickingIfIdle();

    console.error(
        `[blockingOverlayWatchdog] force-dismissed "${entry.id}" (${verdict.reason}): ` +
        `up ${Math.round(verdict.msVisible / 1000)}s, ${verdict.deadTouches} dead touches. ` +
        'A blocking overlay was swallowing input — the screen would have read as frozen.',
    );
    try {
        Analytics.blockingOverlayAutoDismissed({
            overlay: entry.id,
            reason: verdict.reason,
            dead_touches: verdict.deadTouches,
            ms_visible: Math.round(verdict.msVisible),
        });
    } catch {
        // Analytics must never crash the app.
    }
    try {
        entry.onForceDismiss();
    } catch {
        // A broken dismiss handler must not take the app down — the report above
        // has already been filed, which is the part that can't be recovered later.
    }
}

export interface BlockingOverlayHandle {
    /** A touch hit the blocking surface but no control. */
    noteDeadTouch: () => void;
    /** The user pressed a real control on this overlay. */
    noteProgress: () => void;
    /** Unregister on unmount. Idempotent. */
    release: () => void;
}

/**
 * Register a full-screen, interaction-blocking overlay for the duration of its
 * mount. `onForceDismiss` must close the overlay — it is the escape hatch the
 * watchdog pulls when the user is stuck, so it has to actually work with no
 * further user input.
 *
 * Re-registering the same `id` replaces the previous entry (a remount), rather
 * than leaking a stale detector that would keep ticking against a dead surface.
 */
export function registerBlockingOverlay(
    id: string,
    onForceDismiss: () => void,
): BlockingOverlayHandle {
    const detector = new StuckOverlayDetector(clock());
    const entry: RegisteredOverlay = { id, detector, onForceDismiss };
    mounted.set(id, entry);
    startTicking();

    // Every handle method no-ops once this entry is no longer the live one for
    // `id`, so a late callback from an unmounted overlay can't dismiss its
    // replacement or resurrect a released detector.
    const isLive = () => mounted.get(id) === entry;

    return {
        noteDeadTouch: () => {
            if (!isLive()) return;
            const verdict = detector.noteDeadTouch(clock());
            if (verdict) forceDismiss(entry, verdict);
        },
        noteProgress: () => {
            if (!isLive()) return;
            detector.noteProgress(clock());
        },
        release: () => {
            if (!isLive()) return;
            mounted.delete(id);
            stopTickingIfIdle();
        },
    };
}

/** Test seam: reset all watchdog state and optionally install a fake clock. */
export function __resetBlockingOverlayWatchdog(now?: () => number): void {
    if (tickHandle !== null) {
        clearInterval(tickHandle);
        tickHandle = null;
    }
    mounted.clear();
    clock = now ?? (() => Date.now());
}
