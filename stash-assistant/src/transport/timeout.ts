// A time limit for one send to a provider (Twilio, LoopMessage), Phase 3 task 3.3.
//
// Why a race and not only an AbortSignal: a real fetch honours the signal, but a provider client, a proxy or a test double may not,
// and one send that never answers must not hold a person's queue (the iMessage pacer, a flush of held messages) for ever. The call
// is abandoned when the time is up (and told to stop where it can). A send that timed out is recorded as FAILED and is never retried
// by the code that sent it: it may have reached the person, and a second text is worse than a lost one.

/** One send is given up on after this long (the webhook wait cap is the same 10 seconds; the providers' own limit is 15). */
export const SEND_TIMEOUT_MS = 10_000;

export class SendTimeoutError extends Error {
  constructor(readonly ms: number) {
    super(`timed out after ${ms / 1000} seconds`);
    this.name = 'SendTimeoutError';
  }
}

/** Whether a thrown value means "the send ran out of time" (ours, or a fetch aborted by our signal). */
export function isTimeout(err: unknown): boolean {
  return err instanceof SendTimeoutError || (err instanceof Error && err.name === 'AbortError');
}

/** Run `work` with a signal that is aborted, and a rejection that wins the race, after `ms`. */
export async function withSendTimeout<T>(work: (signal: AbortSignal) => Promise<T>, ms = SEND_TIMEOUT_MS): Promise<T> {
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(new SendTimeoutError(ms)); ctrl.abort(); }, ms);
  });
  const call = work(ctrl.signal);
  call.catch(() => {}); // a call abandoned here that fails later is not an unhandled rejection
  try {
    return await Promise.race([call, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Error codes that mean the request never reached the provider: no connection was made, so nothing can have been sent. */
const NEVER_REACHED = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

/**
 * True only when the send provably never reached the provider (DNS failure, connection refused, no route, connect timeout). A reset or
 * an aborted request mid-way, and any HTTP answer at all (a 5xx included: the provider may have created the message before failing), are
 * NOT this, because the message may have gone and a second POST would send it twice (PR #333 review). Only this is ever retried.
 */
export function neverReached(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e && depth < 4; e = (e as { cause?: unknown }).cause, depth += 1) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && NEVER_REACHED.has(code)) return true;
  }
  return false;
}
