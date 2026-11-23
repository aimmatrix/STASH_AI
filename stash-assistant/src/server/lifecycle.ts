// Hardening D3 (OPS-2, OPS-6, OPS-17): what happens around a restart.
//
//  - Shutdown waits for turns in flight. A webhook answers its provider after at most 10 s, but the turn behind it carries on; before this,
//    SIGTERM closed the store under it and the person got nothing. Now: stop taking requests, wait for every tracked turn (bounded by
//    SHUTDOWN_BUDGET_MS in total, inside Railway's 30 s drain), then close the store.
//  - On start, a person whose last text got no reply in the last RECOVERY_WINDOW_MS (their turn died with the old process) gets the
//    fixed "try that again" line once. Never a paused or stopped person, never twice for the same text, never for an older text.
//  - On start, an iMessage still 'queued' belonged to the old process's pacer, which is gone: it is marked not sent (with a reason),
//    never sent late, and the count is logged.
import { TURN_FAILED } from '../copy/turn';
import { maskUserId, errorName } from '../log';
import type { Deps, OutboundMessage, Store } from '../types';

/** The longest a shutdown waits, in total, before it closes the store anyway (Railway sends SIGKILL 30 s after SIGTERM). */
export const SHUTDOWN_BUDGET_MS = 25_000;
/** A text this recent with no reply after it, found at start-up, gets the fixed line. Older ones are left: the moment has passed. */
export const RECOVERY_WINDOW_MS = 10 * 60 * 1000;
/** What a swept 'queued' send records as its error. */
export const QUEUED_LOST_ERROR = 'Not sent: the server restarted before its turn.';

export interface Inflight {
  /** Tracks a turn until it settles; returns the same promise. */
  track<T>(p: Promise<T>): Promise<T>;
  /** How many are running now. */
  size(): number;
  /** Resolves when every tracked turn has settled, or after `ms`: true when they all finished in time. */
  drain(ms: number): Promise<boolean>;
}

export function createInflight(): Inflight {
  const running = new Set<Promise<unknown>>();
  return {
    track(p) {
      const settled = p.then(() => undefined, () => undefined);
      running.add(settled);
      void settled.then(() => { running.delete(settled); });
      return p;
    },
    size: () => running.size,
    async drain(ms) {
      const deadline = Date.now() + Math.max(0, ms);
      while (running.size > 0) {
        const left = deadline - Date.now();
        if (left <= 0) return false;
        let timer: NodeJS.Timeout | undefined;
        const timeout = new Promise<'timeout'>((r) => { timer = setTimeout(() => r('timeout'), left); });
        const done = await Promise.race([Promise.allSettled([...running]).then(() => 'done' as const), timeout]);
        clearTimeout(timer);
        if (done === 'timeout') return running.size === 0;
      }
      return true;
    },
  };
}

/**
 * The shutdown order: stop taking requests (closeHttp also stops the ticker and flushes held photos through the server's onClose hooks,
 * itself bounded), wait for the turns still running, then close the store. Every step shares one budget, so the store is always closed
 * before the host's kill. Never throws.
 */
export async function shutDownGracefully(o: {
  closeHttp: () => Promise<void>;
  inflight: Inflight;
  closeStore: () => void;
  budgetMs?: number;
  log?: (line: string) => void;
}): Promise<{ ok: boolean; drained: boolean }> {
  const budget = o.budgetMs ?? SHUTDOWN_BUDGET_MS;
  const start = Date.now();
  let ok = true;
  let timer: NodeJS.Timeout | undefined;
  const httpClosed = await Promise.race([
    o.closeHttp().then(() => true, (err) => { o.log?.(`shutdown: the server did not close cleanly (${errorName(err)})`); ok = false; return true; }),
    new Promise<boolean>((r) => { timer = setTimeout(() => r(false), budget); }),
  ]);
  clearTimeout(timer);
  if (!httpClosed) o.log?.('shutdown: the server took too long to close; closing the store anyway');
  const drained = await o.inflight.drain(budget - (Date.now() - start));
  if (!drained) o.log?.(`shutdown: ${o.inflight.size()} turn(s) still running; closing the store anyway`);
  try { o.closeStore(); } catch (err) { ok = false; o.log?.(`shutdown: the store did not close cleanly (${errorName(err)})`); }
  return { ok, drained };
}

/** Bounds a stop function (the ticker's waits for a tick that may run for minutes, OPS-17). Resolves after `ms` at the latest. */
export async function bounded(stop: () => Promise<void>, ms: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const result = await Promise.race([stop().then(() => true, () => true), new Promise<boolean>((r) => { timer = setTimeout(() => r(false), ms); })]);
  clearTimeout(timer);
  return result;
}

/**
 * At start-up, before anything new is sent: every 'queued' iMessage left by the old process is marked not sent. Its pacer is gone, so it
 * would otherwise say 'queued' for ever. Not sent again: it may be hours old, and a send that died mid-flight may already have gone.
 * Returns how many were swept.
 */
export function sweepQueuedSends(store: Store, log?: (line: string) => void): number {
  let swept = 0;
  for (const s of store.list()) {
    let mine = 0;
    for (const m of s.outbox) {
      if (m.delivery?.status !== 'queued') continue;
      const { status: _queued, ...rest } = m.delivery;
      m.delivery = { ...rest, ok: false, error: QUEUED_LOST_ERROR };
      mine += 1;
    }
    if (mine > 0) { store.put(s); swept += mine; }
  }
  if (swept > 0) log?.(`start-up: ${swept} queued iMessage(s) from before the restart were not sent`);
  return swept;
}

/** R5-9: the send behind this delivery finished (sent, refused, or held back on purpose), not cut off before or during the provider call. */
function sendCompleted(d: OutboundMessage['delivery']): boolean {
  // (A 'queued' one swept at this start, sweepQueuedSends, is not an answer either: it never went.)
  return d !== undefined && d.status !== 'queued' && d.status !== 'sending' && d.error !== QUEUED_LOST_ERROR;
}

/**
 * At start-up: people whose last text came in under RECOVERY_WINDOW_MS ago and got no reply after it (the old process stopped mid-turn)
 * get TURN_FAILED once. Skipped: anyone paused or stopped, a text already recovered (flags.recoveredInboundId), and anyone whose last
 * text is older. Who gets it is decided (and claimed) synchronously, before the first await, so a caller that starts this before the
 * server listens decides on the old process's texts only. Sends one at a time; one failure never stops the rest. Returns how many were sent.
 */
export async function recoverMissedReplies(deps: Pick<Deps, 'store' | 'clock' | 'send' | 'log'>, o: { windowMs?: number } = {}): Promise<number> {
  const windowMs = o.windowMs ?? RECOVERY_WINDOW_MS;
  const now = deps.clock.now().getTime();
  const due: string[] = [];
  for (const s of deps.store.list()) {
    const p = s.profile;
    if (p.paused || p.stopped) continue;
    const last = s.inbox.at(-1);
    if (!last) continue;
    const at = Date.parse(last.at);
    if (!Number.isFinite(at) || now - at > windowMs || at > now) continue;
    if (s.flags.recoveredInboundId === last.id) continue;
    // Production readiness R5-9: only a message whose send completed counts as the answer. One recorded but never handed to the provider
    // (no delivery yet, or still 'queued' / 'sending' when the old process stopped) is not an answer the person got.
    if (s.outbox.some((m) => Date.parse(m.at) >= at && sendCompleted(m.delivery))) continue;
    s.flags.recoveredInboundId = last.id; // claimed before the send: a second restart never repeats it
    deps.store.put(s);
    due.push(p.userId);
  }
  let sent = 0;
  for (const userId of due) {
    try {
      await deps.send(userId, 'reply', TURN_FAILED);
      sent += 1;
      deps.log?.(`start-up: the "try that again" line went to ${maskUserId(userId)}, whose last text got no reply`);
    } catch (err) {
      deps.log?.(`start-up: the "try that again" line to ${maskUserId(userId)} failed (${errorName(err)})`);
    }
  }
  return sent;
}

// ---- hardening D6 (OPS-8): a stray rejection or throw ------------------------------------------------------------------------------
/** The part of `process` the crash handlers use (tests pass an EventEmitter). */
export interface CrashTarget {
  on(event: 'unhandledRejection', fn: (reason: unknown) => void): unknown;
  on(event: 'uncaughtException', fn: (err: unknown) => void): unknown;
}

/**
 * Hardening D6 (OPS-8): Node ends the process on an unhandled rejection. One stray promise (a detached timer, a provider SDK) would take
 * every person's replies down with it. Now:
 *  - an unhandled rejection is logged (its error name only: never a message, which could hold a person's words) and the process carries on;
 *  - an uncaught exception is logged the same way and then `onFatal` runs (the graceful shutdown, then exit 1): after a throw nobody
 *    caught, the process's state cannot be trusted, so it restarts (railway.json restarts it every time, not only ten times).
 */
export function installCrashHandlers(target: CrashTarget, o: { log: (line: string) => void; onFatal: () => void }): void {
  target.on('unhandledRejection', (reason) => {
    o.log(`unhandled rejection (${errorName(reason)}); carrying on`);
  });
  let fatal = false;
  target.on('uncaughtException', (err) => {
    o.log(`uncaught exception (${errorName(err)}); shutting down to restart`);
    if (fatal) return;
    fatal = true;
    o.onFatal();
  });
}
