// WhatsApp tester, 3 Dec 2026: "check my subscriptions" got "You have no payments booked" (the carry-on read took it as "scheduled
// payments"), and "yes do that" later got the same. Subscriptions are read from their bank payments, each with when it is next due, and
// the booked list is never what a subscriptions question (or a bare "yes do that" with nothing booked) is carried to.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { oneSubReply, subsFollowUp, subsMonthFollowUp, subsPaidAsk, subscriptionsReply } from '../src/brain/dataAnswers';
import { CARRY_PROMPT, checkCarry } from '../src/brain/carryOn';
import { NONE } from '../src/copy/sendLater';
import type { IsoDay, Txn } from '../src/types';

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
  return { ...w, llm, ask, snap: () => refresh(w.s(), w.clock.now()) };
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

  it('"check for the whole month" straight after the list is every subscription due this month, by code (never the model\'s partial list)', async () => {
    const w = await world();
    await w.ask('check my subscriptions');
    const reply = await w.ask('check for the whole month');
    expect(reply).toMatch(/^(?:Subscriptions due for the rest of this month:|No subscriptions due for the rest of this month)/);
    expect(reply).not.toMatch(/Three|Rent|Council/);
    for (const t of ['this month', 'what about next month', 'for the whole month', 'yes check the whole month']) expect(subsMonthFollowUp(t, w.s(), w.snap())?.text, t).toMatch(/^(?:Subscriptions due|No subscriptions due)/);
    // (After a bills list, a month is the bills.)
    await w.ask("what's due next month");
    expect(await w.ask('and january')).toMatch(/^\*?(?:Due|Nothing due) in January/);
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

  it('Sol\'s second run (3 Dec): one subscription by name, the priciest, before Christmas, the next one, due in a month, a price a year', async () => {
    const w = await world();
    const ask = (t: string) => w.ask(t);
    expect(await ask('is netflix on my subscription list')).toMatch(/^Yes, Netflix, £12\.99 a month, next due /);
    const disney = await ask('is disney on my subscription list');
    expect(disney).toMatch(/^Disney isn't one of the subscriptions I can see\.\n\nYour subscriptions, £48\.97 a month in all:/);
    expect(await ask('am i subscribed to apple music')).toMatch(/^Yes, Apple Music, £10\.99 a month/);
    expect(await ask('which subscription costs me the most')).toMatch(/^Your biggest subscription is PureGym, £24\.99 a month/);
    const xmas = await ask('what subscriptions renew before christmas');
    expect(xmas).toMatch(/^Subscriptions due before Christmas:/);
    expect(xmas).not.toMatch(/Three|Rent|Council/);
    expect(await ask('whats my next subscription')).toMatch(/^Your next subscription is \S.*, £[\d.]+ (?:today|tomorrow|on \w{3} \d+ \w{3})\.$/);
    expect(await ask('how much do i pay for netflix each year')).toBe('Netflix is £12.99 a month, so £155.88 a year.');
    const jan = await ask('what subscriptions are due in january');
    expect(jan).toMatch(/^Subscriptions due in January:/);
    expect(jan).not.toMatch(/Three|Rent|Council/);
    await ask('check my subscriptions');
    const month = await ask('which ones are due this month');
    expect(month).toMatch(/^(?:Subscriptions due for the rest of this month:|No subscriptions due for the rest of this month that I can see\.)/);
    expect(month).not.toMatch(/Three|Rent|Council/);
    // (Not a subscription, said so.)
    expect(oneSubReply('is three on my subscription list', w.s(), w.snap())?.text).toMatch(/^Three isn't a subscription, it's one of your regular bills: £18 a month/);
  });
});

// Owner, 3 Dec 2026: "when the user asks for what are my subscriptions you should go through the previous months and see what are
// recurring". Live, Stash said £276 went on subscriptions in November while its list came to £115 a month: a subscription seen once
// (a bank linked this week gives about a month of payments) was in no list at all.
describe('subscription payments seen once so far are shown under the list', () => {
  const dayBefore = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10) as IsoDay;
  const card = (id: string, date: IsoDay, pounds: number, name: string): Txn => ({
    id, date, amount: Math.round(-pounds * 100), description: name, counterparty: name, type: 'card', cardProven: false, account: 'a',
  } as Txn);

  it('one payment to Spotify and one to ChatGPT in the last weeks are listed as not regular yet, dearest first', async () => {
    const w = await world();
    const now = w.clock.now();
    w.s().txns.push(card('once-1', dayBefore(now, 9), 11.99, 'Spotify'), card('once-2', dayBefore(now, 20), 18.4, 'OPENAI *CHATGPT SUBSCR'), card('old-1', dayBefore(now, 80), 5.99, 'Duolingo'));
    const reply = subscriptionsReply('what are my subscriptions', w.s(), w.snap())!.text;
    expect(reply).toMatch(/^Your subscriptions, £[\d.]+ a month in all:/);
    expect(reply).toMatch(/Also paid in the last 6 weeks, not regular yet:\n• .*£18\.40 on \d+ \w+\n• Spotify £11\.99 on \d+ \w+/);
    expect(reply).toContain('Once I see one come out regularly, I add it to your subscriptions and set it aside.');
    expect(reply).not.toContain('Duolingo');
    // (A payment already in a regular subscription is never repeated underneath.)
    expect(reply.split('Also paid in the last 6 weeks')[1]).not.toContain('Netflix');
  });

  it('several payments at one company are one line: how many and what they came to', async () => {
    const w = await world();
    const now = w.clock.now();
    w.s().txns.push(card('ap-1', dayBefore(now, 1), 0.99, 'APPLE.COM/BILL'), card('ap-2', dayBefore(now, 2), 2.99, 'APPLE.COM/BILL'), card('ap-3', dayBefore(now, 4), 4.99, 'APPLE.COM/BILL'), card('ap-4', dayBefore(now, 5), 30, 'APPLE.COM/BILL'));
    const reply = subscriptionsReply('what are my subscriptions', w.s(), w.snap())!.text;
    expect(reply).toMatch(/\n• [^\n]*: 4 payments, £38\.97 in all/);
  });

  it('with nothing regular yet (about a month of payments), the list is what came out, never "I can\'t see any subscriptions"', async () => {
    const w = await world();
    const now = w.clock.now();
    const s = w.s();
    s.txns = [card('n-1', dayBefore(now, 12), 12.99, 'Netflix'), card('n-2', dayBefore(now, 5), 11.99, 'Spotify'), card('n-3', dayBefore(now, 3), 4.2, 'Corner Cafe')];
    const reply = subscriptionsReply('what are my subscriptions', s, refresh(s, now))!.text;
    expect(reply).toMatch(/^I can't see a regular subscription yet, but these came out in the last 6 weeks:\n\n• Netflix £12\.99 on \d+ \w+\n• Spotify £11\.99 on \d+ \w+\n\nOnce I see one come out regularly/);
    expect(reply).not.toContain('Corner Cafe');
  });

  it('nothing lately: the list and the none answer are as before', async () => {
    const w = await world();
    expect(subscriptionsReply('what are my subscriptions', w.s(), w.snap())!.text).not.toContain('not regular yet');
    const s = w.s();
    s.txns = [];
    expect(subscriptionsReply('what are my subscriptions', s, refresh(s, w.clock.now()))!.text).toMatch(/^I can't see any subscriptions/);
  });

  it('what was spent on subscriptions in a named time is that time\'s payments, not today\'s list (live, 3 Dec 2026)', async () => {
    for (const t of ['list everything i spent on subscriptions last month', 'list everything i spent on subscriptions in october']) {
      const w = await world();
      const reply = await w.ask(t);
      expect(reply, t).toMatch(/^£[\d.,]+ spent on subscriptions (?:last month|in October):/);
      expect(reply, t).toMatch(/£12\.99 NETFLIX/i);
      expect(reply, t).not.toMatch(/TESCO|TFL TRAVEL/i);
    }
    const w = await world();
    expect(await w.ask('my subscriptions this month')).toMatch(/^Your subscriptions/);
  });

  it('what was PAID for subscriptions in a time asked is that time\'s subscription payments, however it is put (live, 3 Dec 2026)', async () => {
    for (const t of ['show my subscription payments last month', 'subscriptions paid last month', 'which subscriptions came out last month', 'what did i pay for subscriptions last month', 'what subscriptions have i paid last month']) {
      const w = await world();
      const before = w.llm.classifyCalls.length + w.llm.replyCalls.length;
      const reply = await w.ask(t);
      expect(reply, t).toMatch(/^£[\d.,]+ spent on subscriptions last month:/);
      expect(reply, t).toMatch(/£12\.99 NETFLIX/i);
      expect(reply, t).not.toMatch(/TESCO|TFL TRAVEL/i);
      expect(w.llm.classifyCalls.length + w.llm.replyCalls.length, t).toBe(before);
    }
    expect(subsPaidAsk('what subscriptions have i paid this month')).toBe('list everything i spent on subscriptions this month');
    expect(subsPaidAsk('subscriptions that came out in october')).toBe('list everything i spent on subscriptions in october');
    // (A total, what is still to come, and a change are never this list.)
    for (const t of ['how much did i spend on subscriptions last month', 'what subscriptions are due this month', 'what subscriptions renew this month', 'cancel the subscription i paid last month', 'what are my subscriptions']) expect(subsPaidAsk(t), t).toBeNull();
  });

  it('Apple worded two ways by two banks is one line, not two (live, 3 Dec 2026)', async () => {
    const w = await world();
    const now = w.clock.now();
    const sub = (id: string, days: number, pounds: number, name: string) => ({ ...card(id, dayBefore(now, days), pounds, name), category: 'Subscriptions' } as Txn);
    w.s().txns.push(sub('apl-1', 1, 0.99, 'Apple / iTunes'), sub('apl-2', 4, 2.99, 'Apple / iTunes'), sub('apl-3', 6, 4.99, 'Apple/bill ON'));
    const reply = subscriptionsReply('what are my subscriptions', w.s(), w.snap())!.text;
    expect(reply).toMatch(/\n• Apple: 3 payments, £8\.97 in all/);
    expect(reply).not.toMatch(/Apple\/bill|Apple \/ iTunes/);
  });
});
