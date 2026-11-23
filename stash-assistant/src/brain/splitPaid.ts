// Did they pay? (task 11.4), the person's side: SPLIT_ENABLED=1 only. With the flag unset, or with no split saved, every function
// here returns at once and changes nothing, so the service is exactly as before.
//
// What it does, each time the person's figures are worked out (brain/context.ts build calls settleSplits, then reads
// splitAnalysisTxns), so at every bank sync with no tap needed:
//   - a credit SURE to be a share (engine/splitMatch.ts matchCredit: its reference, or, run 8 task 17.1 / owner answer 146, the exact
//     amount of one share from a person-shaped payer whose name is the friend's or was confirmed for them) marks the share paid, and
//     "Jay's £20 for dinner came in." rides the next message going out anyway (scheduler.ts withSplitNotes);
//   - a credit that MAY be a share queues ONE split_paid question ("£30 came in from A SMITH. Is this from Max? I'll mark it paid."; a
//     part amount: "Is that part of Jay's £20 for dinner?"). A yes to "Is this from Max?" also remembers "Max pays as A SMITH"
//     (knowledge.ts setPayerAlias), so the next such credit is sure; a no leaves the share open and that credit is never asked about again;
//   - "I've paid" on the request page queues "Jay says they've paid the £20. Has it arrived?" (at once with no linked bank; with one only
//     as the fallback, SPLIT_CLAIM_WAIT_HOURS after the tap with no matching credit);
//   - an open share gets "Has Jay paid the £20 for dinner?" after 3 days, then every 7, at most 3 times (ported from
//     _shared/splitReminderLogic.ts at 1b789c56, see splitMatch.ts);
//   - an answer is applied to that one share (and undone exactly when "undo my answer" opens the question again).
// None of these questions is ever its own message: they wait in the queue and ride a message going out anyway, one a day, never in
// quiet hours (scheduler.ts withQuestion; engine/questions.ts nextQuestion leaves them out everywhere else). Every one goes through
// the ask-once ledger (knowledge.ts shouldAsk / recordAsk / settleAsk). Run 8 task 17.1, URGENT_NOTES_ENABLED=1 only: "Max paid £30 for
// dinner." and "Is this from Max?" no longer ride: brain/urgent.ts sends them as their own message (splitUrgentDue), and a yes or no to
// "Is this from Max?" is read for 24 hours (checkAnswerOpen).
//
// Money (PLAN.md rule 1). FAIL-SAFE (money in): while a question about a credit waits, the credit is HELD: it is left out of the
// figures altogether (not income, not spending) and is not also asked about as money in from a person (p2p_in): one question about one
// credit. A credit marked as a share is never income: it comes off the spend the split belongs to, the way a refund does
// (engine/filters.ts REFUND_RULE: in the week it lands, never below £0), and only once. With no spend to take it off (a split with no
// spend, or a spend Stash can no longer find) it is simply not counted. A "no" leaves the share open and the credit to the normal
// money-in rules. An answer is kept on its question, for that one credit: never a rule about the payer ("credits from J OKAFOR are
// repayments" would be too broad: the unsafe direction).
import type { CurrencyCode, Deps, IsoTime, Question, SplitBill, SplitPerson, Txn, TxnType, UserState } from '../types';
import { doubtMarks } from './replyRead';
import { QUESTION_OPTION_KEYS } from '../types';
import { addDays, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { currentCurrency, hasUnclearMoney } from '../money';
import { bankName } from '../engine/questions';
import { categorise } from '../engine/categorise';
import { isPersonToPerson, slugKey } from '../engine/normalise';
import {
  aliasLearned, decodeSplitAsk, fold, encodeSplitAsk, heldFit, isCheckAsk, matchCredit, normalPayer, payerAgrees, refInText, MAX_NUDGES, nudgeDue,
  SPLIT_CLAIM_WAIT_HOURS, SPLIT_MATCH_DAYS, SPLIT_NOTE_DAYS, type NudgeShare, type OpenShare, type SplitAsk,
} from '../engine/splitMatch';
import { leftToPay, personByRef, splitLinkLive, splitPersonLinkFor } from '../split/token';
import { pageAmount } from '../split/page';
import * as copy from '../copy/splitPaid';
import { optionLines, singleQuestionMark } from '../copy/format';
import { splitCheckTemplate, splitPaidTemplate } from '../transport/templates';
import { urgentNotesOn } from '../features';
import { forgetPayerAlias, payerAliasesFor, recordAsk, setPayerAlias, settleAsk, shouldAsk } from './knowledge';
import { splitOn, splitTxn } from './splitTurn';
import type { UrgentNote } from './urgent';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Money in a person sends from their bank. Card credits are shop refunds, own moves are not money from someone else. */
const CREDIT_TYPES = new Set<TxnType>(['faster_payment', 'bacs', 'standing_order']);

const currencyOf = (state: UserState): CurrencyCode => state.profile.currency ?? currentCurrency();
const live = (state: UserState): boolean => splitOn() && (state.splits?.length ?? 0) > 0;
const isOpen = (q: Question): boolean => q.status === 'queued' || q.status === 'asked';
const owing = (split: SplitBill, p: SplitPerson): boolean => !split.cancelledAt && (p.status === 'open' || p.status === 'claimed') && leftToPay(p) > 0;

/** The ledger keys (lower case, ':'-separated, as knowledge.ts wants them). */
const matchKey = (creditId: string): string => `split_paid:match:${creditId}`.toLowerCase();
const claimKey = (split: SplitBill, p: SplitPerson, claimedMs: number): string => `split_paid:claim:${split.id}:${p.ref}:${claimedMs}`.toLowerCase();
const nudgeFamily = (split: SplitBill, p: SplitPerson): string => `split_paid:nudge:${split.id}:${p.ref}`.toLowerCase();
const toldKey = (split: SplitBill, p: SplitPerson): string => `split_told:${split.id}:${p.ref}`.toLowerCase();

interface Asked { q: Question; a: SplitAsk }

/** Every split_paid question with its record (one whose record cannot be read is left alone: it marks nothing). */
function splitQuestions(state: UserState): Asked[] {
  const out: Asked[] = [];
  for (const q of state.questions ?? []) {
    if (q.kind !== 'split_paid') continue;
    const a = decodeSplitAsk(q.subjectId);
    if (a) out.push({ q, a });
  }
  return out;
}

/** The ledger's newest entry for a key closed as answered: the question's answer has been applied to the share. */
function applied(state: UserState, key: string): boolean {
  const list = state.asked ?? [];
  for (let i = list.length - 1; i >= 0; i -= 1) if (list[i].key.toLowerCase() === key) return list[i].outcome === 'answered';
  return false;
}

function shareOf(state: UserState, a: Pick<SplitAsk, 's' | 'r'>): { split: SplitBill; person: SplitPerson } | undefined {
  const split = (state.splits ?? []).find((s) => s.id === a.s);
  const person = split ? personByRef(split, a.r) : undefined;
  return split && person ? { split, person } : undefined;
}

/**
 * The payment a split belongs to: 'none' when it never had one ("Jay owes me 25"); the payment (brain/splitTurn.ts splitTxn, which
 * follows a text log merged into its bank payment, and here also a pending payment booked under a new id); undefined when it had one
 * that can no longer be found (FAIL-SAFE: then nothing is netted and no credit is ever SURE for it).
 */
function spendOf(state: UserState, split: SplitBill): Txn | 'none' | undefined {
  if (!split.spendTxnId) return 'none';
  const id = split.spendTxnId;
  const t = splitTxn(state, split) ?? state.txns.find((x) => x.supersedes?.includes(id));
  return t && t.amount < 0 ? t : undefined;
}

function question(a: SplitAsk, prompt: string, impact: number): Question {
  const labels = copy.optionLabels(a);
  return {
    id: `q_split_paid_${slugKey(a.key)}`,
    kind: 'split_paid',
    subjectId: encodeSplitAsk(a),
    prompt,
    options: QUESTION_OPTION_KEYS.split_paid.map((k, i) => ({ key: k.key, label: labels[i], effect: { type: 'none' } })),
    allowFreeText: true,
    impactWeekly: Math.max(0, Math.round(impact)),
    status: 'queued',
  };
}

function base(split: SplitBill, p: SplitPerson): Omit<SplitAsk, 't' | 'key'> {
  return { s: split.id, r: p.ref, name: p.name, ...(split.label ? { label: split.label } : {}), cur: split.currency, owed: p.owedMinor, left: leftToPay(p) };
}

/** Is a question still about something that can be answered (the share still owed, the credit still there)? */
function stillAbout(state: UserState, a: SplitAsk): boolean {
  const hit = shareOf(state, a);
  if (!hit || !owing(hit.split, hit.person)) return false;
  if (a.t === 'match') return state.txns.some((t) => t.id === a.c);
  if (a.t === 'claim') return hit.person.status === 'claimed';
  return hit.person.status === 'open';
}

/** A yes (or a claim's no) applied to the share. Everything else changes nothing on the share. */
function apply(state: UserState, q: Question, a: SplitAsk, now: Date): void {
  // Run 8 task 17.1: a yes to "£30 came in from A SMITH. Is this from Max?" remembers "Max pays as A SMITH" (aliasLearned), so the
  // next exact credit from that name is sure. The saved name carries this question's key, so an undo forgets only what it saved.
  if (q.answer === '1' && aliasLearned(a) && a.payer) setPayerAlias(state, normalPayer(a.payer), a.name, now, a.key);
  const hit = shareOf(state, a);
  if (!hit) return;
  const { split, person } = hit;
  const yes = q.answer === '1';
  if (a.t === 'claim' && !yes) {
    // "Not yet": the claim is taken back, so the share is open again (nudges and the page's "I've paid" work again).
    if (person.status === 'claimed') person.status = 'open';
    return;
  }
  if (!yes || !owing(split, person)) return;
  const at = q.answeredAt ?? now.toISOString();
  if (a.t === 'match') {
    const credit = state.txns.find((t) => t.id === a.c);
    if (!credit) return;
    const left = leftToPay(person);
    person.paidMinor = Math.max(0, person.paidMinor ?? 0) + Math.min(credit.amount, left);
    if (a.net && credit.amount <= left) person.paidTxnId = credit.id;
  } else {
    // A yes to "Has Jay paid?" / "Has it arrived?": with exactly one held credit that is what was left (N2), the share is settled against
    // that credit (netted once, as a sure match is); otherwise the share is paid and any held credit goes back to the money-in rules.
    const fit = heldFit({ h: a.h, left: leftToPay(person) });
    person.paidMinor = person.owedMinor;
    if (fit && state.txns.some((t) => t.id === fit.c)) person.paidTxnId = fit.c;
  }
  if (leftToPay(person) === 0) { person.status = 'paid'; person.paidAt = at; }
  // The answer itself told them: no "came in" note for it.
  recordAsk(state, toldKey(split, person), 'answered', now);
}

/** "undo my answer" opened the question again: the share goes back to how it stood when the question was asked. */
function revert(state: UserState, a: SplitAsk, now: Date): void {
  // Review finding 3: the bank name goes too, but only one THIS answer saved (its key is on it); never one another question's yes saved,
  // and never anything after a no.
  if (a.payer) forgetPayerAlias(state, normalPayer(a.payer), a.key, now);
  const hit = shareOf(state, a);
  if (!hit) return;
  const { split, person } = hit;
  const was = Math.max(0, a.owed - a.left);
  const changed = person.status === 'paid' || (a.t === 'match' && person.paidTxnId === a.c) || (a.h ?? []).some((h) => h.c === person.paidTxnId)
    || Math.max(0, person.paidMinor ?? 0) > was;
  if (a.t === 'claim' && !changed) {
    if (person.status === 'open' && person.claimedAt) person.status = 'claimed'; // a "Not yet" taken back
    return;
  }
  if (!changed) return;
  if (was > 0) person.paidMinor = was; else delete person.paidMinor;
  if (a.t === 'match' && person.paidTxnId === a.c) delete person.paidTxnId;
  if ((a.h ?? []).some((h) => h.c === person.paidTxnId)) delete person.paidTxnId;
  delete person.paidAt;
  person.status = split.cancelledAt ? 'cancelled' : person.claimedAt ? 'claimed' : 'open';
}

/** The shares a credit could pay, as the matcher sees them. */
function openShares(state: UserState): OpenShare[] {
  const cur = currencyOf(state);
  const out: OpenShare[] = [];
  for (const split of state.splits ?? []) {
    if (split.currency !== cur) continue;
    const spend = spendOf(state, split);
    for (const p of split.people) {
      if (!owing(split, p)) continue;
      const aliases = payerAliasesFor(state, p.name);
      out.push({
        splitId: split.id, ref: p.ref, name: p.name, owedMinor: p.owedMinor, leftMinor: leftToPay(p),
        createdDay: split.createdDay, createdAt: split.createdAt, spendKnown: spend !== undefined, ...(aliases.length > 0 ? { aliases } : {}),
      });
    }
  }
  return out;
}

function openAbout(state: UserState, splitId: string, ref: string): boolean {
  return splitQuestions(state).some(({ q, a }) => isOpen(q) && a.s === splitId && a.r === ref);
}

/**
 * Run 7 tester defect 2: a credit that may be this share's money replaces a nudge ("Has Jay paid the £20 for dinner?") or a claim
 * ("Jay says they've paid the £20. Has it arrived?") that is still only QUEUED about the same share (nobody has seen it). It is closed
 * unasked (no ledger entry, no nudge counted), and the credit's own question is raised instead, so the credit is held and asked about
 * once as a possible repayment (never also as money in from a person), and the nudge never goes later. One ALREADY ASKED is never
 * closed (run 7 tester N2): the person can see it and may be answering it; the credit is held on it instead (matchCredits).
 */
function supersede(state: UserState, q: Question, now: Date): void {
  q.status = 'skipped';
  q.answeredAt = now.toISOString();
}

/** A copy of the payment with its wording's accents folded, for the split rules only (never stored). */
function foldTxn(t: Txn): Txn {
  return { ...t, description: fold(t.description), ...(t.counterparty !== undefined ? { counterparty: fold(t.counterparty) } : {}) };
}

/** Debits that are a shop or a bill (not a payment to a person). */
const SHOP_DEBITS = new Set<TxnType>(['card', 'direct_debit']);

/**
 * Review finding 1c: has the person's own history shown this payer name as a shop or a bill they paid (a card payment or direct debit
 * to it)? Then a credit from it is never sure ("JAY PIXELWORKS" they bought from): it asks, and a yes does not remember it as the
 * friend. Re-review 1: money IN from the same name (an income stream, earlier credits) is not a sign: a flatmate who sends their rent
 * share is still a friend, and any payer whose first name is not the friend's asks anyway unless the person confirmed it.
 */
function seenAsBusiness(state: UserState, credit: Txn, payer: string): boolean {
  const key = normalPayer(payer);
  if (!key) return false;
  return state.txns.some((t) => t.id !== credit.id && t.amount < 0 && SHOP_DEBITS.has(t.type) && normalPayer(bankName(t)) === key);
}

/** Step 3: each new credit from the last SPLIT_MATCH_DAYS that no share or question holds yet. */
function matchCredits(state: UserState, now: Date): void {
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  const held = new Set<string>();
  for (const s of state.splits ?? []) for (const p of s.people) if (p.paidTxnId) held.add(p.paidTxnId);
  for (const { q, a } of splitQuestions(state)) {
    if (a.c) held.add(a.c);
    if (isOpen(q)) for (const h of a.h ?? []) held.add(h.c); // held on a nudge or claim the person can see (N2)
  }
  const credits = state.txns
    .filter((t) => t.amount > 0 && !t.pending && CREDIT_TYPES.has(t.type) && t.date <= today && t.date > addDays(today, -SPLIT_MATCH_DAYS) && !held.has(t.id))
    .sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id));
  for (const t of credits) {
    const payer = bankName(t);
    const text = `${t.description} ${t.counterparty ?? ''}`;
    const known = seenAsBusiness(state, t, payer);
    const transfer = t.type === 'faster_payment' || t.type === 'standing_order';
    // The engine's person check reads the payer with its accents folded (splitMatch.ts fold), as the split rules do: 'JOSÉ GARCIA' is a
    // person, 'JAY CAFÉ' is not. engine/normalise.ts itself is unchanged, so nothing else reads names differently.
    const fromPerson = isPersonToPerson(foldTxn(t));
    const m = matchCredit({ amount: t.amount, date: t.date, text, payer, seen: known, transfer, person: fromPerson }, openShares(state));
    if (m.kind === 'none') continue;
    const hit = shareOf(state, { s: m.share.splitId, r: m.share.ref });
    if (!hit) continue;
    const { split, person } = hit;
    if (m.kind === 'sure') {
      person.paidMinor = person.owedMinor;
      person.status = 'paid';
      person.paidAt = now.toISOString();
      person.paidTxnId = t.id;
      continue;
    }
    // Not sure: one question, about this one credit, and only one question about a credit for a share at a time (a second credit
    // waits for it). A nudge or claim about the share the person can already SEE (asked) stays as it is and holds the credit: a yes
    // to it settles the share against this credit, a no releases it to get its own question (run 7 tester N2). One only queued is
    // replaced by the credit's own question (supersede).
    const open = splitQuestions(state).filter(({ q, a }) => isOpen(q) && a.s === split.id && a.r === person.ref);
    if (open.some(({ a }) => a.t === 'match')) continue;
    const seen = open.find(({ q }) => q.status === 'asked');
    if (seen) {
      // Held on it only when the credit points at this person: their reference, or a payer name that agrees (payerAgrees: 'JAY
      // OKAFOR', 'J OKAFOR'). Run 7 final review finding 2, FAIL-SAFE (money in): any other credit ('DAVID SMITH', 'UBER BV') of the
      // same amount is NOT held here, so a yes to "Has Jay paid?" never nets it; it goes to the normal money-in rules (held as
      // income-uncertain and asked about on its own), and once the nudge is answered "no" it may be asked about as Jay's share.
      if (!refInText(text, person.ref) && !payerAgrees(payer, person.name)) continue;
      const spend = spendOf(state, split);
      const h = { c: t.id, amt: t.amount, payer, net: spend !== undefined && spend !== 'none' }; // net: a spend it would come off
      seen.q.subjectId = encodeSplitAsk({ ...seen.a, h: [...(seen.a.h ?? []), h] });
      continue;
    }
    const key = matchKey(t.id);
    if (!shouldAsk(state, key, now)) continue;
    for (const { q } of open) supersede(state, q, now);
    const left = leftToPay(person);
    const net = t.amount <= left && spendOf(state, split) !== undefined;
    const a: SplitAsk = { t: 'match', key, ...base(split, person), c: t.id, amt: t.amount, payer, why: m.why, net, ...(known ? { nb: true } : {}) };
    state.questions.push(question(a, copy.matchPrompt(a), t.amount / 52));
  }
}

/** Step 5: "Jay says they've paid the £20. Has it arrived?" */
function queueClaims(state: UserState, now: Date): void {
  const cur = currencyOf(state);
  for (const split of state.splits ?? []) {
    if (split.currency !== cur) continue;
    for (const p of split.people) {
      if (p.status !== 'claimed' || !owing(split, p) || openAbout(state, split.id, p.ref)) continue;
      const ms = p.claimedAt ? Date.parse(p.claimedAt) : NaN;
      if (!Number.isFinite(ms)) continue;
      // With a linked bank the money may simply not have landed yet: it gets a day to show up first.
      if (state.bank && now.getTime() - ms < SPLIT_CLAIM_WAIT_HOURS * HOUR_MS) continue;
      const key = claimKey(split, p, ms);
      if (!shouldAsk(state, key, now)) continue;
      const a: SplitAsk = { t: 'claim', key, ...base(split, p) };
      state.questions.push(question(a, copy.claimPrompt(a), 0));
    }
  }
}

/** Step 6: at most one nudge waiting at a time, the oldest bill first. */
function queueNudge(state: UserState, now: Date): void {
  if (splitQuestions(state).some(({ q, a }) => isOpen(q) && a.t === 'nudge')) return;
  const cur = currencyOf(state);
  const ready: (NudgeShare & { split: SplitBill; person: SplitPerson })[] = [];
  for (const split of state.splits ?? []) {
    if (split.currency !== cur || !splitLinkLive(split, now)) continue;
    for (const p of split.people) {
      const sent = p.nudges ?? 0;
      if (p.status !== 'open' || !owing(split, p) || sent >= MAX_NUDGES || openAbout(state, split.id, p.ref)) continue;
      if (!shouldAsk(state, `${nudgeFamily(split, p)}:${sent + 1}`, now, { family: nudgeFamily(split, p) })) continue;
      ready.push({ splitId: split.id, ref: p.ref, createdAt: split.createdAt, nudges: sent, ...(p.lastNudgeAt ? { lastNudgeAt: p.lastNudgeAt } : {}), split, person: p });
    }
  }
  const due = nudgeDue(ready, now.getTime());
  if (!due) return;
  const pick = ready.find((r) => r.splitId === due.splitId && r.ref === due.ref)!;
  const n = pick.nudges + 1;
  const a: SplitAsk = { t: 'nudge', key: `${nudgeFamily(pick.split, pick.person)}:${n}`, ...base(pick.split, pick.person), n };
  state.questions.push(question(a, copy.nudgePrompt(a), 0));
}

/**
 * Brings the splits and their questions up to date at `now` (see the top). Called by brain/context.ts before the figures are worked out,
 * so an answer, an undo, a new credit or a page tap shows in the very same turn. Idempotent: run twice, the second run changes nothing.
 */
export function settleSplits(state: UserState, now: Date): void {
  if (!live(state)) return;
  if (!Array.isArray(state.questions)) state.questions = [];
  // 1. Answers: applied once (the ledger entry closed as answered says so), taken back when an undo opened the question again.
  for (const { q, a } of splitQuestions(state)) {
    const done = applied(state, a.key);
    if (isOpen(q) && done) { revert(state, a, now); recordAsk(state, a.key, 'asked', now); continue; }
    if (q.status === 'answered' && !done) { apply(state, q, a, now); settleAsk(state, a.key, 'answered', now); }
  }
  // 2. New credits.
  matchCredits(state, now);
  // 3. A waiting question whose share was settled another way ("Jay paid me", a sure credit, a cancel) is closed, never asked.
  for (const { q, a } of splitQuestions(state)) {
    if (!isOpen(q) || stillAbout(state, a)) continue;
    q.status = 'skipped';
    q.answeredAt = now.toISOString();
    if ((state.asked ?? []).some((e) => e.key.toLowerCase() === a.key && !e.outcome)) settleAsk(state, a.key, 'answered', now);
    if (state.flow?.type === 'free_text_answer' && state.flow.questionId === q.id) state.flow = undefined;
  }
  // 4. Claims and nudges.
  queueClaims(state, now);
  queueNudge(state, now);
}

/**
 * The transactions the figures are worked out from (brain/context.ts passes them to analyse). The stored payments are never changed:
 * this is a copy, and with nothing to hold or net it is the stored list itself.
 *  - a credit a question is waiting on: left out (held: not income, not spending);
 *  - a credit marked as a share, whose split's spend is found: read as a refund of that spend (REFUND_RULE), in the spend's category;
 *  - a credit marked as a share with no spend to take it off: left out (not income);
 *  - a yes to a credit for MORE than was left: the share is paid, but the credit is not netted (part of it may be something else), so it
 *    stays with the normal money-in rules.
 */
export function splitAnalysisTxns(state: UserState): Txn[] {
  if (!live(state)) return state.txns;
  const net = new Map<string, SplitBill>(); // credit id -> the split whose spend it comes off
  const hold = new Set<string>();
  for (const split of state.splits ?? []) for (const p of split.people) if (p.paidTxnId) net.set(p.paidTxnId, split);
  for (const { q, a } of splitQuestions(state)) {
    if (isOpen(q)) for (const h of a.h ?? []) hold.add(h.c); // N2: held on a nudge or claim the person can see
    if (a.t !== 'match' || !a.c) continue;
    if (isOpen(q)) { hold.add(a.c); continue; }
    if (q.status !== 'answered' || q.answer !== '1') continue;
    const hit = shareOf(state, a);
    if (!hit) continue;
    if (a.net) net.set(a.c, hit.split);
    else if ((a.amt ?? 0) <= a.left) hold.add(a.c); // a yes with no spend to net: not income, nothing comes off
  }
  if (net.size === 0 && hold.size === 0) return state.txns;
  const out: Txn[] = [];
  for (const t of state.txns) {
    if (t.amount <= 0) { out.push(t); continue; }
    if (hold.has(t.id) && !net.has(t.id)) continue;
    const split = net.get(t.id);
    if (!split) { out.push(t); continue; }
    const spend = spendOf(state, split);
    if (!spend || spend === 'none') continue; // nothing to take it off: simply not counted
    const category = spend.category ?? categorise(spend, state.rules).category;
    out.push({ ...t, type: 'refund', refundOf: spend.id, category });
  }
  return out;
}

/**
 * scheduler.ts withQuestion has just put a split_paid question on a message: the ledger records it, and a nudge is counted (never past
 * MAX_NUDGES) and gets its ready-to-forward reminder for a "Not yet".
 */
export function splitQuestionAsked(state: UserState, q: Question, now: Date, deps: Pick<Deps, 'baseUrl'>): void {
  if (q.kind !== 'split_paid') return;
  const a = decodeSplitAsk(q.subjectId);
  if (!a) return;
  recordAsk(state, a.key, 'asked', now);
  if (a.t !== 'nudge') return;
  const hit = shareOf(state, a);
  if (!hit) return;
  hit.person.nudges = Math.min(MAX_NUDGES, (hit.person.nudges ?? 0) + 1);
  hit.person.lastNudgeAt = now.toISOString();
  const link = splitPersonLinkFor(deps.baseUrl ?? 'http://localhost:4400', hit.split.token, hit.person.ref);
  q.subjectId = encodeSplitAsk({ ...a, fwd: copy.reminderText({ ...(hit.split.label ? { label: hit.split.label } : {}), left: a.left, currency: a.cur, link }) });
}

interface NoteOwed { key: string; at: string; name: string; amount: number; label?: string; currency: CurrencyCode }

/**
 * Shares a credit was SURE to pay, not told yet, oldest first. In the last SPLIT_NOTE_DAYS, except with URGENT_NOTES_ENABLED=1 (run 8
 * task 17.1, owner question 147): then a note is never dropped.
 */
function notesOwed(state: UserState, now: Date): NoteOwed[] {
  const keep = urgentNotesOn();
  const out: NoteOwed[] = [];
  for (const split of state.splits ?? []) {
    for (const p of split.people) {
      if (p.status !== 'paid' || !p.paidTxnId || !p.paidAt) continue;
      const at = Date.parse(p.paidAt);
      if (!Number.isFinite(at) || (!keep && now.getTime() - at > SPLIT_NOTE_DAYS * DAY_MS)) continue;
      const key = toldKey(split, p);
      if ((state.asked ?? []).some((e) => e.key.toLowerCase() === key)) continue;
      const credit = state.txns.find((t) => t.id === p.paidTxnId);
      if (!credit) continue;
      out.push({ key, at: p.paidAt, name: p.name, amount: credit.amount, ...(split.label ? { label: split.label } : {}), currency: split.currency });
    }
  }
  return out.sort((x, y) => x.at.localeCompare(y.at));
}

/** The "came in" notes still owed: a share a credit was SURE to pay, in the last SPLIT_NOTE_DAYS, not told yet. Oldest first. */
export function splitNotesDue(state: UserState, now: Date): { key: string; text: string }[] {
  if (!live(state)) return [];
  return notesOwed(state, now).map((n) => ({ key: n.key, text: copy.cameIn(n) }));
}

/** A note went out on a message: never again. */
export function splitNoteTold(state: UserState, key: string, now: Date): void {
  recordAsk(state, key, 'answered', now);
}

/** The request page's first "I've paid" (server/splitRoutes.ts onClaimed): the claim question is queued now when it is due. */
export function splitClaimedHook(deps: Pick<Deps, 'store' | 'clock'>): (state: UserState, split: SplitBill, person: SplitPerson) => void {
  return (state) => {
    if (!live(state)) return;
    settleSplits(state, deps.clock.now());
    deps.store.put(state);
  };
}

// ---------------------------------------------------------------------------
// Reading a reply to a waiting split_paid question (rework round 1)
// ---------------------------------------------------------------------------
//
// FAIL-SAFE (a user's sentence, and money in): only a PLAIN yes ("yes", "he paid me back", "it's arrived") closes the whole share. A yes
// that carries a part word ("yes half of it", "yeah most of it", "yes partly") is not a plain yes: Stash asks once "How much did Jay
// pay?". A reply with one amount ("yes 10", "paid 10", "he's paid 10", "Jay paid £10") records that part (the share stays open and the
// reply says what is left), as "Jay paid 10" does in the chat (task 11.1), and is never logged as a spend. Anything else (a word that is
// not about this payment, another name, two amounts, an amount that cannot be read whole) is not read here: the usual routing reads it.

export type SplitPaidReply = { kind: 'yes' } | { kind: 'part'; amount: number } | { kind: 'too_much' } | { kind: 'how_much' } | { kind: 'let_go' };

const PART_RE = /\b(?:half|some|part|partly|partially|most|bit|little|only)\b|\bnot all\b/;
const NEGATION_RE = /\b(?:no|nope|nah|not|hasn't|hasnt|haven't|havent|didn't|didnt|isn't|isnt|wasn't|wasnt|yet|nothing|never|still)\b|n't\b/;
const PAY_RE = /\b(?:paid|pay|payed|sent|transferred|gave|given|got|received|arrived|came|back)\b/;
const YES_RE = /\b(?:yes|yeah|yep|yup|ya|yea|aye|ok|okay|sure|correct|right)\b/;
/** One amount: '10', '£10', '10.50', '1,000', '10 quid', '₦5,000'. A pence ('50p') or scale ('2k') suffix is not read here. */
const AMOUNT_RE = /(?:£|₦)?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![\d.,]*\s?(?:p|k|m|bn)\b)(?:\s?(?:quid|pounds?|naira))?/g;
/** The only other words a reply about this payment may hold (anything else and it is not read here). */
const ALLOWED = new Set([
  'yes', 'yeah', 'yep', 'yup', 'ya', 'yea', 'aye', 'ok', 'okay', 'sure', 'correct', 'right', 'so',
  'he', 'she', 'they', "he's", "she's", "they've", "they're", 'hes', 'shes', 'theyve', 'him', 'her', 'them', 'it', 'its', "it's", 'that', "that's", 'thats',
  'i', "i've", 'ive', 'me', 'my', 'has', 'have', 'had', 'did', 'done', 'paid', 'pay', 'payed', 'sent', 'transferred', 'gave', 'given', 'got',
  'received', 'arrived', 'came', 'in', 'back', 'far', 'already', 'just', 'only', 'about', 'around', 'of', 'the', 'a', 'an', 'bit', 'little',
  'half', 'some', 'part', 'partly', 'partially', 'most', 'all', 'not', 'but', 'and', 'still', 'rest', 'now', 'today', 'yesterday', 'earlier',
  'no', 'nope', 'nah', 'yet', "hasn't", 'hasnt', "haven't", 'havent', "didn't", 'didnt', 'never', 'nothing',
]);

function amountsIn(t: string): { amounts: number[]; rest: string } {
  const amounts: number[] = [];
  const rest = t.replace(AMOUNT_RE, (_m, whole: string, frac?: string) => {
    amounts.push(Number(whole.replace(/,/g, '')) * 100 + (frac ? Number(frac.padEnd(2, '0')) : 0));
    return ' ';
  });
  return { amounts, rest };
}

/**
 * How a reply answers the waiting split_paid question `q`, or null when it is not read here (see the FAIL-SAFE note above).
 * `howMuchAsked`: Stash has just asked "How much did Jay pay?" for this question, so a bare amount is the answer and anything else lets it go.
 */
export function readSplitPaidReply(state: UserState, q: Question, raw: string, o: { howMuchAsked: boolean }): SplitPaidReply | null {
  if (!live(state) || q.kind !== 'split_paid') return null;
  const a = decodeSplitAsk(q.subjectId);
  const hit = a ? shareOf(state, a) : undefined;
  if (!a || !hit || !owing(hit.split, hit.person)) return null;
  const t = raw.toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '');
  if (!t || /^[12]\s*[.)]?$/.test(t)) return null; // an option number: the usual answer path
  // (Reply edges, 19 Nov, MR8a A4: an option number with a yes or no word round it, "1 yes", "yes 1", "2 no", "1 yes he has", is the
  // option, never "Jay paid £1". Not read here: the usual answer path takes it. An amount is written with £ or more digits: "yes £1".)
  if (/^(?:(?:yes|yeah|yep|yup|ok|okay|no|nope|nah)[\s,]+)?[12]\s*[.)]?(?:[\s,]+(?:yes|yeah|yep|yup|ok|okay|no|nope|nah)\b.*)?$/.test(t) && /\b(?:yes|yeah|yep|yup|ok|okay|no|nope|nah)\b/.test(t)) return null;
  // (Merge M6, MR3a finding 10: a question or a doubt is never a payment. "did he pay?", "has he paid?", "yes he paid 🤔", "paid.." are not
  // read here, judged on the raw text by the one reader (replyRead.ts doubtMarks); the usual answer path, which reads a yes or no only by
  // replyRead.ts readReply, takes them: nothing is recorded.)
  if (doubtMarks(raw) || /^(?:did|has|have|is|was|does|do)\b/.test(t)) return null;
  // (Merge M7, MR4a finding 2: a keycap or any other emoji is never an amount ("yes 1️⃣" is not "Jay paid £1"); a request to pay or send
  // someone ("yes and pay jay £10", "send him 10") is never a payment received. Neither is read here.)
  const who = hit.person.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // (Nor a payment joined on to a yes, "yes, and jay £5": the invited shapes are "he paid £10", "£10 so far", "yes £10", "paid 10".)
  if (/[\u20E3\p{Extended_Pictographic}]/u.test(raw) || /\b(?:and|also|plus)\b|[&+]/.test(t) || /(?:^|\b(?:yes|yeah|yep|ok|okay|and|also|then|please|pls|can you|could you|to)\s+)(?:pay|send|transfer|give|lend)\b/.test(t)
    || new RegExp(`\\b(?:pay|send|transfer|give|lend)\\s+(?:him|her|them|${who})\\b`).test(t)) return null;
  if (hasUnclearMoney(raw)) return o.howMuchAsked ? { kind: 'let_go' } : null;
  const { amounts, rest } = amountsIn(t);
  const name = hit.person.name.toLowerCase();
  const words = rest.split(/[^a-z']+/).map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean).filter((w) => w !== name && w !== `${name}'s`);
  if (words.some((w) => !ALLOWED.has(w))) return null;
  const said = words.join(' ');
  // Rework round 2. FAIL-SAFE (direction): the money must go from them to the person. "i paid 20", "i gave him 20" (the person paid),
  // "he got 20", "she received 20" (they were paid), "he paid her 20" (someone else was): none of them is a payment of this share.
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const plain = rest.replace(/\s+/g, ' ').trim();
  if (/\b(?:i|i've|ive)\s+(?:(?:have|had|already|just|only)\s+)*(?:paid|pay|payed|gave|given|sent|transferred)\b/.test(plain)) return null;
  if (new RegExp(`\\b(?:he|she|they|him|her|them|${esc})(?:'s|'ve)?\\s+(?:(?:has|have|had|already|just)\\s+)*(?:got|received)\\b`).test(plain)) return null;
  if (/\b(?:paid|pay|payed|gave|given|sent|transferred)\s+(?:him|her|them)\b/.test(plain)) return null;
  const part = PART_RE.test(said);
  // Rework round 2. FAIL-SAFE (a user's sentence): ANY negative ("he hasn't paid the 20", "not yet, he paid 10", "she never paid me the
  // 20") is not read here: the usual answer path reads it as a no, so the amount in it never decides anything. The only negatives read are
  // those that plainly correct the amount: "no, only 10", "no, just 10", "no, 10 not 20" (the first amount is what was paid).
  const leadNo = /^(?:no|nope|nah)\b/.test(t);
  const correction = amounts.length === 2 && /^(?:no|nope|nah)[\s,]+(?:£|₦)?\d[\d,.]*(?:\s?(?:quid|pounds?|naira))?\s+not\s+(?:£|₦)?\d[\d,.]*(?:\s?(?:quid|pounds?|naira))?$/.test(t);
  const onlyFix = leadNo && amounts.length === 1 && /\b(?:only|just)\b/.test(said)
    && !NEGATION_RE.test(said.replace(/^(?:no|nope|nah)\b/, ''));
  const negated = NEGATION_RE.test(said.replace(/\bnot all\b/g, ''));
  if (negated && !correction && !onlyFix) {
    if (o.howMuchAsked) return { kind: 'let_go' };
    // A negative about this payment ("he hasn't paid the 20", "not yet, he paid 10"): it is answered here as a plain no, so the usual
    // routing never reads its amount as a spend ("paid 20"). The no is kept on the question (as the answer path does: the share stays
    // open, a credit it was about goes to the normal money-in rules, a claim is taken back), and the router says nothing changed.
    // A bare "no" / "not yet" with no amount and no pay word still goes the usual answer path (it must be recent).
    if (amounts.length === 0 && !PAY_RE.test(said)) return null;
    q.status = 'answered';
    q.answer = '2'; // (its time is set by letSplitQuestionGo, which the router calls for let_go straight after)
    return { kind: 'let_go' };
  }
  // (Merge M7, finding 2: "£10 so far" is the shape the question invites: a part paid.)
  const pays = PAY_RE.test(said) || /\bso far\b/.test(said);
  if (amounts.length > 1 && !correction) return o.howMuchAsked ? { kind: 'let_go' } : { kind: 'how_much' };
  if (amounts.length >= 1) {
    const amount = amounts[0];
    if (!(amount > 0)) return null;
    if (words.length > 0 && !o.howMuchAsked && !pays && !part && !YES_RE.test(said) && !correction && !onlyFix) return null;
    const left = leftToPay(hit.person);
    if (amount > left) return { kind: 'too_much' };
    return amount === left ? { kind: 'yes' } : { kind: 'part', amount };
  }
  if (o.howMuchAsked) return { kind: 'let_go' };
  if (part) return { kind: 'how_much' };
  if (pays) return { kind: 'yes' };
  // (Reply edges, 19 Nov: the yes said back with this person, "yes he has", "yes jay has", "yeah they did", is the yes to this question
  // only: the generic reader does not take it, as "yes she has" means nothing at "Undo the £12 on lunch?".)
  if (new RegExp(`^(?:yes|yeah|yep|yup|ya|yea|aye)[\\s,]+(?:he|she|they|${esc})(?:'s|'ve)?\\s+(?:has|have|did)(?:\\s+(?:already|yes))?$`).test(t)) return { kind: 'yes' };
  return null; // a bare "yes": the usual answer path (it must be recent)
}

/**
 * A part payment said in reply to the waiting question: recorded on the share (it stays open; never more than is left), and the question
 * is answered as "not the whole share" (so a credit it was about is not netted: part of it may be something else, and it goes to the
 * normal money-in rules). Returns what the router needs to say it and to undo it, or null when the share is gone or the amount does not fit.
 */
export function recordSplitPart(state: UserState, q: Question, amount: number, now: Date): { split: SplitBill; person: SplitPerson; before: SplitPerson } | null {
  const a = decodeSplitAsk(q.subjectId);
  const hit = a ? shareOf(state, a) : undefined;
  if (!a || !hit || !owing(hit.split, hit.person) || !(amount > 0) || amount >= leftToPay(hit.person)) return null;
  const before = structuredClone(hit.person);
  hit.person.paidMinor = Math.max(0, hit.person.paidMinor ?? 0) + amount;
  q.status = 'answered';
  q.answer = '2';
  q.answeredAt = now.toISOString();
  settleSplits(state, now);
  return { split: hit.split, person: hit.person, before };
}

/** "How much did Jay pay?" was asked and the reply did not say: the question is let go (never asked again), the share left as it is. */
export function letSplitQuestionGo(state: UserState, q: Question, now: Date): void {
  if (q.status === 'answered') { q.answeredAt = now.toISOString(); settleSplits(state, now); return; } // a no (readSplitPaidReply): kept as answered
  q.status = 'skipped';
  q.answeredAt = now.toISOString();
  const a = decodeSplitAsk(q.subjectId);
  if (a && (state.asked ?? []).some((e) => e.key.toLowerCase() === a.key && !e.outcome)) settleAsk(state, a.key, 'ignored', now);
}

/** The record behind a split_paid question (for the router's words). */
export function splitAskOf(q: Question): SplitAsk | null {
  return q.kind === 'split_paid' ? decodeSplitAsk(q.subjectId) : null;
}

// ---------------------------------------------------------------------------
// Run 8 task 17.1: urgent notes (URGENT_NOTES_ENABLED=1) and the 24-hour answer to "Is this from Max?"
// ---------------------------------------------------------------------------

/** A yes or no to "Is this from Max?" is read for this long after it was asked, or until Stash's next question (checkAnswerOpen). */
export const CHECK_ANSWER_MS = 24 * HOUR_MS;

/** Is this a waiting "Is this from Max?" question (engine/splitMatch.ts isCheckAsk)? */
export function isSplitCheck(q: Question): boolean {
  if (q.kind !== 'split_paid') return false;
  const a = decodeSplitAsk(q.subjectId);
  return a !== null && isCheckAsk(a);
}

const askedWithin = (q: Question, now: Date, ms: number): boolean => {
  const t = q.askedAt ? Date.parse(q.askedAt) : NaN;
  return Number.isFinite(t) && now.getTime() - t >= 0 && now.getTime() - t <= ms;
};

/**
 * The split question ("Is this from Max?", "Has Jay paid the £20?") a bare "yes" / "no" / "1" / "2" may still answer after the router's
 * 30 minutes (owner question 147; every split question since production readiness R8-10): the LATEST question Stash asked, asked in the last CHECK_ANSWER_MS, with no message from Stash since that asks
 * something else (a '?'). Undefined otherwise; the general rule is unchanged for every other question.
 */
export function checkAnswerOpen(state: UserState, now: Date): Question | undefined {
  if (!live(state)) return undefined;
  let latest: Question | undefined;
  for (const q of state.questions ?? []) if (q.status === 'asked' && (!latest || (q.askedAt ?? '') > (latest.askedAt ?? ''))) latest = q;
  // (Production readiness R8-10: every split question, the 08:30 "Has Jay paid the £20?" nudge too, not only "Is this from Max?": the
  // person answers when they next look at their phone. Same 24 hours, same "no later question" rule.)
  if (!latest || !latest.askedAt || latest.kind !== 'split_paid' || !askedWithin(latest, now, CHECK_ANSWER_MS)) return undefined;
  const at: IsoTime = latest.askedAt;
  // Review finding 2: the message that carried the question is never "the next question", however much later the sender stamped it
  // (its id is on the question; a save from before the id was kept is known by carrying the question's own words).
  const own = decodeSplitAsk(latest.subjectId)?.m;
  const prompt = singleQuestionMark(latest.prompt);
  const later = (state.outbox ?? []).some((m) => m.at > at && m.text.includes('?') && m.id !== own && !m.text.includes(prompt));
  return later ? undefined : latest;
}

/** Review finding 2: the id of the message that carried a split_paid question (scheduler.ts sendProactive, brain/urgent.ts). */
export function splitQuestionCarriedBy(q: Question, messageId: string): void {
  if (q.kind !== 'split_paid' || !messageId) return;
  const a = decodeSplitAsk(q.subjectId);
  if (a) q.subjectId = encodeSplitAsk({ ...a, m: messageId });
}

/**
 * The split notes that go as their own message (brain/urgent.ts), oldest first: each "Max paid £30 for dinner." still owed, then at most
 * ONE "Is this from Max?" question, and only while no other one asked in the last CHECK_ANSWER_MS waits (one such question open at a
 * time, so a bare "yes" is never in doubt). Empty when splits are off or there are none. `sent` marks each told / asked exactly as
 * the riding path does (splitNoteTold; status asked, splitQuestionAsked), so it never goes twice, either way.
 */
export function splitUrgentDue(state: UserState, now: Date, deps: Pick<Deps, 'baseUrl'>): UrgentNote[] {
  if (!live(state)) return [];
  if (!Array.isArray(state.questions)) state.questions = [];
  settleSplits(state, now);
  const out: UrgentNote[] = notesOwed(state, now).map((n) => ({
    kind: 'split_paid' as const,
    text: copy.paidNote(n),
    template: splitPaidTemplate({ name: n.name, amount: pageAmount(n.amount, n.currency) }),
    sent: () => splitNoteTold(state, n.key, now),
  }));
  const waiting = (state.questions ?? []).some((q) => q.status === 'asked' && isSplitCheck(q) && askedWithin(q, now, CHECK_ANSWER_MS));
  const q = waiting ? undefined : (state.questions ?? []).find((x) => x.status === 'queued' && isSplitCheck(x));
  const a = q ? decodeSplitAsk(q.subjectId) : null;
  if (q && a) {
    out.push({
      kind: 'split_check',
      text: `${singleQuestionMark(q.prompt)}\n${optionLines(q)}`,
      template: splitCheckTemplate({ amount: pageAmount(a.amt ?? 0, a.cur), payer: a.payer ?? '', name: a.name }),
      sent: (m) => {
        q.status = 'asked';
        q.askedAt = now.toISOString();
        splitQuestionAsked(state, q, now, deps);
        splitQuestionCarriedBy(q, m.id);
      },
    });
  }
  return out;
}
