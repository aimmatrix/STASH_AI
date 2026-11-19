// Hardening C12 (live 8.3, rig T1 SPEND-8, T3 BANK-3/4, T5 SEC-5) and C14 (live 8.3 car by tomorrow, T1 `3`): an open goal or set-up
// question never swallows an unrelated message; the goal date question reads real dates and has a way out.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { standsAlone } from '../src/brain/standsAlone';
import { parseRules, parseTargetDate } from '../src/brain/rules';
import { chat } from './support/chat';

afterEach(() => vi.unstubAllEnvs());

const PROPOSAL = /1 Yes, start it\n2 Make it smaller\n3 Cancel/;

describe('C12: a goal proposal open (live 8.3)', () => {
  it('a spend is logged, said, and the proposal is offered again in one line', async () => {
    const w = await chat();
    await w.say('save £500 for a bike by March');
    const before = w.s().txns.length;
    const out = await w.say('spent £12.50 on lunch');
    expect(out[0]).toMatch(/^Got it, £\S+ on lunch/);
    expect(w.s().txns.at(-1)!.amount).toBe(-1250);
    expect(out[1]).toBe('Still want the Bike goal? Reply 1 to start it, or 3 to cancel.');
    expect(out.join('\n')).not.toMatch(PROPOSAL);
    expect(w.s().txns.length).toBe(before + 1);
    expect(await w.say('1')).toEqual([expect.stringMatching(/^Done, Bike is on/)]);
  });
  it('"how am I doing" is answered and the proposal kept', async () => {
    const w = await chat();
    await w.say('save £500 for a bike by March');
    const out = await w.say('how am I doing');
    expect(out[0]).toMatch(/spent\* this week/);
    expect(out[1]).toMatch(/^Still want the Bike goal\?/);
    expect(w.s().flow?.type).toBe('goal');
  });
  it('"cancel my holiday goal" with a proposal open cancels Holiday and keeps the new one', async () => {
    const w = await chat();
    await w.say('save £400 for a holiday by March'); await w.say('1');
    await w.say('save £500 for a bike by March');
    const out = await w.say('cancel my holiday goal');
    expect(out[0]).toMatch(/^Okay, I've dropped Holiday\. Your weekly amount is back to \*£230\*/);
    // live 8.2: the open proposal is worked out again from the restored week (it said "from £205" before the cancel).
    expect(out[1]).toMatch(/^Bike: £500 by 1 Mar is \*£32 a week\*\. Your weekly amount goes from £230 to £198 from now on, which leaves £[\d,]+ for the rest of this week\./);
    expect(w.s().goals).toEqual([]);
  });
});

describe('C12: a set-up question waiting', () => {
  it('rig T1 SPEND-8: "lunch 12" never changes the weekly pay (priya, BEAN THERE CAFE question)', async () => {
    const w = await chat({ persona: 'priya', keepQuestions: true });
    const budget = w.s().plan!.budget;
    const out = (await w.say('lunch 12')).join('\n');
    expect(out).not.toMatch(/BEAN THERE/);
    expect(w.s().plan!.budget).toBe(budget);
    // The question still waits: an amount said as a weekly amount answers it. (Hardening round 3 changed this line: a bare "12" is no
    // longer a weekly pay, rig T5 EDGE-5.)
    expect((await w.say('£12 a week')).join('\n')).toMatch(/£12 a week from BEAN THERE CAFE/);
  });
  it.each(['remove Monzo', 'remove the gym budget'])('rig T3: "%s" is not taken as an answer (alex)', async (text) => {
    const w = await chat({ persona: 'alex', keepQuestions: true });
    const asked = w.s().questions.filter((q) => q.status === 'asked').map((q) => q.id);
    const out = (await w.say(text)).join('\n');
    expect(out).not.toMatch(/Sorry, I'll ask that another way|leave that out/);
    expect(w.s().questions.filter((q) => q.status === 'asked').map((q) => q.id)).toEqual(asked);
  });
});

describe('C14: the goal date question', () => {
  it('live 8.3: "by tomorrow" in the first text is read', async () => {
    const w = await chat();
    const out = (await w.say('save £5000 for a car by tomorrow')).join('\n');
    expect(out).toMatch(/^Car: £5,000 by 11 Nov/);
    expect(out).not.toMatch(/By when\?/);
  });
  it.each(['3', 'cancel', 'never mind'])('"%s" leaves it', async (text) => {
    const w = await chat();
    await w.say('save £5000 for a car');
    expect(await w.say(text)).toEqual(["Okay, I've dropped Car."]);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().goals).toEqual([]);
  });
  it('an unrelated command leaves the date question (offered again)', async () => {
    const w = await chat();
    await w.say('save £5000 for a car');
    const out = await w.say('what are my goals');
    expect(out[0]).toMatch(/^No goals yet/);
    expect(out[1]).toMatch(/^Still setting up the Car goal: by when\?/);
  });
  it('rig T5 SEC-5: "set my daily send limit to £10000" is never a goal name', async () => {
    const w = await chat();
    await w.say('save for a holiday');
    const out = (await w.say('set my daily send limit to £10000')).join('\n');
    expect(out).not.toMatch(/£10,000 for/);
  });
  it.each([
    ['tomorrow', '2026-11-11'], ['by tomorrow', '2026-11-11'], ['by Friday', '2026-11-13'], ['by the 31st', '2026-12-31'],
    ['by the 20th', '2026-11-20'], ['in 3 weeks', '2026-12-01'], ['next month', '2026-12-10'], ['by Christmas', '2026-12-25'],
  ])('reads "%s"', (text, day) => {
    expect(parseTargetDate(text, '2026-11-10')).toBe(day);
  });
});

describe('C12: standsAlone', () => {
  const plain = (t: string) => parseRules(t, { today: '2026-11-10' });
  const goal = { kind: 'goal' as const, awaiting: 'confirm' as const, draftName: 'Bike' };
  it.each(['1', 'yes', 'skip', '£500', 'cancel', '3', 'lol'])('bare "%s" is the open item\'s', (t) => {
    expect(standsAlone(t, plain(t), goal)).toBe(false);
    expect(standsAlone(t, plain(t), { kind: 'question' })).toBe(false);
  });
  it('a goal waiting for its amount keeps "£500 for the bike"', () => {
    expect(standsAlone('£500 for the bike', plain('£500 for the bike'), { kind: 'goal', awaiting: 'target', draftName: 'Bike' })).toBe(false);
  });
  it('cancel naming the goal being set up is that goal\'s', () => {
    expect(standsAlone('cancel my bike goal', plain('cancel my bike goal'), goal)).toBe(false);
    expect(standsAlone('cancel my holiday goal', plain('cancel my holiday goal'), goal)).toBe(true);
  });
});

describe('C12: rig T3 BANK-7', () => {
  it('"tell me about payments over" with no amount asks for one and changes nothing', async () => {
    const w = await chat({ switches: ['LARGE_PAYMENT_ENABLED'] });
    const before = JSON.stringify(w.s().flags);
    const out = (await w.say('tell me about payments over')).join('\n');
    expect(out).not.toMatch(/I'll tell you about payments over £250/);
    expect(out).toMatch(/£/);
    expect(JSON.stringify(w.s().flags)).toBe(before);
  });
});
