// The real-time ticker (task 1.2): about once a minute it runs the scheduler for every user at the
// current real time (tickAll). Ticks never overlap: a tick that is still running makes the next
// interval skip itself rather than queue behind it. The interval is injectable for tests, and
// stop() clears the timer and waits for a tick in flight, so closing the server never cuts a send.
import type { TickOptions } from './scheduler';
import { tickAll } from './scheduler';
import { countOp, maxOp } from '../opsCounters';
import type { Deps, OutboundMessage } from '../types';

export const TICK_INTERVAL_MS = 60_000;

export interface TickerOptions {
  deps: Deps;
  /** Milliseconds between ticks. Default one minute. */
  intervalMs?: number;
  /** The time a tick runs at. Default: deps.clock.now() (the real clock). */
  now?: () => Date;
  /** Passed through to the scheduler (tests turn the generated everyday spending off). */
  opts?: TickOptions;
  /** A tick that threw (one user's failure is already caught inside tickAll). */
  onError?: (err: unknown) => void;
  /** Wall-clock milliseconds, for "when did the last tick finish" (the health route). Default Date.now. */
  wallNow?: () => number;
  /**
   * Hardening D5 (OPS-4): housekeeping run after each tick (the daily backup), with the tick's time. A throw is passed to onError and never
   * stops the ticker.
   */
  afterTick?: (at: Date) => void | Promise<void>;
}

export interface Ticker {
  /** Runs a first tick straight away (catching up after a restart), then one every interval. */
  start(): void;
  /** Stops the timer and resolves once any tick in flight has finished. */
  stop(): Promise<void>;
  /** One tick now. Resolves to null (and does nothing) when a tick is already running. */
  tick(): Promise<OutboundMessage[] | null>;
  /** Is a tick running right now? */
  busy(): boolean;
  /** Wall-clock milliseconds when the last tick finished (a failed one too), or null before the first. */
  lastRunAt(): number | null;
  /** Milliseconds between ticks. */
  readonly intervalMs: number;
}

export function createTicker(o: TickerOptions): Ticker {
  const interval = o.intervalMs ?? TICK_INTERVAL_MS;
  let timer: ReturnType<typeof setInterval> | null = null;
  let running = false;
  let current: Promise<OutboundMessage[] | null> = Promise.resolve(null);
  let lastFinished: number | null = null;
  const wall = o.wallNow ?? Date.now;

  const tick = (): Promise<OutboundMessage[] | null> => {
    if (running) return Promise.resolve(null);
    running = true;
    current = (async () => {
      let at: Date | null = null;
      const started = wall();
      try {
        at = o.now ? o.now() : o.deps.clock.now();
        return await tickAll(o.deps, at, o.opts);
      } catch (err) {
        o.onError?.(err);
        return [];
      } finally {
        // Hardening D7 (OPS-9): ticks and how long they took.
        const ms = wall() - started;
        countOp('ticks');
        countOp('tickMsTotal', ms);
        maxOp('tickMsMax', ms);
        if (o.afterTick && at) { try { await o.afterTick(at); } catch (err) { o.onError?.(err); } }
        running = false;
        lastFinished = wall();
      }
    })();
    return current;
  };

  return {
    start() {
      if (timer) return;
      timer = setInterval(() => { void tick(); }, interval);
      timer.unref?.();
      void tick();
    },
    async stop() {
      if (timer) clearInterval(timer);
      timer = null;
      await current;
    },
    tick,
    busy: () => running,
    lastRunAt: () => lastFinished,
    intervalMs: interval,
  };
}
