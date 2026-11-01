// lib/voice/ttsPipeline.ts
// PURE orchestrator for chunked, one-ahead-prefetched, gapless TTS playback.
//
// The platform-specific bits (synthesize an mp3, create an Audio.Sound, play it,
// detect when it finishes, delete the temp file) are injected as a `ChunkPlayer`
// so this control logic stays free of expo-av / FileSystem / fetch and is 100%
// unit-testable with a fake player. lib/voice/tts.ts wires the real effects.
//
// Behaviour (the contract solon-call.tsx depends on):
//   • Chunk 0 is synthesized + played FIRST; the returned promise resolves the
//     instant chunk 0 STARTS (so the screen can arm barge-in while the rest
//     streams) — driven by `onFirstPlaying`.
//   • While chunk N plays, chunk N+1 is already being synthesized AND preloaded
//     (created with shouldPlay:false), so the hand-off only calls play() — no
//     decode gap.
//   • `onAllEnd` fires EXACTLY ONCE, at natural completion. It is NOT called on
//     cancellation (the platform's stop path owns the single end-signal there)
//     nor on a chunk-0 failure.
//   • A failure on chunk 0 REJECTS (fatal, surfaced before anything is spoken).
//     A failure on a later chunk (budget/synth) stops cleanly after the last
//     good chunk and still fires `onAllEnd`. The native player refusing to
//     start a chunk (play() rejects) is the same failure: fatal for chunk 0,
//     a truncation for a later chunk, and every handle is released either way.
//   • Either failure is reported THE MOMENT the chunk that should play next is
//     known to be bad — never after the later prefetches settle. The remaining
//     prefetches are abandoned (player.abandon) and drained in the background,
//     so a slow later request can't hold the call silent until its timeout.
//   • Cancellation (isCancelled() → true, e.g. user interrupt / teardown) aborts
//     promptly and disposes every handle it owns, including an in-flight prefetch.

export interface ChunkPlayer<H> {
  /**
   * Synthesize chunk `index` and PRELOAD it ready to play (not yet audible).
   * Throws on hard failure (chunk 0 → fatal; later chunks → clean stop).
   */
  preload(index: number, text: string): Promise<H>;
  /**
   * Begin audible playback of a preloaded handle. A rejection means the chunk
   * never became audible (chunk 0 → fatal; later chunks → truncation).
   */
  play(handle: H): Promise<void>;
  /** Resolves when the handle finishes playing — OR when it is stopped/disposed. */
  waitForEnd(handle: H): Promise<void>;
  /** Book usage/budget for chunk `index` (called once, right after it starts). */
  commit(index: number, text: string): void | Promise<void>;
  /** Unload + delete a handle's resources (idempotent). */
  dispose(handle: H): Promise<void>;
  /**
   * The pipeline stopped early on a FAILURE (chunk 0 failed, or a later chunk
   * cut the reply short): cancel every preload still in flight so it settles
   * now and never produces audio. Optional; called synchronously, at most once,
   * before the failure is reported. Not called on cancellation (the platform's
   * stop path already cut everything) or on natural completion.
   */
  abandon?(): void;
}

export interface PipelineHooks {
  /** A new chunk has begun audible playback — drives captions + orb pulse. */
  onChunkStart?(index: number, text: string): void;
  /** A chunk finished playing. */
  onChunkEnd?(index: number): void;
  /** The WHOLE reply finished naturally. Fires exactly once (not on cancel). */
  onAllEnd?(): void;
  /**
   * A NON-FIRST chunk failed to synthesize/preload/start, so playback stopped after
   * the last good chunk and the user heard a reply that ends mid-thought.
   * Fires at most once, BEFORE onAllEnd, and only for a genuine truncation —
   * never on cancellation (the user cut Solon off on purpose) and never on a
   * chunk-0 failure (that rejects instead; nothing was spoken).
   *
   * Without this the pipeline reported a truncated reply as a clean success and
   * the call simply went quiet mid-sentence with no explanation.
   */
  onTruncated?(spokenChunks: number, totalChunks: number): void;
  /** Chunk 0 has started — used to resolve the caller's "playback started" promise. */
  onFirstPlaying?(): void;
  /** Polled after each await; true aborts the pipeline ASAP. */
  isCancelled(): boolean;
}

/**
 * Convert a native playback status into a caption progress value. A cancelled
 * session returns null even if expo-av delivers one final late status callback
 * while stop/unload is settling, so an interrupted caption can never jump to
 * the end after the user has cut Solon off.
 */
export function playbackCaptionProgress(args: {
  sessionActive: boolean;
  durationMillis?: number | null;
  positionMillis?: number | null;
  isPlaying?: boolean;
  didJustFinish?: boolean;
}): number | null {
  if (!args.sessionActive) return null;
  const duration = args.durationMillis ?? 0;
  const position = args.positionMillis ?? 0;
  if (!(duration > 0)) return null;
  if (!args.isPlaying && !(position > 0) && !args.didJustFinish) return null;
  if (args.didJustFinish) return 1;
  return Math.max(0, Math.min(1, position / duration));
}

async function drainPreload<H>(p: Promise<H | null> | null, player: ChunkPlayer<H>): Promise<void> {
  if (!p) return;
  const h = await p.catch(() => null);
  if (h) await player.dispose(h).catch(() => {});
}

export async function runChunkedPlayback<H>(
  chunks: string[],
  player: ChunkPlayer<H>,
  hooks: PipelineHooks,
): Promise<void> {
  if (chunks.length === 0) {
    hooks.onAllEnd?.();
    return;
  }
  const cancelled = () => hooks.isCancelled();

  // PREFETCH EVERYTHING UP FRONT, concurrently. The chunk text is known the
  // instant we're called, so we kick off synth+preload for ALL chunks at t=0 —
  // chunk N+1 is therefore synthesizing during chunk N's synth AND playback, and
  // is (almost always) ready the moment chunk N ends. This kills the inter-chunk
  // "pause" — notably the first seam, where a short opening sentence used to end
  // before the (larger) remainder had finished synthesizing.
  //
  // loads[0] is the fatal chunk-0 preload (may reject). loads[i>0] are made
  // non-rejecting (null on synth/budget failure → clean stop, no unhandled
  // rejection). Concurrency: a few small parallel TTS requests + preloaded
  // sounds — fine for the 1-3 chunks a reply produces.
  const loads: Promise<H | null>[] = chunks.map((text, i) =>
    i === 0
      ? (player.preload(0, text) as Promise<H | null>)
      : player.preload(i, text).then((h) => h as H | null, () => null),
  );
  const drainFrom = (from: number) =>
    Promise.all(loads.slice(from).map((p) => drainPreload(p, player)));

  // Billing is BEST-EFFORT: a commit (AsyncStorage ledger write) rejecting must
  // never abort the utterance — that would leak every prefetched sound + temp
  // file and (on a later chunk) skip the end-signal, stranding the call in
  // "speaking". Losing one ledger increment is far cheaper. try/catch (not
  // `.catch`) so a sync-returning commit is handled too.
  const commitSafe = async (i: number) => {
    try { await player.commit(i, chunks[i]!); } catch { /* best-effort */ }
  };

  // Stop early on a failure: cancel the later in-flight preloads, and clean up
  // whatever they still produce in the BACKGROUND. Never await the drain here —
  // a later request can take up to its 30 s timeout, and awaiting it is what
  // held a chunk-0 failure silent until chunk 1 returned (DEVICE-CHECKLIST 13).
  const abandonFrom = (from: number) => {
    try { player.abandon?.(); } catch { /* best-effort */ }
    void drainFrom(from);
  };

  // ── Chunk 0: play it. A failure here is FATAL (propagate at once). ──
  let current: H;
  try {
    current = (await loads[0])!;
  } catch (err) {
    abandonFrom(1);
    throw err;
  }
  if (cancelled()) { await player.dispose(current).catch(() => {}); await drainFrom(1); return; }

  try {
    await player.play(current);
  } catch (err) {
    // A stop unloads the sound under us: that is the cancel, not a failure.
    if (cancelled()) { await player.dispose(current).catch(() => {}); await drainFrom(1); return; }
    // The native player refused the first chunk: nothing was heard (fatal, like a failed preload).
    abandonFrom(1);
    await player.dispose(current).catch(() => {});
    throw err;
  }
  // Commit BEFORE the cancel re-check: the audio has begun, so the chunk must be
  // billed even if an interrupt lands in this instant (otherwise a played chunk
  // goes uncounted — and "cut in as a chunk starts" is the designed interaction).
  await commitSafe(0);
  if (cancelled()) { await player.dispose(current).catch(() => {}); await drainFrom(1); return; }
  hooks.onFirstPlaying?.();
  hooks.onChunkStart?.(0, chunks[0]!);

  for (let i = 0; i < chunks.length; i++) {
    await player.waitForEnd(current);
    if (cancelled()) {
      await player.dispose(current).catch(() => {});
      await drainFrom(i + 1);
      return;
    }
    hooks.onChunkEnd?.(i);

    // Hold the just-finished chunk; we tear it down AFTER the next one is already
    // playing so the native stop/unload/delete latency doesn't land in the seam.
    const finished = current;

    if (i + 1 >= chunks.length) {
      await player.dispose(finished).catch(() => {});
      break; // last chunk done
    }

    // The next chunk has been synthesizing since t=0 — usually already resolved.
    const next = await loads[i + 1]!;
    if (cancelled()) {
      await player.dispose(finished).catch(() => {});
      if (next) await player.dispose(next).catch(() => {});
      await drainFrom(i + 2);
      return;
    }
    if (!next) {
      // budget/synth failure mid-reply → stop after last good chunk, and TELL
      // the caller the reply was cut short (i + 1 chunks were actually spoken).
      await player.dispose(finished).catch(() => {});
      abandonFrom(i + 2);
      hooks.onTruncated?.(i + 1, chunks.length);
      break;
    }

    current = next;
    try {
      await player.play(current);                   // start the next chunk FIRST (gapless seam)
    } catch {
      await player.dispose(finished).catch(() => {});
      await player.dispose(current).catch(() => {});
      if (cancelled()) { await drainFrom(i + 2); return; }
      // The native player refused this chunk: it was never heard. Same as a
      // failed preload — stop after the i + 1 chunks that played, and say so.
      abandonFrom(i + 2);
      hooks.onTruncated?.(i + 1, chunks.length);
      break;
    }
    void player.dispose(finished).catch(() => {});  // …then tear down the previous one in the background
    await commitSafe(i + 1);                        // bill the started chunk (best-effort; never aborts)
    if (cancelled()) { await player.dispose(current).catch(() => {}); await drainFrom(i + 2); return; }
    hooks.onChunkStart?.(i + 1, chunks[i + 1]!);
  }

  hooks.onAllEnd?.();
}
