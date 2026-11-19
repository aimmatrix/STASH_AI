// Task 11.4 end to end: did they pay? A credit that pays a share (sure, or asked), "I've paid" on the page, and the nudges, through the
// real refresh, bank-feed rules (brain/events.ts afterNewTxns), router and scheduler. SPLIT_ENABLED=1 unless a test says otherwise.
// Demo persona Sam (no linked bank), a £60 dinner on Monday 9 Nov 2026 split three ways: Jay and Priya owe £20 each.
import { afterEach, describe, expect, it, vi } from 'vitest';
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { createStore } from '../src/store/store';
import { createClock, isQuietHours, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { afterNewTxns } from '../src/brain/events';
import { readSplitPaidReply, settleSplits, splitAnalysisTxns, splitClaimedHook } from '../src/brain/splitPaid';
import { advanceTo } from '../src/scheduler/scheduler';
import { decodeSplitAsk, MAX_NUDGES } from '../src/engine/splitMatch';
import { markClaimed, newSplitToken } from '../src/split/token';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createProviders } from '../src/bank';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, Question, SplitBill, Txn, UserState } from '../src/types';

const MON = '2026-11-09';
const TUE = '2026-11-10';
const BASE = 'https://stash.example';
const JAY = 'STASH-AB2C';
const PRIYA = 'STASH-DE3F';

afterEach(() => vi.unstubAllEnvs());

function dinner(at: string, o: Partial<SplitBill> = {}): SplitBill {
  return {
    id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 2000,
    people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: JAY }, { name: 'Priya', owedMinor: 2000, status: 'open', ref: PRIYA }],
    token: newSplitToken(), tokenAt: at, createdDay: MON, createdAt: at, spendTxnId: 'din_1', ...o,
  };
}

const credit = (o: Partial<Txn> & { id: string }): Txn => ({ date: MON, amount: 2000, description: 'JAY OKAFOR', counterparty: 'JAY OKAFOR', type: 'faster_payment', ...o });

async function world(o: { flag?: string | null; split?: (at: string) => SplitBill | null; reminders?: boolean } = {}) {
  if (o.flag !== null) vi.stubEnv('SPLIT_ENABLED', o.flag ?? '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  clock.set(londonAt(MON, '12:00').toISOString());
  const at = clock.now().toISOString();
  st.txns.push({ id: 'din_1', date: MON, amount: -6000, description: 'DISHOOM LONDON', type: 'card', category: 'Food' });
  const sp = o.split === undefined ? dinner(at) : o.split(at);
  if (sp) st.splits = [sp];
  if (o.reminders) st.profile.dailyReminders = true;
  refresh(st, clock.now());
  store.put(st);
  const s = () => store.require(userId);
  const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  /** This week's everyday spending so far (net of refunds). */
  const week = () => { const d = refresh(s(), clock.now()).day; return d.spentBeforeToday + d.spentToday; };
  const land = (t: Txn) => afterNewTxns(deps, userId, [t], { source: 'bank' });
  const person = (ref: string) => s().splits![0].people.find((p) => p.ref === ref)!;
  const splitQs = (): Question[] => s().questions.filter((q) => q.kind === 'split_paid');
  const waiting = (): Question[] => splitQs().filter((q) => q.status === 'queued' || q.status === 'asked');
  const to = (day: string, hhmm: string) => advanceTo(deps, londonAt(day, hhmm));
  return { store, clock, deps, userId, s, say, week, land, person, splitQs, waiting, to };
}

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

const incomeHas = (s: UserState, id: string) => (s.analysis?.incomes ?? []).some((i) => i.txnIds.includes(id));
const p2pAbout = (s: UserState, key: string) => s.questions.some((q) => q.kind === 'p2p_in' && q.subjectId.includes(key) && q.status !== 'answered' && q.status !== 'skipped');

describe('SURE: marked paid, not income, netted against the spend once', () => {
  it('one £20 share left, its reference in the text: Jay paid, it comes off the dinner, and the note rides the next message', async () => {
    // Priya has already paid, so Jay's is the only £20 share open. (Run 7 tester N3, orchestrator decision: the full first name alone
    // only asks now, so this sure case carries Jay's reference.)
    const w = await world({ reminders: true, split: (at) => dinner(at, { people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: JAY }, { name: 'Priya', owedMinor: 2000, status: 'paid', ref: PRIYA, paidMinor: 2000 }] }) });
    const before = w.week();
    const out = await w.land(credit({ id: 'cr_1', description: `JAY OKAFOR ${JAY}` }));
    expect(out.filter((m) => m.kind === 'question')).toEqual([]); // nothing asked
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000, paidTxnId: 'cr_1' });
    expect(w.week()).toBe(before - 2000);
    expect(incomeHas(w.s(), 'cr_1')).toBe(false);
    expect(p2pAbout(w.s(), 'JAY OKAFOR')).toBe(false);
    expect(w.splitQs()).toEqual([]);
    // Once: the same credit again, and the figures worked out again and again, change nothing.
    await w.land(credit({ id: 'cr_1' }));
    for (let i = 0; i < 3; i++) refresh(w.s(), w.clock.now());
    expect(w.week()).toBe(before - 2000);
    // The stored payment is never changed: only the figures read it as money back.
    expect(w.s().txns.find((t) => t.id === 'cr_1')).toMatchObject({ type: 'faster_payment' });
    expect(w.s().analysis!.txns.find((t) => t.id === 'cr_1')).toMatchObject({ type: 'refund', refundOf: 'din_1', category: 'Food' });
    // The note: in the next message that goes anyway (the 08:30 reminder), once.
    const next = await w.to(TUE, '08:31');
    clean(next);
    const notes = next.filter((m) => m.text.includes("Jay's £20 for dinner came in."));
    expect(notes).toHaveLength(1);
    const later = await w.to('2026-11-11', '08:31');
    expect(later.some((m) => m.text.includes('came in.'))).toBe(false);
  });

  it('the reference with the exact amount is sure even from an initial; both shares paid take off £40, never more', async () => {
    const w = await world();
    const before = w.week();
    await w.land(credit({ id: 'cr_j', description: 'J OKAFOR STASH-AB2C', counterparty: 'J OKAFOR' }));
    await w.land(credit({ id: 'cr_p', description: `P SHAH ${PRIYA}`, counterparty: 'P SHAH' }));
    expect(w.person(JAY).status).toBe('paid');
    expect(w.person(PRIYA).status).toBe('paid');
    expect(w.week()).toBe(before - 4000);
    expect(w.waiting()).toEqual([]);
  });

  it('a credit landing the week after takes off that week, not the closed one (REFUND_RULE)', async () => {
    const w = await world({ split: (at) => dinner(at, { people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: JAY }] }) });
    const thisWeek = w.week();
    w.clock.set(londonAt('2026-11-16', '12:00').toISOString());
    await w.land(credit({ id: 'cr_late', date: '2026-11-16', description: `JAY OKAFOR ${JAY}` }));
    expect(w.person(JAY).status).toBe('paid');
    const a = refresh(w.s(), w.clock.now()).analysis;
    expect(a.txns.find((t) => t.id === 'cr_late')).toMatchObject({ type: 'refund', refundOf: 'din_1' });
    // Last week's spending is what it was.
    w.clock.set(londonAt('2026-11-09', '12:00').toISOString());
    expect(w.week()).toBe(thisWeek);
  });
});

describe('NOT SURE: one question, the credit held, never guessed', () => {
  it('two £20 shares and one £20 credit asks; nothing is marked; held (not income, no p2p_in); rides the next message; yes nets it; undo puts it back', async () => {
    const w = await world({ reminders: true });
    const before = w.week();
    const out = await w.land(credit({ id: 'cr_2', description: 'J OKAFOR', counterparty: 'J OKAFOR' }));
    expect(out.filter((m) => m.text.includes('came in'))).toEqual([]); // never its own message
    expect(w.person(JAY).status).toBe('open');
    expect(w.person(PRIYA).status).toBe('open');
    expect(w.waiting()).toHaveLength(1);
    expect(w.waiting()[0].prompt).toBe("£20 came in from J OKAFOR. Is this from Jay? I'll mark it paid."); // run 8 task 17.1 words
    expect(w.week()).toBe(before);
    expect(incomeHas(w.s(), 'cr_2')).toBe(false);
    expect(w.s().analysis!.txns.some((t) => t.id === 'cr_2')).toBe(false); // held
    expect(p2pAbout(w.s(), 'J OKAFOR')).toBe(false); // one question about one credit
    // It rides the next message going out anyway (Monday's 20:30 message here).
    const next = await w.to(MON, '20:31');
    clean(next);
    const carried = next.filter((m) => m.text.includes('Is this from Jay?'));
    expect(carried).toHaveLength(1);
    expect(carried[0].text).toContain('Quick one:');
    // Yes: Jay paid, and it comes off the dinner once.
    const ack = await w.say('yes');
    clean(ack);
    expect(ack[0].text).toMatch(/^Got it, I've marked Jay's £20 for dinner as paid, and it comes off your spending\./);
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000, paidTxnId: 'cr_2' });
    expect(w.week()).toBe(before - 2000);
    expect(w.s().rules.some((r) => /OKAFOR/.test(r.key))).toBe(false); // no rule about the payer
    // "undo": the share is open again and the credit held again.
    await w.say('undo');
    expect(w.person(JAY).status).toBe('open');
    expect(w.person(JAY).paidMinor ?? 0).toBe(0);
    expect(w.person(JAY).paidTxnId).toBeUndefined();
    expect(w.week()).toBe(before);
    expect(w.waiting()).toHaveLength(1);
    // Now no: the share stays open and the credit goes to the normal money-in rules.
    await w.say('no');
    expect(w.person(JAY).status).toBe('open');
    expect(w.s().analysis!.txns.find((t) => t.id === 'cr_2')).toMatchObject({ type: 'faster_payment' });
    expect(w.week()).toBe(before);
    // The answer was for that one credit: another £20 from J OKAFOR is asked about on its own.
    await w.land(credit({ id: 'cr_3', date: MON, description: 'J OKAFOR', counterparty: 'J OKAFOR' }));
    expect(w.waiting().map((q) => decodeSplitAsk(q.subjectId)?.c)).toEqual(['cr_3']);
  });

  it('a name that does not agree asks; no leaves the share open', async () => {
    const w = await world({ split: (at) => dinner(at, { totalMinor: 4000, people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: JAY }] }) });
    await w.land(credit({ id: 'cr_mum', description: 'MUM', counterparty: 'MUM' }));
    expect(w.person(JAY).status).toBe('open');
    expect(w.waiting()[0].prompt).toBe("£20 came in from MUM. Is this from Jay? I'll mark it paid."); // run 8 task 17.1 words
    w.waiting()[0].status = 'asked';
    w.waiting()[0].askedAt = w.clock.now().toISOString();
    await w.say('no');
    expect(w.person(JAY).status).toBe('open');
    expect(w.s().analysis!.txns.some((t) => t.id === 'cr_mum')).toBe(true);
  });

  it('a part amount asks "part of"; yes takes off what came in and says what is left', async () => {
    const w = await world();
    const before = w.week();
    await w.land(credit({ id: 'cr_half', amount: 1000 }));
    const q = w.waiting()[0];
    expect(q.prompt).toBe("£10 came in from JAY OKAFOR. Is that part of Jay's £20 for dinner?");
    q.status = 'asked';
    q.askedAt = w.clock.now().toISOString();
    const ack = await w.say('yes');
    expect(ack[0].text).toMatch(/I've noted £10 from Jay for dinner, so £10 is left, and it comes off your spending\./);
    expect(w.person(JAY)).toMatchObject({ status: 'open', paidMinor: 1000 });
    expect(w.week()).toBe(before - 1000);
  });

  it('a reference with more than was left asks; yes marks it paid but nets nothing (part may be something else)', async () => {
    const w = await world();
    const before = w.week();
    await w.land(credit({ id: 'cr_more', amount: 2500, description: `JAY OKAFOR ${JAY}` }));
    expect(w.person(JAY).status).toBe('open');
    const q = w.waiting()[0];
    expect(q.prompt).toBe("£25 came in from JAY OKAFOR. Is that Jay's £20 for dinner?");
    q.status = 'asked';
    q.askedAt = w.clock.now().toISOString();
    await w.say('yes');
    expect(w.person(JAY).status).toBe('paid');
    expect(w.person(JAY).paidTxnId).toBeUndefined();
    expect(w.week()).toBe(before);
    expect(w.s().analysis!.txns.find((t) => t.id === 'cr_more')?.type).toBe('faster_payment');
  });

  it('the split\'s spend cannot be found (11.1 reviewer note): never sure, asked; yes marks it paid, nets nothing, says nothing about spending, and is not income', async () => {
    const w = await world({ split: (at) => dinner(at, { spendTxnId: 'gone_1', people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: JAY }] }) });
    const before = w.week();
    await w.land(credit({ id: 'cr_lost', description: `JAY OKAFOR ${JAY}` }));
    expect(w.person(JAY).status).toBe('open'); // not sure
    const q = w.waiting()[0];
    expect(decodeSplitAsk(q.subjectId)).toMatchObject({ why: 'spend_lost', net: false });
    q.status = 'asked';
    q.askedAt = w.clock.now().toISOString();
    const ack = await w.say('yes');
    expect(ack[0].text).toMatch(/^Got it, I've marked Jay's £20 for dinner as paid\. /);
    expect(ack[0].text).not.toMatch(/spending/);
    expect(w.person(JAY).status).toBe('paid');
    expect(w.week()).toBe(before);
    expect(incomeHas(w.s(), 'cr_lost')).toBe(false);
    expect(w.s().analysis!.txns.some((t) => t.id === 'cr_lost')).toBe(false);
  });

  it('nothing in quiet hours: a credit at 23:00 queues its question, which waits for the morning message', async () => {
    const w = await world({ reminders: true });
    w.clock.set(londonAt(MON, '23:00').toISOString());
    const out = await w.land(credit({ id: 'cr_night', description: 'J OKAFOR', counterparty: 'J OKAFOR' }));
    expect(out).toEqual([]);
    expect(w.waiting()).toHaveLength(1);
    expect(w.waiting()[0].status).toBe('queued');
    const night = await w.to(TUE, '07:59');
    expect(night).toEqual([]);
    const morning = await w.to(TUE, '08:31');
    for (const m of morning) expect(isQuietHours(new Date(m.at), 'Europe/London'), m.at).toBe(false);
    expect(morning.filter((m) => m.text.includes('came in from J OKAFOR'))).toHaveLength(1);
  });
});

describe('"I\'ve paid" on the page', () => {
  it('no linked bank: "Jay says they\'ve paid the £20. Has it arrived?" is queued at once; yes closes the share (nothing to net)', async () => {
    const w = await world({ reminders: true });
    const before = w.week();
    const st = w.s();
    expect(markClaimed(st, 'sp_1', JAY, w.clock.now()).outcome).toBe('claimed');
    splitClaimedHook(w.deps)(st, st.splits![0], st.splits![0].people[0]);
    expect(w.waiting().map((q) => q.prompt)).toEqual(["Jay says they've paid the £20 for dinner. Has it arrived?"]);
    const next = await w.to(TUE, '08:31');
    expect(next.filter((m) => m.text.includes('Has it arrived?'))).toHaveLength(1);
    const ack = await w.say("yes it's arrived");
    clean(ack);
    expect(ack[0].text).toMatch(/^Got it, I've marked Jay's £20 for dinner as paid\./);
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000 });
    expect(w.week()).toBe(before); // no credit: their spending is unchanged
  });

  it('"not yet" puts the claim back to open', async () => {
    const w = await world();
    const st = w.s();
    markClaimed(st, 'sp_1', JAY, w.clock.now());
    settleSplits(st, w.clock.now());
    const q = w.waiting()[0];
    q.status = 'asked';
    q.askedAt = w.clock.now().toISOString();
    w.store.put(st);
    await w.say('not yet');
    expect(w.person(JAY).status).toBe('open');
  });

  it('with a linked bank it waits a day for the money first; a matching credit meanwhile closes it with no question', async () => {
    const w = await world();
    const st = w.s();
    st.bank = { linkedAt: w.clock.now().toISOString() } as unknown as UserState['bank'];
    markClaimed(st, 'sp_1', JAY, w.clock.now());
    settleSplits(st, w.clock.now());
    expect(w.waiting()).toEqual([]);
    settleSplits(st, new Date(w.clock.now().getTime() + 25 * 3_600_000));
    expect(w.waiting().map((q) => decodeSplitAsk(q.subjectId)?.t)).toEqual(['claim']);
    // The money lands: sure (reference), the claim question is closed unasked.
    st.txns.push(credit({ id: 'cr_c', description: `J OKAFOR ${JAY}`, counterparty: 'J OKAFOR' }));
    settleSplits(st, w.clock.now());
    expect(st.splits![0].people[0].status).toBe('paid');
    expect(w.waiting()).toEqual([]);
  });

  it('through the page: the first tap queues the question (the hook server/index.ts passes), a second tap changes nothing', async () => {
    const w = await world();
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, {
      deps: w.deps, providers: createProviders({ SPLIT_ENABLED: '1' }, globalThis.fetch as typeof fetch, () => w.clock.now()),
      env: { SPLIT_ENABLED: '1' }, baseUrl: BASE, onSplitClaimed: splitClaimedHook(w.deps),
    });
    const token = w.s().splits![0].token;
    const tap = () => app.inject({ method: 'POST', url: `/s/${token}/${JAY}/paid`, headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: new URLSearchParams({ t: token }).toString() });
    expect((await tap()).statusCode).toBe(303);
    expect(w.waiting().map((q) => q.prompt)).toEqual(["Jay says they've paid the £20 for dinner. Has it arrived?"]);
    await tap();
    expect(w.waiting()).toHaveLength(1);
    await app.close();
  });
});

describe('nudges: after 3 days, then every 7, at most 3, riding messages', () => {
  it('"Has Jay paid the £20 for dinner?" never passes 3 a person, never in quiet hours, one question a message; "not yet" gives a reminder to forward', async () => {
    const w = await world({ reminders: true });
    const token = w.s().splits![0].token;
    const asked: { ref: string; day: string }[] = [];
    const all: OutboundMessage[] = [];
    for (let d = 10; d <= 40; d++) {
      const day = `2026-${d <= 30 ? '11' : '12'}-${String(d <= 30 ? d : d - 30).padStart(2, '0')}`;
      const out = await w.to(day, '08:31');
      all.push(...out);
      const nudge = out.find((m) => /Has (Jay|Priya) paid the £20 for dinner\?/.test(m.text));
      if (!nudge) continue;
      const who = /Has (Jay|Priya)/.exec(nudge.text)![1];
      asked.push({ ref: who === 'Jay' ? JAY : PRIYA, day });
      const ack = await w.say('not yet');
      all.push(...ack);
      expect(ack[0].text).toContain(`To remind ${who}, forward this: Dinner, £20. Pay me here: ${BASE}/s/${token}/${who === 'Jay' ? JAY : PRIYA}`);
    }
    clean(all);
    for (const m of all) expect(isQuietHours(new Date(m.at), 'Europe/London'), `${m.at} ${m.text}`).toBe(false);
    for (const ref of [JAY, PRIYA]) {
      const mine = asked.filter((a) => a.ref === ref).map((a) => a.day);
      expect(mine.length, ref).toBe(MAX_NUDGES);
      expect(mine[0] >= '2026-11-12').toBe(true); // 3 days after Monday noon
      for (let i = 1; i < mine.length; i++) expect((Date.parse(mine[i]) - Date.parse(mine[i - 1])) / 86_400_000).toBeGreaterThanOrEqual(7);
      expect(w.person(ref).nudges).toBe(MAX_NUDGES);
      expect(w.person(ref).status).toBe('open');
    }
  });

  it('a yes to a nudge closes the share (no linked bank: nothing to net)', async () => {
    const w = await world({ reminders: true });
    const before = w.week();
    let nudge: OutboundMessage | undefined;
    for (const day of ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13']) {
      nudge = (await w.to(day, '08:31')).find((m) => m.text.includes('Has Jay paid'));
      if (nudge) break;
    }
    expect(nudge).toBeDefined();
    await w.say('yes');
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000 });
    w.clock.set(londonAt(MON, '12:00').toISOString());
    expect(w.week()).toBe(before);
  });
  // Terra review of PR #253: the amount answering a NEW split's "How much was it?" is never read as Jay's repayment.
  it('"Has Jay paid?" waiting, a new split asks how much: "£10" goes to the new split, Jay still owes £20', async () => {
    const w = await world({ reminders: true });
    let nudge: OutboundMessage | undefined;
    for (const day of ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13']) {
      nudge = (await w.to(day, '08:31')).find((m) => m.text.includes('Has Jay paid'));
      if (nudge) break;
    }
    expect(nudge).toBeDefined();
    expect((await w.say('split the bill with Alex')).map((m) => m.text).join(' ')).toMatch(/split with Alex/);
    expect((await w.say('£10')).map((m) => m.text).join(' ')).toMatch(/Split £10: £5 each for you and Alex/);
    expect(w.person(JAY)).toMatchObject({ status: 'open' });
    expect(w.person(JAY).paidMinor ?? 0).toBe(0);
  });
});

describe('rework round 1: only a plain yes closes the whole share; a part is recorded, never logged as a spend', () => {
  /** Jay's nudge, waiting (asked just now), three days after the dinner. */
  async function nudged() {
    const w = await world();
    w.clock.set(londonAt('2026-11-12', '12:00').toISOString());
    settleSplits(w.s(), w.clock.now());
    const q = w.waiting()[0];
    expect(q.prompt).toBe('Has Jay paid the £20 for dinner?');
    q.status = 'asked';
    q.askedAt = w.clock.now().toISOString();
    w.store.put(w.s());
    return w;
  }
  const spendCount = (s: UserState) => s.txns.filter((t) => t.amount < 0).length;

  it.each(['yes some of it', 'yes partly', 'yes half of it', 'yeah most of it', 'yes, he paid me back half', 'yes but not all'])('"%s" never closes the share: it asks how much, once', async (reply) => {
    const w = await nudged();
    const out = await w.say(reply);
    clean(out);
    expect(out.map((m) => m.text)).toEqual(['How much did Jay pay?']);
    expect(w.person(JAY)).toMatchObject({ status: 'open' });
    expect(w.person(JAY).paidMinor ?? 0).toBe(0);
    // The amount answers it: that part is recorded and the share stays open.
    const ack = await w.say('10');
    expect(ack.map((m) => m.text)).toEqual(['Got it, Jay paid £10. £10 left for dinner.']);
    expect(w.person(JAY)).toMatchObject({ status: 'open', paidMinor: 1000 });
  });

  // (Fix round 5: "not sure really" is a way out of the flow, so the flow's own let-go line; nothing changes either way.)
  it.each([['no', "OK, I've left Jay's £20 for dinner as it is."], ['yes', "OK, I've left Jay's £20 for dinner as it is."], ['not sure really', "Got it, I'll keep Jay's £20 for dinner open. Your week stays *£230*."]])(
    'after "How much did Jay pay?", "%s" (no amount) lets it go once and changes nothing', async (reply, said) => {
      const w = await nudged();
      await w.say('yes half of it');
      const out = await w.say(reply);
      expect(out.map((m) => m.text)).toEqual([said]);
      expect(w.person(JAY).status).toBe('open');
      expect(w.person(JAY).paidMinor ?? 0).toBe(0);
      expect(w.waiting().filter((q) => q.status === 'asked')).toEqual([]);
      expect(w.s().flow).toBeUndefined();
    });

  it.each(['yes 10', "he's paid 10", 'paid 10', 'yes £10', 'jay paid 10', 'Jay paid £10'])('"%s" records £10 paid, the share stays open, spending unchanged, nothing logged', async (reply) => {
    const w = await nudged();
    const before = w.week();
    const spends = spendCount(w.s());
    const out = await w.say(reply);
    clean(out);
    expect(out.map((m) => m.text)).toEqual(['Got it, Jay paid £10. £10 left for dinner.']);
    expect(w.person(JAY)).toMatchObject({ status: 'open', paidMinor: 1000 });
    expect(w.week()).toBe(before);
    expect(spendCount(w.s())).toBe(spends);
    expect(w.waiting().filter((q) => q.status === 'asked')).toEqual([]);
  });

  it.each([
    'he hasn\'t paid the 20', 'he still hasn\'t paid 20', 'no he hasn\'t sent the 20 yet', 'she didn\'t pay the 20', 'he never paid me the 20',
    'he hasn\'t paid 10', 'not yet, he paid 10', 'no he paid 10', 'he hasn’t paid the 20', 'nope not 20',
  ])('round 2: a negative "%s" never marks anything paid: the share stays open with nothing paid, spending unchanged', async (reply) => {
    const w = await nudged();
    const before = w.week();
    const spends = spendCount(w.s());
    const q = w.waiting()[0];
    // Read here as a plain no (so its amount is never read as a spend), or left to the usual answer path, which reads it as a no.
    expect([null, 'let_go']).toContain(readSplitPaidReply(w.s(), structuredClone(q), reply, { howMuchAsked: false })?.kind ?? null);
    clean(await w.say(reply));
    expect(w.s().questions.find((x) => x.id === q.id)).toMatchObject({ status: 'answered', answer: '2' });
    expect(w.person(JAY).status).toBe('open');
    expect(w.person(JAY).paidMinor ?? 0).toBe(0);
    expect(w.person(JAY).paidAt).toBeUndefined();
    expect(w.week()).toBe(before);
    expect(spendCount(w.s())).toBe(spends);
  });

  it.each(['i paid 20', 'i gave him 20', 'he got 20', "she's received 20", 'he paid her 20', 'i sent 10', "i've transferred 20"])(
    'round 2: "%s" is not money from them to the person: the share stays open', async (reply) => {
      const w = await nudged();
      expect(readSplitPaidReply(w.s(), w.waiting()[0], reply, { howMuchAsked: false }), reply).toBeNull();
      await w.say(reply);
      expect(w.person(JAY).status).toBe('open');
      expect(w.person(JAY).paidMinor ?? 0).toBe(0);
    });

  // Merge M6 (MR3a finding 10): a question or a doubtful yes is never "paid" (judged on the raw text by the one reader, replyRead.ts).
  it.each(['did he pay?', 'has he paid?', 'did he pay', 'has jay paid', 'yes he paid 🤔', 'he paid..', 'yes 👎', 'yes?'])(
    'Merge M6: "%s" never marks the share paid', async (reply) => {
      const w = await nudged();
      expect(readSplitPaidReply(w.s(), w.waiting()[0], reply, { howMuchAsked: false }), reply).toBeNull();
      await w.say(reply);
      expect(w.person(JAY).status).toBe('open');
      expect(w.person(JAY).paidMinor ?? 0).toBe(0);
    });

  it.each([['no, only 10', 1000], ['no, just 10', 1000], ['no, 10 not 20', 1000], ['no he only paid 5', 500]])(
    'round 2: a negative that plainly corrects the amount "%s" records that part', async (reply, paid) => {
      const w = await nudged();
      const before = w.week();
      await w.say(reply);
      expect(w.person(JAY)).toMatchObject({ status: 'open', paidMinor: paid });
      expect(w.week()).toBe(before);
    });

  it('round 2: on a credit question, "he hasn\'t paid the 20" marks nothing and nets nothing (the credit is not Jay\'s)', async () => {
    const w = await world();
    const before = w.week();
    await w.land(credit({ id: 'cr_neg', description: 'J OKAFOR', counterparty: 'J OKAFOR' }));
    const q = w.waiting()[0];
    q.status = 'asked';
    q.askedAt = w.clock.now().toISOString();
    await w.say("he hasn't paid the 20");
    expect(w.s().questions.find((x) => x.id === q.id)).toMatchObject({ status: 'answered', answer: '2' });
    expect(w.person(JAY).status).toBe('open');
    expect(w.person(JAY).paidMinor ?? 0).toBe(0);
    expect(w.person(JAY).paidTxnId).toBeUndefined();
    expect(w.week()).toBe(before);
    expect(w.s().analysis!.txns.find((t) => t.id === 'cr_neg')?.type ?? 'held').not.toBe('refund');
  });

  it('a part can be undone like "Jay paid 10" in the chat', async () => {
    const w = await nudged();
    await w.say('yes 10');
    await w.say('undo');
    expect(w.person(JAY).paidMinor ?? 0).toBe(0);
    expect(w.person(JAY).status).toBe('open');
  });

  it('the whole amount, or more than is left', async () => {
    const w = await nudged();
    expect((await w.say('yes 25')).map((m) => m.text)).toEqual(["Jay only owes £20 for dinner, so I haven't changed it."]);
    expect(w.person(JAY).status).toBe('open');
    await w.say('he paid 20');
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000 });
  });

  it.each(['yes', "it's arrived", 'he paid me back', 'yes he has paid'])('plain "%s" closes it', async (reply) => {
    const w = await nudged();
    const out = await w.say(reply);
    expect(out[0].text).toMatch(/^Got it, I've marked Jay's £20 for dinner as paid\./);
    expect(w.person(JAY)).toMatchObject({ status: 'paid', paidMinor: 2000 });
  });

  it('not read here: a spend, another name, or a no (the usual routing)', async () => {
    const w = await nudged();
    const q = w.waiting()[0];
    for (const t of ['paid 10 for lunch', 'Priya paid 10', 'not yet', 'no', '1', '2', 'what is my budget']) expect(readSplitPaidReply(w.s(), q, t, { howMuchAsked: false }), t).toBeNull();
    const spends = spendCount(w.s());
    await w.say('paid 10 for lunch');
    expect(spendCount(w.s())).toBe(spends + 1); // a spend is still a spend
    expect(w.person(JAY).paidMinor ?? 0).toBe(0);
  });

  it('a credit-match question answered "yes some of it": asks how much; the part is recorded and the credit is not netted', async () => {
    const w = await world();
    const before = w.week();
    await w.land(credit({ id: 'cr_some', description: 'J OKAFOR', counterparty: 'J OKAFOR' }));
    const q = w.waiting()[0];
    q.status = 'asked';
    q.askedAt = w.clock.now().toISOString();
    expect((await w.say('yes some of it')).map((m) => m.text)).toEqual(["How much of the £20 was Jay's?"]);
    expect(w.person(JAY).status).toBe('open');
    expect(w.week()).toBe(before);
    await w.say('10');
    expect(w.person(JAY)).toMatchObject({ status: 'open', paidMinor: 1000 });
    expect(w.person(JAY).paidTxnId).toBeUndefined();
    expect(w.week()).toBe(before);
    // Part of it may be something else: it goes to the normal money-in rules, not netted.
    expect(w.s().analysis!.txns.find((t) => t.id === 'cr_some')?.type).toBe('faster_payment');
  });
});

describe('flags off: exactly as before', () => {
  it('a saved split and a matching credit change nothing with SPLIT_ENABLED unset', async () => {
    const withSplit = await world({ flag: null });
    const without = await world({ flag: null, split: () => null });
    for (const w of [withSplit, without]) {
      await w.land(credit({ id: 'cr_off', description: `JAY OKAFOR ${JAY}` }));
      await w.land(credit({ id: 'cr_off2', description: 'J OKAFOR', counterparty: 'J OKAFOR' }));
    }
    const a = withSplit.s();
    const b = without.s();
    expect(a.splits![0].people.every((p) => p.status === 'open' && p.paidTxnId === undefined)).toBe(true);
    expect(a.questions).toEqual(b.questions);
    expect(a.analysis).toEqual(b.analysis);
    expect(a.plan).toEqual(b.plan);
    expect(a.outbox.map((m) => m.text)).toEqual(b.outbox.map((m) => m.text));
    expect(a.asked).toEqual(b.asked);
    expect(splitAnalysisTxns(a)).toBe(a.txns);
  });
});
