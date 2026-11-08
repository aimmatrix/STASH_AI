import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { onboardUser } from '../src/brain/onboard';
import { afterNewTxns } from '../src/brain/events';
import { handleInbound } from '../src/brain/router';
import type { Deps, OutboundMessage, Txn } from '../src/types';

async function setup(personaId: 'sam' | 'jay' = 'sam', startIso = '2026-11-09T09:00:00Z') {
  const store = createStore();
  const clock = createClock(startIso);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId, consent: true });
  return { store, clock, deps, userId, state: store.require(userId) };
}

let n = 0;
function card(amount: number, date = '2026-11-09', description = 'ZARA UK'): Txn {
  n += 1;
  return { id: `t_${n}`, date, amount: -amount, description, type: 'card', category: 'Shopping' };
}

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

describe('over_alert', () => {
  it('goes out when a spend takes today over, with the new daily amount', async () => {
    const { deps, userId } = await setup();
    const sent = await afterNewTxns(deps, userId, [card(4700)]);
    expect(sent).toHaveLength(1);
    expect(sent[0].kind).toBe('over_alert');
    expect(sent[0].text).toContain("today's £47 is £15 over your £32");
    expect(sent[0].text).toContain('£183 left for the week');
    expect(sent[0].text).toContain('£30 a day from tomorrow');
    clean(sent);
  });

  it('does not go out while the spend stays within today', async () => {
    const { deps, userId, state } = await setup();
    expect(await afterNewTxns(deps, userId, [card(2000)])).toEqual([]);
    expect(state.flags.overAlertDay).toBeUndefined();
  });

  it('only once a day', async () => {
    const { deps, userId, state } = await setup();
    expect(await afterNewTxns(deps, userId, [card(4700)])).toHaveLength(1);
    expect(state.flags.overAlertDay).toBe('2026-11-09');
    expect(await afterNewTxns(deps, userId, [card(1000)])).toEqual([]);
    expect(await afterNewTxns(deps, userId, [card(500)])).toEqual([]);
  });

  it('a second one the same day only when the whole week flips over', async () => {
    const { deps, userId, state } = await setup();
    expect(await afterNewTxns(deps, userId, [card(4700)])).toHaveLength(1);
    const second = await afterNewTxns(deps, userId, [card(20000)]); // 47 + 200 = 247 > 230
    expect(second).toHaveLength(1);
    expect(second[0].kind).toBe('over_alert');
    expect(second[0].text).toContain("past this week's £230");
    expect(state.flags.overWeekAlertWeek).toBe('2026-11-09');
    clean(second);
    // Already over the week: more spending does not alert again.
    expect(await afterNewTxns(deps, userId, [card(3000)])).toEqual([]);
  });

  it('a new day gets a fresh alert', async () => {
    const { deps, clock, userId } = await setup();
    expect(await afterNewTxns(deps, userId, [card(4700)])).toHaveLength(1);
    clock.set('2026-11-10T12:00:00Z');
    const next = await afterNewTxns(deps, userId, [card(6000, '2026-11-10')]);
    expect(next).toHaveLength(1);
    expect(next[0].kind).toBe('over_alert');
  });

  it('quiet hours hold it: nothing sent, the 08:00 message picks it up', async () => {
    const { deps, clock, userId, state } = await setup();
    clock.set('2026-11-09T22:00:00Z');
    const sent = await afterNewTxns(deps, userId, [card(4700)]);
    expect(sent).toEqual([]);
    expect(state.flags.heldOverAlert).toBe(true);
    expect(state.flags.overAlertDay).toBeUndefined();
    // Also before 08:00.
    clock.set('2026-11-10T07:00:00Z');
    expect(await afterNewTxns(deps, userId, [card(100, '2026-11-10')])).toEqual([]);
  });

  it('a held alert is cleared once a real one is sent', async () => {
    const { deps, clock, userId, state } = await setup();
    clock.set('2026-11-09T22:00:00Z');
    await afterNewTxns(deps, userId, [card(4700)]);
    clock.set('2026-11-10T09:00:00Z');
    const sent = await afterNewTxns(deps, userId, [card(9000, '2026-11-10')]);
    expect(sent).toHaveLength(1);
    expect(state.flags.heldOverAlert).toBe(false);
  });

  it('cash sends no separate over alert (the reply to the text says it)', async () => {
    const { deps, userId } = await setup();
    const cash: Txn = { id: 'cash_1', date: '2026-11-09', amount: -6000, description: 'SHOES', type: 'cash_manual', category: 'Shopping' };
    expect(await afterNewTxns(deps, userId, [cash], { source: 'cash' })).toEqual([]);
  });

  it('is silent while paused, but still records the spend', async () => {
    const { deps, userId, state } = await setup();
    state.profile.paused = true;
    const before = state.txns.length;
    expect(await afterNewTxns(deps, userId, [card(4700)])).toEqual([]);
    expect(state.txns.length).toBe(before + 1);
  });

  it('income and refunds never raise an over alert', async () => {
    const { deps, userId } = await setup();
    await afterNewTxns(deps, userId, [card(4700)]);
    const credit: Txn = { id: 'in_1', date: '2026-11-09', amount: 1000, description: 'ZARA UK', type: 'refund' };
    expect(await afterNewTxns(deps, userId, [credit])).toEqual([]);
  });

  it('ignores a transaction it has already seen', async () => {
    const { deps, userId, state } = await setup();
    const t = card(4700);
    await afterNewTxns(deps, userId, [t]);
    const count = state.txns.length;
    expect(await afterNewTxns(deps, userId, [t])).toEqual([]);
    expect(state.txns.length).toBe(count);
  });

  it('an alert the user sends nothing back to is saved in the thread', async () => {
    const { deps, userId, state } = await setup();
    await afterNewTxns(deps, userId, [card(4700)]);
    expect(state.outbox.at(-1)?.kind).toBe('over_alert');
  });
});

describe('income_landed', () => {
  async function jayWithPay(factor: number, startIso?: string) {
    const ctx = await setup('jay', startIso);
    const stream = ctx.state.analysis!.incomes.find((s) => s.counted && s.pattern !== 'fixed' && /ROOFOODS|DELIVEROO/i.test(s.key));
    expect(stream, 'Jay has a counted variable stream').toBeDefined();
    const template = ctx.state.txns.find((t) => t.id === stream!.txnIds[0])!;
    const pay: Txn = { ...template, id: `pay_${factor}`, date: '2026-11-09', amount: Math.round(stream!.typicalAmount * factor) };
    return { ...ctx, stream: stream!, pay };
  }

  it('is sent when a variable pay lands more than 20% under', async () => {
    const { deps, userId, state, pay, stream } = await jayWithPay(0.5);
    const sent = await afterNewTxns(deps, userId, [pay]);
    const msg = sent.find((m) => m.kind === 'income_landed');
    expect(msg, sent.map((m) => m.text).join('\n')).toBeDefined();
    expect(msg!.text).toContain('landed');
    expect(msg!.text).toContain('less than');
    expect(msg!.text).toContain(`£${Math.round(stream.typicalAmount / 100)}`);
    expect(state.flags.lastProactiveDay).toBe('2026-11-09');
    clean(sent);
  });

  it('is also sent when pay lands well over', async () => {
    const { deps, userId, pay } = await jayWithPay(1.8);
    const sent = await afterNewTxns(deps, userId, [pay]);
    expect(sent.find((m) => m.kind === 'income_landed')?.text).toContain('more than');
  });

  it('stays quiet when the pay is within 20%', async () => {
    const { deps, userId, pay } = await jayWithPay(1.1);
    const sent = await afterNewTxns(deps, userId, [pay]);
    expect(sent.find((m) => m.kind === 'income_landed')).toBeUndefined();
  });

  it('does not repeat on the same day (one proactive message a day)', async () => {
    const { deps, userId, pay } = await jayWithPay(0.5);
    expect((await afterNewTxns(deps, userId, [pay])).some((m) => m.kind === 'income_landed')).toBe(true);
    const again: Txn = { ...pay, id: 'pay_again', amount: Math.round(pay.amount * 0.5) };
    expect((await afterNewTxns(deps, userId, [again])).some((m) => m.kind === 'income_landed')).toBe(false);
  });

  it('waits out quiet hours', async () => {
    const { deps, userId, state, pay, clock } = await jayWithPay(0.5);
    clock.set('2026-11-09T22:30:00Z');
    expect(await afterNewTxns(deps, userId, [pay])).toEqual([]);
    expect(state.flags.lastProactiveDay).toBeUndefined();
  });

  it('is not sent for fixed pay such as Sam\'s salary', async () => {
    const { deps, userId, state } = await setup('sam');
    const stream = state.analysis!.incomes.find((s) => s.counted)!;
    expect(stream.pattern).toBe('fixed');
    const template = state.txns.find((t) => t.id === stream.txnIds[0])!;
    const pay: Txn = { ...template, id: 'salary_low', date: '2026-11-09', amount: Math.round(stream.typicalAmount * 0.5) };
    expect(await afterNewTxns(deps, userId, [pay])).toEqual([]);
  });
});

describe('new questions', () => {
  function disney(id: string, date: string): Txn {
    return { id, date, amount: -799, description: 'DISNEYPLUS', type: 'card' };
  }

  async function samAnswered() {
    const ctx = await setup('sam');
    await handleInbound(ctx.deps, { userId: ctx.userId, text: '1', channel: 'simulator' });
    await handleInbound(ctx.deps, { userId: ctx.userId, text: '1', channel: 'simulator' });
    expect(ctx.state.questions.some((q) => q.status === 'asked' || q.status === 'queued')).toBe(false);
    return ctx;
  }

  it('a new subscription sighting sends one lead line plus the question, and marks it asked', async () => {
    const { deps, userId, state } = await samAnswered();
    state.txns.push(disney('d1', '2026-10-10'));
    const sent = await afterNewTxns(deps, userId, [disney('d2', '2026-11-09')]);
    expect(sent).toHaveLength(1);
    expect(sent[0].kind).toBe('question');
    expect(sent[0].text.startsWith('I spotted something new.')).toBe(true);
    expect(sent[0].text).toContain('Disney+');
    expect(sent[0].text).toMatch(/\n1 /);
    clean(sent);
    const asked = state.questions.filter((q) => q.status === 'asked');
    expect(asked).toHaveLength(1);
    expect(asked[0].askedAt).toBe('2026-11-09T09:00:00.000Z');
    expect(state.flags.lastQueuedQuestionDay).toBe('2026-11-09');
  });

  it('leaves it queued when a question is already waiting', async () => {
    const { deps, userId, state } = await setup('sam'); // Sam's first question is still pending
    state.txns.push(disney('d1', '2026-10-10'));
    const sent = await afterNewTxns(deps, userId, [disney('d2', '2026-11-09')]);
    expect(sent).toEqual([]);
    expect(state.questions.some((q) => q.id.includes('disney') && q.status === 'queued')).toBe(true);
  });

  it('leaves it queued in quiet hours, and at most one a day', async () => {
    const { deps, clock, userId, state } = await samAnswered();
    state.txns.push(disney('d1', '2026-10-10'));
    clock.set('2026-11-09T22:00:00Z');
    expect(await afterNewTxns(deps, userId, [disney('d2', '2026-11-09')])).toEqual([]);
    expect(state.questions.some((q) => q.id.includes('disney') && q.status === 'queued')).toBe(true);

    // Same day, already asked one: a second new question waits.
    clock.set('2026-11-10T10:00:00Z');
    state.flags.lastQueuedQuestionDay = '2026-11-10';
    state.txns.push({ id: 'h1', date: '2026-10-11', amount: -499, description: 'HULUSTREAM', type: 'card' });
    expect(await afterNewTxns(deps, userId, [{ id: 'h2', date: '2026-11-10', amount: -499, description: 'HULUSTREAM', type: 'card' }])).toEqual([]);
  });

  it('does not message a paused user', async () => {
    const { deps, userId, state } = await samAnswered();
    state.profile.paused = true;
    state.txns.push(disney('d1', '2026-10-10'));
    expect(await afterNewTxns(deps, userId, [disney('d2', '2026-11-09')])).toEqual([]);
  });

  it('the question it asked can be answered with a number', async () => {
    const { deps, userId, state } = await samAnswered();
    state.txns.push(disney('d1', '2026-10-10'));
    await afterNewTxns(deps, userId, [disney('d2', '2026-11-09')]);
    const out = await handleInbound(deps, { userId, text: '1', channel: 'simulator' });
    expect(out[0].kind).toBe('answer_ack');
    expect(state.questions.find((q) => q.id.includes('disney'))?.status).toBe('answered');
  });
});
