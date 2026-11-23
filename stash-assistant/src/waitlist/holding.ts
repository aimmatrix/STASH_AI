// Waitlist holding mode (task 8.9): before the beta opens, Stash keeps people informed at almost no cost.
//
//   - WAITLIST_MODE=1: every inbound text on WhatsApp or iMessage comes here instead of the brain (server/inbound.ts admitInbound gives
//     the door 'holding', server/routes.ts calls receive). No model, no onboarding, no account, no category labelling, no held sign-up
//     flush. The first text from a number gets WAITLIST_HOLDING once, ever, as free text on the same app; every later text gets nothing.
//     The same line goes to everyone, buyer or not, so the reply never shows whether a number is on the waitlist.
//   - npm run waitlist:welcome (scripts/waitlist-welcome.ts, runWelcome below): ONE welcome to every paid-waitlist buyer, once ever per
//     number. A dry run unless --send.
//
// The ledger is the store's meta (`StoreMeta.waitlist`, sealed with the rest of the meta in the SQLite store), one entry per number,
// keyed by a hash of the E.164 number, never the number itself.
//
// FAIL-SAFE (the safe direction is silence: never two welcomes, never two holding replies, never a model call in this mode):
//   - Each send is CLAIMED in the ledger before the provider is asked (no await in between), so two texts at once get one reply and a
//     re-run never sends twice.
//   - A definite refusal (the provider answered 4xx: certainly not sent) gives the claim back. A timeout, a 5xx or no answer KEEPS the
//     claim: the message may have reached the person, and a second one is worse than a lost one ('unsure', never retried).
//   - A user's sentence: STOP marks the number opted out and gets the ONE opt-out confirmation normal mode sends (hardening R6: carrier
//     rules expect it), with the split-link line when the person had a split page working; a number already opted out gets nothing.
//     The opt-out is saved before the provider is asked, and is itself the claim: a second STOP finds it opted out and gets nothing.
//   - "Delete my data" (owner decision, 11 Nov 2026) is ACTIONED in this mode, and a number that asked for it is opted out from that
//     moment, so it never gets a holding reply or a welcome afterwards:
//       a number with an account     the normal delete flow, and only that (server/inbound.ts receiveHoldingDelete -> brain/stop.ts): the
//                                    ask, DELETE inside the confirm window, the bank link ended, the subscription cancelled, removeUser,
//                                    the one confirmation. When the account is gone the ledger entry is cut down like the next line's.
//       a number with no account     everything the ledger holds about it is removed except the minimum needed never to text it again
//                                    (the hashed key and `optedOutAt`), and ONE short confirmation goes (WAITLIST_DELETED, free text: the
//                                    number has just texted). The cut-down entry is saved BEFORE the provider is asked, and it is itself
//                                    the claim: a second "delete my data" (or two at once) finds nothing left to delete and gets nothing.
import { createHash } from 'node:crypto';
import type { Clock, IsoTime, Store, UserState } from '../types';
import { normalisePhone } from '../store/store';
import { endSplitPages, isDeleteAskText, isOptOutInput, isStopText } from '../brain/stop';
import { maskPhone } from '../log';
import { isQuietHours } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { WAITLIST_DELETED, WAITLIST_HOLDING } from '../copy/waitlist';
import { optedOutHolding, stopSplitLinksLine } from '../copy/replies';
import { splitLinkLive } from '../split/token';
import { createPacer, loopConfig, sendIMessage } from '../transport/loopmessage';
import { sendWhatsApp, sendWhatsAppTemplate, twilioConfig, type SendResult } from '../transport/twilio';
import { templateLanguage, WAITLIST_WELCOME_TEMPLATE } from '../transport/templates';
import { coldGapMs } from '../transport';
import type { Buyer } from '../server/earlyAccessBuyers';

type Env = Record<string, string | undefined>;
export type WaitlistApp = 'whatsapp' | 'imessage';

/** WAITLIST_MODE=1 turns holding mode on. Anything else (unset included) is off: behaviour as before. */
export function waitlistMode(env: Env): boolean {
  return env.WAITLIST_MODE?.trim() === '1';
}

/**
 * LOOPMESSAGE_CAN_INITIATE=1: the LoopMessage sender has the paid "init conversations" option, so Stash may text an iMessage number
 * first. Unset: an iMessage welcome is not sent (cannot_initiate).
 */
export function canInitiateIMessage(env: Env): boolean {
  return env.LOOPMESSAGE_CAN_INITIATE?.trim() === '1';
}

const E164 = /^\+[1-9]\d{7,14}$/;

/** The ledger key for a number: a hash of its E.164 form (the number itself is never stored here). */
export function numberKey(phone: string): string {
  return createHash('sha256').update(`stash-waitlist/v1:${normalisePhone(phone)}`).digest('hex').slice(0, 32);
}

/** One number in the ledger. */
export interface WaitlistEntry {
  /** When the holding reply was claimed (set BEFORE the provider is asked). Set = no more holding replies to this number. */
  holdingRepliedAt?: IsoTime;
  /** 'claimed' while the provider is asked; then 'sent', or 'unsure' (a timeout, a 5xx or no answer: never retried), or 'refused'. */
  holding?: 'claimed' | 'sent' | 'unsure' | 'refused';
  /** When the welcome was claimed (set BEFORE the provider is asked). Set = never welcomed again. A definite failure clears it. */
  welcomedAt?: IsoTime;
  /** The last welcome result. 'failed', 'no_template' and 'cannot_initiate' leave welcomedAt unset, so a re-run tries again. */
  welcome?: 'claimed' | 'sent' | 'unsure' | 'failed' | 'no_template' | 'cannot_initiate';
  /**
   * When this number texted STOP (or asked to delete its data) in holding mode: nothing more is ever sent to it from here. After a
   * "delete my data" this is the ONLY field left in the entry (the minimum needed never to text the number again).
   */
  optedOutAt?: IsoTime;
}

const ledger = (store: Store): Record<string, WaitlistEntry> => store.getMeta().waitlist ?? {};

/** The entry for a number, if any. */
export function waitlistEntry(store: Store, phone: string): WaitlistEntry | undefined {
  return ledger(store)[numberKey(phone)];
}

/** Writes (merges) one entry, as a new object (getMeta is a shallow copy: never change the nested record in place). Can throw (a failed save). */
function writeEntry(store: Store, phone: string, patch: Partial<WaitlistEntry>): void {
  const all = { ...ledger(store) };
  const key = numberKey(phone);
  const next: WaitlistEntry = { ...all[key], ...patch };
  for (const k of Object.keys(next) as (keyof WaitlistEntry)[]) if (next[k] === undefined) delete next[k];
  all[key] = next;
  store.setMeta({ waitlist: all });
}

/**
 * "Delete my data" for the ledger: the number's entry becomes `{ optedOutAt }` and nothing else (the time it first opted out, else now).
 * Returns true when that removed something or opted the number out for the first time, false when the entry was already just that
 * (nothing left to delete: the caller then sends nothing). Can throw (a failed save).
 */
function scrubEntry(store: Store, phone: string, now: Date): boolean {
  const all = { ...ledger(store) };
  const key = numberKey(phone);
  const had = all[key];
  if (had?.optedOutAt && Object.keys(had).length === 1) return false;
  all[key] = { optedOutAt: had?.optedOutAt ?? now.toISOString() };
  store.setMeta({ waitlist: all });
  return true;
}

/**
 * Security run S3.3 (RECORD_RETENTION=1 only): a lapsed record of someone who texted STOP is removed, and this keeps the one thing STOP
 * needs never to text the number again: the number's ledger entry becomes `{ optedOutAt }` under its hashed key (the same cut-down entry
 * a "delete my data" leaves, PLAN 10.4). Called BEFORE the record goes (a crash between keeps both, never neither). Can throw (a failed save).
 */
export function keepOptOut(store: Store, phone: string, at: Date): void {
  if (!E164.test(normalisePhone(phone))) return; // no number to key: nothing could ever be sent to it anyway
  scrubEntry(store, phone, at);
}

/** Has this number opted out: STOP in holding mode, or an account that has stopped? */
export function waitlistOptedOut(store: Store, phone: string): boolean {
  return Boolean(waitlistEntry(store, phone)?.optedOutAt) || Boolean(store.findByPhone(phone)?.profile.stopped);
}

// ---- the holding reply -----------------------------------------------------------------------------------------------------------

/**
 * What became of one inbound text: 'replied' (the line went), 'already' (a reply was claimed before: nothing), 'opted_out' (it was STOP:
 * nothing, number marked), 'silent' (an opted-out number: nothing), 'ignored' (not a whole number, the app not set up, or the ledger
 * could not be saved: nothing), 'refused' (the provider said no: the claim is given back), 'unsure' (no answer: kept).
 * "Delete my data": 'deleted' (no account: the ledger entry was cut down and the one confirmation went, or could not be sent; the entry
 * stays cut down either way), 'account_deleted' (the account's delete flow removed the person), 'account_kept' (the account's delete flow
 * ran and the person is still there: the ask went, or they said no, or the request lapsed).
 */
export type HoldingOutcome = 'replied' | 'already' | 'opted_out' | 'silent' | 'ignored' | 'refused' | 'unsure' | 'deleted' | 'account_deleted' | 'account_kept';

export interface Holding {
  receive(i: { app: WaitlistApp; phone: string; text: string }): Promise<HoldingOutcome>;
}

/**
 * The account delete flow (server/inbound.ts receiveHoldingDelete, wired by server/index.ts through AppHandlers.holdingDelete): runs ONLY
 * the "delete my data" step of the brain for a number that has an account, and says whether the person was removed.
 */
export type AccountDelete = (i: { phone: string; text: string; channel: WaitlistApp }) => Promise<'deleted' | 'kept'>;

/**
 * The holding path. It sends straight to the provider (as server/routes.ts sendDoorLine does) because there is no account and none is
 * made, so the per-account sender has nothing to send for. Its gates are kept here instead: STOP and an opted-out number get nothing, and
 * the line is a reply to the text that just arrived, so the WhatsApp window is open and the iMessage number has just texted Stash.
 */
export function createHolding(o: {
  store: Store; clock: Clock; env: Env; fetchImpl?: typeof fetch; log?: (line: string) => void;
  /**
   * The delete flow for a number that has an account. Absent (a server built without it, older tests): such a number's "delete my data"
   * only opts it out and sends nothing, as before the owner's decision (FAIL-SAFE: never confirm a deletion that did not happen).
   */
  accountDelete?: AccountDelete;
}): Holding {
  const { store, clock, env, log } = o;
  const fetchImpl = o.fetchImpl ?? fetch;
  const say = (app: WaitlistApp, phone: string, what: string) => log?.(`waitlist holding on ${app} from ${maskPhone(phone)}: ${what}`);
  const optOut = (phone: string): void => {
    if (!waitlistEntry(store, phone)?.optedOutAt) writeEntry(store, phone, { optedOutAt: clock.now().toISOString() });
  };

  /** Everything up to the claim is synchronous: no await may come before the claim is saved. */
  /** Hardening R6: the STOP confirmation to send, set by decide (the split line only when a page of theirs was still working). */
  let stopLine = '';
  const decide = (i: { app: WaitlistApp; phone: string; text: string }): HoldingOutcome | 'go' | 'confirm_delete' | 'account_delete' | 'confirm_stop' => {
    const phone = normalisePhone(i.phone);
    if (!E164.test(phone)) return 'ignored';
    const account: UserState | undefined = store.findByPhone(phone);
    // A user's sentence. The number is never texted from here again after the one confirmation (hardening R6: as normal mode, one line).
    if (isStopText(i.text)) {
      // Already opted out (a second STOP, or a stopped account): nothing, as normal mode sends no second confirmation.
      const already = waitlistOptedOut(store, phone);
      const hadSplitLinks = (account?.splits ?? []).some((s) => splitLinkLive(s, clock.now()));
      optOut(phone); // THE CLAIM for the one confirmation: saved before anything is awaited
      if (account) {
        // An account made before holding mode: stopped as brain/stop.ts would.
        // STOP also ends a "delete my data" still waiting for its DELETE, as it does in the brain: nothing is deleted after a STOP.
        const awaited = account.flags.deleteAskedAt !== undefined;
        account.flags.deleteAskedAt = undefined;
        // Run 8 (owner question 139): every split request page of the person ends for good, as brain/stop.ts does on STOP.
        const pages = (account.splits ?? []).length > 0;
        if (pages) endSplitPages(account);
        if (!account.profile.stopped) {
          account.profile.stopped = true;
          account.profile.stoppedAt = clock.now().toISOString();
          account.profile.paused = true;
          account.flags.pausedNoticeSent = true;
          store.put(account);
        } else if (awaited || pages) {
          store.put(account);
        }
      }
      if (already || (i.app === 'whatsapp' ? !twilioConfig(env) : !loopConfig(env))) return 'opted_out';
      stopLine = hadSplitLinks ? `${optedOutHolding()} ${stopSplitLinksLine()}` : optedOutHolding(); // no "Text START": START is silent here
      return 'confirm_stop';
    }
    // "Delete my data" (see the top of this file). A number that asks is opted out from here on, whatever happens next (FAIL-SAFE: never
    // a holding reply or a welcome to a number that asked for deletion). The opt-out is saved before anything is awaited.
    if (account) {
      // The ask itself, or any text while its DELETE answer is awaited (a stopped account included: it is the person's own request).
      if (isDeleteAskText(i.text) || account.flags.deleteAskedAt) {
        try { optOut(phone); } catch { /* a ledger that cannot be saved never stops a person's own delete request */ }
        return o.accountDelete ? 'account_delete' : isDeleteAskText(i.text) ? 'opted_out' : 'silent';
      }
    } else if (isDeleteAskText(i.text)) {
      // No account: clear the messaging ledger NOW (also the claim for one confirmation). Payment/waitlist records are separate.
      if (!scrubEntry(store, phone, clock.now())) return 'silent'; // already just the opt-out: nothing left to delete, nothing sent
      return (i.app === 'whatsapp' ? twilioConfig(env) : loopConfig(env)) ? 'confirm_delete' : 'deleted';
    }
    if (waitlistOptedOut(store, phone)) return 'silent';
    if (account && isOptOutInput(account, i.text)) return 'silent';
    if (waitlistEntry(store, phone)?.holdingRepliedAt) return 'already';
    if (i.app === 'whatsapp' ? !twilioConfig(env) : !loopConfig(env)) return 'ignored';
    writeEntry(store, phone, { holdingRepliedAt: clock.now().toISOString(), holding: 'claimed' }); // THE CLAIM
    return 'go';
  };

  return {
    receive(i) {
      let d: ReturnType<typeof decide>;
      try {
        d = decide(i);
      } catch {
        say(i.app, i.phone, 'not sent, the ledger could not be saved');
        return Promise.resolve('ignored'); // FAIL-SAFE: no claim saved, nothing sent
      }
      const phone = normalisePhone(i.phone);
      if (d === 'confirm_stop') {
        // Hardening R6: the one STOP confirmation. The opt-out (the claim) is already saved; whatever the provider answers, it is never
        // sent again, and nothing else ever goes to the number from here.
        const line = stopLine;
        return (async (): Promise<HoldingOutcome> => {
          const r = i.app === 'whatsapp'
            ? await sendWhatsApp(twilioConfig(env)!, phone, line, fetchImpl)
            : await sendIMessage(loopConfig(env)!, phone, line, fetchImpl);
          say(i.app, phone, `opted out, confirmation ${r.ok ? 'sent' : `not sent (${r.code ?? 'error'})`}`);
          return 'opted_out';
        })();
      }
      if (d === 'account_delete') {
        // The brain's delete step only (never the rest of the brain, never a model). Its replies are its own; nothing else goes.
        return (async (): Promise<HoldingOutcome> => {
          const r = await o.accountDelete!({ phone, text: i.text, channel: i.app });
          if (r !== 'deleted') { say(i.app, phone, 'delete flow, the account is still there'); return 'account_kept'; }
          // The account is gone: the ledger keeps only what is needed never to text the number again.
          try { scrubEntry(store, phone, clock.now()); } catch { /* the opt-out saved before the flow ran still stands */ }
          say(i.app, phone, 'delete flow, the account was removed');
          return 'account_deleted';
        })();
      }
      if (d === 'confirm_delete') {
        // The one confirmation. Its claim (the cut-down entry) is already saved; whatever the provider answers, it is never sent again.
        return (async (): Promise<HoldingOutcome> => {
          const r = i.app === 'whatsapp'
            ? await sendWhatsApp(twilioConfig(env)!, phone, WAITLIST_DELETED, fetchImpl)
            : await sendIMessage(loopConfig(env)!, phone, WAITLIST_DELETED, fetchImpl);
          say(i.app, phone, `deleted, confirmation ${r.ok ? 'sent' : `not sent (${r.code ?? 'error'})`}`);
          return 'deleted';
        })();
      }
      if (d !== 'go') {
        if (d !== 'ignored') say(i.app, i.phone, d === 'already' ? 'nothing, already answered once' : d === 'deleted' ? 'deleted, no confirmation (the app is not set up)' : `nothing (${d.replace('_', ' ')})`);
        return Promise.resolve(d);
      }
      return (async (): Promise<HoldingOutcome> => {
        let r: SendResult;
        if (i.app === 'whatsapp') r = await sendWhatsApp(twilioConfig(env)!, phone, WAITLIST_HOLDING, fetchImpl);
        else r = await sendIMessage(loopConfig(env)!, phone, WAITLIST_HOLDING, fetchImpl);
        try {
          // "Delete my data" arrived while the provider was being asked: the entry was cut down, and nothing is written back into it.
          if (!waitlistEntry(store, phone)?.holdingRepliedAt) { say(i.app, phone, r.ok ? 'sent' : `not sent (${r.code ?? 'error'})`); return r.ok ? 'replied' : 'unsure'; }
          if (r.ok) { writeEntry(store, phone, { holding: 'sent' }); say(i.app, phone, 'sent'); return 'replied'; }
          if (r.refused) {
            // Certainly not sent: the claim is given back, so their next text may get the line.
            writeEntry(store, phone, { holding: 'refused', holdingRepliedAt: undefined });
            say(i.app, phone, `not sent (${r.code ?? 'refused'})`);
            return 'refused';
          }
          writeEntry(store, phone, { holding: 'unsure' });
        } catch { /* the claim stays saved: nothing more goes either way */ }
        say(i.app, phone, `unsure (${r.code ?? 'error'}), never tried again`);
        return 'unsure';
      })();
    },
  };
}

// ---- the welcome broadcast -------------------------------------------------------------------------------------------------------

/** What happened (or, in a dry run, would happen) to one buyer. */
export type WelcomeOutcome = 'sent' | 'already' | 'no_template' | 'cannot_initiate' | 'failed' | 'unsure' | 'quiet_hours' | 'skipped';
export const WELCOME_OUTCOMES: readonly WelcomeOutcome[] = ['sent', 'already', 'no_template', 'cannot_initiate', 'failed', 'unsure', 'quiet_hours', 'skipped'];

export interface WelcomeRow {
  /** The buyer's number, normalised (null when none). Never printed whole: welcomeReport masks it. */
  phone: string | null;
  email: string | null;
  app: WaitlistApp;
  outcome: WelcomeOutcome;
  /** For 'skipped' and 'failed': why, in a few plain words. */
  why?: string;
}

export interface WelcomeRun { send: boolean; rows: WelcomeRow[]; counts: Record<WelcomeOutcome, number> }

/**
 * The outcomes whose buyers were NOT reached and may be emailed instead (the CSV). 'unsure' is not here: the welcome may have arrived.
 * 'quiet_hours' is not here: a re-run after 08:00 sends it. Refunded and opted-out buyers are skipped and never listed.
 */
export const UNREACHED: ReadonlySet<WelcomeOutcome> = new Set(['no_template', 'cannot_initiate', 'failed']);
const NO_PHONE = 'no phone';

/**
 * One welcome per buyer, once ever per number. With `send` false (the default of the script) nothing is sent and nothing is saved: each
 * row says what would happen. With `send` true each send is claimed in the ledger first. Buyers go one at a time, in the list's order;
 * iMessages go through the 2-minute pacer (LoopMessage's spacing for numbers that have not texted recently).
 * For this broadcast the buyer list is the allow-list: ALLOWED_* is not read.
 */
export async function runWelcome(o: {
  buyers: readonly Buyer[]; store: Store; clock: Clock; env: Env; send: boolean;
  fetchImpl?: typeof fetch; pacer?: ReturnType<typeof createPacer>; log?: (line: string) => void;
}): Promise<WelcomeRun> {
  const { store, clock, env, send } = o;
  const fetchImpl = o.fetchImpl ?? fetch;
  const pacer = o.pacer ?? createPacer(coldGapMs(o.env)); // (R5-2: the same LOOPMESSAGE_COLD_GAP_MS setting as every cold iMessage)
  const seen = new Set<string>(); // the same number twice in the list (two purchases): one welcome
  const rows: WelcomeRow[] = [];

  /** The checks that are true at the moment of sending (run again inside the pacer, which may have waited). Null = go ahead. */
  const blocker = (phone: string): Pick<WelcomeRow, 'outcome' | 'why'> | null => {
    if (waitlistOptedOut(store, phone)) return { outcome: 'skipped', why: 'opted out' };
    if (waitlistEntry(store, phone)?.welcomedAt) return { outcome: 'already' };
    // Quiet hours are the person's own (21:30 to 08:00): nothing proactive goes. Nothing is saved, so a re-run in the day sends it.
    if (isQuietHours(clock.now(), timeZoneFor({ phone }))) return { outcome: 'quiet_hours' };
    return null;
  };
  /** The provider's answer, saved. A definite no gives the claim back; no answer keeps it (it may have arrived). */
  const settle = (phone: string, r: SendResult): Pick<WelcomeRow, 'outcome' | 'why'> => {
    if (r.ok) { writeEntry(store, phone, { welcome: 'sent' }); return { outcome: 'sent' }; }
    if (r.refused) { writeEntry(store, phone, { welcome: 'failed', welcomedAt: undefined }); return { outcome: 'failed', why: r.code ?? 'refused' }; }
    writeEntry(store, phone, { welcome: 'unsure' });
    return { outcome: 'unsure', why: r.code ?? 'no answer' };
  };
  const claim = (phone: string) => writeEntry(store, phone, { welcomedAt: clock.now().toISOString(), welcome: 'claimed' });

  for (const b of o.buyers) {
    const app: WaitlistApp = b.app ?? 'whatsapp';
    const row = (phone: string | null, r: Pick<WelcomeRow, 'outcome' | 'why'>): void => {
      rows.push({ phone, email: b.email, app, ...r });
      o.log?.(`waitlist welcome on ${app} to ${phone ? maskPhone(phone) : 'no number'}: ${send ? '' : 'dry run, '}${r.outcome}${r.why ? ` (${r.why})` : ''}`);
    };
    if (b.refunded) { row(b.phone ? normalisePhone(b.phone) : null, { outcome: 'skipped', why: 'refunded' }); continue; }
    const phone = b.phone ? normalisePhone(b.phone) : '';
    if (!E164.test(phone)) { row(null, { outcome: 'skipped', why: NO_PHONE }); continue; }
    if (seen.has(phone)) { row(phone, { outcome: 'already', why: 'listed twice' }); continue; }
    seen.add(phone);
    const early = blocker(phone);
    if (early) { row(phone, early); continue; }

    if (app === 'whatsapp') {
      const sid = WAITLIST_WELCOME_TEMPLATE.sid(env, templateLanguage(phone));
      if (!sid) { if (send) writeEntry(store, phone, { welcome: 'no_template' }); row(phone, { outcome: 'no_template' }); continue; }
      const cfg = twilioConfig(env);
      if (!cfg) { row(phone, { outcome: 'failed', why: 'Twilio not set up' }); continue; }
      if (!send) { row(phone, { outcome: 'sent' }); continue; }
      claim(phone); // before the await
      row(phone, settle(phone, await sendWhatsAppTemplate(cfg, phone, sid, [], fetchImpl)));
      continue;
    }

    if (!canInitiateIMessage(env)) { if (send) writeEntry(store, phone, { welcome: 'cannot_initiate' }); row(phone, { outcome: 'cannot_initiate' }); continue; }
    const cfg = loopConfig(env);
    if (!cfg) { row(phone, { outcome: 'failed', why: 'LoopMessage not set up' }); continue; }
    if (!send) { row(phone, { outcome: 'sent' }); continue; }
    row(phone, await pacer.run(async () => {
      const late = blocker(phone); // the pacer may have waited two minutes: STOP, quiet hours
      if (late) return late;
      claim(phone); // before the await
      return settle(phone, await sendIMessage(cfg, phone, WAITLIST_WELCOME_TEMPLATE.body, fetchImpl));
    }));
  }

  const counts = Object.fromEntries(WELCOME_OUTCOMES.map((k) => [k, 0])) as Record<WelcomeOutcome, number>;
  for (const r of rows) counts[r.outcome] += 1;
  return { send, rows, counts };
}

/** What the script prints: one line per buyer (number masked, no email) and the counts. A dry run says "would send". */
export function welcomeReport(run: WelcomeRun): string {
  const label = (r: WelcomeRow) => (r.outcome === 'sent' && !run.send ? 'would send' : r.outcome.replace('_', ' '));
  const lines = run.rows.map((r) => `${r.phone ? maskPhone(r.phone) : '(no number)'}  ${r.app}  ${label(r)}${r.why ? ` (${r.why})` : ''}`);
  const counts = WELCOME_OUTCOMES.map((k) => `${k === 'sent' && !run.send ? 'would send' : k} ${run.counts[k]}`).join(', ');
  return [run.send ? 'Waitlist welcome: SENT' : 'Waitlist welcome: DRY RUN, nothing sent (add --send to send)', ...lines, counts].join('\n');
}

/**
 * The buyers who were NOT reached, for the owner to email: email and why, never a phone number. Buyers with no number count as not
 * reached; refunded, opted-out, sent, already welcomed, unsure and quiet-hours buyers are left out. One row per email.
 */
export function unreachedCsv(run: WelcomeRun): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const out = new Map<string, string>();
  for (const r of run.rows) {
    const reached = !(UNREACHED.has(r.outcome) || (r.outcome === 'skipped' && r.why === NO_PHONE));
    if (reached || !r.email || out.has(r.email)) continue;
    out.set(r.email, r.outcome === 'skipped' ? NO_PHONE : r.outcome);
  }
  return ['email,reason', ...[...out].map(([e, why]) => `${esc(e)},${esc(why)}`)].join('\n') + '\n';
}
