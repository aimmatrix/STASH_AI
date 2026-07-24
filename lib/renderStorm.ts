// lib/renderStorm.ts
//
// Phase 2 dashboard-freeze tripwire — deterministic capture for any residual
// hot render-storm trigger the Phase 1 fixes didn't catch. The dashboard
// screen root and the tab layout each wrap their React tree in a dev-gated
// <Profiler> (see app/(tabs)/index.tsx and app/(tabs)/_layout.tsx); every
// commit is fed to reportRenderStormCommit() below.
//
// A SUSTAINED storm is more than STORM_COMMIT_THRESHOLD commits inside any
// rolling STORM_WINDOW_MS window. On a storm, console.error a summary (commit
// count, avg actualDuration, top ids) AND fire Analytics.renderStormDetected —
// rate-limited to at most once per STORM_REPORT_COOLDOWN_MS per surface so a
// genuine freeze can't spam either sink.
//
// The rolling-window bookkeeping (RenderStormTracker) takes its clock from the
// CALLER (React Profiler's own `commitTime`) rather than reading Date.now()
// itself, so it has no timers/globals of its own — fully deterministic and
// unit-testable in isolation (see __tests__/renderStorm.test.ts).

import { Analytics } from './analytics';

/** Sustained storm = MORE than this many commits inside the rolling window. */
export const STORM_COMMIT_THRESHOLD = 25;
/** Rolling window width, ms. */
export const STORM_WINDOW_MS = 3_000;
/** Don't re-report the same surface more than once per this interval. */
export const STORM_REPORT_COOLDOWN_MS = 60_000;

/** One React Profiler commit, reduced to the fields the detector needs. */
export interface RenderStormCommit {
    /** Commit timestamp, ms — same clock the caller uses for every commit. */
    at: number;
    /** Profiler's actualDuration for this commit, ms. */
    actualDuration: number;
}

export interface RenderStormSummary {
    commits: number;
    avgMs: number;
}

/**
 * Timer-free rolling-window tracker for ONE surface. Call `record()` on every
 * commit; it prunes commits older than STORM_WINDOW_MS (relative to the
 * commit just recorded) and returns a summary once the window holds MORE than
 * STORM_COMMIT_THRESHOLD commits — null otherwise.
 */
export class RenderStormTracker {
    private commits: RenderStormCommit[] = [];

    record(commit: RenderStormCommit): RenderStormSummary | null {
        this.commits.push(commit);
        const cutoff = commit.at - STORM_WINDOW_MS;
        // Commits arrive in non-decreasing `at` order (a real commit stream),
        // so everything before the first surviving entry is safe to drop.
        while (this.commits.length > 0 && this.commits[0].at < cutoff) {
            this.commits.shift();
        }

        if (this.commits.length <= STORM_COMMIT_THRESHOLD) return null;

        const totalMs = this.commits.reduce((sum, c) => sum + c.actualDuration, 0);
        return {
            commits: this.commits.length,
            avgMs: totalMs / this.commits.length,
        };
    }

    reset(): void {
        this.commits = [];
    }
}

// ─── Per-surface trackers + rate-limited reporting ─────────────────────────

const trackers = new Map<string, RenderStormTracker>();
const lastReportedAt = new Map<string, number>();
/** Surfaces sorted by commit share within the CURRENT storm, most recent call. */
const lastCommitCountsById = new Map<string, Map<string, number>>();

function getTracker(surface: string): RenderStormTracker {
    let t = trackers.get(surface);
    if (!t) {
        t = new RenderStormTracker();
        trackers.set(surface, t);
    }
    return t;
}

/**
 * Feed one Profiler onRender commit for `surface`. Reports (console.error +
 * Analytics.renderStormDetected) at most once per STORM_REPORT_COOLDOWN_MS per
 * surface, even while the storm continues past the threshold on every commit.
 *
 * `id` is the Profiler `id` prop for the SPECIFIC subtree that committed
 * (surfaces can nest more than one Profiler); `surface` is the top-level name
 * used for tracking/rate-limiting/reporting. Most callers pass the same value
 * for both (a single Profiler per surface).
 */
export function reportRenderStormCommit(
    surface: string,
    commit: { id?: string; actualDuration: number; commitTime: number },
): void {
    const summary = getTracker(surface).record({
        at: commit.commitTime,
        actualDuration: commit.actualDuration,
    });

    // Track per-id commit counts for this surface regardless of whether we're
    // over threshold yet, so a report has a real "top ids" answer immediately.
    const perId = lastCommitCountsById.get(surface) ?? new Map<string, number>();
    const idKey = commit.id ?? surface;
    perId.set(idKey, (perId.get(idKey) ?? 0) + 1);
    lastCommitCountsById.set(surface, perId);

    if (!summary) return;

    // `.get()` (not `?? 0`): a surface that has never reported must report
    // IMMEDIATELY, not get swallowed by a cooldown computed against a fake
    // t=0 baseline — real Profiler commitTime values come from
    // performance.now(), which itself starts near 0 at process launch, so a
    // storm within the app's first minute would silently never report.
    const lastAt = lastReportedAt.get(surface);
    if (lastAt !== undefined && commit.commitTime - lastAt < STORM_REPORT_COOLDOWN_MS) return;
    lastReportedAt.set(surface, commit.commitTime);

    const avg_ms = Math.round(summary.avgMs * 100) / 100;
    const topIds = [...perId.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([id, count]) => `${id}×${count}`);

    console.error(
        `[renderStorm] ${surface}: ${summary.commits} commits in ${STORM_WINDOW_MS}ms ` +
        `(avg ${avg_ms}ms/commit, top: ${topIds.join(', ')})`,
    );
    try {
        Analytics.renderStormDetected({ surface, commits: summary.commits, avg_ms });
    } catch {
        // Analytics must never crash the app.
    }
}

/** Test seam: clear all tracked state between tests. */
export function __resetRenderStormState(): void {
    trackers.clear();
    lastReportedAt.clear();
    lastCommitCountsById.clear();
}
