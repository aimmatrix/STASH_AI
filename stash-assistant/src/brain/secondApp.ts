// Security review, 5 Dec 2026 (SECOND_APP_NOTICE_ENABLED=1; unset, nothing here runs and nothing is written).
//
// A number that has only ever texted Stash on one app (say WhatsApp) texts for the first time on the other (iMessage). That is nearly
// always the same person on a new phone. It is also what it looks like when a number has moved to someone else (a SIM swap, a recycled
// number) and the new holder texts in. The person on the FIRST app is the one who can tell the difference, so they are told there, once:
// "Your number just texted Stash on iMessage for the first time. If that was you, there's nothing to do. If it wasn't, email support."
// The owner gets one `security:` line (the first in the hour; counts only, no person).
//
// A notice only: nothing is held or refused because of it (money still needs its own checks: the pay link, Face ID, the scam hold).
// LIMIT: when the first app is WhatsApp and they last texted there more than 24 hours ago, WhatsApp does not let the notice through
// (the sender's ordinary window rule; no template is spent on it). The owner's line is still written.
//
// FAIL-SAFE: nothing here can throw into the turn; a notice that could not be sent is not tried again.
import { secondAppNotice } from '../copy/security';
import { errorName, maskUserId } from '../log';
import { noteSecondAppFirstText } from '../server/securityCounters';
import { secondAppNoticeOn } from '../transport/trust';
import type { Deps } from '../types';

/** How far back in the inbox the first text on the new app is looked for (a retry or a second text can land before the turn runs). */
const LOOK_BACK = 5;

/**
 * Call right after the inbound text is recorded (transport/outbox.ts recordInbound marks a first text on a second app). Tells the person
 * on their first app, once per app. Not part of the turn's replies: it goes to the other app.
 */
export function tellFirstAppOfSecond(deps: Deps, userId: string): Promise<void> | null {
  // Not async, and null when there is nothing to say: the turn then runs exactly as it did before this file existed (no extra wait).
  try {
    if (!secondAppNoticeOn()) return null;
    const state = deps.store.get(userId);
    if (!state) return null;
    const first = state.inbox.slice(-LOOK_BACK).reverse().find((m) => m.secondApp);
    if (!first || !first.secondApp || (first.channel !== 'whatsapp' && first.channel !== 'imessage')) return null;
    if (state.flags.secondAppNotice?.app === first.channel) return null; // told already (a retry, or their next text before this turn ran)
    // Marked BEFORE the send: a send that fails is never tried again on every later text.
    state.flags.secondAppNotice = { app: first.channel, at: deps.clock.now().toISOString() };
    deps.store.put(state);
    noteSecondAppFirstText();
    const failed = (err: unknown) => { deps.log?.(`second app: the notice was not sent (${errorName(err)}) for ${maskUserId(userId)}`); };
    return Promise.resolve(deps.send(userId, 'system', secondAppNotice(first.channel), { channel: first.secondApp })).then(() => undefined, failed);
  } catch (err) {
    deps.log?.(`second app: the notice was not sent (${errorName(err)}) for ${maskUserId(userId)}`);
    return null;
  }
}
