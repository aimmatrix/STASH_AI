// Known-bugs fix (20 Nov 2026): an iMessage whose send to LoopMessage timed out was never tried again, so that message was lost.
//
// Why it was left: LoopMessage's send API takes no idempotency key, and a send that timed out may still have gone, so a blind second
// POST could deliver the same words twice ("a second text is worse than a lost one", timeout.ts).
//
// What makes one retry safe: every send now carries a `passthrough` tag, and LoopMessage "will send it alongside all webhooks
// associated with the outbound message" (docs.loopmessage.com, send-message, read 20 Nov 2026). So when LoopMessage HAS a message, a
// report about it (message_scheduled, message_sent, message_delivered, message_failed) comes back with our tag. After a timed-out send:
//   - a report with the tag arrives: LoopMessage has it. Recorded as sent (or failed, for message_failed). Never sent again.
//   - no report within the wait, AND reports are PROVEN to arrive on this server: LoopMessage never got it. Sent once more.
//   - reports are not proven: exactly as before (failed, not retried).
//
// PROVEN means: at least `minSeen` of our own tagged sends had an ACCEPTED report (message_scheduled or message_sent: the ones that
// come as soon as LoopMessage takes a message, phone on or off) since this process started, and no send LoopMessage answered OK to in
// the last 15 minutes is still without one after the wait. A delivered report alone proves nothing here: a phone that is off gives none,
// though LoopMessage holds the message. FAIL-SAFE: unsure whether the first send went means NOT retried.
//
// NOT verified against a live LoopMessage account (the docs only): if its webhooks do not carry the tag, or no accepted report is ever
// sent, `proven()` stays false and nothing changes from before. Counters (opsCounters): imessageReports (every tagged report),
// imessageReportsAccepted (the accepted kind, the only ones that arm the retry), imessageTimeoutConfirmed, imessageTimeoutRetried. The
// first report of each event name is logged once per process (the event name only), so the kind LoopMessage sends can be read.

/** How long a timed-out send waits for LoopMessage's report before it is taken as never received. */
export const CONFIRM_WAIT_MS = 20_000;
/** How many accepted reports must have been seen in this process before a missing one means anything. */
export const CONFIRM_MIN_SEEN = 3;
const KEEP_MS = 15 * 60 * 1000;
const TAG = 'stash:';
/** The reports that come when LoopMessage takes a message in (not when the phone gets it). */
const ACCEPTED_EVENTS = new Set(['message_scheduled', 'message_sent']);

/** Is this report the kind that comes as soon as LoopMessage takes a message in (the only kind that proves anything: see the top)? */
export function isAcceptedReport(event: string): boolean { return ACCEPTED_EVENTS.has(event); }

export interface LoopReport { messageId?: string; failed: boolean }

export function createLoopConfirm(o: { now?: () => number; waitMs?: number; minSeen?: number } = {}) {
  const now = o.now ?? Date.now;
  const waitMs = o.waitMs ?? CONFIRM_WAIT_MS;
  const minSeen = o.minSeen ?? CONFIRM_MIN_SEEN;
  /** tag -> the report seen for it. */
  const reports = new Map<string, LoopReport & { at: number }>();
  /** tag -> when LoopMessage answered OK to that send, until its accepted report arrives. */
  const awaiting = new Map<string, number>();
  const waiters = new Map<string, (r: LoopReport) => void>();
  let acceptedSeen = 0;
  const prune = (): void => {
    const cut = now() - KEEP_MS;
    for (const [k, v] of reports) if (v.at < cut) reports.delete(k);
    for (const [k, at] of awaiting) if (at < cut) awaiting.delete(k);
  };
  return {
    /** The tag one outbound message carries (its own id: unique, and nothing about the person). */
    tag(messageId: string): string { return `${TAG}${messageId}`.slice(0, 200); },
    /** LoopMessage answered OK to the send with this tag: its accepted report is now expected. */
    sent(tag: string): void { prune(); if (!reports.has(tag)) awaiting.set(tag, now()); },
    /** A webhook about one of our outbound messages. Anything without our tag is not ours and is left alone. */
    reported(event: string, tag: string | undefined, messageId?: string): boolean {
      if (!tag || !tag.startsWith(TAG)) return false;
      prune();
      const accepted = ACCEPTED_EVENTS.has(event);
      const r: LoopReport = { ...(messageId ? { messageId } : {}), failed: event === 'message_failed' };
      const had = reports.get(tag);
      // (A failed report after an accepted one is the newer truth; an accepted or delivered one never undoes a failed one.)
      if (!had || (r.failed && !had.failed)) reports.set(tag, { ...r, at: now() });
      if (accepted) { acceptedSeen += 1; awaiting.delete(tag); }
      const w = waiters.get(tag);
      if (w) { waiters.delete(tag); w(r); }
      return true;
    },
    /** Are LoopMessage's accepted reports proven to reach this server? (See the top of the file.) */
    proven(): boolean {
      prune();
      if (acceptedSeen < minSeen) return false;
      const t = now();
      for (const at of awaiting.values()) if (t - at > waitMs) return false;
      return true;
    },
    /** The report already in for this tag, if any. Never waits. */
    seen(tag: string): LoopReport | null {
      const had = reports.get(tag);
      return had ? { ...(had.messageId ? { messageId: had.messageId } : {}), failed: had.failed } : null;
    },
    /** The report for this tag: at once when it is already in, else when it arrives, else null after the wait. */
    wait(tag: string): Promise<LoopReport | null> {
      const had = reports.get(tag);
      if (had) return Promise.resolve({ ...(had.messageId ? { messageId: had.messageId } : {}), failed: had.failed });
      if (waitMs <= 0) return Promise.resolve(null);
      return new Promise((resolve) => {
        const timer = setTimeout(() => { waiters.delete(tag); resolve(null); }, waitMs);
        (timer as { unref?: () => void }).unref?.();
        waiters.set(tag, (r) => { clearTimeout(timer); resolve(r); });
      });
    },
  };
}

export type LoopConfirm = ReturnType<typeof createLoopConfirm>;

/** The one registry of the live server: the sender (transport/index.ts) and the webhook route (server/routes.ts) share it. */
let shared = createLoopConfirm();
export function loopConfirm(): LoopConfirm { return shared; }
/** A fresh registry (tests, and nothing else). */
export function resetLoopConfirm(o: Parameters<typeof createLoopConfirm>[0] = {}): LoopConfirm { shared = createLoopConfirm(o); return shared; }
