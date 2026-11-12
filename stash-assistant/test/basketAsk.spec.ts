// Task 10.2: the basket question end to end (src/brain/basketAsk.ts through events.ts afterNewTxns, the scheduler and the router),
// with BASKETS_ENABLED=1 unless a test says otherwise. Sam (the demo persona) with her own Tesco history taken out and a fixture
// history put in its place, in the scheduler spec's style.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, isQuietHours, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import { fireDue } from '../src/scheduler/scheduler';
import {
  BASKET_ASK_GAP_DAYS, BASKET_ASKS_PER_WEEK, basketCandidate, basketListItems, queueBasketQuestion, usualItems,
} from '../src/brain/basketAsk';
import { IGNORES_TO_STOP } from '../src/brain/knowledge';
import { applyAnswer, matchFreeText } from '../src/engine/answers';
import type { Analysis, Deps, OutboundMessage, Question, Txn } from '../src/types';

const at = (day: string, hhmm: string) => londonAt(day, hhmm);
const on = () => vi.stubEnv('BASKETS_ENABLED', '1');
afterEach(() => vi.unstubAllEnvs());

let n = 0;
function card(pence: number, date: string, description: string, category: Txn['category'] = 'Food'): Txn {
  n += 1;
  return { id: `b${n}`, date, amount: -pence, description, type: 'card', category };
}

/** A fortnightly Tesco shop of about £15: four visits before the Monday the tests start on. */
const TESCO_HISTORY: [string, number][] = [['2026-09-14', 1420], ['2026-09-28', 1610], ['2026-10-12', 1535], ['2026-10-26', 1390]];
/** A weekly Lidl shop of about £25. */
const LIDL_HISTORY: [string, number][] = [['2026-10-14', 2450], ['2026-10-21', 2600], ['2026-10-28', 2380], ['2026-11-04', 2520]];

async function world(o: { lidl?: boolean } = {}) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered'; // settled: no money question waiting
  state.txns = state.txns.filter((t) => !/TESCO|LIDL/.test(t.description));
  for (const [d, p] of TESCO_HISTORY) state.txns.push(card(p, d, 'TESCO STORES 3492'));
  if (o.lidl) for (const [d, p] of LIDL_HISTORY) state.txns.push(card(p, d, 'LIDL GB LONDON'));
  refresh(state, clock.now());
  store.put(state);
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const baskets = () => store.require(userId).questions.filter((q) => q.kind === 'basket');
  const waiting = () => baskets().filter((q) => q.status === 'queued' || q.status === 'asked');
  /** A visit that takes today over: £20 earlier, then the shop (Sam's day is £32). */
  const overVisit = async (day: string, pence = 1520, description = 'TESCO STORES 3492') => {
    clock.set(at(day, '12:00').toISOString());
    await afterNewTxns(deps, userId, [card(2000, day, 'ZARA UK', 'Shopping')]);
    clock.set(at(day, '12:30').toISOString());
    return afterNewTxns(deps, userId, [card(pence, day, description)]);
  };
  return { store, clock, deps, userId, state, say, baskets, waiting, overVisit };
}

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

const mark = (q: Question) => `${q.kind}:${q.status}`;

describe('the question is queued only when the habit matters', () => {
  it('a Tesco visit that takes the day over queues one basket question, and afterNewTxns sends only the over alert', async () => {
    on();
    const w = await world();
    const before = refresh(w.state, w.clock.now()).plan;
    expect(before.tight).toBe(false);
    const sent = await w.overVisit('2026-11-09');
    expect(sent.map((m) => m.kind)).toEqual(['over_alert']);
    expect(sent[0].text).not.toMatch(/Tesco|What did you get/);
    const [q] = w.waiting();
    expect(q.status).toBe('queued');
    expect(q.prompt).toBe('You were at Tesco again, £15.20. What did you get? A quick list works.');
    expect(q.options).toEqual([]);
    expect(q.impactWeekly).toBe(0);
    expect(q.basket).toMatchObject({ shop: 'Tesco', shopKey: 'TESCO', day: '2026-11-09', amountMinor: 1520, currency: 'GBP' });
  });

  it('with photos on (MEDIA_ENABLED) the question offers a receipt photo', async () => {
    on();
    vi.stubEnv('MEDIA_ENABLED', '1');
    const w = await world();
    await w.overVisit('2026-11-09');
    expect(w.waiting()[0].prompt).toBe('You were at Tesco again, £15.20. What did you get? A quick list or a photo of the receipt works.');
  });

  it('a calm day: the £7.50-a-week habit is under 10% of the £230 week, so no question', async () => {
    on();
    const w = await world();
    w.clock.set(at('2026-11-09', '12:30').toISOString());
    expect(await afterNewTxns(w.deps, w.userId, [card(1520, '2026-11-09', 'TESCO STORES 3492')])).toEqual([]);
    expect(w.baskets()).toEqual([]);
  });

  it('a one-off £60 shop with no history is not a habit: no question, even on an over day', async () => {
    on();
    const w = await world();
    w.state.txns = w.state.txns.filter((t) => !/TESCO/.test(t.description));
    await w.overVisit('2026-11-09', 6000, 'WAITROSE');
    expect(w.baskets()).toEqual([]);
  });

  it('a Netflix payment is not a habit: no question', async () => {
    on();
    const w = await world();
    for (const d of ['2026-08-09', '2026-09-09', '2026-10-09']) w.state.txns.push(card(1099, d, 'NETFLIX.COM', 'Subscriptions'));
    w.store.put(w.state);
    await w.overVisit('2026-11-09', 1099, 'NETFLIX.COM');
    expect(w.baskets()).toEqual([]);
  });

  it('a cash log at the shop never queues one (it is conversation, not a bank payment)', async () => {
    on();
    const w = await world();
    w.clock.set(at('2026-11-09', '12:00').toISOString());
    await afterNewTxns(w.deps, w.userId, [card(2000, '2026-11-09', 'ZARA UK', 'Shopping')]);
    await afterNewTxns(w.deps, w.userId, [card(1520, '2026-11-09', 'TESCO STORES 3492')], { source: 'cash' });
    expect(w.baskets()).toEqual([]);
  });
});

describe('it rides a message going out anyway, never its own', () => {
  it('the 20:30 end-of-day message carries it, with one question mark; answering keeps the list and changes no figure', async () => {
    on();
    const w = await world();
    await w.overVisit('2026-11-09');
    const snapBefore = refresh(w.state, w.clock.now());
    const obligationsBefore = JSON.stringify(snapBefore.analysis.obligations);
    const eod = await fireDue(w.deps, w.userId, at('2026-11-09', '20:30'));
    expect(eod).toHaveLength(1);
    expect(eod[0].kind).toBe('eod_rebalance');
    expect(eod[0].text).toContain('Quick one: You were at Tesco again, £15.20. What did you get? A quick list works.');
    clean(eod);
    expect(w.waiting().map(mark)).toEqual(['basket:asked']);

    const rulesBefore = JSON.stringify(w.state.rules);
    await w.say('milk, bread, 2 pizzas and chicken');
    const reply = w.state.outbox[w.state.outbox.length - 1];
    expect(reply.kind).toBe('answer_ack');
    expect(reply.text).toMatch(/^Got it, I've noted what you got at Tesco\. Your week stays \*£\d+\*\.$/);
    clean([reply]);
    const [q] = w.baskets();
    expect(q.status).toBe('answered');
    expect(q.answerText).toBe('milk, bread, 2 pizzas and chicken');
    expect(JSON.stringify(w.state.rules)).toBe(rulesBefore);
    // A habit never becomes a bill and never changes a figure.
    const after = refresh(w.state, w.clock.now());
    expect(after.plan).toEqual(snapBefore.plan);
    expect(after.day).toEqual(snapBefore.day);
    expect(JSON.stringify(after.analysis.obligations)).toBe(obligationsBefore);
    expect(after.analysis.obligations.some((o) => /TESCO/i.test(o.key))).toBe(false);
  });

  it('a money question waiting comes first: no basket question is queued at all', async () => {
    on();
    const w = await world();
    const money = w.state.questions[0];
    money.status = 'queued';
    w.store.put(w.state);
    await w.overVisit('2026-11-09');
    expect(w.baskets()).toEqual([]);
  });

  it('a money question that comes after: the message carries only the money one (never two questions in one message)', async () => {
    on();
    const w = await world();
    await w.overVisit('2026-11-09');
    expect(w.waiting().map(mark)).toEqual(['basket:queued']);
    const money = w.state.questions.find((q) => q.kind !== 'basket')!;
    money.status = 'queued';
    w.store.put(w.state);
    const eod = await fireDue(w.deps, w.userId, at('2026-11-09', '20:30'));
    expect(eod).toHaveLength(1);
    expect(eod[0].text).toContain(money.prompt.slice(0, 20));
    expect(eod[0].text).not.toContain('Tesco');
    clean(eod);
    expect(w.store.require(w.userId).questions.filter((q) => q.status === 'asked').map((q) => q.kind)).toEqual([money.kind]);
    // Rework round 1, finding 2: answering the money question sends only the ack. The first chat's "next question" never sends the
    // basket question as its own message (Sam has had 1 of her 3 first-chat questions); it stays queued for a message going anyway.
    expect(w.state.flags.onboardingQuestionsAsked).toBeLessThan(3);
    const before = w.state.outbox.length;
    await w.say('1');
    const after = w.state.outbox.slice(before);
    expect(after.map((m) => m.kind)).toEqual(['answer_ack']);
    expect(after[0].text).not.toContain('Tesco');
    expect(w.waiting().map(mark)).toEqual(['basket:queued']);
  });

  it('quiet hours: a visit landing at 22:30 sends nothing; the question waits and rides the 08:30 reminder', async () => {
    on();
    const w = await world();
    await w.say('daily on');
    w.state.flags.lastProactiveDay = '2026-11-09'; // the day's message has gone
    w.clock.set(at('2026-11-09', '22:00').toISOString());
    await afterNewTxns(w.deps, w.userId, [card(2000, '2026-11-09', 'ZARA UK', 'Shopping')]);
    w.clock.set(at('2026-11-09', '22:30').toISOString());
    const outboxBefore = w.state.outbox.length;
    expect(await afterNewTxns(w.deps, w.userId, [card(1520, '2026-11-09', 'TESCO STORES 3492')])).toEqual([]);
    expect(w.state.outbox.length).toBe(outboxBefore);
    expect(w.waiting().map(mark)).toEqual(['basket:queued']);
    const morning = await fireDue(w.deps, w.userId, at('2026-11-10', '08:30'));
    for (const m of w.state.outbox) expect(isQuietHours(new Date(m.at), 'Europe/London') && m.text.includes('Tesco'), m.text).toBe(false);
    const carrying = morning.filter((m) => m.text.includes('You were at Tesco again'));
    expect(carrying).toHaveLength(1);
    clean(morning);
  });

  it('a queued question no message picked up is dropped after the day after the visit (never asked days late)', async () => {
    on();
    const w = await world();
    await w.overVisit('2026-11-09');
    expect(w.waiting()).toHaveLength(1);
    refresh(w.state, at('2026-11-11', '09:00'));
    expect(w.waiting()).toEqual([]);
    const [q] = w.baskets();
    expect(q.status).toBe('skipped');
    expect(q.askedAt).toBeUndefined();
  });
});

describe('limits, through the ask-once ledger', () => {
  /** What the scheduler does when a message carries the question. */
  const ride = async (w: Awaited<ReturnType<typeof world>>, day: string) => {
    const sent = await fireDue(w.deps, w.userId, at(day, '20:30'));
    expect(sent.some((m) => m.text.includes('Quick one:')), sent.map((m) => m.text).join('|')).toBe(true);
    return sent;
  };

  it(`never two basket asks in a week (BASKET_ASKS_PER_WEEK = ${BASKET_ASKS_PER_WEEK}), all shops together`, async () => {
    on();
    const w = await world({ lidl: true });
    await w.overVisit('2026-11-09');
    await ride(w, '2026-11-09');
    await w.say('milk and bread');
    // Wednesday: an over day at the weekly Lidl shop. A different shop, but a basket question went this week.
    await w.overVisit('2026-11-11', 2500, 'LIDL GB LONDON');
    expect(w.waiting()).toEqual([]);
    // The next Lidl visit, 7 days after the Tesco ask: allowed.
    await w.overVisit('2026-11-18', 2500, 'LIDL GB LONDON');
    expect(w.waiting().map((q) => q.basket?.shop)).toEqual(['Lidl']);
  });

  it(`the same shop at most every ${BASKET_ASK_GAP_DAYS} days`, async () => {
    on();
    const w = await world();
    await w.overVisit('2026-11-09');
    await ride(w, '2026-11-09');
    await w.say('milk and bread');
    await w.overVisit('2026-11-17', 1500); // 8 days on: past the weekly cap, inside the 14-day gap
    expect(w.waiting()).toEqual([]);
    await w.overVisit('2026-11-23', 1480); // 14 days on
    expect(w.waiting().map((q) => q.basket?.day)).toEqual(['2026-11-23']);
  });

  it(`silence ${IGNORES_TO_STOP} times stops it for that shop`, async () => {
    on();
    const w = await world();
    await w.overVisit('2026-11-09');
    await ride(w, '2026-11-09');           // asked, never answered
    await w.overVisit('2026-11-23', 1500); // 14 days on: asked again
    expect(w.waiting().map((q) => q.basket?.day)).toEqual(['2026-11-23']);
    await ride(w, '2026-11-23');           // silence again
    await w.overVisit('2026-12-07', 1490); // 14 days on: stopped
    expect(w.waiting()).toEqual([]);
    expect(w.baskets().map(mark)).toEqual(['basket:skipped', 'basket:skipped']);
    expect((w.state.asked ?? []).filter((e) => e.key.startsWith('basket:tesco')).map((e) => e.outcome)).toEqual(['ignored', 'ignored']);
  });

  it('"stop asking about Tesco" while it is waiting closes it at once (declined, never counted as ignored) and stops it for good', async () => {
    on();
    const w = await world();
    await w.overVisit('2026-11-09');
    await ride(w, '2026-11-09');
    await w.say('stop asking about Tesco');
    expect(w.baskets().map(mark)).toEqual(['basket:skipped']);
    expect(w.baskets()[0].answerText).toBeUndefined();
    expect((w.state.asked ?? []).filter((e) => e.key.startsWith('basket:tesco')).map((e) => e.outcome)).toEqual(['declined']);
    await w.overVisit('2026-11-23', 1500);
    expect(w.waiting()).toEqual([]);
    await w.overVisit('2026-12-21', 1500);
    expect(w.waiting()).toEqual([]);
  });

  // Rework round 1, finding 1: a queued question has no ledger entry, so the stop must close the question itself.
  for (const [said, slot] of [['stop asking about Tesco', '20:30'], ["don't ask me about my shopping", '08:30']] as const) {
    it(`"${said}" while one is only queued: closed unasked at once, and the ${slot} message carries no Tesco text`, async () => {
      on();
      const w = await world();
      if (slot === '08:30') await w.say('daily on');
      await w.overVisit('2026-11-09');
      expect(w.waiting().map(mark)).toEqual(['basket:queued']);
      w.clock.set(at('2026-11-09', '13:00').toISOString());
      await w.say(said);
      expect(w.state.outbox[w.state.outbox.length - 1].text).toMatch(/won't ask/i);
      expect(w.baskets().map(mark)).toEqual(['basket:skipped']);
      expect(w.baskets()[0].askedAt).toBeUndefined();
      const sent = slot === '20:30'
        ? await fireDue(w.deps, w.userId, at('2026-11-09', '20:30'))
        : [...await fireDue(w.deps, w.userId, at('2026-11-09', '20:30')), ...await fireDue(w.deps, w.userId, at('2026-11-10', '08:30'))];
      expect(sent.length).toBeGreaterThan(0);
      for (const m of w.state.outbox) expect(m.text, m.text).not.toContain('You were at Tesco');
      clean(sent);
    });
  }

  it('belt and braces: a basket question a stop covers is never carried by a message, even if it is still queued', async () => {
    on();
    const w = await world();
    await w.overVisit('2026-11-09');
    w.state.knowledge = [{ id: 'k1', kind: 'no_ask', key: 'TESCO', value: '', source: 'said', at: w.clock.now().toISOString(), status: 'active' }];
    w.store.put(w.state);
    expect(w.waiting().map(mark)).toEqual(['basket:queued']); // saved without the capture path: nothing closed it
    const eod = await fireDue(w.deps, w.userId, at('2026-11-09', '20:30'));
    expect(eod).toHaveLength(1);
    expect(eod[0].text).not.toContain('Tesco');
    expect(eod[0].text).not.toContain('Quick one');
  });

  it('nothing while the person is still in sign-up', async () => {
    on();
    const w = await world();
    w.state.onboarding = { step: 'reading', linkToken: 'x', linkTokenAt: w.clock.now().toISOString(), linkAttempts: 0 };
    w.store.put(w.state);
    await w.overVisit('2026-11-09');
    expect(w.baskets()).toEqual([]);
  });
});

describe('"Same as usual?" once two baskets at a shop share most items', () => {
  it('the question names the usual items and a yes answers it', async () => {
    on();
    const w = await world();
    const answered = (day: string, text: string): Question => ({
      id: `q_basket_old_${day}`, kind: 'basket', subjectId: `basket:tesco:${day}`, prompt: 'x?', options: [], allowFreeText: true,
      impactWeekly: 0, status: 'answered', answer: '2', answerText: text, answeredAt: at(day, '21:00').toISOString(),
      basket: { shop: 'Tesco', shopKey: 'TESCO', day, txnId: 'old', amountMinor: 1500, currency: 'GBP' },
    });
    w.state.questions.push(answered('2026-10-12', 'milk, bread, chicken and crisps'), answered('2026-10-26', 'Milk, bread, eggs, chicken'));
    w.store.put(w.state);
    expect(usualItems(w.state, 'TESCO')).toEqual(['milk', 'bread', 'chicken']);
    await w.overVisit('2026-11-09');
    const [q] = w.waiting();
    expect(q.prompt).toBe('Tesco again, £15.20. Same as usual (milk, bread, chicken)?');
    expect(q.options.map((o) => `${o.key} ${o.label}`)).toEqual(['1 Yes, same as usual', '2 No, something else']);
    const eod = await fireDue(w.deps, w.userId, at('2026-11-09', '20:30'));
    clean(eod);
    await w.say('yes');
    const reply = w.state.outbox[w.state.outbox.length - 1];
    expect(reply.text).toMatch(/^Got it, I've noted your usual Tesco shop\./);
    const done = w.baskets().find((x) => x.id === q.id)!;
    expect(done.status).toBe('answered');
    expect(done.answer).toBe('1');
    expect(done.answerText).toBe('milk, bread, chicken');
  });

  it('two baskets that share less than most items: no usual', () => {
    const state = { questions: [], baskets: [
      { id: 'a', shop: 'Tesco', shopKey: 'TESCO', day: '2026-10-12', currency: 'GBP', source: 'typed', items: ['milk', 'bread', 'wine', 'cheese'].map((name) => ({ name, quantity: 1 })), at: '2026-10-12T20:00:00Z' },
      { id: 'b', shop: 'Tesco', shopKey: 'TESCO', day: '2026-10-26', currency: 'GBP', source: 'typed', items: ['milk', 'bread', 'nappies', 'wipes'].map((name) => ({ name, quantity: 1 })), at: '2026-10-26T20:00:00Z' },
    ] } as never;
    expect(usualItems(state, 'TESCO')).toBeNull();
  });

  it('reads a typed list without its amounts and quantities', () => {
    expect(basketListItems('milk, bread, 2 pizzas and chicken 5.50').map((i) => i.key)).toEqual(['milk', 'bread', 'pizza', 'chicken']);
    expect(basketListItems('I got some eggs & £3 of apples').map((i) => i.shown)).toEqual(['eggs', 'of apples']);
  });
});

describe('BASKETS_ENABLED unset', () => {
  it('no basket question is ever raised, and every message is what it was', async () => {
    const run = async () => {
      const w = await world();
      const sent = await w.overVisit('2026-11-09');
      const eod = await fireDue(w.deps, w.userId, at('2026-11-09', '20:30'));
      return { w, texts: [...sent, ...eod].map((m) => `${m.kind}|${m.text}`) };
    };
    const off = await run();
    expect(off.w.baskets()).toEqual([]);
    expect(off.texts.join('\n')).not.toContain('Tesco');
    expect(queueBasketQuestion(off.w.state, refresh(off.w.state, off.w.clock.now()), [], off.w.clock.now())).toBeNull();
    on();
    const onRun = await run();
    // Only the eod text differs: it carries the queued question.
    expect(onRun.texts[0]).toBe(off.texts[0]);
    expect(onRun.texts[1]).toBe(`${off.texts[1]}\n\nQuick one: You were at Tesco again, £15.20. What did you get? A quick list works.\n`);
  });

  it('the candidate check itself never touches the plan', async () => {
    on();
    const w = await world();
    const snap = refresh(w.state, w.clock.now());
    const plan = JSON.stringify(snap.plan);
    basketCandidate(w.state, snap, [card(1520, '2026-11-09', 'TESCO STORES 3492')], w.clock.now());
    expect(JSON.stringify(refresh(w.state, w.clock.now()).plan)).toBe(plan);
  });
});

describe('applyAnswer for a basket question (engine, pure)', () => {
  const open: Question = {
    id: 'q_basket_x', kind: 'basket', subjectId: 'basket:tesco:2026-11-09', prompt: 'You were at Tesco again, £15.20. What did you get?',
    options: [], allowFreeText: true, impactWeekly: 0, status: 'asked',
    basket: { shop: 'Tesco', shopKey: 'TESCO', day: '2026-11-09', txnId: 't', amountMinor: 1520, currency: 'GBP' },
  };
  const usual: Question = {
    ...open, id: 'q_basket_y', options: [{ key: '1', label: 'Yes, same as usual', effect: { type: 'none' } }, { key: '2', label: 'No, something else', effect: { type: 'none' } }],
    basket: { ...open.basket!, usual: ['milk', 'bread', 'chicken'] },
  };
  const analysis = (q: Question) => ({ questions: [q], rules: [{ key: 'X', meaning: 'bill' }], txns: [], incomes: [], obligations: [] } as unknown as Analysis);
  const answer = (q: Question, freeText?: string, optionKey?: string) => applyAnswer({ analysis: analysis(q), questionId: q.id, freeText, optionKey, at: '2026-11-09T20:31:00.000Z' });

  it('their words are their list: kept on the question, no rule added, a short note', () => {
    const r = answer(open, '  milk,  bread and   2 pizzas ');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.question).toMatchObject({ status: 'answered', answer: '2', answerText: 'milk, bread and 2 pizzas' });
    expect(r.rules).toEqual([{ key: 'X', meaning: 'bill' }]);
    expect(r.note).toBe("I've noted what you got at Tesco.");
  });

  it('"no", "nothing" or "stop asking about Tesco" closes it with no list kept', () => {
    for (const t of ['no', 'Nothing.', 'dunno', 'stop asking about Tesco', "don't ask me that"]) {
      const r = answer(open, t);
      expect(r.ok, t).toBe(true);
      if (!r.ok) continue;
      expect(r.question.answerText, t).toBeUndefined();
      expect(r.note, t).toBe("I'll leave that one.");
    }
  });

  it('a bare "1" to the open question (no options) is not an answer', () => {
    expect(answer(open, undefined, '1')).toMatchObject({ ok: false, reason: 'unknown_option' });
  });

  it('"Same as usual?": yes keeps the usual items; no is something else; anything else is their list', () => {
    expect(matchFreeText(usual, 'yes')).toEqual({ optionKey: '1' });
    expect(matchFreeText(usual, 'same as always')).toEqual({ optionKey: '1' });
    expect(matchFreeText(usual, 'no')).toEqual({ optionKey: '2' });
    expect(matchFreeText(open, 'milk and bread')).toBeNull(); // no option picked: applyAnswer takes it as the list
    const yes = answer(usual, 'yes');
    expect(yes.ok && yes.question.answerText).toBe('milk, bread, chicken');
    expect(yes.ok && yes.note).toBe("I've noted your usual Tesco shop.");
    const one = answer(usual, undefined, '1');
    expect(one.ok && one.question.answerText).toBe('milk, bread, chicken');
    const other = answer(usual, 'pizza and beer');
    expect(other.ok && other.question).toMatchObject({ answer: '2', answerText: 'pizza and beer' });
  });
});

describe('a typed spend while the basket question waits (rework round 1, finding 3)', () => {
  /** The question asked on the 20:30 message after an over-day Tesco visit (£20 Zara + £15.20 Tesco = £35.20 today). */
  async function asked() {
    on();
    const w = await world();
    await w.overVisit('2026-11-09');
    await fireDue(w.deps, w.userId, at('2026-11-09', '20:30'));
    expect(w.waiting().map(mark)).toEqual(['basket:asked']);
    w.clock.set(at('2026-11-09', '20:40').toISOString());
    const spent = () => refresh(w.state, w.clock.now()).day.spentToday;
    expect(spent()).toBe(3520);
    return { w, spent, txns: () => w.state.txns.length, last: () => w.state.outbox[w.state.outbox.length - 1] };
  }

  // Updated by the run 7 final review (finding 1, count then ask; ASK_PART_OF_ANY_SMALLER_SPEND on): a spend no more than the visit
  // is counted at once and asked about in the same reply; a yes takes exactly it back out and keeps the words as the answer.
  it('"got milk and bread for £5": counted at once (money out) and asked in the same reply; a yes takes it out and keeps it as the answer', async () => {
    const { w, spent, txns, last } = await asked();
    const n = txns();
    await w.say('got milk and bread for £5');
    expect(txns()).toBe(n + 1);
    expect(spent()).toBe(4020);
    expect(last().kind).toBe('question');
    expect(last().text).toMatch(/Is that part of the £15\.20 at Tesco\?$/);
    expect((last().text.match(/\?/g) ?? []).length).toBe(1);
    clean([last()]);
    await w.say('yes');
    expect(txns()).toBe(n);
    expect(spent()).toBe(3520);
    expect(last().kind).toBe('answer_ack');
    expect(w.baskets()[0]).toMatchObject({ status: 'answered', answerText: 'got milk and bread for £5' });
  });

  it('"got milk and bread at tesco for £5": counted, then asked in the same reply; a yes takes exactly that £5 back out and keeps the words as the answer', async () => {
    const { w, spent, txns, last } = await asked();
    const n = txns();
    const undoBefore = w.state.undo?.length ?? 0;
    await w.say('got milk and bread at tesco for £5');
    expect(txns()).toBe(n + 1);
    expect(spent()).toBe(4020);
    expect(last().kind).toBe('question');
    expect(last().text).toMatch(/^Got it, £5 .*Is that part of the £15\.20 at Tesco\?$/s);
    expect((last().text.match(/\?/g) ?? []).length).toBe(1);
    clean([last()]);
    await w.say('yes');
    expect(txns()).toBe(n);
    expect(spent()).toBe(3520);
    expect(last().kind).toBe('answer_ack');
    expect(last().text).toMatch(/^Okay, I've taken the £5 back out\. Got it, I've noted what you got at Tesco\./);
    expect(w.baskets()[0]).toMatchObject({ status: 'answered', answerText: 'got milk and bread at tesco for £5' });
    // The removed spend left no undo entry behind (only the answer's own).
    expect((w.state.undo ?? []).filter((r) => r.change.kind === 'spend').length).toBe(0);
    expect((w.state.undo ?? []).length).toBe(undoBefore + 1);
  });

  it('"spent £5 at tesco" then "no", or no answer at all: the £5 stays counted', async () => {
    const a = await asked();
    await a.w.say('spent £5 at tesco');
    expect(a.spent()).toBe(4020);
    expect((await a.w.say('no')).map((m) => m.text)).toEqual(['Okay, the £5 stays as its own spend.']);
    expect(a.spent()).toBe(4020);
    const b = await asked();
    await b.w.say('spent £5 at tesco');
    await b.w.say("what's my week looking like?");
    expect(b.w.state.flow).toBeUndefined();
    expect(b.spent()).toBe(4020);
  });

  it('"spent 15.20 at tesco" (the visit itself) is never counted twice: asked, nothing logged; ignored, still only the bank\'s £15.20', async () => {
    const { w, spent, txns, last } = await asked();
    const n = txns();
    await w.say('spent 15.20 at tesco');
    expect(txns()).toBe(n);
    expect(spent()).toBe(3520);
    expect(last().text).toBe('Is that part of the £15.20 at Tesco?');
    await w.say("what's my week looking like?");
    expect(spent()).toBe(3520);
  });

  it('"spent £15 at tesco": nothing logged; asked first; a no logs it as a spend as usual', async () => {
    const { w, spent, txns, last } = await asked();
    const n = txns();
    await w.say('spent £15 at tesco');
    expect(txns()).toBe(n);
    expect(spent()).toBe(3520);
    expect(last().text).toBe('Is that part of the £15.20 at Tesco?');
    await w.say('no');
    expect(spent()).toBe(5020);
    expect(w.baskets()[0].status).toBe('asked');
  });

  it('"milk £2 and bread £1.50": a priced list is the answer, kept with its prices; nothing logged, no "Log £3.50"', async () => {
    const { w, spent, txns, last } = await asked();
    const n = txns();
    await w.say('milk £2 and bread £1.50');
    expect(txns()).toBe(n);
    expect(spent()).toBe(3520);
    expect(last().kind).toBe('answer_ack');
    expect(last().text).toMatch(/^Got it, I've noted what you got at Tesco\./);
    expect(last().text).not.toContain('Log');
    expect(w.baskets()[0]).toMatchObject({ status: 'answered', answerText: 'milk £2 and bread £1.50' });
  });

  it('"spent £40 on a taxi": more than the visit and another shop, so it logs as today', async () => {
    const { w, spent, txns } = await asked();
    const n = txns();
    await w.say('spent £40 on a taxi');
    expect(txns()).toBe(n + 1);
    expect(spent()).toBe(7520);
    expect(w.baskets()[0].status).toBe('asked');
  });

  it('anything else after "Is that part of…?" is read fresh, and the earlier words are never logged', async () => {
    const { w, spent, txns } = await asked();
    const n = txns();
    await w.say('spent £15 at tesco');
    await w.say("what's my week looking like?");
    expect(w.state.flow).toBeUndefined();
    expect(txns()).toBe(n);
    expect(spent()).toBe(3520);
  });

  it('flag off: the same spend logs as before (no basket question exists)', async () => {
    const w = await world();
    await w.overVisit('2026-11-09');
    w.clock.set(at('2026-11-09', '20:40').toISOString());
    const n = w.state.txns.length;
    await w.say('got milk and bread for £5');
    expect(w.state.txns.length).toBe(n + 1);
  });
});
