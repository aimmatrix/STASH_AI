// Run 8 task 18.1 (owner question 144): Stash Assistant works only with a linked bank. BANK_REQUIRED=1 only (features.ts bankRequiredOn):
// unset (or '0', 'true', ' 1', anything but exactly '1') every function here returns null / false and changes nothing, so the service is
// exactly as before.
//
// Where a person stands (bankStanding):
//   - linked:   a bank is linked and being read (or the demo bank / a demo persona in the simulator). Nothing changes.
//   - unlinked: signed up, no bank yet. Every message gets the link step (brain/linking.ts linkingReply), except STOP, "delete my data"
//               (both answered before the router, brain/stop.ts), CANCEL / BILLING and the trial's pay link (brain/billingText.ts,
//               brain/trial.ts, both before this hook) and HELP (one line here).
//   - grace:    the link stopped working because of the person's CONSENT (the bank asks them to approve again, about every 90 days in the
//               UK; they changed a password; they removed Stash at the bank): bank/sync.ts marks that 'needs_relink'. For days 1 to
//               RELINK_GRACE_DAYS (7) from the read that judged the consent ended, Stash keeps answering from the last figures it read
//               plus anything they type, and an answer that states Stash's figures (the day, the week, the bills) says their day
//               ("as of Tuesday"). One line a day asks them to link again,
//               with the link (bankRequiredTick, from the scheduler's 13:00 bank slot, through the existing one re-link part).
//   - locked:   after the grace period: only the re-link step (every message gets the link), STOP, delete, help and paying. Nothing
//               proactive goes (the scheduler asks lockedOut; a billing note that falls due is settled, never sent later).
// A provider or bank OUTAGE never starts the clock: bank/sync.ts leaves the status 'ok' for a SyncError (the next sync tries again), so
// there is no grace day to count. A successful re-link at any point (bank/sync.ts completeRelink) replaces the bank record with a fresh
// one (no graceFrom), lands the missed days from the provider's history (de-duplicated), and everything works again.
// Where the provider says when a consent will end (LinkedBank.consentExpiresAt, kept as BankSync.consentExpiresAt), Stash asks for the
// re-approval REAPPROVE_WARN_DAYS before, once (bankRequiredTick), through the same re-link part and the same /link/<token> page.
//
// BILLING: run 9 task 22.1: once locked, collection is paused with no end (billing/bankPause.ts syncBankPause) and resumed when the lock
// lifts. The lock message says payments are paused ONLY when the provider accepted the pause (sub.bankPause.pausedAt); otherwise a paying
// person is told plainly that their subscription is still on and how to manage it (BILLING). The grace days change nothing.
//
// FAIL-SAFE (a user's sentence): the gate reads only whether the WHOLE message is a help word; everything else gets the link step. It never
// stores, logs or sends on what they wrote.
import type { BankSync, IsoDay, OutboundKind, UserState } from '../types';
import { bankRequiredOn, relinkGraceDays } from '../features';
import { banksOf, multiBankOn } from '../bank/banks';
import { consentWarnOn, renewsInPlace, RENEW_ASK_DAYS } from '../bank/consent';
import * as bc from '../copy/banks';
import { addDays, diffDays, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { settleBillingNotes, subscriptionAccess } from '../billing/subscription';
import { bankPauseHeld } from '../billing/bankPause';
import * as lc from '../copy/linking';
import { newToken } from './identity';
import { normaliseText } from './rules';

type Env = Record<string, string | undefined>;

/** The provider's consent end is this close (or closer): Stash asks for the re-approval now, once. */
export const REAPPROVE_WARN_DAYS = 7;

export type BankStanding =
  | { kind: 'linked' }
  | { kind: 'unlinked' }
  /** `day` counts from 1 (the day of the first failed read); `daysLeft` counts today. `asOf`: the day of the last figures, if known. */
  | { kind: 'grace'; day: number; daysLeft: number; asOf: IsoDay | null }
  | { kind: 'locked'; asOf: IsoDay | null };

const localDay = (iso: string, state: UserState): IsoDay => toLocalIsoDay(new Date(iso), timeZoneFor(state.profile));

/**
 * Has this person a bank Stash can read (or could, before it broke)? A real bank (state.bank), a finished link (the demo bank leaves no
 * state.bank, only linkedAt), or a simulator persona whose feed is the demo bank (no website sign-up, so no onboarding).
 */
export function bankLinkedForGate(state: UserState, env: Env = process.env): boolean {
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): they removed their last bank, so there is none until they link one.
  if (multiBankOn(env) && state.bankRemovedAt && banksOf(state).length === 0) return false;
  return !!state.bank || !!state.onboarding?.linkedAt || (!state.onboarding && state.profile.personaId !== 'bank');
}

/**
 * The first day of the grace period: the stored one, else the day the consent was JUDGED ended (used once by noteBroken, and by a read
 * before it ran). Both the re-link token's time and the re-link text's time are set at or after that moment for THIS break (consentEnded
 * and adoptEarlyLink make a fresh token and clear the send time), so the earlier of the two, or today, is used: never earlier than the
 * judgement (a later token renewal can only make the start later, the lenient side). Review round 1 (finding 3): never the first
 * "not found" day (accountsGoneSince): sync.ts judges the consent ended only ACCOUNTS_GONE_DAYS later, and those days may be the
 * provider's fault, so dating the clock from them would cut the grace short.
 */
function graceStart(state: UserState, bank: BankSync, today: IsoDay): IsoDay {
  if (bank.graceFrom) return bank.graceFrom;
  let from = today;
  for (const t of [bank.relinkTokenAt, bank.relinkSentAt]) {
    if (!t || !Number.isFinite(Date.parse(t))) continue;
    const d = localDay(t, state);
    if (d < from) from = d;
  }
  return from;
}

/** The day of the last figures the bank gave: the last good sync, else the day they linked. */
function lastFiguresDay(state: UserState, bank: BankSync | undefined = state.bank): IsoDay | null {
  if (bank?.lastSyncDay) return bank.lastSyncDay;
  const linkedAt = bank && bank !== state.bank ? bank.linkedAt : state.onboarding?.linkedAt;
  return linkedAt && Number.isFinite(Date.parse(linkedAt)) ? localDay(linkedAt, state) : null;
}

/** Where this person stands (see the top of the file). Pure: it reads, never writes. With the flag unset: always 'linked'. */
export function bankStanding(state: UserState, now: Date, env: Env = process.env): BankStanding {
  if (!bankRequiredOn(env)) return { kind: 'linked' };
  if (!bankLinkedForGate(state, env)) return { kind: 'unlinked' };
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): the worst of their banks (worstBank). Unset: state.bank, as before.
  const bank = multiBankOn(env) ? worstBank(state, now, env) : state.bank;
  return standingOf(state, bank, now, env);
}

/** Where one bank record stands: 'linked' unless its consent ended; then its own grace days from its own break, then 'locked'. */
function standingOf(state: UserState, bank: BankSync | undefined, now: Date, env: Env): BankStanding {
  if (!bank || bank.status !== 'needs_relink') return { kind: 'linked' };
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  const day = diffDays(graceStart(state, bank, today), today) + 1;
  const grace = relinkGraceDays(env);
  const asOf = lastFiguresDay(state, bank);
  return day <= grace ? { kind: 'grace', day, daysLeft: grace - day + 1, asOf } : { kind: 'locked', asOf };
}

/**
 * Run 9 task 21.1 (MULTI_BANK_ENABLED=1): the bank whose standing is the worst. A locked one first (the person is locked until they
 * reconnect it or remove it), else the broken one with the fewest grace days left (each broken bank counts its own 7 days), else the
 * first bank (all working: 'linked'). Removing the broken bank leaves only working ones, so the lock lifts.
 */
export function worstBank(state: UserState, now: Date, env: Env = process.env): BankSync | undefined {
  let worst: BankSync | undefined;
  let worstRank = -1;
  for (const b of banksOf(state)) {
    const s = standingOf(state, b, now, env);
    const rank = s.kind === 'locked' ? 1_000_000 : s.kind === 'grace' ? 1_000 - s.daysLeft : -1;
    if (rank > worstRank) { worst = b; worstRank = rank; }
  }
  return worstRank >= 0 ? worst : state.bank;
}

/** After the grace period (the scheduler sends nothing proactive then). False with the flag unset. */
export function bankLocked(state: UserState, now: Date, env: Env = process.env): boolean {
  return bankStanding(state, now, env).kind === 'locked';
}

/**
 * Run 9 task 20.3 (R4): THE scheduler's one lock check (fireSlot, liveFor and sendProactive all ask this, nothing else). True while the
 * person is locked out (bankStanding 'locked'): nothing proactive goes but a re-link part. A billing note that falls due meanwhile is
 * SETTLED here (marked told, never sent later), the same way STOP settles them (brain/stop.ts clearOwed: settleBillingNotes). False and
 * no change with BANK_REQUIRED unset (bankStanding is then always 'linked'). Inbound replies never ask this.
 */
export function lockedOut(state: UserState, now: Date, env: Env = process.env): boolean {
  if (!bankLocked(state, now, env)) return false;
  settleBillingNotes(state.profile, now);
  return true;
}

/** Records the first day of the grace period the first time a broken consent is seen. True when the state changed. */
export function noteBroken(state: UserState, now: Date, env: Env = process.env): boolean {
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1): every broken bank starts its own grace period.
  if (multiBankOn(env)) return banksOf(state).map((b) => noteBrokenOne(state, b, now, env)).some(Boolean);
  return noteBrokenOne(state, state.bank, now, env);
}

function noteBrokenOne(state: UserState, bank: BankSync | undefined, now: Date, env: Env): boolean {
  if (!bankRequiredOn(env) || !bank || bank.status !== 'needs_relink' || bank.graceFrom) return false;
  bank.graceFrom = graceStart(state, bank, toLocalIsoDay(now, timeZoneFor(state.profile)));
  return true;
}

/**
 * A re-approval asked ahead of the provider's end date, on a link that still works. Run 9 task 21.2: also with CONSENT_WARN_ENABLED=1
 * (the warning then works without BANK_REQUIRED, and for an estimated end date).
 */
export function reapproving(bank: BankSync | undefined, env: Env = process.env): boolean {
  return (bankRequiredOn(env) || consentWarnOn(env)) && bank?.status === 'ok' && !!bank.reapproveAskedAt;
}

/** The re-approval ask: "by" the provider's own day, or (run 9 task 21.2, an estimate) "around" it. */
function reapproveText(state: UserState, bank: BankSync, url: string): string {
  const endDay = localDay(bank.consentExpiresAt!, state);
  // 3 Dec 2026 (owner): a Fena link is kept going with a reply (brain/fenaRenew.ts), never a trip to the bank. The link stays live
  // behind it (a WhatsApp template still carries it), but the text asks for one thing only.
  if (renewsInPlace(bank.provider) && !bank.consentEstimated) return lc.renewAsk(bank.institution?.trim() || 'bank', endDay);
  return bank.consentEstimated ? bc.reapproveAskAround(url, endDay) : lc.reapproveAsk(url, endDay);
}

/** True when this person pays now (a live subscription that will charge again), so a lock-out says it plainly. Founders and trials: no. */
function paying(state: UserState, now: Date): boolean {
  const a = subscriptionAccess(state.profile, now);
  return a.state === 'active' || a.state === 'past_due';
}

/** Run 9 task 22.1: the provider accepted a bank-lock pause (billing/bankPause.ts), so the lock message may say payments are paused. */
function pausedForLock(state: UserState): boolean {
  return bankPauseHeld(state.profile.subscription);
}

const HELP_RE = /^(?:help|menu|commands|options|what can you do|how does this work|what is this|help me|\?)$/;

export type BankGate =
  /** Say this and stop. */
  | { reply: string; kind: OutboundKind }
  /** Not linked yet: the link step answers (brain/linking.ts linkingReply). */
  | { linkStep: true }
  /** In the grace period: route as usual; the first reply with a figure says "as of <asOf>". */
  | { asOf: string | null };

/**
 * The router's hook (one line, after STOP / delete, CANCEL / BILLING and the trial's pay link, before everything else). Null = carry on
 * exactly as before (always, with the flag unset). `relinkUrl` makes the re-link link (brain/linking.ts relinkUrl: it renews a token
 * that is nearly expired). It may write the state: the grace start (noteBroken), and the re-link link's send time once it goes.
 */
export function bankRequiredTurn(state: UserState, raw: string, ctx: { now: Date; relinkUrl: (bank?: BankSync) => string }, env: Env = process.env): BankGate | null {
  if (!bankRequiredOn(env)) return null;
  noteBroken(state, ctx.now, env);
  const s = bankStanding(state, ctx.now, env);
  const help = HELP_RE.test(normaliseText(raw));
  const today = toLocalIsoDay(ctx.now, timeZoneFor(state.profile));
  switch (s.kind) {
    case 'linked': return null;
    case 'unlinked': return help ? { reply: lc.bankRequiredHelp(), kind: 'reply' } : { linkStep: true };
    case 'grace': return { asOf: s.asOf ? lc.asOfDay(s.asOf, today) : null };
    case 'locked': {
      if (help) return { reply: lc.relinkLockedHelp(), kind: 'reply' };
      // Run 9 task 21.1 (MULTI_BANK_ENABLED=1): the locked bank's own link. Unset: state.bank, as before.
      const bank = multiBankOn(env) ? worstBank(state, ctx.now, env)! : state.bank!;
      bank.relinkOwed = false;
      bank.relinkSentAt = ctx.now.toISOString();
      return { reply: lc.relinkLocked(multiBankOn(env) ? ctx.relinkUrl(bank) : ctx.relinkUrl(), { asOf: s.asOf ? lc.asOfDay(s.asOf, today) : null, paying: paying(state, ctx.now), paused: pausedForLock(state) }), kind: 'link' };
    }
  }
}

/**
 * Does this reply give Stash's own figures? Review round 1 (finding 4): the router asks this only for the answers that state figures
 * read from the bank (the day, the week, the bills, "how did you work that out": router.ts FIGURE_ANSWERS), and only a plain reply: never
 * a question, never a proactive message. Then a grace-period reply says the figures' day.
 */
const FIGURE_RE = /[£₦]\s?\d/;
export function givesFigure(text: string): boolean {
  return FIGURE_RE.test(text) && !text.includes('?');
}

/**
 * The re-link text while BANK_REQUIRED=1 (brain/linking.ts relinkMessage): the grace line with the days left, the locked line, or the
 * re-approval ask. Null = the text as before (the flag is unset, or none of these applies).
 */
export function bankRequiredRelinkText(state: UserState, now: Date, url: string, env: Env = process.env, bank: BankSync | undefined = state.bank): string | null {
  // Run 9 task 21.2: the re-approval ask also with CONSENT_WARN_ENABLED=1 alone (reapproving is false with both switches unset).
  if (reapproving(bank, env) && bank!.consentExpiresAt) return reapproveText(state, bank!, url);
  if (!bankRequiredOn(env)) return null;
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1): this bank's own grace days. Unset: the person's standing (state.bank), as before.
  const s = multiBankOn(env) ? (bankLinkedForGate(state, env) ? standingOf(state, bank, now, env) : { kind: 'unlinked' as const }) : bankStanding(state, now, env);
  const asOf = s.kind === 'grace' || s.kind === 'locked' ? (s.asOf ? lc.asOfDay(s.asOf, today) : null) : null;
  // Review round 1 (finding 5): linked before live sync existed ('upgrade'): their own "link once more" text in the grace period.
  if (s.kind === 'grace') return bank?.relinkReason === 'upgrade' ? null : lc.relinkGraceAsk(url, { asOf, daysLeft: s.daysLeft });
  if (s.kind === 'locked') return lc.relinkLocked(url, { asOf, paying: paying(state, now), paused: pausedForLock(state) });
  return null;
}

/**
 * The scheduler's hook (13:00 bank slot, after the sync). False and no change with the flag unset. With it:
 *  - a broken consent: the grace start is recorded; on each grace day whose re-link line has not gone yet (relinkSentAt is another day)
 *    the line is owed again (BankSync.relinkOwed), so the existing re-link part sends ONE a day under the daily rule;
 *  - a working link whose provider end date is REAPPROVE_WARN_DAYS away or less: the re-approval is owed, once per consent (a fresh
 *    re-link token: /link/<token> then accepts it, brain/linking.ts findByRelinkToken).
 * True when the re-link part is owed now (the caller sends what is owed).
 */
export function bankRequiredTick(state: UserState, now: Date, env: Env = process.env): boolean {
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1): each bank on its own (its own grace line, its own re-approval). The re-link part sends one.
  if (multiBankOn(env)) return banksOf(state).map((b) => tickOne(state, b, now, env, true)).some(Boolean);
  return tickOne(state, state.bank, now, env, false);
}

function tickOne(state: UserState, bank: BankSync | undefined, now: Date, env: Env, multi: boolean): boolean {
  // Run 9 task 21.2: the re-approval ask (below) also runs with CONSENT_WARN_ENABLED=1 alone; the grace lines stay BANK_REQUIRED=1 only.
  if (!(bankRequiredOn(env) || consentWarnOn(env)) || !bank) return false;
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  if (bank.status === 'needs_relink') {
    if (!bankRequiredOn(env)) return false;
    noteBroken(state, now, env);
    const standing = multi ? standingOf(state, bank, now, env) : bankStanding(state, now, env);
    if (standing.kind !== 'grace' || !bank.relinkToken) return false;
    if (bank.relinkSentAt && localDay(bank.relinkSentAt, state) === today) return bank.relinkOwed === true;
    bank.relinkOwed = true;
    return true;
  }
  const ends = bank.consentExpiresAt ? Date.parse(bank.consentExpiresAt) : NaN;
  if (bank.reapproveAskedAt || !Number.isFinite(ends)) return false;
  const endDay = localDay(bank.consentExpiresAt!, state);
  if (endDay < today || endDay > addDays(today, renewsInPlace(bank.provider) ? RENEW_ASK_DAYS : REAPPROVE_WARN_DAYS)) return false;
  bank.reapproveAskedAt = now.toISOString();
  bank.relinkToken = newToken();
  bank.relinkTokenAt = now.toISOString();
  bank.relinkMeta = undefined;
  bank.relinkOwed = true;
  return true;
}
