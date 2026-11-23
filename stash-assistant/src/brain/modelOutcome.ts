// Production readiness (23 Nov 2026, review R3-8): a way to tell "the model call failed" (a 429, a 5xx, a network failure, our own timeout)
// from "the model answered and the answer was not usable" (blocked, cut off, not JSON, an empty reply). Every adapter returns null for
// both, and the router then says "I'm not sure what you mean" either way.
//
// HOW: a caller wraps the model calls of one turn in `watchModelFailures(fn)`. Inside it, an adapter that gives up because the provider
// did not answer properly calls `noteModelFailure()`. AsyncLocalStorage carries the flag through every await, so two people's turns
// running at the same time never see each other's failures. Outside a watch, noting a failure does nothing.
//
// Today only the Gemini adapter (brain/gemini.ts) notes failures. Counts and flags only: never a text, a status body or an id.
import { AsyncLocalStorage } from 'node:async_hooks';

interface Watch { failed: number }
const WATCH = new AsyncLocalStorage<Watch>();

/** Called by an adapter when a provider request failed (no usable HTTP answer). Does nothing outside watchModelFailures. */
export function noteModelFailure(): void {
  const w = WATCH.getStore();
  if (w) w.failed += 1;
}

/**
 * Runs `fn` and reports how many model requests inside it failed (see the head of this file). `failed > 0` with a null answer means the
 * provider was in trouble, not that the text could not be understood.
 */
export async function watchModelFailures<T>(fn: () => Promise<T>): Promise<{ value: T; failed: number }> {
  const w: Watch = { failed: 0 };
  const value = await WATCH.run(w, fn);
  return { value, failed: w.failed };
}
