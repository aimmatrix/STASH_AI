// Hardening D4 / D7 (OPS-3, OPS-9, OPS-13): in-process counters the owner can read on the detailed health view (HEALTH_SECRET) and in
// one summary line a day. Counts only: never a person, a number, a text or an id. They start at 0 with each process.
//
// The names are fixed here so a typo cannot start a new counter nobody reads.
export const OPS_COUNTERS = [
  'turns', 'turnsFailed', 'turnMsTotal', 'turnMsMax',
  'modelCalls', 'modelNulls', 'modelBreakerSkips',
  'sends', 'sendFailures', 'sendRetries',
  'rateLimited',
  'ticks', 'tickMsTotal', 'tickMsMax',
  'backups', 'backupFailures',
] as const;
export type OpsCounter = typeof OPS_COUNTERS[number];

const zero = (): Record<OpsCounter, number> => Object.fromEntries(OPS_COUNTERS.map((k) => [k, 0])) as Record<OpsCounter, number>;
let counts = zero();

/** Adds `by` (default 1) to a counter. */
export function countOp(name: OpsCounter, by = 1): void {
  counts[name] += by;
}

/** Keeps the largest value seen (the *Max counters). */
export function maxOp(name: OpsCounter, value: number): void {
  if (value > counts[name]) counts[name] = value;
}

/** A copy of every counter. */
export function opsCounts(): Record<OpsCounter, number> {
  return { ...counts };
}

/** Back to 0 (tests, and nothing else). */
export function resetOpsCounts(): void {
  counts = zero();
}
