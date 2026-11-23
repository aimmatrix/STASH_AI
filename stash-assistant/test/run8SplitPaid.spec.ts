// Run 8 task 17.1: "did they pay", the owner's way (questions 146 and 147).
//   146: checked at every bank sync, no tap needed. Sure on the reference, or the exact amount of ONE open share from a person-shaped
//        payer whose name has the friend's first name as a whole word (or a bank name confirmed for them). Otherwise "£30 came in from
//        A SMITH. Is this from Max? I'll mark it paid." once; a yes remembers "Max pays as A SMITH"; a no never asks about that credit
//        again. A part amount from a name that agrees keeps the part question. SPLIT_CLAIM_WAIT_HOURS is only the fallback.
//   147 (URGENT_NOTES_ENABLED=1): "Max paid £30 for dinner." and "Is this from Max?" go as their own message: at once inside the window,
//        after quiet hours, outside the window only as their template (else when the window next opens), never dropped, 3 a day.
//   A yes or no to "Is this from Max?" is read for 24 hours, or until Stash's next question.
// The pure table is in test/run7Defects12.spec.ts (D1 / 146) and test/splitMatch.spec.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { afterNewTxns } from '../src/brain/events';
import { settleSplits, CHECK_ANSWER_MS } from '../src/brain/splitPaid';
import { sendUrgent, URGENT_PER_DAY, URGENT_RETRY_MS } from '../src/brain/urgent';
import { advanceTo, tickUser } from '../src/scheduler/scheduler';
import { decodeSplitAsk, SPLIT_CLAIM_WAIT_HOURS, SPLIT_NOTE_DAYS } from '../src/engine/splitMatch';
import { markClaimed, newSplitToken } from '../src/split/token';
import { getKnowledge, knowledgeLinesForPrompt, knowledgeLinesShown } from '../src/brain/knowledge';
import { validCall } from '../src/transport/templates';
import { signUp } from './support/signUp';
import type { Deps, OutboundKind, OutboundMessage, Question, SendOptions, SendRoute, SplitBill, Txn, UserState } from '../src/types';

const MON = '2026-11-09';
const TUE = '2026-11-10';
const BASE = 'https://stash.example';
const MAX = 'STASH-MM11';

afterEach(() => vi.unstubAllEnvs());

function split(at: string, o: Partial<SplitBill> & { n?: number } = {}): SplitBill {
  const n = o.n ?? 1;
  return {
    id: `sp_${n}`, label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 3000,
    people: [{ name: 'Max', owedMinor: 3000, status: 'open', ref: n === 1 ? MAX : `STASH-MM${10 + n}` }],
    token: newSplitToken(), tokenAt: at, createdDay: MON, createdAt: at, spendTxnId: `din_${n}`, ...o,
  };
}

const fp = (id: string, payer: string, o: Partial<Txn> = {}): Txn => ({ id, date: MON, amount: 3000, description: payer, counterparty: payer, type: 'faster_payment', ...o });

interface Sent { kind: OutboundKind; text: string; opts?: SendOptions }

async function world(o: { urgent?: boolean; splits?: (at: string) => SplitBill[]; route?: () => SendRoute; refuse?: () => boolean; driftMs?: number } = {}) {
  vi.stubEnv('SPLIT_ENABLED', '1');
  if (o.urgent) vi.stubEnv('URGENT_NOTES_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const rec = createRecordingSender(store, clock);
  const sent: Sent[] = [];
  let drift = 0; // set after sign-up: the sender stamps its message this much later than the caller's now (a real clock moves)
  const send = Object.assign(async (userId: string, kind: OutboundKind, text: string, opts?: SendOptions): Promise<OutboundMessage> => {
    if (drift) clock.set(new Date(clock.now().getTime() + drift).toISOString());
    const m = await rec(userId, kind, text);
    sent.push({ kind, text, ...(opts ? { opts } : {}) });
    return o.refuse?.() ? { ...m, delivery: { channel: 'whatsapp', ok: false, status: 'refused' } } : m;
  }, o.route ? { route: () => o.route!() } : {});
  const deps: Deps = { store, clock, llm: null, send, baseUrl: BASE };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  st.profile.trialEndsAt = '2027-06-01T12:00:00.000Z'; // updates never stop inside these tests
  clock.set(londonAt(MON, '12:00').toISOString());
  const at = clock.now().toISOString();
  const splits = o.splits ? o.splits(at) : [split(at)];
  for (const sp of splits) st.txns.push({ id: sp.spendTxnId!, date: MON, amount: -sp.totalMinor, description: 'DISHOOM LONDON', type: 'card', category: 'Food' });
  st.splits = splits;
  refresh(st, clock.now());
  store.put(st);
  sent.length = 0;
  drift = o.driftMs ?? 0;
  const s = () => store.require(userId);
  const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const week = () => { const d = refresh(s(), clock.now()).day; return d.spentBeforeToday + d.spentToday; };
  const land = (t: Txn) => afterNewTxns(deps, userId, [t], { source: 'bank' });
  const person = (n = 1) => s().splits!.find((x) => x.id === `sp_${n}`)!.people[0];
  const waiting = (): Question[] => s().questions.filter((q) => q.kind === 'split_paid' && (q.status === 'queued' || q.status === 'asked'));
  const set = (day: string, hhmm: string) => clock.set(londonAt(day, hhmm).toISOString());
  const urgentNow = async () => { const out = await sendUrgent(deps, s(), clock.now()); store.put(s()); return out; };
  return { store, clock, deps, userId, sent, s, say, week, land, person, waiting, set, urgentNow };
}

const CHECK = (payer: string, amount = '£30') => `${amount} came in from ${payer}. Is this from Max? I'll mark it paid.`;
const incomeHas = (s: UserState, id: string) => (s.analysis?.incomes ?? []).some((i) => i.txnIds.includes(id));

function clean(messages: readonly { kind: OutboundKind; text: string }[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

/** Marks the waiting question asked now (as the riding path does), so a bare reply can answer it. */
function ask(w: Awaited<ReturnType<typeof world>>): Question {
  const q = w.waiting()[0];
  q.status = 'asked';
  q.askedAt = w.clock.now().toISOString();
  w.store.put(w.s());
  return q;
}

describe('146: sure with no question, or asked once', () => {
  it('the exact £30 from MAX POWER: paid at the sync with no tap, netted once, never income, no question', async () => {
    const w = await world();
    const before = w.week();
    const out = await w.land(fp('c1', 'MAX POWER'));
    expect(out.filter((m) => m.kind === 'question')).toEqual([]);
    expect(w.person()).toMatchObject({ status: 'paid', paidMinor: 3000, paidTxnId: 'c1' });
    expect(w.waiting()).toEqual([]);
    expect(w.week()).toBe(before - 3000);
    for (let i = 0; i < 3; i++) refresh(w.s(), w.clock.now());
    expect(w.week()).toBe(before - 3000);
    expect(incomeHas(w.s(), 'c1')).toBe(false);
  });

  it('£30 from A SMITH: "Is this from Max?" once, the credit held (not income, not spending), the share open', async () => {
    const w = await world();
    const before = w.week();
    await w.land(fp('c1', 'A SMITH'));
    expect(w.waiting().map((q) => [q.status, q.prompt])).toEqual([['queued', CHECK('A SMITH')]]);
    expect(w.person().status).toBe('open');
    expect(w.week()).toBe(before);
    expect(incomeHas(w.s(), 'c1')).toBe(false);
    expect(w.s().analysis!.txns.some((t) => t.id === 'c1')).toBe(false);
  });

  it('a part amount from a name that agrees keeps the part question', async () => {
    const w = await world();
    await w.land(fp('c1', 'MAX POWER', { amount: 1000 }));
    expect(w.waiting().map((q) => q.prompt)).toEqual(["£10 came in from MAX POWER. Is that part of Max's £30 for dinner?"]);
    expect(w.person().status).toBe('open');
  });
});

describe('146: a yes remembers "Max pays as A SMITH"; a no never asks about that credit again', () => {
  it('yes: paid, netted once, the bank name saved for Max (never to a model, never shown), and the next exact credit from it is sure', async () => {
    const w = await world({ splits: (at) => [split(at), split(at, { n: 2, totalMinor: 3000, ownShareMinor: 1500, people: [{ name: 'Max', owedMinor: 1500, status: 'open', ref: 'STASH-MM12' }] })] });
    const before = w.week();
    await w.land(fp('c1', 'A SMITH'));
    ask(w);
    const reply = await w.say('yes');
    clean(reply);
    expect(reply[0].text).toContain("I've marked Max's £30 for dinner as paid, and it comes off your spending. Next time A SMITH pays, I'll know it's Max.");
    expect(w.person()).toMatchObject({ status: 'paid', paidTxnId: 'c1' });
    expect(w.week()).toBe(before - 3000);
    expect(getKnowledge(w.s(), 'payer_alias', 'a smith')).toMatchObject({ value: 'max', source: 'answer', status: 'active' });
    expect(knowledgeLinesForPrompt(w.s()).join(' ')).not.toMatch(/SMITH/i);
    expect(knowledgeLinesShown(w.s()).join(' ')).not.toMatch(/SMITH/i);
    expect(w.s().rules.some((r) => /SMITH/.test(r.key))).toBe(false); // memory of a name, never a money-in rule
    // Max's £15 from A SMITH (written differently): sure, no question.
    await w.land(fp('c2', 'a. smith', { amount: 1500 }));
    expect(w.person(2)).toMatchObject({ status: 'paid', paidTxnId: 'c2' });
    expect(w.waiting()).toEqual([]);
    expect(w.week()).toBe(before - 4500);
  });

  it('"undo my answer" puts the share back and forgets the bank name; "forget Max" forgets it too', async () => {
    const w = await world();
    await w.land(fp('c1', 'A SMITH'));
    ask(w);
    await w.say('yes');
    expect(getKnowledge(w.s(), 'payer_alias', 'a smith')).toBeDefined();
    await w.say('undo');
    expect(w.person().status).toBe('open');
    expect(getKnowledge(w.s(), 'payer_alias', 'a smith')).toBeUndefined();
    ask(w);
    await w.say('yes');
    expect(getKnowledge(w.s(), 'payer_alias', 'a smith')).toBeDefined();
    await w.say('forget Max');
    expect(getKnowledge(w.s(), 'payer_alias', 'a smith')).toBeUndefined();
  });

  it('a business-shaped payer: a yes marks the share paid but no bank name is remembered', async () => {
    const w = await world();
    await w.land(fp('c1', 'BLUE MAX CAFE'));
    expect(w.waiting().map((q) => q.prompt)).toEqual([CHECK('BLUE MAX CAFE')]);
    ask(w);
    const reply = await w.say('yes');
    expect(reply[0].text).not.toMatch(/Next time/);
    expect(w.person().status).toBe('paid');
    expect(getKnowledge(w.s(), 'payer_alias', 'blue max cafe')).toBeUndefined();
  });

  it('no: the share stays open, the credit goes to the normal money-in rules, and that credit is never asked about again', async () => {
    const w = await world();
    const before = w.week();
    await w.land(fp('c1', 'A SMITH'));
    ask(w);
    await w.say('no');
    expect(w.person().status).toBe('open');
    expect(w.week()).toBe(before);
    expect(w.s().analysis!.txns.find((t) => t.id === 'c1')).toMatchObject({ type: 'faster_payment' });
    expect(getKnowledge(w.s(), 'payer_alias', 'a smith')).toBeUndefined();
    for (let i = 0; i < 3; i++) settleSplits(w.s(), new Date(w.clock.now().getTime() + i * 86_400_000));
    await w.land(fp('c1', 'A SMITH')); // the same credit again
    expect(w.waiting()).toEqual([]);
  });
});

describe('a yes or no to "Is this from Max?" is read for 24 hours, or until Stash asks something else', () => {
  it('a bare "yes" three hours later still answers it (the general 30 minutes does not apply to this kind)', async () => {
    const w = await world();
    await w.land(fp('c1', 'A SMITH'));
    ask(w);
    w.clock.set(new Date(w.clock.now().getTime() + 3 * 3_600_000).toISOString());
    await w.say('yes');
    expect(w.person().status).toBe('paid');
  });

  it('not after 24 hours, and not after Stash has asked another question', async () => {
    const late = await world();
    await late.land(fp('c1', 'A SMITH'));
    ask(late);
    late.clock.set(new Date(late.clock.now().getTime() + CHECK_ANSWER_MS + 60_000).toISOString());
    await late.say('yes');
    expect(late.person().status).toBe('open');

    const other = await world();
    await other.land(fp('c1', 'A SMITH'));
    ask(other);
    other.clock.set(new Date(other.clock.now().getTime() + 60 * 60_000).toISOString());
    await other.deps.send(other.userId, 'question', 'How much is your rent?');
    other.clock.set(new Date(other.clock.now().getTime() + 60_000).toISOString());
    await other.say('yes');
    expect(other.person().status).toBe('open');
  });

  // (Production readiness R8-10, 23 Nov 2026: this pinned the lost answer (review 08, REPORT.md "still open"). The nudge Stash sends at
  // 08:30 is answered when the person next looks: it takes a bare yes for the same 24 hours.)
  it('a nudge asked an hour ago takes a bare "yes" too', async () => {
    const w = await world();
    w.clock.set(londonAt('2026-11-13', '12:00').toISOString());
    settleSplits(w.s(), w.clock.now());
    const q = ask(w);
    expect(decodeSplitAsk(q.subjectId)?.t).toBe('nudge');
    w.clock.set(new Date(w.clock.now().getTime() + 60 * 60_000).toISOString());
    await w.say('yes');
    expect(w.person().status).toBe('paid');
  });
});

describe('review finding 2: the 24 hours hold on a real clock (the sender stamps its message later than the question)', () => {
  const twoHours = (w: Awaited<ReturnType<typeof world>>) => w.clock.set(new Date(w.clock.now().getTime() + 2 * 3_600_000).toISOString());

  it('urgent path (afterNewTxns): a yes two hours later marks paid', async () => {
    const w = await world({ urgent: true, driftMs: 5 });
    const out = await w.land(fp('c1', 'A SMITH'));
    expect(out.map((m) => m.kind)).toEqual(['split_check']);
    const q = w.waiting()[0];
    expect(out[0].at > q.askedAt!).toBe(true); // stamped after askedAt
    expect(decodeSplitAsk(q.subjectId)?.m).toBe(out[0].id);
    twoHours(w);
    await w.say('yes');
    expect(w.person().status).toBe('paid');
  });

  it('riding path (the 20:30 message): a yes two hours later marks paid', async () => {
    const w = await world({ driftMs: 5 });
    await w.land(fp('c1', 'A SMITH'));
    const out = await advanceTo(w.deps, londonAt(MON, '20:31'));
    const carrier = out.find((m) => m.text.includes('Is this from Max?'))!;
    expect(carrier).toBeDefined();
    const q = w.waiting()[0];
    expect(q.status).toBe('asked');
    expect(carrier.at > q.askedAt!).toBe(true);
    expect(decodeSplitAsk(q.subjectId)?.m).toBe(carrier.id);
    twoHours(w);
    await w.say('yes');
    expect(w.person().status).toBe('paid');
  });
});

describe('review finding 1c: a payer the history shows as a shop or a regular payer asks, and is never remembered', () => {
  it('a card payment to MAX POWER earlier: £30 from MAX POWER asks; a yes marks paid but saves no bank name', async () => {
    const w = await world();
    const st = w.s();
    st.txns.push({ id: 'shop1', date: '2026-11-02', amount: -1299, description: 'MAX POWER', counterparty: 'MAX POWER', type: 'card' });
    w.store.put(st);
    await w.land(fp('c1', 'MAX POWER'));
    expect(w.person().status).toBe('open');
    expect(w.waiting().map((q) => q.prompt)).toEqual([CHECK('MAX POWER')]);
    ask(w);
    const reply = await w.say('yes');
    expect(reply[0].text).not.toMatch(/Next time/);
    expect(w.person().status).toBe('paid');
    expect(getKnowledge(w.s(), 'payer_alias', 'max power')).toBeUndefined();
  });

  it('re-review 1: MAX POWER sent £5 and £7 before (a flatmate, not a shop): the £30 repayment is still sure', async () => {
    const w = await world();
    const st = w.s();
    st.txns.push(fp('r1', 'MAX POWER', { date: '2026-10-01', amount: 500 }), fp('r2', 'MAX POWER', { date: '2026-10-15', amount: 700 }));
    w.store.put(st);
    await w.land(fp('c1', 'MAX POWER'));
    expect(w.person()).toMatchObject({ status: 'paid', paidTxnId: 'c1' });
    expect(w.waiting()).toEqual([]);
  });

  it('re-review 1: a regular payer whose first name is not the friend\'s asks; a yes remembers it, and the remembered name wins after', async () => {
    const w = await world({ splits: (at) => [split(at), split(at, { n: 2, totalMinor: 3000, ownShareMinor: 1500, people: [{ name: 'Max', owedMinor: 1500, status: 'open', ref: 'STASH-MM12' }] })] });
    const st = w.s();
    st.txns.push(fp('r1', 'A SMITH', { date: '2026-10-01', amount: 5000 }), fp('r2', 'A SMITH', { date: '2026-10-15', amount: 5000 }));
    w.store.put(st);
    await w.land(fp('c1', 'A SMITH'));
    const q = ask(w);
    expect(decodeSplitAsk(q.subjectId)).toMatchObject({ why: 'name' });
    expect(decodeSplitAsk(q.subjectId)?.nb).toBeUndefined();
    await w.say('yes');
    expect(getKnowledge(w.s(), 'payer_alias', 'a smith')).toMatchObject({ value: 'max' });
    await w.land(fp('c2', 'A SMITH', { amount: 1500 }));
    expect(w.person(2)).toMatchObject({ status: 'paid', paidTxnId: 'c2' });
    expect(w.waiting()).toEqual([]);
  });

  it('earlier split repayments from the same name do not make a regular payer: each later exact share is still sure', async () => {
    const w = await world({ splits: (at) => [split(at), split(at, { n: 2, totalMinor: 3000, ownShareMinor: 1500, people: [{ name: 'Max', owedMinor: 1500, status: 'open', ref: 'STASH-MM12' }] }),
      split(at, { n: 3, totalMinor: 2000, ownShareMinor: 1000, people: [{ name: 'Max', owedMinor: 1000, status: 'open', ref: 'STASH-MM13' }] })] });
    await w.land(fp('c1', 'MAX POWER'));
    w.set(TUE, '12:00');
    await w.land(fp('c2', 'MAX POWER', { date: TUE, amount: 1500 }));
    w.set('2026-11-11', '12:00');
    await w.land(fp('c3', 'MAX POWER', { date: '2026-11-11', amount: 1000 }));
    expect([1, 2, 3].map((n) => w.person(n).status)).toEqual(['paid', 'paid', 'paid']);
    expect(w.waiting()).toEqual([]);
  });
});

describe('re-review 2 and 3, end to end', () => {
  it('MAX BANKS asks the first time; a yes remembers it ("Next time ..."), and the next exact credit from MAX BANKS is sure', async () => {
    const w = await world({ splits: (at) => [split(at), split(at, { n: 2, totalMinor: 3000, ownShareMinor: 1500, people: [{ name: 'Max', owedMinor: 1500, status: 'open', ref: 'STASH-MM12' }] })] });
    await w.land(fp('c1', 'MAX BANKS'));
    expect(w.person().status).toBe('open');
    ask(w);
    const reply = await w.say('yes');
    expect(reply[0].text).toContain("Next time MAX BANKS pays, I'll know it's Max.");
    expect(getKnowledge(w.s(), 'payer_alias', 'max banks')).toMatchObject({ value: 'max' });
    await w.land(fp('c2', 'MAX BANKS', { amount: 1500 }));
    expect(w.person(2)).toMatchObject({ status: 'paid', paidTxnId: 'c2' });
  });

  it('a bacs credit from MAX POWER (pay, a payout) is asked about; a standing order from MAX POWER is sure', async () => {
    const bacs = await world();
    await bacs.land(fp('c1', 'MAX POWER', { type: 'bacs' }));
    expect(bacs.person().status).toBe('open');
    expect(bacs.waiting().map((q) => q.prompt)).toEqual([CHECK('MAX POWER')]);
    const so = await world();
    await so.land(fp('c1', 'MAX POWER', { type: 'standing_order' }));
    expect(so.person()).toMatchObject({ status: 'paid', paidTxnId: 'c1' });
  });
});

describe('review finding 3: an undo forgets only a bank name its own answer saved', () => {
  const world2 = () => world({ splits: (at) => [split(at), split(at, { n: 2, totalMinor: 4500, ownShareMinor: 1500, people: [
    { name: 'Max', owedMinor: 1500, status: 'open', ref: 'STASH-MM12' }, { name: 'Priya', owedMinor: 1500, status: 'open', ref: 'STASH-PP12' }] })] });

  it.each(['no', 'yes'])('a later question about the same name ("two" shares), answered "%s" then undone, keeps the first yes\'s bank name', async (answer) => {
    const w = await world2();
    await w.land(fp('c1', 'A SMITH'));
    ask(w);
    await w.say('yes');
    expect(getKnowledge(w.s(), 'payer_alias', 'a smith')).toBeDefined();
    // £15 from A SMITH: Max's and Priya's £15 both fit, so it asks (about Max, whose confirmed name it is).
    await w.land(fp('c2', 'A SMITH', { amount: 1500 }));
    expect(w.waiting().map((q) => decodeSplitAsk(q.subjectId)?.why)).toEqual(['two']);
    ask(w);
    await w.say(answer);
    await w.say('undo');
    expect(getKnowledge(w.s(), 'payer_alias', 'a smith')).toMatchObject({ value: 'max', status: 'active' });
  });
});

describe('SPLIT_CLAIM_WAIT_HOURS is only the fallback', () => {
  it('with a linked bank, a matching credit after the tap settles it at the sync with no question; with none after 24 hours, "Has it arrived?"', async () => {
    expect(SPLIT_CLAIM_WAIT_HOURS).toBe(24);
    const w = await world();
    const st = w.s();
    st.bank = { linkedAt: w.clock.now().toISOString() } as unknown as UserState['bank'];
    markClaimed(st, 'sp_1', MAX, w.clock.now());
    w.store.put(st);
    w.set(MON, '14:00');
    await w.land(fp('c1', 'MAX POWER'));
    expect(w.person()).toMatchObject({ status: 'paid', paidTxnId: 'c1' });
    expect(w.waiting()).toEqual([]);

    const w2 = await world();
    const st2 = w2.s();
    st2.bank = { linkedAt: w2.clock.now().toISOString() } as unknown as UserState['bank'];
    markClaimed(st2, 'sp_1', MAX, w2.clock.now());
    settleSplits(st2, new Date(w2.clock.now().getTime() + 23 * 3_600_000));
    expect(w2.waiting()).toEqual([]);
    settleSplits(st2, new Date(w2.clock.now().getTime() + 25 * 3_600_000));
    expect(w2.waiting().map((q) => q.prompt)).toEqual(["Max says they've paid the £30 for dinner. Has it arrived?"]);
  });
});

describe('147: URGENT_NOTES_ENABLED=1, their own message', () => {
  it('inside the window: "Max paid £30 for dinner." goes at once at the sync, once, and never rides the day\'s message', async () => {
    const w = await world({ urgent: true });
    const out = await w.land(fp('c1', 'MAX POWER'));
    clean(out);
    expect(out.map((m) => [m.kind, m.text])).toEqual([['split_paid', 'Max paid £30 for dinner.']]);
    expect(await w.urgentNow()).toEqual([]);
    const later = await advanceTo(w.deps, londonAt(TUE, '20:31'));
    expect(later.some((m) => /Max paid|came in\./.test(m.text))).toBe(false);
  });

  it('"Is this from Max?" goes at once with its options, one at a time; the next waits until the first is answered', async () => {
    const w = await world({ urgent: true, splits: (at) => [split(at), split(at, { n: 2, totalMinor: 3000, ownShareMinor: 1500, people: [{ name: 'Max', owedMinor: 1500, status: 'open', ref: 'STASH-MM12' }] })] });
    const out = await w.land(fp('c1', 'A SMITH'));
    clean(out);
    expect(out.map((m) => [m.kind, m.text])).toEqual([['split_check', `${CHECK('A SMITH')}\n1 Yes, that's Max\n2 No, something else`]]);
    expect(w.waiting().map((q) => q.status)).toEqual(['asked']);
    const second = await w.land(fp('c2', 'B JONES', { amount: 1500 }));
    expect(second).toEqual([]); // queued behind the first
    expect(w.waiting().map((q) => q.status)).toEqual(['asked', 'queued']);
    // Nothing rides the day's message either.
    const evening = await advanceTo(w.deps, londonAt(MON, '20:31'));
    expect(evening.filter((m) => m.text.includes('came in from'))).toEqual([]);
    await w.say('1');
    expect(w.person().status).toBe('paid');
    const next = await w.urgentNow();
    expect(next.map((m) => m.kind)).toEqual(['split_check']);
    expect(next[0].text).toContain(CHECK('B JONES', '£15'));
  });

  it('in quiet hours nothing goes; it goes when quiet hours end (08:00)', async () => {
    const w = await world({ urgent: true });
    w.set(MON, '23:15');
    const out = await w.land(fp('c1', 'MAX POWER'));
    expect(out).toEqual([]);
    expect(w.person().status).toBe('paid');
    const morning = await advanceTo(w.deps, londonAt(TUE, '08:00'));
    expect(morning.filter((m) => m.kind === 'split_paid').map((m) => m.text)).toEqual(['Max paid £30 for dinner.']);
  });

  it('outside the window with no template id: nothing is tried; never dropped; first thing when the window opens (days later)', async () => {
    let route: SendRoute = { via: 'template', lang: 'en_GB', usedToday: false, ready: () => false };
    const w = await world({ urgent: true, route: () => route });
    const out = await w.land(fp('c1', 'MAX POWER'));
    expect(out).toEqual([]);
    expect(w.sent.filter((m) => m.kind === 'split_paid')).toEqual([]);
    w.set('2026-11-19', '10:00'); // past SPLIT_NOTE_DAYS
    expect(SPLIT_NOTE_DAYS).toBe(7);
    expect(await w.urgentNow()).toEqual([]);
    route = { via: 'free' };
    const sent = await tickUser(w.deps, w.userId, w.clock.now());
    expect(sent.filter((m) => m.kind === 'split_paid').map((m) => m.text)).toEqual(['Max paid £30 for dinner.']);
    expect(await w.urgentNow()).toEqual([]); // once
  });

  it('outside the window with an approved template: it goes as stash_split_paid (name and amount only); a second waits (one template a day)', async () => {
    let used = false;
    const w = await world({
      urgent: true,
      splits: (at) => [split(at), split(at, { n: 2, label: 'the gig' })],
      route: () => ({ via: 'template', lang: 'en_GB', usedToday: used, ready: () => true }),
    });
    w.set(MON, '14:00');
    await w.land(fp('c1', 'MAX POWER', { description: `MAX POWER ${MAX}` })); // two £30 shares for Max: only the reference is sure
    const first = w.sent.filter((m) => m.kind === 'split_paid');
    expect(first).toHaveLength(1);
    expect(first[0].opts?.template).toEqual({ name: 'stash_split_paid', vars: ['Max', '£30'] });
    expect(validCall('split_paid', first[0].opts?.template)).toBe(true);
    used = true;
    await w.land(fp('c2', 'MAX POWER', { description: 'MAX POWER STASH-MM12' }));
    expect(w.person(2).status).toBe('paid');
    expect(w.sent.filter((m) => m.kind === 'split_paid')).toHaveLength(1);
  });

  it('the check template carries the amount, the payer as the bank shows it and the first name; never a label, link or bank detail', async () => {
    const w = await world({ urgent: true, route: () => ({ via: 'template', lang: 'en_GB', usedToday: false, ready: () => true }) });
    await w.land(fp('c1', 'A SMITH'));
    const sent = w.sent.find((m) => m.kind === 'split_check')!;
    expect(sent.opts?.template).toEqual({ name: 'stash_split_check', vars: ['£30', 'A SMITH', 'Max'] });
    expect(validCall('split_check', sent.opts?.template)).toBe(true);
    expect(JSON.stringify(sent.opts?.template)).not.toMatch(/dinner|STASH-|https?:/);
  });

  it(`at most ${URGENT_PER_DAY} a person a day; the rest go the next day`, async () => {
    const w = await world({ urgent: true, splits: (at) => [1, 2, 3, 4, 5].map((n) => split(at, { n })) });
    const st = w.s();
    for (let n = 1; n <= 5; n++) st.txns.push(fp(`c${n}`, 'MAX POWER', { description: `MAX POWER ${st.splits![n - 1].people[0].ref}` }));
    w.store.put(st);
    const day1 = await w.urgentNow();
    expect(day1.map((m) => m.kind)).toEqual(['split_paid', 'split_paid', 'split_paid']);
    expect(await w.urgentNow()).toEqual([]);
    w.set(TUE, '09:00');
    const day2 = await w.urgentNow();
    expect(day2.map((m) => m.kind)).toEqual(['split_paid', 'split_paid']);
    expect(new Set([...day1, ...day2].map((m) => m.text)).size).toBe(1); // all "Max paid £30 for dinner."
    expect(w.s().flags.urgentCount).toBe(2);
  });

  it('a send that certainly did not go is kept (not told) and tried again an hour later, never every tick', async () => {
    let refuse = true;
    const w = await world({ urgent: true, refuse: () => refuse });
    await w.land(fp('c1', 'MAX POWER'));
    expect(w.sent.filter((m) => m.kind === 'split_paid')).toHaveLength(1);
    expect(await w.urgentNow()).toEqual([]); // waits URGENT_RETRY_MS
    refuse = false;
    w.clock.set(new Date(w.clock.now().getTime() + URGENT_RETRY_MS + 1000).toISOString());
    const again = await w.urgentNow();
    expect(again.map((m) => m.text)).toEqual(['Max paid £30 for dinner.']);
    expect(await w.urgentNow()).toEqual([]);
  });

  it('switch unset: nothing goes on its own (the note rides the next message, as in run 7); switch on with splits off: nothing', async () => {
    const off = await world();
    off.s().profile.dailyReminders = true;
    const out = await off.land(fp('c1', 'MAX POWER'));
    expect(out.filter((m) => m.kind === 'split_paid' || m.kind === 'split_check')).toEqual([]);
    const next = await advanceTo(off.deps, londonAt(TUE, '08:31'));
    expect(next.filter((m) => m.text.includes("Max's £30 for dinner came in."))).toHaveLength(1);

    const noSplits = await world({ urgent: true });
    vi.stubEnv('SPLIT_ENABLED', '');
    expect(await noSplits.urgentNow()).toEqual([]);
  });

  it('values that are not exactly "1" leave it off', async () => {
    for (const v of ['true', 'yes', ' 1', '0', '']) {
      const w = await world();
      vi.stubEnv('URGENT_NOTES_ENABLED', v);
      const out = await w.land(fp('c1', 'MAX POWER'));
      expect(out.filter((m) => m.kind === 'split_paid')).toEqual([]);
    }
  });
});
