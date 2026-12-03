// The control panel's scenario buttons (PLAN.md section 1.1, `src/scheduler/`). Each one CHANGES THE WORLD:
// it injects transactions, moves the clock or sends a text as the user, and the normal
// engine, brain and scheduler produce whatever follows. Nothing here writes Stash's
// words. When a scenario does not apply it throws one plain sentence for the panel.
import { threadLength } from '../transport/outbox';
import type { Deps, IsoDay, TimeZone, Obligation, Pence, Persona, QuestionKind, ScenarioId, Snapshot, Txn, UserState } from '../types';
import { refresh } from '../brain/context';
import { afterNewTxns } from '../brain/events';
import { removeUser } from '../brain/identity';
import { onboardUser } from '../brain/onboard';
import { handleInbound } from '../brain/router';
import { addDays, diffDays, isQuietHours, localAt, localMinutes, toLocalIsoDay, weekEndOf } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { slugKey } from '../engine/normalise';
import { occurrencesBetween } from '../engine/week';
import { getPersona } from '../fixtures/personas';
import { MERCHANTS, lookupMerchant } from '../fixtures/merchants';
import { advance, advanceTo } from './scheduler';
import { threshold, withCurrency } from '../money';
import { exampleMoney } from '../copy/format';
import { seedTwoBanksAndGoals } from '../fixtures/twoBanks';

type Everyday = Persona['everyday'][number];

/** The size of a "pound" in the scripted demo spends: one pound, or its naira equivalent for a naira user (THRESHOLDS.scenario_unit). */
const unitOf = (state: UserState): Pence => threshold('scenario_unit', state.profile.currency);
const NO_FEED = { everyday: false } as const;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function load(deps: Deps, userId: string): { state: UserState; persona: Persona; tz: TimeZone } {
  const state = deps.store.get(userId);
  if (!state) throw new Error('We could not find that user.');
  const persona = getPersona(state.profile.personaId);
  if (!persona) throw new Error('That demo bank is not available any more.');
  return { state, persona, tz: timeZoneFor(state.profile) };
}

/** Fresh numbers for the user right now (also saves the refreshed analysis). */
function look(deps: Deps, userId: string): { state: UserState; persona: Persona; snap: Snapshot; now: Date; tz: TimeZone } {
  const { state, persona, tz } = load(deps, userId);
  const now = deps.clock.now();
  const snap = refresh(state, now);
  deps.store.put(state);
  return { state, persona, snap, now, tz };
}

/** The next time the user's own clock shows hhmm: later today, or else tomorrow. */
function nextAt(now: Date, hhmm: string, tz: TimeZone): Date {
  const today = toLocalIsoDay(now, tz);
  const t = localAt(today, hhmm, tz);
  return t.getTime() > now.getTime() ? t : localAt(addDays(today, 1), hhmm, tz);
}

/** A varied but repeatable pick from the persona's everyday spends. */
function everydayPick(persona: Persona, today: IsoDay, n: number): Everyday {
  const list = persona.everyday;
  return list[(Math.abs(diffDays('2026-01-01', today)) + n) % list.length];
}

function spendTxn(state: UserState, persona: Persona, now: Date, n: number, item: Everyday, amount: Pence): Txn {
  const tz = timeZoneFor(state.profile);
  return {
    id: `${persona.id}-sim-${now.getTime().toString(36)}-${state.txns.length + n}`,
    date: toLocalIsoDay(now, tz),
    amount: -Math.abs(amount),
    description: item.description,
    type: item.description === 'CASH WITHDRAWAL' ? 'atm' : 'card',
    category: item.category,
  };
}

/** Splits an amount into n whole-pence parts by the given shares; the last part takes the remainder. */
function split(total: Pence, shares: number[]): Pence[] {
  const parts: Pence[] = [];
  let used = 0;
  shares.forEach((s, i) => {
    const part = i === shares.length - 1 ? total - used : Math.floor(total * s);
    parts.push(part);
    used += part;
  });
  return parts.filter((p) => p > 0);
}

async function inject(deps: Deps, userId: string, txns: Txn[]): Promise<void> {
  await afterNewTxns(deps, userId, txns, { source: 'bank' });
}

async function say(deps: Deps, userId: string, text: string): Promise<void> {
  await handleInbound(deps, { userId, text, channel: 'simulator' });
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

/**
 * Runs a scenario. Returns a one-line note for the panel when the world changed but
 * Stash rightly said nothing yet (e.g. a new question waits behind one already asked).
 */
/** For a question the persona didn't script, the answer that never adds money to the week. */
const SAFE_ANSWER: Record<QuestionKind, string> = {
  p2p_in: '2', p2p_out: '1', amount_changed: '1', maybe_refund: '1', variable_income: '1',
  few_sightings: '1', missing_payment: '2', duplicate_sub: '1', unknown_merchant: '4', large_one_off: '2', own_or_spend: '2',
  // Run 7 (task 9.1): never raised yet. split_paid '2' never marks a share paid; basket '2' saves no "same as usual".
  basket: '2', split_paid: '2', people_in: '2',
};

export async function runScenario(deps: Deps, userId: string, id: ScenarioId): Promise<string | void> {
  if (id === 'new_subscription' || id === 'price_rise' || id === 'mystery_money') {
    const was = deps.store.get(userId);
    const sentBefore = was ? threadLength(was).outbox : 0; // hardening D10: trimmed messages counted
    await runScenarioInner(deps, userId, id);
    const after = deps.store.get(userId);
    if (after && threadLength(after).outbox === sentBefore) {
      if (after.questions.some((q) => q.status === 'asked')) return 'Added. Stash will ask about it once the question it already asked is answered (or after a day).';
      if (after.profile.paused) return 'Added. Stash is paused, so it stays quiet.';
      return 'Added. Stash will ask about it with its next message (one question a day, never in quiet hours).';
    }
    return;
  }
  return runScenarioInner(deps, userId, id);
}

async function runScenarioInner(deps: Deps, userId: string, id: ScenarioId): Promise<void> {
  switch (id) {
    case 'reset':
      removeUser(deps, userId);
      return;
    case 'welcome': return welcome(deps, userId);
    case 'answer_for_me': return answerForMe(deps, userId);
    case 'normal_day': return normalDay(deps, userId);
    case 'go_over_today': return goOverToday(deps, userId);
    case 'blow_the_week': return blowTheWeek(deps, userId);
    case 'end_of_day': {
      const { tz } = load(deps, userId);
      await advanceTo(deps, nextAt(deps.clock.now(), '20:30', tz));
      return;
    }
    case 'morning': {
      const { tz } = load(deps, userId);
      await advanceTo(deps, localAt(addDays(toLocalIsoDay(deps.clock.now(), tz), 1), '08:30', tz));
      return;
    }
    case 'daily_on': load(deps, userId); return say(deps, userId, 'daily on');
    case 'daily_off': load(deps, userId); return say(deps, userId, 'daily off');
    case 'under_budget_week': return weekOfSpending(deps, userId, 0.4);
    case 'over_budget_week': return weekOfSpending(deps, userId, 1.5);
    case 'end_of_week': {
      const { tz } = load(deps, userId);
      await advanceTo(deps, nextSundayReview(deps.clock.now(), tz));
      return;
    }
    case 'payday': return payday(deps, userId);
    case 'pay_lower': return payLower(deps, userId);
    case 'bill_coming_up': return billComingUp(deps, userId);
    case 'new_subscription': return newSubscription(deps, userId);
    case 'price_rise': return priceRise(deps, userId);
    case 'mystery_money': return mysteryMoney(deps, userId);
    // The text is typed in the user's own currency (a naira user is never sent "£400").
    case 'set_goal': return say(deps, userId, withCurrency(load(deps, userId).state.profile.currency, () => `I want to save ${exampleMoney('goal')} for a holiday by March`));
    case 'log_cash': return say(deps, userId, withCurrency(load(deps, userId).state.profile.currency, () => `spent ${exampleMoney('haircut')} cash on a haircut`));
    case 'ask_question': return say(deps, userId, withCurrency(load(deps, userId).state.profile.currency, () => `can I afford a ${exampleMoney('jacket')} jacket this week?`));
    // 'pause' is the soft pause (brain/router.ts: the pause intent; the reply says "Text RESUME to start again"). It is not STOP:
    // STOP is the full opt-out (brain/stop.ts), which the panel must not send from a button labelled Pause.
    case 'pause': load(deps, userId); return say(deps, userId, 'pause');
    case 'resume': load(deps, userId); return say(deps, userId, 'RESUME');
    case 'plus_day': load(deps, userId); await advance(deps, 1440); return;
    case 'plus_week': load(deps, userId); await advance(deps, 10080); return;
    // Owner phone test, 17 Nov 2026 (simulator only, like every scenario: the route exists only with SIMULATOR=1).
    case 'two_banks_goals': {
      const { state } = load(deps, userId);
      seedTwoBanksAndGoals(state, deps.clock.now());
      refresh(state, deps.clock.now());
      deps.store.put(state);
      return;
    }
  }
}

/** This week's Sunday 18:00, or next week's when that has already passed. */
function nextSundayReview(now: Date, tz: TimeZone): Date {
  const sunday = weekEndOf(toLocalIsoDay(now, tz));
  const at = localAt(sunday, '18:00', tz);
  return at.getTime() > now.getTime() ? at : localAt(addDays(sunday, 7), '18:00', tz);
}

// --- Fresh start and answers ------------------------------------------------

// The control panel's "Welcome" button: an ADMIN reset and replay of one demo user (behind SIMULATOR=1 and the admin secret).
// It is the only place a user is removed and signed up again, and it keeps the same id so the panel keeps pointing at them.
// A sign-up form can never do this (onboardUser leaves a known number alone).
async function welcome(deps: Deps, userId: string): Promise<void> {
  const { state } = load(deps, userId);
  const { name, phone, personaId } = state.profile;
  const input = {
    name, phone, personaId, consent: true, ...(state.profile.email ? { email: state.profile.email } : {}),
    channel: state.flags.channel, sendToWhatsApp: state.flags.sendToWhatsApp, sendToIMessage: state.flags.sendToIMessage,
    // Someone who had already texted still has: the replay is for the demo, it does not make them a stranger again.
    lastIMessageAt: state.flags.lastIMessageAt, lastInboundAt: state.flags.lastInboundAt,
  };
  removeUser(deps, userId);
  await onboardUser(deps, input, { userId });
}

async function answerForMe(deps: Deps, userId: string): Promise<void> {
  const { state, persona } = load(deps, userId);
  if (!state.questions.some((q) => q.status === 'asked')) {
    throw new Error('There is no question waiting for an answer right now.');
  }
  for (let loops = 0; loops < 6; loops++) {
    const q = deps.store.require(userId).questions.find((x) => x.status === 'asked');
    if (!q) return;
    const subject = `${q.subjectId} ${slugKey(q.subjectId)}`.toUpperCase();
    const match = persona.expected.answers.find(
      (a) => a.kind === q.kind && (subject.includes(a.subjectIncludes.toUpperCase()) || subject.includes(slugKey(a.subjectIncludes).toUpperCase())),
    );
    await say(deps, userId, match?.optionKey ?? SAFE_ANSWER[q.kind]);
  }
}

// --- Days and weeks ---------------------------------------------------------

async function normalDay(deps: Deps, userId: string): Promise<void> {
  const { tz } = load(deps, userId);
  const start = deps.clock.now();
  if (isQuietHours(start, tz) || localMinutes(start, tz) < 9 * 60) await advanceTo(deps, nextAt(start, '09:00', tz), NO_FEED);

  const { state, persona, snap, now } = look(deps, userId);
  const unit = unitOf(state);
  const remaining = snap.day.allowanceToday - snap.day.spentToday;
  if (remaining < 3 * unit) {
    throw new Error("Today's amount is already used up, so a normal day would not fit. Try Morning for a fresh day.");
  }

  // 2 or 3 typical spends that together use at most 90% of what is left today.
  const count = remaining >= 15 * unit ? 3 : 2;
  const picks = Array.from({ length: count }, (_, i) => everydayPick(persona, snap.today, i));
  const typical = picks.reduce((s, p) => s + Math.abs(p.amount), 0);
  const room = Math.floor(remaining * 0.9);
  const scale = typical > room ? room / typical : 1;
  const amounts = picks.map((p) => {
    const a = Math.max(1, Math.floor(Math.abs(p.amount) * scale));
    return a >= unit ? Math.floor(a / (unit / 10)) * (unit / 10) : a;
  });

  // Spread them over the rest of the day, then let it run to 20:30.
  const end = localAt(snap.today, '20:30', tz);
  const window = end.getTime() - now.getTime();
  for (let i = 0; i < count; i++) {
    if (window > 10 * 60_000) await advanceTo(deps, new Date(now.getTime() + Math.floor((window * (i + 1)) / (count + 1))), NO_FEED);
    await inject(deps, userId, [spendTxn(state, persona, deps.clock.now(), i, picks[i], amounts[i])]);
  }
  if (end.getTime() > deps.clock.now().getTime()) await advanceTo(deps, end, NO_FEED);
}

async function goOverToday(deps: Deps, userId: string): Promise<void> {
  const { state, persona, snap, now } = look(deps, userId);
  const unit = unitOf(state);
  const amount = Math.max(15 * unit, snap.day.allowanceToday - snap.day.spentToday + 15 * unit);
  await inject(deps, userId, [spendTxn(state, persona, now, 0, everydayPick(persona, snap.today, 3), amount)]);
}

async function blowTheWeek(deps: Deps, userId: string): Promise<void> {
  const { state, persona, snap, now } = look(deps, userId);
  const total = Math.max(0, snap.day.remainingWeek) + 40 * unitOf(state);
  const amounts = split(total, [0.45, 0.35, 0.2]);
  for (let i = 0; i < amounts.length; i++) {
    const current = deps.store.require(userId);
    await inject(deps, userId, [spendTxn(current, persona, now, i, everydayPick(persona, snap.today, 4 + i), amounts[i])]);
  }
}

/** Light (40%) or heavy (150%, ending over the week) spending each day up to Saturday, then Sunday 18:00 and the review. */
async function weekOfSpending(deps: Deps, userId: string, share: number): Promise<void> {
  const { tz } = load(deps, userId);
  const review = nextSundayReview(deps.clock.now(), tz);
  const reviewDay = toLocalIsoDay(review, tz);
  const first = deps.clock.now();
  const today = toLocalIsoDay(first, tz);
  for (let day = today; day < reviewDay; day = addDays(day, 1)) {
    if (day === today && localMinutes(first, tz) >= 18 * 60) continue;
    const noon = localAt(day, '12:00', tz);
    if (noon.getTime() > deps.clock.now().getTime()) await advanceTo(deps, noon, NO_FEED);

    const { state, persona, snap, now } = look(deps, userId);
    const unit = unitOf(state);
    let amount = Math.max(Math.round(snap.day.allowanceToday * share), 3 * unit);
    // A day's allowance shrinks as the week is spent, so 150% of it every day never quite uses the
    // whole week up. A heavy week must end over: its last day takes whatever is left plus a bit more.
    if (share > 1 && addDays(day, 1) >= reviewDay) {
      amount = Math.max(amount, Math.max(0, snap.day.remainingWeek) + Math.max(5 * unit, Math.round(snap.plan.available * 0.1)));
    }
    const parts = amount >= 6 * unit ? split(amount, [0.6, 0.4]) : [amount];
    const txns = parts.map((p, i) => spendTxn(state, persona, now, i, everydayPick(persona, snap.today, i), p));
    await inject(deps, userId, txns);
  }
  await advanceTo(deps, review, NO_FEED);
}

// --- Money in and out -------------------------------------------------------

/** The most recent transaction of a stream or obligation. */
function latestTxn(state: UserState, ids: string[]): Txn | undefined {
  const set = new Set(ids);
  return state.txns
    .filter((t) => set.has(t.id))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1))[0];
}

async function payday(deps: Deps, userId: string): Promise<void> {
  const { snap, state, tz } = look(deps, userId);
  const stream = snap.analysis.incomes
    .filter((s) => s.counted)
    .sort((a, b) => b.weeklyEstimate - a.weeklyEstimate || a.key.localeCompare(b.key))[0];
  if (!stream?.nextExpected) {
    throw new Error(`I don't know when ${state.profile.name}'s next pay is due, so there is nothing to land.`);
  }
  const at = localAt(stream.nextExpected, '13:05', tz);
  if (at.getTime() <= deps.clock.now().getTime()) {
    throw new Error('That pay is due today or already past, so the clock cannot jump to it. Try +1 day.');
  }
  await advanceTo(deps, at);
}

async function payLower(deps: Deps, userId: string): Promise<void> {
  const { state, persona, snap, now, tz } = look(deps, userId);
  const stream = snap.analysis.incomes
    .filter((s) => s.counted && (s.pattern === 'variable' || s.pattern === 'irregular'))
    .sort((a, b) => b.weeklyEstimate - a.weeklyEstimate || a.key.localeCompare(b.key))[0];
  const last = stream ? latestTxn(state, stream.txnIds) : undefined;
  if (!stream || !last) throw new Error(`${persona.name}'s pay doesn't vary. Try Priya or Jay.`);
  const credit: Txn = {
    id: `${persona.id}-sim-${now.getTime().toString(36)}-${state.txns.length}`,
    date: toLocalIsoDay(now, tz),
    amount: Math.round(stream.typicalAmount * 0.6),
    description: last.description,
    type: last.type,
    ...(last.counterparty ? { counterparty: last.counterparty } : {}),
  };
  await inject(deps, userId, [credit]);
}

async function billComingUp(deps: Deps, userId: string): Promise<void> {
  const { snap, tz } = look(deps, userId);
  const now = deps.clock.now();
  const bills = snap.analysis.obligations
    .filter((o) => o.counted && o.nextDue)
    .sort((a, b) => b.amount - a.amount || a.key.localeCompare(b.key));
  const biggest = bills[0];
  if (!biggest) throw new Error('There is no bill with a known due date yet.');
  // The first due date whose heads-up (18:00, two days before) is still ahead.
  const from = toLocalIsoDay(now, tz);
  const due = occurrencesBetween(biggest, from, addDays(from, 400))
    .find((d) => localAt(addDays(d, -2), '18:00', tz).getTime() > now.getTime());
  if (!due) throw new Error('There is no bill with a known due date yet.');
  await advanceTo(deps, localAt(addDays(due, -2), '18:00', tz));
}

/** Descriptions the merchant table reads as a subscription, used when the user has never paid that one. */
const NEW_SUBSCRIPTIONS = ['DUOLINGO PLUS', 'AMAZON PRIME', 'NOW TV', 'PLAYSTATION PLUS', 'AUDIBLE UK', 'DISNEY PLUS', 'NETFLIX.COM', 'SPOTIFY'];

async function newSubscription(deps: Deps, userId: string): Promise<void> {
  const { state, persona, now, tz } = look(deps, userId);
  const paid = new Set(state.txns.map((t) => lookupMerchant(t.description)?.key).filter((k): k is string => Boolean(k)));
  const known = new Set(MERCHANTS.filter((m) => m.info.kind === 'subscription').map((m) => m.info.key));
  const description = NEW_SUBSCRIPTIONS.find((d) => {
    const info = lookupMerchant(d);
    return info !== undefined && known.has(info.key) && !paid.has(info.key);
  });
  if (!description) throw new Error('You already pay for every subscription I know how to add.');
  const today = toLocalIsoDay(now, tz);
  const charge = (date: IsoDay, n: number): Txn => ({
    id: `${persona.id}-sim-${now.getTime().toString(36)}-${state.txns.length + n}`,
    date, amount: -999, description, type: 'card',
  });
  await inject(deps, userId, [charge(addDays(today, -28), 0), charge(today, 1)]);
}

async function priceRise(deps: Deps, userId: string): Promise<void> {
  const { state, persona, snap, now, tz } = look(deps, userId);
  const ruled = new Set(state.rules.map((r) => slugKey(r.key)));
  const asked = new Set(state.questions.filter((q) => q.kind === 'amount_changed').map((q) => slugKey(q.subjectId)));
  const sub: Obligation | undefined = snap.analysis.obligations
    .filter((o) => o.counted && o.kind === 'subscription' && !ruled.has(slugKey(o.key)) && !asked.has(slugKey(o.key)))
    .sort((a, b) => b.amount - a.amount || a.key.localeCompare(b.key))[0];
  const last = sub ? latestTxn(state, sub.txnIds) : undefined;
  if (!sub || !last) throw new Error('There is no subscription to put the price up on yet.');
  const raised: Txn = {
    id: `${persona.id}-sim-${now.getTime().toString(36)}-${state.txns.length}`,
    date: toLocalIsoDay(now, tz),
    amount: -Math.round(sub.amount * 1.2),
    description: last.description,
    type: last.type,
    ...(last.counterparty ? { counterparty: last.counterparty } : {}),
  };
  await inject(deps, userId, [raised]);
}

async function mysteryMoney(deps: Deps, userId: string): Promise<void> {
  const { state, persona, now, tz } = look(deps, userId);
  await inject(deps, userId, [{
    id: `${persona.id}-sim-${now.getTime().toString(36)}-${state.txns.length}`,
    date: toLocalIsoDay(now, tz), amount: 7500, description: 'A PATEL', counterparty: 'A PATEL', type: 'faster_payment',
  }]);
}
