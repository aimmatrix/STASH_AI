// Terra stress test (20 Nov 2026), section F: data answers that were wrong, did not add up, or answered another question. Each is
// answered by code now, model or not; a model that would give a wrong figure (£999) is switched on to prove it is never asked.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { money } from '../src/copy/format';
import { formatExact } from '../src/money';
import { spendToday, explain } from '../src/copy/replies';
import { kindsOf } from '../src/brain/askRead';
import { kindPeriodReply, seesMoneyIn, subKindOf } from '../src/brain/askAnswers';
import { averageCompareReply, budgetWhyAsked, leftBeforePayReply, overAmountReply, priceRiseReply, subscriptionsReply, topDayReply } from '../src/brain/dataAnswers';
import { spendingBetween } from '../src/brain/openChat';
import { obligationTxnIds } from '../src/engine/analyse';
import type { DayState, IsoDay, Txn, UserState } from '../src/types';

const WRONG = 'You spent £999 on that.';
const ALL = [...DEMO_SWITCHES, 'RUNWAY_ENABLED', 'CONVO_TOPIC_ENABLED', 'DATA_VIEW_ENABLED'];

async function world(persona = 'alex', o: { model?: boolean } = {}) {
  const llm = new FakeLlm({ classify: null, reply: WRONG, structured: null });
  const w = await chat({ persona, switches: ALL, ...(o.model === false ? {} : { llm }) });
  const step = () => w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
  const ask = async (text: string) => { step(); return (await w.say(text)).join('\n//\n'); };
  const snap = () => refresh(w.s(), w.clock.now());
  return { ...w, ask, snap };
}
/** Every £ figure in a text, in pence. */
const figures = (t: string) => [...t.matchAll(/£([\d,]+(?:\.\d{2})?)/g)].map((m) => Math.round(Number(m[1].replace(/,/g, '')) * 100));
const plain = (t: string) => t.replace(/[*_]/g, '');

describe('the most expensive day', () => {
  it('leads with the biggest day it lists, and the figure is that day\'s everyday spending', async () => {
    const w = await world();
    const reply = plain(await w.ask('what was my most expensive day'));
    expect(reply).not.toContain('£999');
    expect(reply).toMatch(/^Your most expensive day this month so far was \w{3} \d+ \w{3}: £/);
    const [top, ...rest] = figures(reply);
    for (const x of rest) expect(x).toBeLessThanOrEqual(top);
    // (The lead's figure is that day's own payments, bills left out.)
    const day = /was \w{3} (\d+) \w{3}: (£\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/.exec(reply)!;
    const iso = `2026-11-${day[1].padStart(2, '0')}` as IsoDay;
    const s = w.snap();
    const bills = obligationTxnIds(s.analysis);
    const sum = spendingBetween(w.s(), s, iso, iso).txns.filter((t) => !bills.has(t.id) && t.category !== 'Housing').reduce((a, t) => a - t.amount, 0);
    expect(money(sum)).toBe(day[2]);
  });
  it('is not taken by texts that only share words', async () => {
    const w = await world();
    for (const t of ['my most expensive day was saturday', 'what was the most expensive thing i bought', 'spent 20 on the most expensive day']) expect(topDayReply(t, w.s(), w.snap()), t).toBeNull();
  });
});

describe('a weekend and other follow-ups add up', () => {
  it('"what about last weekend" after a day question is last weekend\'s total, by code', async () => {
    const w = await world();
    await w.ask('how much did i spend on 3rd november');
    const reply = plain(await w.ask('what about last weekend'));
    expect(reply).not.toContain('£999');
    expect(reply).toMatch(/last weekend \(7 Nov to 8 Nov\)/);
  });
});

describe('where most of the money goes', () => {
  it('says the biggest line plainly, then the biggest everyday kind; rent to a person is not "other things"', async () => {
    const w = await world();
    const reply = plain(await w.ask('where does most of my money go'));
    expect(reply).toMatch(/The most went on rent and housing \(£[\d,]+\)\. Leaving out bills and rent, it was \w/);
    expect(reply).not.toMatch(/Leaving out bills, the most went on other things/);
    // (The lines add up to the total.)
    const lines = reply.split('\n').filter((l) => l.startsWith('•')).flatMap(figures);
    const total = figures(reply.split('\n').find((l) => / in all\./.test(l))!)[0];
    expect(lines.reduce((a, b) => a + b, 0)).toBe(total);
  });
});

describe('eating out, groceries, fuel', () => {
  it('reads each as its own part of food or transport', () => {
    const t = (description: string, category: Txn['category'], type: Txn['type'] = 'card') => ({ id: 'x', date: '2026-11-10', amount: -1000, description, type, category }) as Txn;
    expect(subKindOf(t('TESCO STORES 3317', 'Food'))).toBe('groceries');
    expect(subKindOf(t('UBER *EATS X1', 'Food'))).toBe('eating_out');
    expect(subKindOf(t('NANDOS', 'Food'))).toBe('eating_out');
    expect(subKindOf(t('GROCERIES', 'Food', 'cash_manual'))).toBe('groceries');
    expect(subKindOf(t('SHELL 4417', 'Transport'))).toBe('fuel');
    expect(subKindOf(t('TESCO PFS 2231', 'Food'))).toBe('fuel');
    expect(subKindOf(t('FUEL', 'Transport', 'cash_manual'))).toBe('fuel');
    expect(subKindOf(t('TFL TRAVEL CH', 'Transport'))).toBeNull();
    expect(subKindOf(t('SHELL ENERGY', 'Bills', 'direct_debit'))).toBeNull();
    expect(kindsOf('groceries vs eating out this month').map((k) => k.word)).toEqual(['eating out', 'groceries']);
  });
  it('"how much did i spend on fuel in october" is the fuel payments, never all transport', async () => {
    const w = await world();
    const s = w.snap();
    const reply = kindPeriodReply('how much did i spend on fuel in october', w.s(), s)!.text;
    const sp = spendingBetween(w.s(), s, '2026-10-01' as IsoDay, '2026-10-31' as IsoDay);
    const fuel = sp.txns.filter((t) => subKindOf(t) === 'fuel').reduce((a, t) => a - t.amount, 0);
    expect(reply).toBe(`${formatExact(fuel)} on fuel in October.`); // (3 Dec 2026: a kind's total is to the penny)
    expect(fuel).toBeLessThan(sp.byCat.get('Transport')!);
  });
  it('"groceries vs eating out this month" gives both, in the order asked', async () => {
    const w = await world();
    const reply = plain(await w.ask('groceries vs eating out this month'));
    expect(reply).toMatch(/^£[\d,.]+ on groceries this month so far\.\n£[\d,.]+ on eating out and takeaways this month so far\.$/);
  });
  it('"how much do i spend on petrol a month" is a typical month from the last full months, each listed', async () => {
    const w = await world();
    const reply = plain(await w.ask('how much do i spend on petrol a month'));
    expect(reply).toMatch(/^About £[\d,]+ a month on fuel, on average over the last 3 months\./);
    expect(reply).toMatch(/• August: £[\d,]+\n• September: £[\d,]+\n• October: £[\d,]+/);
  });
  it('a difference with last month is the difference of the two figures shown', async () => {
    const w = await world('sam');
    const reply = plain(await w.ask('what did i spend on eating out this month'));
    const m = /^£([\d,.]+) on eating out and takeaways this month so far\.\n\nThat's £([\d,.]+) (more|less) than the same days last month \(£([\d,.]+)\)\.$/.exec(reply);
    expect(m, reply).not.toBeNull();
    const [now, gap, before] = [m![1], m![2], m![4]].map((x) => Number(x.replace(/,/g, '')));
    expect(Math.abs(now - before)).toBeCloseTo(gap, 2);
    expect(reply).not.toMatch(/together as food/);
  });
  it('"bro ... fr" is filler: last week\'s takeaways, never this week', async () => {
    const w = await world('jay');
    const reply = plain(await w.ask('bro how much did i blow on takeaways last week fr'));
    expect(reply).toMatch(/on eating out and takeaways last week\.|Nothing on eating out and takeaways last week/);
  });
});

describe('everything over an amount', () => {
  it('"show me everything over 100 this month" lists each payment over £100, biggest first, with a total that adds up', async () => {
    const w = await world();
    const reply = plain(await w.ask('show me everything over 100 this month'));
    expect(reply).toMatch(/^\d+ payments over £100 this month so far, £[\d,.]+ in all:/);
    const [total, ...lines] = figures(reply).slice(1);
    expect(lines.reduce((a, b) => a + b, 0)).toBe(total);
    for (const x of lines) expect(x).toBeGreaterThan(10000);
    for (let i = 1; i < lines.length; i++) expect(lines[i]).toBeLessThanOrEqual(lines[i - 1]);
  });
  it('reads "over £50 last month", and leaves other texts alone', async () => {
    const w = await world();
    expect(overAmountReply('anything over £50 last month?', w.s(), w.snap())?.text).toMatch(/over £50 last month \(October\)/);
    for (const t of ['spent over 100 on food', 'is my rent over 100', 'over 100 people came']) expect(overAmountReply(t, w.s(), w.snap()), t).toBeNull();
  });
});

describe('today, the week and payday', () => {
  it('"how much left today" with the week blown says today first', () => {
    const d: DayState = { date: '2026-11-20' as IsoDay, spentBeforeToday: 0, spentToday: 150000, allowanceToday: 4000, remainingWeek: -137900, daysLeftIncludingToday: 3, overToday: true, overWeek: true };
    expect(spendToday({ day: d })).toBe("*Nothing left for today*: you're £1,379 past this week's amount. Next week starts fresh on Monday.");
  });
  it('"hw mch lft tdy" is read as "how much left today"', async () => {
    const w = await world();
    const reply = plain(await w.ask('hw mch lft tdy'));
    expect(reply).toMatch(/to spend today|left to spend today|Nothing left for today/);
  });
  it('"how does this week compare to my average" compares with the average of the weeks before, not last week alone', async () => {
    const w = await world();
    const reply = plain(await w.ask('how does this week compare to my average'));
    expect(reply).toMatch(/^£[\d,.]+ spent this week so far \(Mon to Tue\)\. Your average for the same days over the last 4 weeks is £[\d,.]+, so that's /);
    const [a, b, gap] = figures(reply);
    if (gap !== undefined) expect(Math.abs(a - b)).toBe(gap);
    expect(averageCompareReply('how does this week compare to last week', w.s(), w.snap())).toBeNull();
  });
  it('"how much will i have left before payday" adds this week\'s left to the days before pay, and names the pay day', async () => {
    const w = await world();
    const reply = plain(await w.ask('how much will i have left before payday'));
    const s = w.snap();
    expect(reply).toMatch(/^About £[\d,]+ to spend before your next pay on \w{3} \d+ \w{3}\./);
    const [total, ...parts] = figures(reply);
    if (parts.length > 0) expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    expect(reply).toContain('Your bills are already set aside.');
    expect(leftBeforePayReply('how much will i have left before payday', w.s(), s)?.lock).toBe('income');
  });
});

describe('the budget explanation', () => {
  it('parts add up, and the part week is never called the weekly amount', async () => {
    const w = await world('priya');
    const reply = plain(await w.ask('why is my daily amount so low'));
    expect(reply).not.toContain('£999');
    const s = w.snap();
    expect(reply).toContain(`Here's how I got ${money(s.plan.budget)} for your week:`);
    const parts = reply.split('\n').filter((l) => /^(💼|🏠|🎯|🛟)/.test(l)).map((l) => figures(l)[0]);
    const exact = parts[0] - parts.slice(1).reduce((a, b) => a + b, 0);
    const noted = /That comes to £([\d,.]+), rounded down/.exec(reply);
    expect(noted ? Math.round(Number(noted[1].replace(/,/g, '')) * 100) : s.plan.budget).toBe(exact);
    expect(reply).toMatch(/Today's amount is £[\d,.]+: what was left of this week this morning, shared over the \d+ days? left\./);
  });
  it('says this week\'s own amount in the week they joined', () => {
    const plan = { weekStart: '2026-11-16', weekEnd: '2026-11-22', incomeWeekly: 49400, obligationsWeekly: 23900, goalsWeekly: 0, buffer: 2500, budget: 23000, available: 9800, prorated: true, countFrom: '2026-11-20', notCounted: [], billsThisWeek: [], tight: false, shortfall: false } as never;
    const text = explain({ plan, incomes: [], obligations: [] });
    expect(text).toContain('You joined on 20 Nov, so this week only counts the days from then: £98 for this week. Next week is the full £230.');
    expect(text).not.toMatch(/weekly amount of £98/);
  });
  it('reads the ways of asking why, and nothing else', () => {
    for (const t of ['why is my daily amount so low', 'why is my budget so low', "why's my weekly amount so tight", 'why is my allowance so small this week', 'how is my budget worked out']) expect(budgetWhyAsked(t), t).toBe(true);
    for (const t of ['why is my rent so high', 'why did i spend so much', 'my budget is low', 'why is my budget £50']) expect(budgetWhyAsked(t), t).toBe(false);
  });
});

describe('income', () => {
  it('a demo history counts as bank payments: money in is answered, never "no bank linked"', async () => {
    const w = await world('jay');
    expect(seesMoneyIn(w.s())).toBe(true);
    for (const t of ['how much have i earned this month', 'when do i get paid next', 'whens my next payday']) {
      const reply = plain(await w.ask(t));
      expect(reply, t).not.toMatch(/without a bank linked/);
      expect(reply, t).not.toContain('£999');
    }
  });
  it('only cash logs: still no money in', async () => {
    const w = await world('jay');
    const s = w.s();
    const cashOnly = { ...s, txns: s.txns.filter((t) => t.amount < 0).map((t) => ({ ...t, type: 'cash_manual' as const })) } as UserState;
    expect(seesMoneyIn(cashOnly)).toBe(false);
  });
  it('"is my income down compared to last month" compares money in, never spending', async () => {
    const w = await world('jay');
    const reply = plain(await w.ask('is my income down compared to last month'));
    expect(reply).toMatch(/^(?:Yes, it's down so far|No, it's up so far|About the same): £[\d,.]+ has come in this month/);
    expect(reply).not.toMatch(/spending/);
  });
  it('"im paid every 4 weeks, does my budget know that" says how often it sees the pay', async () => {
    const w = await world('alex');
    const reply = plain(await w.ask('im paid every 4 weeks, does my budget know that'));
    expect(reply).toMatch(/^Yes\. I see your pay from NORTHWIND PLC every four weeks, about £3,050/);
    const sam = await world('sam');
    expect(plain(await sam.ask('im paid every 4 weeks, does my budget know that'))).toMatch(/^Not quite: i see your pay from ACME LTD every month/i);
  });
});

describe('runway, subscriptions, a price rise, what Stash keeps', () => {
  it('"how long will my money last if i dont work next week" says what Stash can work out (RUNWAY_ENABLED), never that it cannot track', async () => {
    const w = await world('jay');
    const reply = plain(await w.ask('how long will my money last if i dont work next week'));
    expect(reply).toMatch(/has to last till \w{3} \d+ \w{3}", and I'll work out what that gives you a day\./);
    expect(reply).not.toMatch(/don't have a way to track/);
  });
  it('subscriptions are the subscriptions, never Klarna or insurance', async () => {
    const jay = await world('jay');
    const none = plain(await jay.ask('do i have any subscriptions i dont use'));
    expect(none).toMatch(/^I can't see any subscriptions \(like Netflix or Spotify\)/);
    expect(none).toMatch(/but those aren't subscriptions\.$/);
    const sam = await world('sam');
    const list = plain(await sam.ask('how much is going on subscriptions'));
    expect(list).toMatch(/^Your subscriptions, £[\d.]+ a month in all:/);
    const [total, ...lines] = figures(list);
    expect(lines.reduce((a, b) => a + b, 0)).toBe(total);
    expect(list).not.toMatch(/Council tax|Rent|Three/);
    expect(subscriptionsReply('cancel my subscriptions', sam.s(), sam.snap())).toBeNull();
  });
  it('"netflix went up again 🙄" is acknowledged with the price Stash last saw', async () => {
    const w = await world('sam');
    const reply = plain(await w.ask('netflix went up again 🙄'));
    expect(reply).toMatch(/^That's annoying\. Netflix last came out at £12\.99 \(\w{3} \d+ \w{3}\)\. When it comes out at the new price/);
    expect(priceRiseReply('prices went up', w.s(), w.snap())).toBeNull();
  });
  it('"what do you know about me" with nothing noted says what Stash keeps', async () => {
    const w = await world('alex');
    const reply = plain(await w.ask('what do you know about me'));
    expect(reply).toMatch(/^Here's what I keep:/);
    expect(reply).toContain('• Your name: Sam');
    expect(reply).toMatch(/• Your bank payments, from \d+ \w{3} \d{4}/);
    expect(reply).not.toMatch(/^Nothing yet/);
  });
  it('a logged spend is listed under its own name, never "Bank transfer"', async () => {
    const w = await world('sam');
    await w.ask('uber home was like 14 quid');
    const reply = plain(await w.ask('list everything i spent this week'));
    expect(reply).toContain('£14 UBER HOME');
    expect(reply).not.toContain('£14 Bank transfer');
  });
});

describe('with no model at all, the same answers', () => {
  it('each is the code\'s', async () => {
    const w = await world('alex', { model: false });
    expect(plain(await w.ask('what was my most expensive day'))).toMatch(/^Your most expensive day/);
    expect(plain(await w.ask('show me everything over 100 this month'))).toMatch(/payments over £100/);
  });
});

describe('one shop, whatever else is going on', () => {
  it('"how much on uber eats this month" with a live subject is Uber Eats\' own payments this month, never food this week', async () => {
    const w = await world('priya');
    const s = w.s();
    s.topic = { kind: 'open', label: 'uber eats', at: w.clock.now().toISOString(), outId: 'x' } as never;
    w.store.put(s);
    const reply = plain(await w.ask('how much on uber eats this month'));
    expect(reply).toMatch(/Uber Eats this month so far/);
    expect(reply).not.toMatch(/this week|£999/);
  });
});
