// WhatsApp tester, 3 Dec 2026: "check my subscriptions" got "You have no payments booked" (the carry-on read took it as "scheduled
// payments"), and "yes do that" later got the same. Subscriptions are read from their bank payments, each with when it is next due, and
// the booked list is never what a subscriptions question (or a bare "yes do that" with nothing booked) is carried to.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { subsFollowUp, subsMonthFollowUp, subscriptionsReply } from '../src/brain/dataAnswers';
import { billDatesUntil } from '../src/brain/openChat';
import { CARRY_PROMPT, checkCarry } from '../src/brain/carryOn';
import { NONE } from '../src/copy/sendLater';
import type { IsoDay } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'CONVO_MEMORY_ENABLED', 'SEND_LATER_ENABLED', 'DATA_VIEW_ENABLED'];

async function world(persona = 'sam') {
  // (A model that reads every text as "scheduled payments": what the live carry-on read did.)
  const llm = new FakeLlm({ classify: null, reply: 'There are no payments booked for this month.', structured: null });
  llm.structured = async (system) => (system === CARRY_PROMPT ? { carryOn: 'scheduled payments' } : null);
  const w = await chat({ persona, switches: SWITCHES, llm });
  const ask = async (text: string) => {
    w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
    return (await w.say(text)).join('\n//\n').replace(/[*_]/g, '');
  };
  return { ...w, ask, snap: () => refresh(w.s(), w.clock.now()) };
}

describe('subscriptions are read from their payments', () => {
  it('"check my subscriptions" lists them with when each is next due, never "no payments booked"', async () => {
    const w = await world();
    const reply = await w.ask('check my subscriptions');
    expect(reply).not.toContain(NONE);
    expect(reply).toMatch(/^Your subscriptions, £[\d.]+ a month in all:/);
    expect(reply).toMatch(/Netflix £12\.99 a month, next due (?:today|tomorrow|\w{3} \d+ \w{3})/);
  });

  it('everyday ways of asking are the same list', async () => {
    const w = await world();
    for (const t of [
      'can you check my subscriptions', 'check my subscriptions for the whole month', 'look at my subscriptions', 'what subscriptions are coming up',
      'when are my subscriptions due', 'my subscriptions this month', 'show me my recurring payments', 'check subscriptions',
    ]) expect(subscriptionsReply(t, w.s(), w.snap())?.text, t).toMatch(/^Your subscriptions/);
    for (const t of ['cancel my subscriptions', 'check my subscriptions are cancelled please now']) expect(subscriptionsReply(t, w.s(), w.snap()), t).toBeNull();
  });

  it('the carry-on read never turns a subscriptions question, or "yes do that" with nothing booked, into the booked list', async () => {
    const w = await world();
    const c = { state: w.s(), now: w.clock.now(), today: w.snap().today as IsoDay };
    for (const t of ['check my subscriptions please mate', 'any bills this month', 'yes do that', 'yes']) expect(checkCarry('scheduled payments', t, [], c), t).toBeNull();
    // (Said in so many words, it is still the booked list.)
    expect(checkCarry('scheduled payments', 'anything scheduled', [], c)).toEqual({ kind: 'show', sentence: 'scheduled payments' });
    await w.ask('check my subscriptions');
    expect(await w.ask('yes do that')).not.toContain(NONE);
  });

  it('"check for the whole month" straight after the list is every bill and subscription due this month, by code', async () => {
    const w = await world();
    await w.ask('check my subscriptions');
    const reply = await w.ask('check for the whole month');
    expect(reply).toMatch(/^Due for the rest of this month:/);
    const snap = w.snap();
    const end = `${snap.today.slice(0, 7)}-31` as IsoDay;
    for (const b of billDatesUntil(snap, end).filter((x) => x.iso.slice(0, 7) === snap.today.slice(0, 7))) expect(reply, b.what).toContain(b.what);
    for (const t of ['this month', 'what about next month', 'for the whole month', 'yes check the whole month']) expect(subsMonthFollowUp(t, w.s(), w.snap())?.text, t).toMatch(/^\*?(?:Due|Nothing due)/);
  });

  it('a month on its own, with no subscriptions or bills list just before, is not taken', async () => {
    const w = await world();
    await w.ask('hi');
    expect(subsMonthFollowUp('check for the whole month', w.s(), w.snap())).toBeNull();
  });

  it('any wording of a subscriptions question is the code\'s list, never the model\'s "no payments booked" (owner\'s friend, 3 Dec)', async () => {
    const w = await world();
    const bad: string[] = [];
    for (const t of [
      'can you check what subscriptions I have', 'what am I subscribed to?', 'do I pay for any subscriptions', 'check my subscriptions for this month please',
      'can you see my subscriptions', 'any subscriptions this month?', 'how many subscriptions do i have', 'list all my subscriptions and when they are due',
      'what subscriptions am i paying for every month', 'Can you check my subscriptions again', 'i want to see my subscriptions', 'Subscriptions?',
      'what recurring payments do i have', 'show me what subs i have', 'check my bank for subscriptions',
    ]) {
      const reply = await w.ask(t);
      if (!/^(?:Your subscriptions|Your \d+ regular bills)/.test(reply) || /booked/.test(reply)) bad.push(`${t} => ${reply.slice(0, 80)}`);
    }
    expect(bad).toEqual([]);
  });

  it('doing something to a subscription is not the list', async () => {
    const w = await world();
    for (const t of [
      'cancel my subscriptions', 'remind me before my subscriptions come out', 'netflix is not a subscription', 'my subscriptions went up',
      'how do i cancel my stash subscription', 'stop my subscriptions', 'turn on subscription reminders', 'i spent 20 on subscriptions',
    ]) expect(subscriptionsReply(t, w.s(), w.snap()), t).toBeNull();
  });

  it('Sol\'s live run: "can u check what subs im paying for", then a year, then the priciest, then what to cancel, all by code', async () => {
    const w = await world();
    const list = await w.ask('can u check what subs im paying for');
    expect(list).toMatch(/^Your subscriptions, (£[\d.]+) a month in all:/);
    const month = /^Your subscriptions, £([\d.]+) a month/.exec(list)![1];
    const year = await w.ask('ok and how much is that a year');
    expect(year).toBe(`Your subscriptions come to £${month} a month, so about £${Math.round(Number(month) * 12)} a year.`);
    expect(await w.ask('which is the most expensive')).toMatch(/^Your biggest subscription is \S.*, £[\d.]+ a month, next due /);
    for (const t of ['is there anything i can cancel', 'what can i cancel', 'anything i should cancel']) {
      expect(await w.ask(t), t).toMatch(/^I can't tell which ones you use, but these are your subscriptions:/);
    }
    // (With no list just before, a year or "the most expensive" is not taken here.)
    const v = await world();
    await v.ask('hi');
    expect(subsFollowUp('how much is that a year', v.s(), v.snap())).toBeNull();
    expect(subsFollowUp('which is the most expensive', v.s(), v.snap())).toBeNull();
  });
});
