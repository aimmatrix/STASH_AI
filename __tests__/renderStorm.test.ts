/**
 * __tests__/renderStorm.test.ts
 *
 * Unit tests for lib/renderStorm.ts — the Phase 2 dashboard-freeze tripwire's
 * rolling-window render-storm detector. RenderStormTracker takes its clock
 * from the caller (no Date.now()/timers of its own), so every test drives it
 * with explicit millisecond timestamps — fully deterministic, no fake timers
 * needed.
 */

jest.mock('../lib/analytics', () => ({
  Analytics: {
    renderStormDetected: jest.fn(),
  },
}));

import {
  RenderStormTracker,
  reportRenderStormCommit,
  __resetRenderStormState,
  STORM_COMMIT_THRESHOLD,
  STORM_WINDOW_MS,
  STORM_REPORT_COOLDOWN_MS,
} from '../lib/renderStorm';
const { Analytics } = require('../lib/analytics') as { Analytics: { renderStormDetected: jest.Mock } };

describe('RenderStormTracker (pure rolling-window logic)', () => {
  it('returns null while at or under the threshold', () => {
    const tracker = new RenderStormTracker();
    let lastResult: ReturnType<typeof tracker.record> = null;
    for (let i = 0; i < STORM_COMMIT_THRESHOLD; i += 1) {
      lastResult = tracker.record({ at: i, actualDuration: 5 });
    }
    expect(lastResult).toBeNull();
  });

  it('returns a summary the instant the window holds MORE than the threshold', () => {
    const tracker = new RenderStormTracker();
    let lastResult: ReturnType<typeof tracker.record> = null;
    for (let i = 0; i <= STORM_COMMIT_THRESHOLD; i += 1) {
      // All within the same instant — well inside the rolling window.
      lastResult = tracker.record({ at: 1000, actualDuration: 10 });
    }
    expect(lastResult).not.toBeNull();
    expect(lastResult!.commits).toBe(STORM_COMMIT_THRESHOLD + 1);
  });

  it('computes the average actualDuration across the retained window', () => {
    const tracker = new RenderStormTracker();
    let lastResult: ReturnType<typeof tracker.record> = null;
    for (let i = 0; i <= STORM_COMMIT_THRESHOLD; i += 1) {
      // Alternate 10ms/20ms commits -> average should land at 15ms.
      lastResult = tracker.record({ at: 1000, actualDuration: i % 2 === 0 ? 10 : 20 });
    }
    expect(lastResult).not.toBeNull();
    expect(lastResult!.avgMs).toBeCloseTo(15, 5);
  });

  it('prunes commits older than the rolling window — a burst that settles does not storm', () => {
    const tracker = new RenderStormTracker();
    // A burst of STORM_COMMIT_THRESHOLD+5 commits, all within one instant.
    let result: ReturnType<typeof tracker.record> = null;
    for (let i = 0; i < STORM_COMMIT_THRESHOLD + 5; i += 1) {
      result = tracker.record({ at: 0, actualDuration: 5 });
    }
    expect(result).not.toBeNull(); // the burst itself IS a storm at t=0

    // Now a single commit long after the window has fully elapsed — every
    // prior commit must be pruned, so this alone must NOT read as a storm.
    result = tracker.record({ at: STORM_WINDOW_MS * 10, actualDuration: 5 });
    expect(result).toBeNull();
  });

  it('a slow trickle spread wider than the window never storms, even past the raw count', () => {
    const tracker = new RenderStormTracker();
    let result: ReturnType<typeof tracker.record> = null;
    // One commit every (window/threshold)*2 ms -> never more than half the
    // threshold alive in the window at once, however many total commits land.
    const stepMs = Math.ceil((STORM_WINDOW_MS / STORM_COMMIT_THRESHOLD) * 2);
    for (let i = 0; i < STORM_COMMIT_THRESHOLD * 3; i += 1) {
      result = tracker.record({ at: i * stepMs, actualDuration: 5 });
      expect(result).toBeNull();
    }
  });

  it('reset() clears all retained commits', () => {
    const tracker = new RenderStormTracker();
    for (let i = 0; i <= STORM_COMMIT_THRESHOLD; i += 1) {
      tracker.record({ at: 1000, actualDuration: 5 });
    }
    tracker.reset();
    // Immediately after reset, a single commit must not read as a storm.
    expect(tracker.record({ at: 1001, actualDuration: 5 })).toBeNull();
  });
});

describe('reportRenderStormCommit (reporting + rate limit + per-surface isolation)', () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    __resetRenderStormState();
    jest.clearAllMocks();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  function feedStorm(surface: string, startAt: number, count = STORM_COMMIT_THRESHOLD + 1) {
    for (let i = 0; i < count; i += 1) {
      reportRenderStormCommit(surface, { id: surface, actualDuration: 10, commitTime: startAt });
    }
  }

  it('does not report below the threshold', () => {
    feedStorm('dashboard', 1000, STORM_COMMIT_THRESHOLD);
    expect(console.error).not.toHaveBeenCalled();
    expect(Analytics.renderStormDetected).not.toHaveBeenCalled();
  });

  it('reports console.error + Analytics.renderStormDetected once the storm crosses the threshold', () => {
    feedStorm('dashboard', 1000);
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(Analytics.renderStormDetected).toHaveBeenCalledWith({
      surface: 'dashboard',
      commits: STORM_COMMIT_THRESHOLD + 1,
      avg_ms: 10,
      // 26 cheap commits = 260ms of the 3s window, so this is the commit-rate
      // shape, not saturation.
      reason: 'commit_rate',
      duty_pct: 9,
    });
  });

  it('rate-limits: does not re-report the same surface within the cooldown window', () => {
    feedStorm('dashboard', 1000);
    expect(Analytics.renderStormDetected).toHaveBeenCalledTimes(1);

    // Storm continues well past the threshold, but still inside the cooldown.
    reportRenderStormCommit('dashboard', { id: 'dashboard', actualDuration: 10, commitTime: 1000 + STORM_REPORT_COOLDOWN_MS - 1 });
    expect(Analytics.renderStormDetected).toHaveBeenCalledTimes(1);
  });

  it('reports again once the cooldown has elapsed and the storm is still ongoing', () => {
    feedStorm('dashboard', 1000);
    expect(Analytics.renderStormDetected).toHaveBeenCalledTimes(1);

    // A fresh burst comfortably past the cooldown window — the storm
    // genuinely continuing, not a single stray commit (which the rolling
    // window would correctly NOT treat as a storm on its own).
    feedStorm('dashboard', 1000 + STORM_REPORT_COOLDOWN_MS);
    expect(Analytics.renderStormDetected).toHaveBeenCalledTimes(2);
  });

  it('tracks each surface independently — one surface storming does not report or pollute another', () => {
    feedStorm('dashboard', 1000);
    expect(Analytics.renderStormDetected).toHaveBeenCalledTimes(1);

    // tab-layout has seen zero commits — a single commit must not storm.
    reportRenderStormCommit('tab-layout', { id: 'tab-layout', actualDuration: 10, commitTime: 1000 });
    expect(Analytics.renderStormDetected).toHaveBeenCalledTimes(1);
    expect(Analytics.renderStormDetected).not.toHaveBeenCalledWith(
      expect.objectContaining({ surface: 'tab-layout' }),
    );
  });

  it('__resetRenderStormState clears cross-test/cross-surface state', () => {
    feedStorm('dashboard', 1000);
    expect(Analytics.renderStormDetected).toHaveBeenCalledTimes(1);

    __resetRenderStormState();
    // Same surface, same instant — with state cleared this must NOT report at
    // (threshold) commits, matching the "at or under" boundary test above.
    feedStorm('dashboard', 2000, STORM_COMMIT_THRESHOLD);
    expect(Analytics.renderStormDetected).toHaveBeenCalledTimes(1); // unchanged
  });

  it('never throws even if Analytics.renderStormDetected itself throws', () => {
    Analytics.renderStormDetected.mockImplementation(() => { throw new Error('posthog down'); });
    expect(() => feedStorm('dashboard', 1000)).not.toThrow();
  });

  // Regression: the shape of the freeze this tripwire exists to catch.
  // Measured from the 2026-07-24 incident's telemetry — ~170ms per commit,
  // i.e. ~6 commits/s. That is UNDER the commit-rate threshold (25 per 3s),
  // so a count-only detector reported nothing while the thread was pinned.
  it('reports the 2026-07-24 livelock shape: expensive commits UNDER the commit-rate threshold', () => {
    const COMMIT_MS = 170;
    let at = 1000;
    // 3s of the real cadence — deliberately fewer commits than the rate
    // threshold, to prove the saturation trigger is what catches this.
    const commits = Math.floor(STORM_WINDOW_MS / COMMIT_MS); // 17
    expect(commits).toBeLessThanOrEqual(STORM_COMMIT_THRESHOLD);

    for (let i = 0; i < commits; i += 1) {
      reportRenderStormCommit('dashboard', { id: 'dashboard', actualDuration: COMMIT_MS, commitTime: at });
      at += COMMIT_MS;
    }

    expect(Analytics.renderStormDetected).toHaveBeenCalledTimes(1);
    expect(Analytics.renderStormDetected).toHaveBeenCalledWith(
      expect.objectContaining({ surface: 'dashboard', reason: 'saturation' }),
    );
  });

  it('does not report a single pathological long commit as a storm', () => {
    // One 2.5s commit owns most of the window but is not a storm — a heavy
    // first paint or modal mount must not trip the saturation trigger.
    reportRenderStormCommit('dashboard', { id: 'dashboard', actualDuration: 2_500, commitTime: 1000 });
    expect(Analytics.renderStormDetected).not.toHaveBeenCalled();
  });
});
