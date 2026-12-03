// Run 9 task 23.1 (owner question 189): the big payment note, like Solon's push in the app (supabase/functions/notify-large-transaction).
// LARGE_PAYMENT_ENABLED=1 only (largePaymentOn): unset (or '0', 'true', ' 1', anything but exactly '1') nothing here records, sends or
// reads anything, so replies and out/ are exactly as before.
//
// The note: "£240 went to Currys today. That leaves you £31 for today." Two short sentences, every figure from the engine: the amount as
// the bank gave it, and the "today" figure the person gets from "what can I spend today" (engine dayState, copy/replies.ts todayLine).
//   - Trigger: a payment OUT that arrived in a bank sync (bank/sync.ts runSync calls noteSyncPayments with what was new), dated today or
//     yesterday in the person's own day, at or above their amount (LARGE_PAYMENT_DEFAULT, or what they set in chat). Never from the
//     history read at link or re-link time (completeRelink and landBank never call it), nor from a silent catch-up read (the ticker's
//     first sight of someone, the read after START).
//   - Never a move between their own accounts or into savings: the engine's own reading decides (engine/moves.ts resolveMoves:
//     'transfer_own', a linked card's payment waiting for its credit, a 'Savings' category). FAIL-SAFE: a payment the engine is unsure
//     about (`unsure`: own account or spending?) gets its question (brain/events.ts) and never a note.
//   - One note per sync: the largest, with the rest folded into its first sentence ("..., and 2 more payments over £100.").
//   - One message per event: a payment an over-budget alert already told them about (sent at or after it landed, or held for 08:00) gets
//     no note; it is marked noted (alertCovers).
//   - A payment is noted at most once ever (flags.largePaymentNoted: its id, and its amount, merchant and day, so a payment seen again
//     under a new id, through another bank or after a re-link, is not noted twice).
//   - Delivery (scheduler.ts largePart): the day's one proactive message, riding with whatever else is due, under every rule of the
//     daily cap, quiet hours, pause, STOP, the lock and the free week. With URGENT_NOTES_ENABLED=1 it goes at once as its own message
//     through brain/urgent.ts instead (same rules as the other urgent notes). Outside the WhatsApp window: the template stash_large_payment.
// Chat: "tell me about payments over £250" sets the amount, "stop telling me about big payments" turns the note off for this person,
// "tell me about big payments again" turns it back on. Each answers with one line.
//
// PRIVACY: nothing here logs anything.
import type { CurrencyCode, IsoDay, Pence, TemplateCall, Txn, UserState } from '../types';
import { sentDay } from '../engine/balanceCap';
import { addDays, diffDays, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { hasUnclearMoney, moneyMentions, threshold } from '../money';
import { merchantName, slugKey, titleCaseKey } from '../engine/normalise';
import { deliveryNotSent, largePaymentTemplate } from '../transport/templates';
import { money } from '../copy/format';
import * as copy from '../copy/largePayment';
import { refresh } from './context';

type Env = Record<string, string | undefined>;

/** LARGE_PAYMENT_ENABLED: off unless exactly '1'. */
export function largePaymentOn(env: Env = process.env): boolean {
  return env.LARGE_PAYMENT_ENABLED === '1';
}

/** OWNER DEFAULT (question 189, settled 15 Nov 2026): a payment out at or above this gets the note, unless the person set their own. */
export const LARGE_PAYMENT_DEFAULT: Record<CurrencyCode, Pence> = { GBP: 10_000, NGN: 5_000_000, USD: 12_500, CAD: 17_500 };
/** A noted payment is remembered this many days (only today's and yesterday's payments can be noted, so a few days is plenty). */
export const LARGE_PAYMENT_KEEP_DAYS = 7;
/** A payment seen again under a new id (its booked copy, another bank, a re-link) within this many days of the noted one is the same. */
const SAME_PAYMENT_DAYS = 5;
/** At most this many waiting payments are kept (a sync never brings more big payments than this worth naming). */
const MAX_FRESH = 50;

const currencyOf = (state: UserState): CurrencyCode => state.profile.currency ?? 'GBP';

/** The person's amount: their own, or LARGE_PAYMENT_DEFAULT for their currency. */
export function largeThreshold(state: UserState): Pence {
  const own = state.flags.largePaymentMinor;
  return typeof own === 'number' && Number.isSafeInteger(own) && own > 0 ? own : LARGE_PAYMENT_DEFAULT[currencyOf(state)];
}

const keyOf = (t: Pick<Txn, 'description' | 'counterparty'>): string => slugKey(merchantName(t));

/** Was this payment (or the same payment under another id) already noted? */
function noted(state: UserState, t: Txn): boolean {
  return (state.flags.largePaymentNoted ?? []).some((n) => n.id === t.id
    || (n.amount === t.amount && n.key === keyOf(t) && Math.abs(diffDays(n.day, t.date)) <= SAME_PAYMENT_DAYS));
}

/**
 * Called by bank/sync.ts with the payments a sync has just landed. Keeps the ids of the payments out that may get the note; nothing is
 * decided or sent here. Not for a silent catch-up read (reason 'daily' with silent: the ticker's first sight of someone, the read after
 * START), which is data, not news. The on-demand read ("what did I spend today") is a sync like any other.
 */
export function noteSyncPayments(state: UserState, fresh: readonly Txn[], o: { reason: 'daily' | 'on_demand'; silent?: boolean }, now: Date): void {
  if (!largePaymentOn() || fresh.length === 0) return;
  if (o.silent && o.reason !== 'on_demand') return;
  const ids = fresh.filter((t) => t.amount < 0 && t.type !== 'cash_manual' && !noted(state, t)).map((t) => t.id);
  if (ids.length === 0) return;
  const have = state.flags.largePaymentFresh ?? [];
  const kept = [...have, ...ids.filter((id) => !have.includes(id))].slice(-MAX_FRESH);
  state.flags.largePaymentFresh = kept;
  const landed = state.flags.largePaymentLandedAt ?? {};
  state.flags.largePaymentLandedAt = Object.fromEntries(kept.map((id) => [id, landed[id] ?? now.toISOString()]));
}

/**
 * One message per event: an over-budget alert that went at or after this payment landed (or is held to go at 08:00) already told the
 * person about it, so the note does not go as well. FAIL-SAFE (the safe side is silence): a landing time that cannot be read, or any
 * held alert, counts as covered.
 */
function alertCovers(state: UserState, id: string): boolean {
  if (state.flags.heldOverAlert) return true;
  const landed = Date.parse(state.flags.largePaymentLandedAt?.[id] ?? '');
  if (!Number.isFinite(landed)) return true;
  return state.outbox.some((m) => m.kind === 'over_alert' && !deliveryNotSent(m) && Date.parse(m.at) >= landed);
}

/** Remembers these payments as told (kept LARGE_PAYMENT_KEEP_DAYS). */
function markNoted(state: UserState, txns: readonly Txn[], today: IsoDay): void {
  const recent = (state.flags.largePaymentNoted ?? []).filter((n) => n.day >= addDays(today, -LARGE_PAYMENT_KEEP_DAYS));
  state.flags.largePaymentNoted = [...recent, ...txns.map((t) => ({ id: t.id, amount: t.amount, key: keyOf(t), day: t.date }))];
}

/** The landing times of the payments still waiting, and no others. */
function pruneLanded(state: UserState): void {
  const waiting = state.flags.largePaymentFresh ?? [];
  const landed = state.flags.largePaymentLandedAt ?? {};
  if (waiting.length === 0) { delete state.flags.largePaymentLandedAt; return; }
  state.flags.largePaymentLandedAt = Object.fromEntries(waiting.filter((id) => landed[id]).map((id) => [id, landed[id]]));
}

export interface LargeNote {
  text: string;
  /** Its WhatsApp template (the largest payment only), or null when a figure does not fit one. */
  template: TemplateCall | null;
  /** The note went (or may have): every payment it covered is marked noted, so none is noted again. */
  done: () => void;
}

/**
 * The note due now, or null. Payments that can never be noted (gone, older than yesterday, not out, under the amount, a move between
 * their own accounts, one Stash is asking about, already noted) are dropped from the waiting list here. The text is made now, with the
 * engine's figures as they are now. Nothing is marked noted until `done`.
 */
export function largeNoteDue(state: UserState, now: Date): LargeNote | null {
  if (!largePaymentOn()) return null;
  const flags = state.flags;
  const waiting = flags.largePaymentFresh ?? [];
  if (waiting.length === 0) return null;
  // Turned off: what waited is forgotten, so turning it back on never brings old payments up.
  if (flags.largePaymentOff) { delete flags.largePaymentFresh; delete flags.largePaymentLandedAt; return null; }
  if (state.profile.stopped) return null;
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  const yesterday = addDays(today, -1);
  const over = largeThreshold(state);
  const snap = refresh(state, now);
  const byId = new Map(snap.analysis.txns.map((t) => [t.id, t]));
  const notable: Txn[] = [];
  const keep: string[] = [];
  for (const id of waiting) {
    const t = byId.get(id);
    if (!t || t.date < yesterday) continue; // gone, or too old to be news
    if (t.date > today) { keep.push(id); continue; } // dated ahead of the person's day (a clock oddity): it waits for its day
    // FAIL-SAFE (a rule reading a bank payment): the engine's own reading decides. A move between their own accounts, a card being paid
    // off, savings, a refund or a cash log is never a note; a payment it is unsure about gets its question instead (never both).
    if (t.amount >= 0 || t.type === 'transfer_own' || t.type === 'refund' || t.type === 'cash_manual' || t.unsure || t.category === 'Savings') continue;
    if (-t.amount < over || noted(state, t)) continue;
    // Told already by an over-budget alert: marked noted (never a note for it later, under any id) and dropped.
    if (alertCovers(state, id)) { markNoted(state, [t], today); continue; }
    notable.push(t);
    keep.push(id);
  }
  if (keep.length !== waiting.length) flags.largePaymentFresh = keep;
  if (keep.length === 0) delete flags.largePaymentFresh;
  pruneLanded(state);
  if (notable.length === 0) return null;
  const largest = notable.reduce((m, t) => (-t.amount > -m.amount ? t : m), notable[0]);
  const when = largest.date === today ? 'today' : 'yesterday';
  const merchant = titleCaseKey(merchantName(largest)).slice(0, 60).trim();
  const d = sentDay(state, snap.day).day; // (never more than the money in their current accounts)
  // The same "today" figure as "what can I spend today" (todayLine): what is left of today's amount; nothing when today or the week is used up.
  const left = d.overWeek || d.remainingWeek <= 0 || d.overToday ? 0 : Math.max(0, d.allowanceToday - d.spentToday);
  const text = copy.largePaymentNote({ amount: -largest.amount, merchant, when, more: notable.length - 1, over, left });
  const template = merchant ? largePaymentTemplate({ amount: money(-largest.amount), merchant, when, left: money(left) }) : null;
  return {
    text, template,
    done: () => {
      const covered = new Set(notable.map((t) => t.id));
      markNoted(state, notable, today);
      const rest = (flags.largePaymentFresh ?? []).filter((id) => !covered.has(id));
      if (rest.length > 0) flags.largePaymentFresh = rest; else delete flags.largePaymentFresh;
      pruneLanded(state);
    },
  };
}

// ---------------------------------------------------------------------------
// Chat: the three settings
// ---------------------------------------------------------------------------

export interface TurnResult { reply: string; kind: 'reply' }

export interface LargePaymentCtx {
  /** The account's currency (the router's currentCurrency()). */
  currency: CurrencyCode;
}

const plain = (raw: string): string => raw.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
  .replace(/^(?:please|ok|okay|hey stash|stash)[, ]+/, '').replace(/[.!]+$/, '').replace(/,? please$/, '').trim();

const BIG = '(?:big|large|huge)';
const NOTES = '(?:notes?|alerts?|messages?|texts?|notifications?)';
// FAIL-SAFE (a user's sentence): each pattern is the whole sentence, start to end. A sentence that is not plainly one of these, or a
// negation the patterns do not cover ("don't tell me about payments over £50"), changes nothing and is routed as before.
const SET_RE = /^(?:only )?(?:tell|text|message|let) me (?:know )?(?:about |of |when there (?:are|is|'s) |if there (?:are|is|'s) )?(?:any )?(?:payments?|spending|spends|purchases?|transactions?) (?:over|above|bigger than|more than|larger than|of more than)(?: (.+))?$/; // (no amount: asked for one, hardening C12 / rig T3 BANK-7)
const OFF_RE = new RegExp(`^(?:stop|no more|don't|do not|turn off|switch off) (?:telling me about |texting me about |messaging me about |tell me about |text me about |sending(?: me)? )?(?:the )?${BIG} payments?(?: ${NOTES})?$|^(?:turn |switch )?(?:the )?${BIG} payments? ${NOTES} off$`);
const ON_RE = new RegExp(`^(?:(?:tell|text|message) me about|(?:start|keep) telling me about) (?:the )?${BIG} payments?(?: again)?$|^(?:turn|switch) (?:the )?${BIG} payments? ${NOTES} (?:back )?on$|^(?:turn|switch) (?:back )?on (?:the )?${BIG} payments? ${NOTES}$`);

/** One of the three settings, or null when the text is not for this feature (routed as before). LARGE_PAYMENT_ENABLED unset: null at once. */
export function largePaymentTurn(state: UserState, raw: string, ctx: LargePaymentCtx): TurnResult | null {
  if (!largePaymentOn()) return null;
  const text = plain(raw);
  if (!text || text.length > 120) return null;
  const currency = state.profile.currency ?? ctx.currency;
  const set = SET_RE.exec(text);
  if (set) {
    // FAIL-SAFE: exactly one amount, read whole, in the account's currency, and nothing else after it. Unsure: nothing is saved.
    const rest = (set[1] ?? '').trim();
    const found = moneyMentions(rest);
    const one = found.length === 1 ? found[0] : null;
    const sure = one !== null && !hasUnclearMoney(rest) && rest.slice(one.end).trim() === '' && rest.slice(0, one.index).trim() === ''
      && (one.currency === undefined || one.currency === currency) && one.pence > 0 && one.pence <= threshold('amount_cap', currency);
    if (!sure) return { kind: 'reply', reply: copy.largePaymentUnclear(LARGE_PAYMENT_DEFAULT[currency] * 2.5) };
    state.flags.largePaymentMinor = one!.pence;
    delete state.flags.largePaymentOff;
    return { kind: 'reply', reply: copy.largePaymentSet(one!.pence) };
  }
  if (OFF_RE.test(text)) {
    state.flags.largePaymentOff = true;
    delete state.flags.largePaymentFresh;
    delete state.flags.largePaymentLandedAt;
    return { kind: 'reply', reply: copy.largePaymentOff() };
  }
  if (ON_RE.test(text)) {
    delete state.flags.largePaymentOff;
    return { kind: 'reply', reply: copy.largePaymentOn(largeThreshold(state)) };
  }
  return null;
}

