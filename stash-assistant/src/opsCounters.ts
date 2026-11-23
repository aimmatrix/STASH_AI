// Hardening D4 / D7 (OPS-3, OPS-9, OPS-13): in-process counters the owner can read on the detailed health view (HEALTH_SECRET) and in
// one summary line a day. Counts only: never a person, a number, a text or an id. They start at 0 with each process.
//
// The names are fixed here so a typo cannot start a new counter nobody reads.
export const OPS_COUNTERS = [
  'turns', 'turnsFailed', 'turnMsTotal', 'turnMsMax',
  'modelCalls', 'modelNulls', 'modelBreakerSkips',
  'sends', 'sendFailures', 'sendRetries',
  'rateLimited',
  'ticks', 'tickMsTotal', 'tickMsMax', 'tickUserTimeouts',
  'backups', 'backupFailures',
  // Transport quality push: a text dropped as the same as the one before (server/dedupe.ts), a reply not sent twice (transport/index.ts),
  // a person's tapback on a Stash message recorded (server/routes.ts). Counts only.
  'duplicateTexts', 'duplicateReplies', 'tapbacksIn',
  // Gemini answers not used (brain/gemini.ts geminiAnswerText): a blocked prompt or no candidate, an answer cut off at maxOutputTokens,
  // one stopped for any other reason (SAFETY, RECITATION, ...); and a 400 that sent the safety net's plain second request.
  'modelBlocked', 'modelCutOff', 'modelStopped', 'modelRetries',
  // Known-bugs fix (20 Nov 2026, transport/loopConfirm.ts): LoopMessage's reports on our own sends that carried our tag; a timed-out
  // iMessage send its report then confirmed (kept, not sent again); a timed-out send with no report that was sent once more.
  // (imessageReportsAccepted: the reports that came when LoopMessage took the message in, message_scheduled or message_sent. Only these
  // arm the retry; a server that only ever sees delivered reports never retries.)
  'imessageReports', 'imessageReportsAccepted', 'imessageTimeoutConfirmed', 'imessageTimeoutRetried',
  // Production readiness (23 Nov 2026): a daily backup that could not be copied off the volume (store/offsite.ts); a bank consent that ended
  // (counted where the sync sees it); a model call sent once more after a 429, a 5xx or no answer (brain/gemini.ts).
  'offsiteBackups', 'offsiteBackupFailures', 'consentEnded', 'modelRetriesTransient',
  'bankSyncFailures', // R6-3 (Builder B): a daily bank read that failed (scheduler.ts bankFeed; retried once at 18:00 the same day)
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

/** Hardening D7: the hour (UTC) of the one summary line a day. */
export const DAILY_SUMMARY_HOUR_UTC = 8;

/** The counters as one plain line (counts and milliseconds only). */
export function summaryLine(c: Record<OpsCounter, number> = opsCounts()): string {
  const avg = (total: number, n: number) => (n > 0 ? Math.round(total / n) : 0);
  return `daily summary (since start): turns ${c.turns} (${c.turnsFailed} failed, avg ${avg(c.turnMsTotal, c.turns)} ms, max ${c.turnMsMax} ms), `
    + `model calls ${c.modelCalls} (${c.modelNulls} no answer, ${c.modelBreakerSkips} skipped by the breaker, ${c.modelBlocked} blocked, `
    + `${c.modelCutOff} cut off, ${c.modelStopped} stopped early, ${c.modelRetries} retried after a 400), `
    + `sends ${c.sends} (${c.sendFailures} failed, ${c.sendRetries} retried), rate-limited ${c.rateLimited}, `
    + `ticks ${c.ticks} (avg ${avg(c.tickMsTotal, c.ticks)} ms, max ${c.tickMsMax} ms), backups ${c.backups} (${c.backupFailures} failed), `
    + `duplicate texts ${c.duplicateTexts}, duplicate replies held back ${c.duplicateReplies}, tapbacks ${c.tapbacksIn}, `
    + `imessage reports ${c.imessageReports} (${c.imessageReportsAccepted} on acceptance, ${c.imessageTimeoutConfirmed} timed-out sends confirmed, ${c.imessageTimeoutRetried} sent again), `
    + `off-box backups ${c.offsiteBackups} (${c.offsiteBackupFailures} failed), bank reads failed ${c.bankSyncFailures}, bank consents ended ${c.consentEnded}, model calls retried after a 429/5xx/no answer ${c.modelRetriesTransient}`;
}

/** Hardening D7 (OPS-9): logs summaryLine() once a UTC day, at the first call at or after DAILY_SUMMARY_HOUR_UTC. */
export function createDailySummary(log: (line: string) => void): { run(now: Date): boolean } {
  let lastDay: string | null = null;
  return {
    run(now) {
      if (now.getUTCHours() < DAILY_SUMMARY_HOUR_UTC) return false;
      const day = now.toISOString().slice(0, 10);
      if (day === lastDay) return false;
      lastDay = day;
      log(summaryLine());
      return true;
    },
  };
}
