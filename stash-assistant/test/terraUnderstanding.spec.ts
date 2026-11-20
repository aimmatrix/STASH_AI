// Terra stress test (20 Nov 2026), FINDINGS sections A, B and C: the wordings five testers used that were refused, asked about needlessly,
// put on the wrong item, or swallowed by an open question. No model in any of these: the rules and the code answer every one.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { amountFixWording, removalWording, spendWording } from '../src/brain/plainWords';
import { parseRules, parseGoalPhrase } from '../src/brain/rules';
import type { IsoDay } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'PHOTO_SPLIT_ENABLED'];
async function world(o: { keepQuestions?: boolean } = {}) {
  const w = await chat({ switches: SWITCHES, ...o });
  const say = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  const cash = () => w.s().txns.filter((t) => t.id.startsWith('cash_')).map((t) => ({ date: t.date, amount: -t.amount, what: t.description }));
  return { ...w, say, cash };
}

describe('A. a clear amount and thing logs at once', () => {
  it.each([
    ['5.50 coffee', 550, 'COFFEE'], ['tesco 34.67', 3467, 'TESCO'], ['1.2k on a holiday deposit', 120000, 'HOLIDAY DEPOSIT'], ['fuel 45', 4500, 'FUEL'],
    ['lunch 12', 1200, 'LUNCH'], ['spnt 15 on gym', 1500, 'GYM'], ['twelve pounds on a takeaway', 1200, 'TAKEAWAY'], ['spent fourty on groceries', 4000, 'GROCERIES'],
    ['bro log petrol 20', 2000, 'PETROL'], ['log petrol 20', 2000, 'PETROL'], ['2 coffees 3.40 each', 680, 'COFFEES'], ['£4.20 for lunch but mate paid me half back', 210, 'LUNCH'],
  ] as [string, number, string][])('"%s" is logged, no "Reply yes or no"', async (text, amount, what) => {
    const w = await world();
    const out = await w.say(text);
    expect(out).toMatch(/^Got it, £/);
    expect(out).not.toMatch(/Reply yes or no/);
    expect(w.cash()).toEqual([{ date: '2026-11-10', amount, what }]);
  });

  it.each([
    ['£3.20 meal deal and 2.80 on a coffee', [320, 280]], ['20 at pret, 8 at greggs and 4.50 at costa', [2000, 800, 450]], ['coffee 3.20, lunch 8.50', [320, 850]],
  ] as [string, number[]][])('several spends in "%s" are each logged', async (text, amounts) => {
    const w = await world();
    expect(await w.say(text)).toMatch(/^Logged /);
    expect(w.cash().map((c) => c.amount)).toEqual(amounts);
  });

  it('"spent 4 on coffee lol whats left now": the £4 is logged and the question answered', async () => {
    const w = await world();
    const out = await w.say('spent 4 on coffee lol whats left now');
    expect(out).toMatch(/^Got it, £4 on coffee\./);
    expect(out).toMatch(/left/);
    expect(w.cash()).toEqual([{ date: '2026-11-10', amount: 400, what: 'COFFEE' }]);
  });

  it.each(['3 pints', 'rent 650', 'meet at 8', '5 on red', 'add 20 to holiday', 'iphone 15', 'spent two hours on homework'])('"%s" is not read as a spend by the new wordings', (text) => {
    expect(spendWording(text)).toBeNull();
  });

  it('"rent 650" right after "How much is your rent?" is still that answer, never a spend', async () => {
    const w = await world();
    await w.deps.send(w.userId, 'question', 'How much is your rent?');
    await w.say('rent 650');
    expect(w.cash()).toEqual([]);
  });
});

describe('A. a day of the last week', () => {
  it('"fiver on the bus yday", "drinks last nite" and "on saturday" go on their own day, never today', async () => {
    const w = await world(); // Tuesday 10 Nov; signed up Monday 9 Nov
    await w.say('fiver on the bus yday');
    await w.say('spent 20 on drinks last nite');
    const out = await w.say('bought new trainers for 89.99 on saturday');
    expect(out).toBe("Got it, £89.99 on new trainers on Sat 7 Nov. That was last week, so this week's amount stays as it is.");
    expect(w.cash()).toEqual([
      { date: '2026-11-09', amount: 500, what: 'BUS' }, { date: '2026-11-09', amount: 2000, what: 'DRINKS' }, { date: '2026-11-07', amount: 8999, what: 'NEW TRAINERS' },
    ]);
  });

  // (The day before they joined: test/sentences.spec.ts, "yesterday not in this week…".)

  it('weekday words read as when, never as a thing or a deadline', () => {
    const today = '2026-11-20' as IsoDay; // a Friday
    expect(parseRules('bought new trainers for 89.99 on saturday', { today }).intent).toMatchObject({ type: 'log_spend', amount: 8999, day: '2026-11-14' });
    expect(parseRules('spent 20 on drinks last friday', { today }).intent).toMatchObject({ day: '2026-11-13' });
    expect((parseRules('spent 20 on lunch on friday', { today }).intent as { day?: string }).day).toBeUndefined(); // today
    expect((parseRules('sunday roast £15', { today }).intent as { day?: string }).day).toBeUndefined();
    expect((parseRules('spent £120 until friday', { today }).intent as { day?: string }).day).toBeUndefined();
    expect(parseRules('spent £30 on saturday and sunday', { today }).notSpend?.kind).toBe('other_day');
  });
});

describe('A. money in, other currencies, sums and odd figures', () => {
  it.each([
    ['got a refund of 30 from asos', /^That's money coming in, not spending, so I haven't counted £30\./],
    ['my mum sent me 50', /^That's money coming in, not spending, so I haven't counted £50\./],
    ['made 85 on deliveroo today', /^That's money coming in, not spending, so I haven't counted £85\./],
    ['uber paid me 140 this week', /^That's money coming in, not spending, so I haven't counted £140\./],
    ['took out 40 cash', /haven't counted £40 as spending/],
    ['€25 on a train ticket in paris', /^I only count pounds, so I haven't counted €25\./],
    ['convert 100 pounds to euros', /^I can't convert between currencies, so I haven't logged anything\./],
    ['spent 0 on lunch', /^£0 is nothing to log/],
  ])('"%s": nothing logged, one plain line', async (text, line) => {
    const w = await world();
    expect(await w.say(text)).toMatch(line);
    expect(w.cash()).toEqual([]);
  });

  it('"spent 12.345 on coffee" asks about £12.35 and logs it on yes', async () => {
    const w = await world();
    expect(await w.say('spent 12.345 on coffee')).toBe('Did you mean £12.35 on coffee? Reply yes or no.');
    expect(w.cash()).toEqual([]);
    expect(await w.say('yes')).toMatch(/^Got it, £12\.35 on coffee\./);
    expect(w.cash()).toEqual([{ date: '2026-11-10', amount: 1235, what: 'COFFEE' }]);
  });

  it('a huge spend is asked about first: no leaves nothing, yes counts it', async () => {
    const w = await world();
    expect(await w.say('spent 1000000 on a car')).toBe("That's a big one: £1,000,000 on car. Shall I count it? Reply yes or no.");
    expect(await w.say('no')).toMatch(/haven't saved anything/);
    expect(w.cash()).toEqual([]);
    await w.say('spent 1000000 on a car');
    expect(await w.say('yes')).toMatch(/^Got it, £1,000,000 on a car\./);
    expect(w.cash()).toHaveLength(1);
  });

  it('rent and a holiday deposit (under ten full weeks) are logged at once', async () => {
    const w = await world();
    expect(await w.say('£1,250 rent')).toMatch(/^Got it, £1,250 on rent\./);
    expect(await w.say('1.2k on a holiday deposit')).toMatch(/^Got it, £1,200 on a holiday deposit\./);
  });

  it('a work cost they will claim back is left out unless they say to count it', async () => {
    const w = await world();
    expect(await w.say('spent 30 on petrol at shell at 7am this morning using my credit card for work which ill claim back'))
      .toBe("You'll claim that back, so I've left £30 on petrol at shell out of your week. Want it counted anyway? Reply yes or no."); // (round 2, R6: the shop kept)
    expect(w.cash()).toEqual([]);
    expect(await w.say('yes')).toMatch(/^Got it, £30 on petrol at shell\./);
  });

  it('a partner\'s spend on a joint card is asked about, and yes counts it', async () => {
    const w = await world();
    expect(await w.say('my wife spent 60 on our joint card on clothes')).toBe('Was that from money you share? Reply yes to count £60 on clothes, or no to leave it out.');
    expect(await w.say('yes')).toMatch(/^Got it, £60 on clothes\./);
    expect(w.cash()).toEqual([{ date: '2026-11-10', amount: 6000, what: 'CLOTHES' }]);
  });

  it('follow-ups name the spend just logged: "on food", "it was for a new tyre"', async () => {
    const w = await world();
    await w.say('spent 20');
    expect(await w.say('on food')).toBe('Got it, that £20 was on food.');
    await w.say('spent 100');
    expect(await w.say('it was for a new tyre')).toBe('Got it, that £100 was on a new tyre.');
    expect(w.cash().map((c) => c.what)).toEqual(['FOOD', 'NEW TYRE']);
    expect(await w.say('undo')).toMatch(/^Removed: £100 on a new tyre\./);
  });
});

describe('B. corrections, undo and delete reach the right item', () => {
  it('"oops that was 25 not 20" changes the drinks logged last night', async () => {
    const w = await world();
    await w.say('spent 20 on drinks last nite');
    expect(await w.say('oops that was 25 not 20')).toMatch(/^Changed drinks from £20 to £25\./);
  });

  it('"nah spotify was 6.99 actually" changes the £7.99 just logged, never a second log', async () => {
    const w = await world();
    await w.say('spent £7.99 on spotify, its monthly');
    expect(await w.say('nah spotify was 6.99 actually')).toMatch(/^Changed spotify from £7\.99 to £6\.99\./);
    expect(w.cash()).toEqual([{ date: '2026-11-10', amount: 699, what: 'SPOTIFY' }]);
  });

  it.each([
    ['cancel the last thing i logged'], ['its a work expense, dont count it'], ['undo that 100 quid i didnt spend it'],
  ])('"%s" removes the spend just logged', async (text) => {
    const w = await world();
    await w.say('spent £100 on petrol');
    expect(await w.say(text)).toMatch(/^Removed: £100 on petrol\./);
    expect(w.cash()).toEqual([]);
  });

  it('"that million was a typo can i delete it" removes the £1,000,000', async () => {
    const w = await world();
    await w.say('spent 1000000 on a car');
    await w.say('yes');
    await w.say('spent £5 on coffee');
    expect(await w.say('that million was a typo can i delete it')).toMatch(/£1,000,000 on a car/);
  });

  it('"did u add that twice?": in once, or in twice with one removed on yes', async () => {
    const w = await world();
    await w.say('spent £5 on coffee');
    expect(await w.say('did u add that twice?')).toBe('No, the £5 on coffee is in once, on Tue 10 Nov.');
    await w.say('spent £5 on coffee');
    expect(await w.say('did u add that twice?')).toBe('Yes, the £5 on coffee is in twice on Tue 10 Nov. Remove one? Reply yes or no.');
    expect(await w.say('yes')).toMatch(/^Removed: £5 on coffee\./);
    expect(w.cash()).toHaveLength(1);
  });

  it('"was that 40 quid at sainsburys counted twice?" finds the £40 logged as groceries', async () => {
    const w = await world();
    await w.say('spent 40 on grocceries at sainsburys');
    expect(await w.say('was that 40 quid at sainsburys counted twice?')).toMatch(/^No, the £40 on groceries at sainsbury's is in once/); // (round 2, R6: the typo mended, the shop kept)
  });

  it('removal wordings that are not about a spend are left alone', () => {
    for (const t of ['cancel my disney+', 'delete my account', 'nah cancel the barcelona goal pls', 'bin off the italy thing', 'cancel the first one', 'she didnt pay the 20', 'ok £12 lunch and £3 bus']) {
      expect(removalWording(t), t).toBeNull();
    }
    expect(amountFixWording('lunch was 12')).toBeNull();
    expect(amountFixWording('nah spotify was 6.99 actually')).toBe('the spotify was £6.99');
  });
});

describe('C. an open question never swallows or nags', () => {
  it('a goal waiting for its yes: an edit changes it, other texts are answered as themselves, the reminder comes once', async () => {
    const w = await world();
    await w.say('i want to save 500 for a trip to barcelona by june');
    expect(await w.say('actually make it 600')).toMatch(/^Trip to barcelona: £600 by 1 Jun/);
    // (Terra round 2, R1: the weekly figure is the read-back's own, answered by code with what to reply; it was parked as a side question.)
    const first = await w.say('how much do i need to put away each week for that');
    expect(first).toMatch(/^£\d+ a week gets you £600 by 1 Jun\. Reply 1 to start it\.$/);
    for (const t of ['lol i spent 60 on a night out oops', 'dont judge me', "you're useless", 'sorry, long day']) {
      const out = await w.say(t);
      expect(out, t).not.toMatch(/Still want the Trip|Yes, start it/);
    }
    expect(await w.say('wait did u actually save that trip thing')).toBe("Not yet: the Trip to barcelona goal isn't started. Reply 1 to start it, or 3 to cancel.");
    expect(await w.say('1')).toMatch(/^Done, Trip to barcelona is on/);
  });

  it('"set a goal: emergency fund 2000 by end of next year" reads all three, and naming it cancels it', async () => {
    expect(parseGoalPhrase('set a goal: emergency fund 2000 by end of next year', '2026-11-20' as IsoDay)).toEqual({ name: 'Emergency fund', target: 200000, targetDate: '2027-12-31' });
    const w = await world();
    expect(await w.say('set a goal: emergency fund 2000 by end of next year')).toMatch(/^Emergency fund: £2,000 by 31 Dec/);
    expect(await w.say('delete the emergency fund goal')).toMatch(/dropped Emergency fund/);
    expect(w.s().flow).toBeUndefined();
  });

  it('"did you save it" with no goal at all says how to start one', async () => {
    const w = await world();
    expect(await w.say('did you save that goal')).toMatch(/^No, I haven't started a goal\./);
  });

  it('"what was the question again" repeats it, also one just skipped, and "1" then answers it', async () => {
    const w = await world({ keepQuestions: true });
    await w.say('hi');
    const skipped = await w.say('skip');
    expect(skipped).toMatch(/I'll leave that out for now/);
    const again = await w.say('what was the question again');
    expect(again).toMatch(/Has the price gone up\?\n1 Yes, the price went up/);
    expect(await w.say('1')).toMatch(/^Got it, I'll plan on Netflix at £12\.99/);
  });

  it('"how much was that one" with a split read-back open: the figure, and the read-back stays open', async () => {
    const w = await world();
    await w.say('split 20 lunch with tom');
    expect(await w.say('how much was that one')).toBe('That one was £20 (lunch).\n\nSplit £20 for lunch: £10 each for you and Tom. Shall I save it?');
    expect(await w.say('yes')).toMatch(/Split saved: Tom owes you £10\./);
  });

  it('"what was the question again" with nothing asked', async () => {
    const w = await world();
    expect(await w.say('what was the question again')).toBe("I haven't asked you anything just now. Ask me anything about your money.");
  });
});
