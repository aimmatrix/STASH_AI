import { playbackCaptionProgress, runChunkedPlayback, type ChunkPlayer } from '../lib/voice/ttsPipeline';

type Ev = [string, number];

function makeFakePlayer(opts: { failPreload?: Set<number>; failPlay?: Set<number> } = {}) {
  const events: Ev[] = [];
  const pendingEnds = new Map<number, () => void>();
  const player: ChunkPlayer<{ i: number }> = {
    preload: async (i) => {
      events.push(['preload', i]);
      if (opts.failPreload?.has(i)) throw new Error(`preload-fail-${i}`);
      return { i };
    },
    play: async (h) => {
      events.push(['play', h.i]);
      if (opts.failPlay?.has(h.i)) throw new Error(`play-fail-${h.i}`);
    },
    waitForEnd: (h) =>
      new Promise<void>((res) => {
        events.push(['waitStart', h.i]);
        pendingEnds.set(h.i, res);
      }),
    commit: (i) => { events.push(['commit', i]); },
    dispose: async (h) => { events.push(['dispose', h.i]); },
  };
  const finish = (i: number) => {
    const r = pendingEnds.get(i);
    if (r) { pendingEnds.delete(i); r(); }
  };
  return { player, events, finish };
}

const tick = () => new Promise((r) => setImmediate(r));
async function flush() { for (let i = 0; i < 6; i++) await tick(); }

function hooks(over: Partial<Parameters<typeof runChunkedPlayback>[2]> = {}, cancelled = () => false) {
  const calls = { starts: [] as number[], ends: [] as number[], allEnd: 0, firstPlaying: 0 };
  return {
    calls,
    hooks: {
      isCancelled: cancelled,
      onChunkStart: (i: number) => calls.starts.push(i),
      onChunkEnd: (i: number) => calls.ends.push(i),
      onAllEnd: () => { calls.allEnd += 1; },
      onFirstPlaying: () => { calls.firstPlaying += 1; },
      ...over,
    },
  };
}

describe('runChunkedPlayback', () => {
  it('plays chunks in order with one-ahead prefetch, committing each once', async () => {
    const { player, events, finish } = makeFakePlayer();
    const { calls, hooks: h } = hooks();
    const done = runChunkedPlayback(['A.', 'B.', 'C.'], player, h);

    await flush();
    // Chunk 0 is up and playing, chunk 1 is ALREADY being prefetched while 0 plays.
    expect(events).toContainEqual(['preload', 0]);
    expect(events).toContainEqual(['play', 0]);
    expect(events).toContainEqual(['preload', 1]); // prefetch overlap
    expect(events).toContainEqual(['waitStart', 0]);
    // Proof of overlap: chunk 0 hasn't ended yet (no dispose 0) but 1 is preloading.
    expect(events).not.toContainEqual(['dispose', 0]);
    expect(calls.firstPlaying).toBe(1);
    expect(calls.starts).toEqual([0]);

    finish(0);
    await flush();
    expect(events).toContainEqual(['dispose', 0]);
    expect(events).toContainEqual(['play', 1]);
    expect(events).toContainEqual(['preload', 2]); // prefetch chunk 2 during chunk 1
    expect(calls.starts).toEqual([0, 1]);

    finish(1);
    await flush();
    expect(events).toContainEqual(['play', 2]);
    expect(calls.starts).toEqual([0, 1, 2]);

    finish(2);
    await flush();
    await done;

    expect(calls.ends).toEqual([0, 1, 2]);
    expect(calls.allEnd).toBe(1);          // EXACTLY once
    expect(calls.firstPlaying).toBe(1);
    // Every played chunk committed exactly once.
    const commits = events.filter((e) => e[0] === 'commit').map((e) => e[1]);
    expect(commits).toEqual([0, 1, 2]);
    // Every played chunk disposed.
    const disposes = events.filter((e) => e[0] === 'dispose').map((e) => e[1]).sort();
    expect(disposes).toEqual([0, 1, 2]);
  });

  it('prefetches ALL chunks up front (every preload starts before chunk 0 finishes)', async () => {
    const { player, events } = makeFakePlayer();
    const { hooks: h } = hooks();
    runChunkedPlayback(['A.', 'B.', 'C.'], player, h);
    await flush();
    // Chunk 0 is still playing (its waitForEnd is pending — not finished yet)…
    expect(events).toContainEqual(['waitStart', 0]);
    expect(events).not.toContainEqual(['dispose', 0]);
    // …yet EVERY chunk's synth/preload has already been kicked off. This is what
    // makes the remainder ready by the time sentence 1 ends (no "pause then carries on").
    expect(events).toContainEqual(['preload', 0]);
    expect(events).toContainEqual(['preload', 1]);
    expect(events).toContainEqual(['preload', 2]);
  });

  it('starts the next chunk BEFORE tearing down the finished one (gapless seam)', async () => {
    const { player, events, finish } = makeFakePlayer();
    const { hooks: h } = hooks();
    const done = runChunkedPlayback(['A.', 'B.'], player, h);
    await flush();
    finish(0);
    await flush();
    finish(1);
    await flush();
    await done;
    const play1 = events.findIndex((e) => e[0] === 'play' && e[1] === 1);
    const dispose0 = events.findIndex((e) => e[0] === 'dispose' && e[1] === 0);
    expect(play1).toBeGreaterThanOrEqual(0);
    expect(dispose0).toBeGreaterThanOrEqual(0);
    // The next chunk must begin playing before the previous one's native
    // stop/unload/delete — otherwise that teardown latency lands in the seam.
    expect(play1).toBeLessThan(dispose0);
  });

  it('a commit (ledger write) failure does not abort, leak, or skip the end-signal', async () => {
    const { player, events, finish } = makeFakePlayer();
    // commitVoiceTtsUsage hits AsyncStorage and CAN reject (storage full / corrupt).
    player.commit = async () => { throw new Error('storage full'); };
    const { calls, hooks: h } = hooks();

    const done = runChunkedPlayback(['A.', 'B.'], player, h);
    await flush();
    finish(0);
    await flush();
    finish(1);
    await flush();
    await done; // must NOT reject

    expect(calls.allEnd).toBe(1);                     // end-signal still fires (no stuck "speaking")
    expect(calls.starts).toEqual([0, 1]);             // both chunks still played
    const disposes = events.filter((e) => e[0] === 'dispose').map((e) => e[1]).sort();
    expect(disposes).toEqual([0, 1]);                 // both chunks cleaned up (no leak)
  });

  it('handles a single-chunk reply (no prefetch, one end-signal)', async () => {
    const { player, events, finish } = makeFakePlayer();
    const { calls, hooks: h } = hooks();
    const done = runChunkedPlayback(['Only one.'], player, h);
    await flush();
    expect(events).toContainEqual(['play', 0]);
    expect(events).not.toContainEqual(['preload', 1]);
    finish(0);
    await flush();
    await done;
    expect(calls.allEnd).toBe(1);
    expect(calls.starts).toEqual([0]);
  });

  it('empty chunk list still fires onAllEnd exactly once', async () => {
    const { player } = makeFakePlayer();
    const { calls, hooks: h } = hooks();
    await runChunkedPlayback([], player, h);
    expect(calls.allEnd).toBe(1);
    expect(calls.firstPlaying).toBe(0);
  });

  it('REJECTS on chunk-0 failure and never signals start or end', async () => {
    const { player } = makeFakePlayer({ failPreload: new Set([0]) });
    const { calls, hooks: h } = hooks();
    await expect(runChunkedPlayback(['A.', 'B.'], player, h)).rejects.toThrow('preload-fail-0');
    expect(calls.firstPlaying).toBe(0);
    expect(calls.allEnd).toBe(0);
  });

  it('stops cleanly on a LATER-chunk failure (plays what it had, still ends once)', async () => {
    const { player, events, finish } = makeFakePlayer({ failPreload: new Set([1]) });
    const { calls, hooks: h } = hooks();
    const done = runChunkedPlayback(['A.', 'B.', 'C.'], player, h);
    await flush();
    expect(calls.starts).toEqual([0]); // chunk 0 played; chunk 1 prefetch will fail
    finish(0);
    await flush();
    await done;
    // Chunk 1 (and 2) never play; chunk 0 is the only one spoken.
    expect(events.filter((e) => e[0] === 'play').map((e) => e[1])).toEqual([0]);
    expect(calls.starts).toEqual([0]);
    expect(calls.allEnd).toBe(1); // clean end, not a throw
  });

  // DEVICE-CHECKLIST 13: a failure must not wait for later prefetches to settle.
  it('rejects a chunk-0 failure at once while a later prefetch hangs, and abandons it', async () => {
    const { player } = makeFakePlayer({ failPreload: new Set([0]) });
    let releaseLate: (h: { i: number }) => void = () => {};
    const basePreload = player.preload;
    player.preload = (i, t) => (i === 1
      ? new Promise((res) => { releaseLate = res; })
      : basePreload(i, t));
    const abandon = jest.fn();
    const disposed: number[] = [];
    player.abandon = abandon;
    player.dispose = async (h) => { disposed.push(h.i); };
    const { calls, hooks: h } = hooks();
    let rejected: unknown = null;
    void runChunkedPlayback(['A.', 'B.'], player, h).catch((e) => { rejected = e; });
    await flush();
    expect(String(rejected)).toContain('preload-fail-0'); // chunk 1 still pending
    expect(abandon).toHaveBeenCalledTimes(1);
    releaseLate({ i: 1 }); // lands late: disposed in the background, never played
    await flush();
    expect(disposed).toEqual([1]);
    expect(calls.starts).toEqual([]);
    expect(calls.allEnd).toBe(0);
  });

  it('reports a later-chunk truncation at once while a further prefetch hangs', async () => {
    const { player, finish } = makeFakePlayer({ failPreload: new Set([1]) });
    const basePreload = player.preload;
    player.preload = (i, t) => (i === 2 ? new Promise(() => {}) : basePreload(i, t));
    const abandon = jest.fn();
    player.abandon = abandon;
    const truncated = jest.fn();
    const { calls, hooks: h } = hooks({ onTruncated: truncated });
    const done = runChunkedPlayback(['A.', 'B.', 'C.'], player, h);
    await flush();
    finish(0);
    await flush();
    await done; // resolves although chunk 2 never settles
    expect(truncated).toHaveBeenCalledWith(1, 3);
    expect(abandon).toHaveBeenCalledTimes(1);
    expect(calls.allEnd).toBe(1);
  });

  it('never abandons on normal completion or on cancellation', async () => {
    const done1 = makeFakePlayer();
    done1.player.abandon = jest.fn();
    const run1 = runChunkedPlayback(['A.', 'B.'], done1.player, hooks().hooks);
    await flush(); done1.finish(0); await flush(); done1.finish(1); await flush();
    await run1;
    expect(done1.player.abandon).not.toHaveBeenCalled();

    let cancelled = false;
    const c = makeFakePlayer();
    c.player.abandon = jest.fn();
    const run2 = runChunkedPlayback(['A.', 'B.'], c.player, hooks({}, () => cancelled).hooks);
    await flush(); cancelled = true; c.finish(0); await flush();
    await run2;
    expect(c.player.abandon).not.toHaveBeenCalled();
  });

  it('bills a chunk whose audio already started even if cancelled immediately after play()', async () => {
    let cancelled = false;
    const { player, events } = makeFakePlayer();
    const origPlay = player.play;
    // Cancel the instant chunk 0 begins playing (the "cut in as it starts" case).
    player.play = async (h) => { await origPlay(h); cancelled = true; };
    const { calls, hooks: h } = hooks({}, () => cancelled);

    await runChunkedPlayback(['A.', 'B.'], player, h);

    // commit(0) must be recorded — the audio audibly started before the abort.
    expect(events.filter((e) => e[0] === 'commit').map((e) => e[1])).toContain(0);
    // …and the pipeline still aborted cleanly (no second chunk, no natural end).
    expect(events).not.toContainEqual(['play', 1]);
    expect(calls.allEnd).toBe(0);
  });

  it('on mid-reply cancellation, disposes the current AND the in-flight prefetch, and does NOT fire onAllEnd', async () => {
    let isCancelled = false;
    const { player, events, finish } = makeFakePlayer();
    const { calls, hooks: h } = hooks({}, () => isCancelled);
    const done = runChunkedPlayback(['A.', 'B.', 'C.'], player, h);

    await flush();
    expect(calls.starts).toEqual([0]);
    expect(events).toContainEqual(['preload', 1]); // prefetch in flight

    // User interrupts: cancel, then chunk 0's playback ends (stop resolves waitForEnd).
    isCancelled = true;
    finish(0);
    await flush();
    await done;

    // The current chunk and the prefetched-but-unplayed chunk are both disposed (no leak).
    const disposes = events.filter((e) => e[0] === 'dispose').map((e) => e[1]).sort();
    expect(disposes).toContain(0);
    expect(disposes).toContain(1);
    // Chunk 1 was never played, and the natural end-signal is suppressed on cancel.
    expect(events).not.toContainEqual(['play', 1]);
    expect(calls.allEnd).toBe(0);
  });
});

// Code review, 1 Nov (P2): the native player's play() can reject (expo-av playAsync). Before any
// audio that is a fatal failure; after some audio it is a truncation. Either way every handle the
// pipeline owns is released, the outstanding preloads are abandoned, and exactly one terminal
// signal is given.
describe('runChunkedPlayback: native play() rejects', () => {
  function withAbandon(player: ChunkPlayer<{ i: number }>, events: Ev[]) {
    return { ...player, abandon: () => { events.push(['abandon', -1]); } };
  }

  it('chunk 0: rejects with the play error, releases every handle, and signals nothing', async () => {
    const { player, events } = makeFakePlayer({ failPlay: new Set([0]) });
    const truncated = jest.fn();
    const { calls, hooks: h } = hooks({ onTruncated: truncated });
    await expect(runChunkedPlayback(['A.', 'B.', 'C.'], withAbandon(player, events), h)).rejects.toThrow('play-fail-0');
    await flush();
    expect(events.filter(([e]) => e === 'dispose').map(([, i]) => i).sort()).toEqual([0, 1, 2]);
    expect(events.filter(([e]) => e === 'abandon')).toHaveLength(1);
    // Nothing was heard: not billed, not started, no end or truncation signal.
    expect(events.filter(([e]) => e === 'commit')).toEqual([]);
    expect(calls).toEqual({ starts: [], ends: [], allEnd: 0, firstPlaying: 0 });
    expect(truncated).not.toHaveBeenCalled();
  });

  it('a later chunk: stops after the heard chunks, reports the truncation, then ends exactly once', async () => {
    const { player, events, finish } = makeFakePlayer({ failPlay: new Set([1]) });
    const order: string[] = [];
    const truncated = jest.fn(() => { order.push('truncated'); });
    const { calls, hooks: h } = hooks({ onTruncated: truncated, onAllEnd: () => { order.push('allEnd'); calls.allEnd += 1; } });
    const done = runChunkedPlayback(['A.', 'B.', 'C.'], withAbandon(player, events), h);
    await flush();
    expect(calls.firstPlaying).toBe(1); // the caller's promise settled at chunk 0
    finish(0);
    await done; // resolves: the failure is reported through the hooks, not a late rejection
    await flush();
    expect(events.filter(([e]) => e === 'dispose').map(([, i]) => i).sort()).toEqual([0, 1, 2]);
    expect(events.filter(([e]) => e === 'abandon')).toHaveLength(1);
    expect(calls.starts).toEqual([0]); // chunk 1 never became audible
    expect(calls.ends).toEqual([0]);
    expect(events.filter(([e]) => e === 'commit').map(([, i]) => i)).toEqual([0]);
    expect(truncated).toHaveBeenCalledTimes(1);
    expect(truncated).toHaveBeenCalledWith(1, 3);
    expect(order).toEqual(['truncated', 'allEnd']);
  });

  it('the last chunk: the same, with every earlier chunk counted as spoken', async () => {
    const { player, events, finish } = makeFakePlayer({ failPlay: new Set([2]) });
    const truncated = jest.fn();
    const { calls, hooks: h } = hooks({ onTruncated: truncated });
    const done = runChunkedPlayback(['A.', 'B.', 'C.'], withAbandon(player, events), h);
    await flush(); finish(0); await flush(); finish(1);
    await done;
    expect(truncated).toHaveBeenCalledWith(2, 3);
    expect(calls.allEnd).toBe(1);
    expect(calls.starts).toEqual([0, 1]);
    expect(events.filter(([e]) => e === 'dispose').map(([, i]) => i).sort()).toEqual([0, 1, 2]);
  });

  it('a play() that rejects because the reply was cancelled is a cancel, not a failure', async () => {
    let cancelled = false;
    const { player, events, finish } = makeFakePlayer();
    const failing: ChunkPlayer<{ i: number }> = {
      ...withAbandon(player, events),
      play: async (handle) => {
        events.push(['play', handle.i]);
        if (handle.i === 1) { cancelled = true; throw new Error('Player has been unloaded'); }
      },
    };
    const truncated = jest.fn();
    const { calls, hooks: h } = hooks({ onTruncated: truncated }, () => cancelled);
    const done = runChunkedPlayback(['A.', 'B.', 'C.'], failing, h);
    await flush(); finish(0);
    await done;
    await flush();
    // The platform's stop path owns the single end-signal: none here, and no truncation.
    expect(calls.allEnd).toBe(0);
    expect(truncated).not.toHaveBeenCalled();
    expect(events.filter(([e]) => e === 'abandon')).toHaveLength(0);
    expect(events.filter(([e]) => e === 'dispose').map(([, i]) => i).sort()).toEqual([0, 1, 2]);
  });
});

describe('playbackCaptionProgress', () => {
  it('tracks the native audio clock and clamps its result', () => {
    expect(playbackCaptionProgress({
      sessionActive: true,
      durationMillis: 1000,
      positionMillis: 400,
      isPlaying: true,
    })).toBe(0.4);
    expect(playbackCaptionProgress({
      sessionActive: true,
      durationMillis: 1000,
      positionMillis: 1200,
      isPlaying: true,
    })).toBe(1);
  });

  it('drops late progress after cancellation or replacement playback', () => {
    expect(playbackCaptionProgress({
      sessionActive: false,
      durationMillis: 1000,
      positionMillis: 1000,
      didJustFinish: true,
    })).toBeNull();
  });

  it('ignores preload statuses before a chunk is audible', () => {
    expect(playbackCaptionProgress({
      sessionActive: true,
      durationMillis: 1000,
      positionMillis: 0,
      isPlaying: false,
    })).toBeNull();
  });
});
