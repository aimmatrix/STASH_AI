// Owner request, 5 Dec 2026 (NOTICING_ENABLED=1): "a brain for the Stash assistant… picking up little habits, like little things they
// wouldn't notice about their finances… 'Oh we notice you do have a trend of going out to eat every 2 weeks.'"
//
//   - brain/noticing.ts: what is noticed, by rules, from the person's own payments (each rule strict: a doubt means nothing is said);
//   - copy/noticing.ts: how it is said (a fact with its own figures, never a telling-off, never a question);
//   - brain/noticingTurn.ts: "what have you noticed" / "my habits" (the list), the one notice a week that goes by itself, and the
//     same notices as facts for a reply model.
//
// With the switch off every message, slot and stored field is exactly as before (the rest of the suite runs with it off).
// Every bank call goes through the fake bank; clocks are the virtual clock.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDays, localAt, weekdayOf } from '../src/clock';
import { handleInbound } from '../src/brain/router';
import { advanceTo } from '../src/scheduler/scheduler';
import { checkMessage } from '../src/copy/format';
import { noticingOn } from '../src/features';
import {
  NOTICE_REPEAT_DAYS, NOTICE_THRESHOLDS, chargeTypeOf, detectNotices, everyFor, freshNotices, markTold, noticeAmounts, pickNotice, topicOf,
  type Notice,
} from '../src/brain/noticing';
import { HOW_TO_TIMES, habitFacts, noticedAsked, noticedDue, noticingTurn } from '../src/brain/noticingTurn';
import { HOW_TO, HOW_TO_LIST, NOTHING, NOT_YET, noticeFact, noticeLine, noticeText, noticedList } from '../src/copy/noticing';
import { kindsFor, wants } from '../src/brain/notifyPrefs';
import { KIND_RULES } from '../src/transport/templates';
import { moneyFacts } from '../src/brain/openChat';
import { refresh } from '../src/brain/context';
import type { Analysis, IncomeStream, OutboundKind, OutboundMessage, Snapshot, Txn, TxnType, UserState } from '../src/types';
import { bankWorld, type BankItem, type BankWorld } from './support/fakeBank';

const AS_OF = '2026-12-05'; // a Saturday
const TOUCHED = ['NOTICING_ENABLED', 'NOTIFY_PREFS_ENABLED', 'SAFE_TO_SPEND_ENABLED', 'PASSKEY_ENABLED'];
let saved: Record<string, string | undefined> = {};
const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
};
beforeEach(() => {
  saved = Object.fromEntries(TOUCHED.map((k) => [k, process.env[k]]));
  setEnv(Object.fromEntries(TOUCHED.map((k) => [k, undefined])));
});
afterEach(() => setEnv(saved));
const on = (more: Record<string, string> = {}) => setEnv({ NOTICING_ENABLED: '1', ...more });

let n = 0;
/** Payments out, in pounds: [day, pounds]. */
const rows = (description: string, entries: [string, number][], more: Partial<Txn> = {}): Txn[] =>
  entries.map(([date, pounds]) => { n += 1; return { id: `n${n}`, date, amount: -Math.round(pounds * 100), description, type: 'card' as TxnType, category: 'Food' as Txn['category'], ...more }; });
/** A first payment long ago, so the history is long enough for every rule. */
const old = (): Txn[] => rows('TESCO STORES', [['2026-07-01', 22]]);
const analysis = (txns: Txn[], more: Partial<Analysis> = {}): Analysis =>
  ({ asOf: AS_OF, historyDays: 150, txns, incomes: [], obligations: [], spending: [], questions: [], rules: [], ...more });
const detect = (txns: Txn[], more: Partial<Analysis> = {}, currency: 'GBP' | 'NGN' = 'GBP') => detectNotices(analysis(txns, more), currency);
const keys = (list: Notice[]) => list.map((x) => x.key);
const clean = (text: string, kind: OutboundKind = 'noticed') => {
  expect(checkMessage(text, kind), text).toEqual([]);
  expect(text).not.toMatch(/[—–]/);
  expect(text).not.toContain('?');
};
/** Every 14 days back from 28 Nov: the owner's own example. */
const FORTNIGHTS = ['2026-09-19', '2026-10-03', '2026-10-17', '2026-10-31', '2026-11-14', '2026-11-28'];
const mealsOut = (): Txn[] => [
  ...rows('NANDOS LEEDS', [[FORTNIGHTS[0], 32], [FORTNIGHTS[3], 38]]),
  ...rows('WAGAMAMA', [[FORTNIGHTS[1], 41], [FORTNIGHTS[4], 35]]),
  ...rows('THE IVY', [[FORTNIGHTS[2], 35], [FORTNIGHTS[5], 30]]),
];

// ---------------------------------------------------------------------------
describe('the switch', () => {
  it('NOTICING_ENABLED is on only for exactly "1"', () => {
    for (const v of [undefined, '', '0', 'true', ' 1', '1 ', 'yes']) expect(noticingOn({ NOTICING_ENABLED: v }), String(v)).toBe(false);
    expect(noticingOn({ NOTICING_ENABLED: '1' })).toBe(true);
  });

  it('a notice has no template of its own: outside WhatsApp\'s window it waits for a day it can ride', () => {
    expect(KIND_RULES.noticed.outside).not.toBe('template');
  });
});

// ---------------------------------------------------------------------------
describe('a rhythm: "you do have a trend of going out to eat every 2 weeks"', () => {
  it('eating out every other week, at different places, is noticed with its own figures', () => {
    const [first, ...rest] = detect([...old(), ...mealsOut()]);
    expect(rest).toEqual([]);
    expect(first).toMatchObject({ kind: 'rhythm', key: 'rhythm:meal_out', every: 'fortnightly', times: 6, typical: 3500 });
    if (first.kind !== 'rhythm') throw new Error('not a rhythm');
    // £211 over the 120 days read, as a month: £52 (down to the pound), and twelve of those a year.
    expect(first.monthly).toBe(5200);
    expect(first.yearly).toBe(62400);
    expect(first.mostly).toBeUndefined();
    const text = noticeText(first);
    expect(text).toBe("Something I've noticed: you eat out about every 2 weeks, around £35 a time. That comes to about £52 a month, £624 a year. Nothing you need to change. It just helps to know it's coming.");
    clean(text);
  });

  it('mostly at one place: the place is named', () => {
    const [first] = detect([...old(), ...rows('NANDOS LEEDS', FORTNIGHTS.map((d) => [d, 34]))]);
    expect(first).toMatchObject({ kind: 'rhythm', key: 'rhythm:meal_out', mostly: "Nando's" });
    expect(noticeText(first)).toContain("(mostly Nando's)");
  });

  it('with a goal on the go it is said in the goal\'s terms', () => {
    const [first] = detect([...old(), ...mealsOut()]);
    const text = noticeText(first, { goal: 'Holiday' });
    expect(text).toContain('One fewer a month would be about £35 more for Holiday.');
    clean(text);
  });

  it('a weekly takeaway and a taxi habit are told apart from eating out', () => {
    const weeks = Array.from({ length: 8 }, (_, i) => addDays('2026-12-03', -7 * i));
    // (A takeaway every Thursday also makes Thursday the big day: that is its own notice.)
    const found = detect([...old(), ...rows('DELIVEROO', weeks.map((d) => [d, 24])), ...rows('UBER TRIP', weeks.map((d) => [addDays(d, -1), 12]), { category: 'Transport' })]).filter((x) => x.kind === 'rhythm');
    expect(keys(found).sort()).toEqual(['rhythm:takeaway', 'rhythm:taxis']);
    expect(found.every((x) => x.kind === 'rhythm' && x.every === 'weekly')).toBe(true);
    for (const x of found) clean(noticeText(x));
    expect(noticeText(found.find((x) => x.key === 'rhythm:takeaway') as Notice)).toContain('you get a takeaway about once a week');
  });

  it('FAIL-SAFE: three visits, uneven gaps, a habit that has stopped, or one too cheap to matter is not said', () => {
    expect(detect([...old(), ...rows('NANDOS', FORTNIGHTS.slice(3).map((d) => [d, 35]))])).toEqual([]);
    expect(detect([...old(), ...rows('NANDOS', [['2026-08-20', 35], ['2026-08-23', 35], ['2026-09-30', 35], ['2026-10-02', 35], ['2026-11-27', 35]])])).toEqual([]);
    // (The same six meals, but the last one was in early October: it is not a habit any more.)
    expect(detect([...old(), ...rows('NANDOS', FORTNIGHTS.map((d) => [addDays(d, -56), 35]))])).toEqual([]);
    // (A £10 meal every two weeks is about £15 a month: under what is worth a text.)
    expect(detect([...old(), ...rows('NANDOS', FORTNIGHTS.map((d) => [d, 10]))])).toEqual([]);
  });

  it('FAIL-SAFE: bills, transfers, unproven card payments and today\'s own payments are never part of a rhythm', () => {
    const meals = mealsOut();
    expect(detect([...old(), ...meals.map((t) => ({ ...t, type: 'faster_payment' as const }))])).toEqual([]);
    expect(detect([...old(), ...meals.map((t) => ({ ...t, cardProven: false as const }))])).toEqual([]);
    expect(detect([...old(), ...meals.map((t) => ({ ...t, category: 'Bills' as const }))])).toEqual([]);
    const withToday = detect([...old(), ...meals, ...rows('NANDOS', [[AS_OF, 500]])]);
    expect(withToday[0]).toMatchObject({ key: 'rhythm:meal_out', typical: 3500, times: 6 });
  });

  it('too little history: nothing is said at all', () => {
    expect(detect(rows('NANDOS', [['2026-11-20', 35], ['2026-11-25', 35], ['2026-11-30', 35], ['2026-12-03', 35]]))).toEqual([]);
    expect(detect([])).toEqual([]);
  });

  it('the words for how often', () => {
    expect([1, 3, 7, 10, 14, 21, 30, 45, 0].map(everyFor)).toEqual(['most_days', 'twice_week', 'weekly', 'three_month', 'fortnightly', 'three_weekly', 'monthly', null, null]);
  });

  it('what a payment is: a takeaway, a coffee, a meal out, groceries, a taxi', () => {
    const one = (description: string, category: Txn['category'] = 'Food') => topicOf(rows(description, [['2026-11-01', 10]], { category })[0]);
    expect(one('DELIVEROO')).toBe('takeaway');
    expect(one('COSTA COFFEE')).toBe('coffee');
    expect(one('WAGAMAMA')).toBe('meal_out');
    expect(one('TESCO STORES')).toBe('groceries');
    expect(one('UBER TRIP', 'Transport')).toBe('taxis');
    expect(one('TFL TRAVEL', 'Transport')).toBeNull();
    expect(one('ODEON', 'Entertainment')).toBe('entertainment');
  });
});

// ---------------------------------------------------------------------------
describe('small payments that add up', () => {
  const coffees = (count: number, pounds = 3.8): Txn[] => rows('COSTA COFFEE', Array.from({ length: count }, (_, i) => [addDays('2026-12-04', -i * 2), pounds]));

  it('twelve coffees in a month: the count, the total and what it comes to in a year', () => {
    const [first, ...rest] = detect([...old(), ...coffees(12)]);
    expect(rest).toEqual([]);
    expect(first).toMatchObject({ kind: 'small', key: 'small:coffee', count: 12, total: 4560, yearly: 54700, mostly: 'Costa' });
    const text = noticeText(first);
    expect(text).toBe("Something I've noticed: 12 small payments at coffee shops (mostly Costa) in the last 30 days, £46 in all. At that pace it's about £547 a year. Small ones are the easiest to miss.");
    clean(text);
    expect(noticeText(first, { goal: 'Holiday' })).toContain('Half of that would be about £22 a month more for Holiday.');
  });

  it('FAIL-SAFE: a few of them, or ones that come to little, are not said', () => {
    expect(detect([...old(), ...coffees(6)])).toEqual([]);
    expect(detect([...old(), ...coffees(9, 2)])).toEqual([]);
  });

  it('FAIL-SAFE: fares are how they get about, not a habit', () => {
    expect(detect([...old(), ...rows('TFL TRAVEL CH', Array.from({ length: 15 }, (_, i) => [addDays('2026-12-04', -i * 2), 4.7]), { category: 'Transport' })])).toEqual([]);
  });

  it('small payments at one shop that is not a coffee shop', () => {
    const [first] = detect([...old(), ...rows('GREGGS', Array.from({ length: 10 }, (_, i) => [addDays('2026-12-04', -i * 3), 4.2]))]);
    expect(first).toMatchObject({ kind: 'small', key: 'small:shop:GREGGS', count: 10, total: 4200 });
    expect(noticeLine(first)).toBe('10 small payments at Greggs in the last 30 days: £42.');
  });
});

// ---------------------------------------------------------------------------
describe('the big day, and the week after payday', () => {
  // Eight whole weeks ending Sunday 29 Nov, from Monday 5 Oct.
  const START = '2026-10-05';
  const week = (w: number, perDay: number[]): Txn[] =>
    perDay.flatMap((pounds, d) => (pounds > 0 ? rows(`SHOP ${d}`, [[addDays(START, w * 7 + d), pounds]], { category: 'Shopping' }) : []));

  it('Friday costs the most, week after week', () => {
    const txns = [...old(), ...Array.from({ length: 8 }, (_, w) => week(w, [10, 10, 10, 10, 45, 12, 10])).flat()];
    const found = detect(txns).filter((x) => x.kind === 'big_day');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ key: 'big_day:5', day: 5, high: 4500, usual: 1000 });
    expect(noticeText(found[0])).toBe("Something I've noticed: Friday is your biggest spending day. A usual Friday is about £45, against about £10 on other days. Worth having in mind when you plan your week.");
    clean(noticeText(found[0]));
  });

  it('weekends cost more than weekdays', () => {
    const txns = [...old(), ...Array.from({ length: 8 }, (_, w) => week(w, [10, 10, 10, 10, 10, 40, 38])).flat()];
    const found = detect(txns).filter((x) => x.kind === 'big_day');
    expect(found[0]).toMatchObject({ key: 'big_day:weekend', day: 'weekend', high: 3900, usual: 1000 });
    clean(noticeText(found[0]));
  });

  it('FAIL-SAFE: the weekly food shop does not make its day the big day', () => {
    const txns = [...old(), ...Array.from({ length: 8 }, (_, w) => [...week(w, [10, 10, 10, 10, 10, 12, 10]), ...rows('TESCO STORES', [[addDays(START, w * 7 + 3), 60]])]).flat()];
    expect(detect(txns).filter((x) => x.kind === 'big_day')).toEqual([]);
  });

  it('FAIL-SAFE: an even week, or one big Friday, is not a pattern', () => {
    expect(detect([...old(), ...Array.from({ length: 8 }, (_, w) => week(w, [10, 12, 10, 11, 14, 12, 10])).flat()]).filter((x) => x.kind === 'big_day')).toEqual([]);
    expect(detect([...old(), ...Array.from({ length: 8 }, (_, w) => week(w, [10, 10, 10, 10, w === 3 ? 300 : 10, 10, 10])).flat()]).filter((x) => x.kind === 'big_day')).toEqual([]);
  });

  const PAY_DAYS = ['2026-08-28', '2026-09-28', '2026-10-28', '2026-11-27'];
  const salary = (): { txns: Txn[]; stream: IncomeStream } => {
    const txns = PAY_DAYS.map((date, i): Txn => ({ id: `pay${i}`, date, amount: 200000, description: 'BIGCORP LTD SALARY', type: 'bacs', category: 'Income' as Txn['category'] }));
    const stream: IncomeStream = {
      id: 'inc1', key: 'BIGCORP', label: 'Salary from BIGCORP LTD', kind: 'salary', cadence: 'monthly', pattern: 'fixed', typicalAmount: 200000,
      weeklyEstimate: 46000, txnIds: txns.map((t) => t.id), confidence: 1, status: 'confirmed', counted: true, reasons: [],
    };
    return { txns, stream };
  };
  /** One pay month's spending: `first` pounds on each of the first seven days, `rest` on each day after. */
  const month = (from: string, len: number, first: number, rest: number): Txn[] =>
    Array.from({ length: len }, (_, i) => rows('SHOP', [[addDays(from, i), i < 7 ? first : rest]], { category: 'Shopping' })).flat();

  it('the week after payday is the biggest, in every pay month', () => {
    const { txns, stream } = salary();
    const spend = [month(PAY_DAYS[0], 31, 40, 15), month(PAY_DAYS[1], 30, 42, 16), month(PAY_DAYS[2], 30, 38, 14)].flat();
    const found = detect([...old(), ...txns, ...spend], { incomes: [stream] }).filter((x) => x.kind === 'after_pay');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ key: 'after_pay', firstWeek: 28000, usualWeek: 10500 });
    expect(noticeText(found[0])).toBe("Something I've noticed: the week after payday is your biggest. You spend about £280 in it, against about £105 in a usual week. Evening that out would leave more for the days before your next pay.");
    clean(noticeText(found[0]));
  });

  it('FAIL-SAFE: one even pay month, no regular pay, or pay not counted: not said', () => {
    const { txns, stream } = salary();
    const mixed = [month(PAY_DAYS[0], 31, 40, 15), month(PAY_DAYS[1], 30, 16, 16), month(PAY_DAYS[2], 30, 38, 14)].flat();
    expect(detect([...old(), ...txns, ...mixed], { incomes: [stream] }).filter((x) => x.kind === 'after_pay')).toEqual([]);
    const spend = [month(PAY_DAYS[0], 31, 40, 15), month(PAY_DAYS[1], 30, 42, 16), month(PAY_DAYS[2], 30, 38, 14)].flat();
    expect(detect([...old(), ...txns, ...spend]).filter((x) => x.kind === 'after_pay')).toEqual([]);
    expect(detect([...old(), ...txns, ...spend], { incomes: [{ ...stream, counted: false }] }).filter((x) => x.kind === 'after_pay')).toEqual([]);
    expect(detect([...old(), ...txns, ...spend], { incomes: [{ ...stream, kind: 'person' }] }).filter((x) => x.kind === 'after_pay')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
describe('three months running', () => {
  const months = (sep: number, oct: number, nov: number): Txn[] => [
    ...rows('DELIVEROO', [['2026-09-10', sep]]), ...rows('DELIVEROO', [['2026-10-12', oct]]), ...rows('DELIVEROO', [['2026-11-15', nov]]),
  ];

  it('takeaways up three months running: each month is named with its total', () => {
    const found = detect([...old(), ...months(40, 62, 95)]);
    expect(keys(found)).toEqual(['creeping:takeaway']);
    expect(noticeText(found[0])).toBe("Something I've noticed: spending on takeaways has gone up three months running: £40 in September, £62 in October, £95 in November. Just so you can see where it's heading.");
    clean(noticeText(found[0]));
    expect(noticeAmounts(found[0])).toEqual([4000, 6200, 9500, 5500]);
  });

  it('coming down is said as the good news it is', () => {
    const found = detect([...old(), ...months(95, 62, 40)]);
    expect(keys(found)).toEqual(['easing:takeaway']);
    expect(noticeText(found[0])).toBe("Something good I've noticed: spending on takeaways has come down three months running: £95 in September, £62 in October, £40 in November. That's £55 a month less than in September. Nice work.");
    clean(noticeText(found[0]));
  });

  it('FAIL-SAFE: a dip in the middle, a small rise, down to nothing, or too little history is not three months running', () => {
    expect(detect([...old(), ...months(40, 30, 95)])).toEqual([]);
    expect(detect([...old(), ...months(40, 44, 50)])).toEqual([]);
    expect(detect([...old(), ...months(95, 40, 0)])).toEqual([]);
    expect(detect(months(40, 62, 95))).toEqual([]);
  });

  it('FAIL-SAFE: a card linked half way through the three months is not spending that went up', () => {
    const onCard = months(40, 62, 95).map((t) => ({ ...t, account: 'card2' }));
    expect(detect([...old(), ...onCard])).toEqual([]);
    // (The same payments on a card that was already being read in August are.)
    expect(keys(detect([...old(), ...rows('AMAZON', [['2026-08-03', 12]], { account: 'card2', category: 'Shopping' }), ...onCard]))).toEqual(['creeping:takeaway']);
  });
});

// ---------------------------------------------------------------------------
describe('what the bank took in fees and interest', () => {
  const fee = (description: string, entries: [string, number][], more: Partial<Txn> = {}): Txn[] => rows(description, entries, { category: 'Other' as Txn['category'], cardProven: false, ...more });

  it('overdraft interest and fees over three months: the total, the count and what most of it was for', () => {
    const found = detect([...old(), ...fee('ARRANGED OVERDRAFT INTEREST', [['2026-09-30', 9.4], ['2026-10-31', 11.2], ['2026-11-30', 12.1]]), ...fee('NON-STERLING TRANSACTION FEE', [['2026-10-14', 2.75]])]);
    expect(keys(found)).toEqual(['charges']);
    expect(found[0]).toMatchObject({ total: 3545, count: 4, days: 90, mostly: 'overdraft' });
    expect(noticeText(found[0])).toBe("Something I've noticed: your bank has taken £35 in fees and interest over the last 3 months (4 charges), mostly for your overdraft. They're easy to miss on a statement.");
    clean(noticeText(found[0]));
  });

  it('FAIL-SAFE: a shop with "fee" in its name, a proven card payment, money in, one charge or pennies are not bank charges', () => {
    expect(chargeTypeOf(fee('COFFEE FEE LTD', [['2026-11-01', 5]])[0])).toBeNull();
    expect(chargeTypeOf(rows('OVERDRAFT FEE', [['2026-11-01', 5]])[0])).toBeNull();
    expect(chargeTypeOf({ ...fee('OVERDRAFT INTEREST', [['2026-11-01', 5]])[0], amount: 500 })).toBeNull();
    expect(chargeTypeOf(fee('OVERDRAFT INTEREST', [['2026-11-01', 5]], { type: 'direct_debit' })[0])).toBe('overdraft');
    expect(detect([...old(), ...fee('ARRANGED OVERDRAFT INTEREST', [['2026-11-30', 12.1]])])).toEqual([]);
    expect(detect([...old(), ...fee('ARRANGED OVERDRAFT INTEREST', [['2026-10-31', 1.2], ['2026-11-30', 1.1]])])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
describe('which one is said, and how they read', () => {
  const all = (): Notice[] => detect([
    ...old(), ...mealsOut(),
    ...rows('COSTA COFFEE', Array.from({ length: 12 }, (_, i) => [addDays('2026-12-04', -i * 2), 3.8])),
    ...rows('ARRANGED OVERDRAFT INTEREST', [['2026-10-31', 11.2], ['2026-11-30', 12.1]], { category: 'Other' as Txn['category'], cardProven: false }),
  ]);

  it('the costliest comes first, and the same payments always give the same order', () => {
    const found = all();
    expect(keys(found)).toEqual(['rhythm:meal_out', 'small:coffee', 'charges']);
    expect(found.map((x) => x.weight)).toEqual([...found.map((x) => x.weight)].sort((a, b) => b - a));
    expect(keys(all())).toEqual(keys(found));
  });

  it('a notice told is not told again for eight weeks, and the next one is a different kind when one is waiting', () => {
    const found = all();
    expect(pickNotice(found, [], AS_OF)?.key).toBe('rhythm:meal_out');
    const told = markTold(undefined, [found[0]], AS_OF);
    expect(told).toEqual([{ key: 'rhythm:meal_out', day: AS_OF }]);
    expect(pickNotice(found, told, addDays(AS_OF, 7))?.key).toBe('small:coffee');
    expect(keys(freshNotices(found, told, addDays(AS_OF, NOTICE_REPEAT_DAYS - 1)))).toEqual(['small:coffee', 'charges']);
    expect(keys(freshNotices(found, told, addDays(AS_OF, NOTICE_REPEAT_DAYS)))).toEqual(keys(found));
    expect(pickNotice(found, found.map((x) => ({ key: x.key, day: AS_OF })), addDays(AS_OF, 7))).toBeNull();
    // (Told again: one entry a key, with the newer day.)
    expect(markTold(told, [found[0]], addDays(AS_OF, 60))).toEqual([{ key: 'rhythm:meal_out', day: addDays(AS_OF, 60) }]);
  });

  it('every notice, as a message, a list line and a fact, is plain: no question, no dash, none of the words Stash never uses', () => {
    const found = all();
    for (const x of found) {
      clean(noticeText(x));
      clean(noticeText(x, { goal: 'Holiday', howTo: true }));
      clean(noticeLine(x));
      clean(noticeFact(x), 'reply');
    }
    expect(noticeText(found[0], { howTo: true }).endsWith(HOW_TO)).toBe(true);
    const list = noticedList(found);
    clean(list, 'reply');
    expect(list.split('\n')[0]).toBe("Here's what I've noticed in your spending:");
    clean(NOT_YET, 'reply'); clean(NOTHING, 'reply');
  });

  it('naira: the cut-offs are the currency\'s own', () => {
    expect(NOTICE_THRESHOLDS.month_min.NGN).toBeGreaterThan(NOTICE_THRESHOLDS.month_min.GBP * 1000);
    // (₦350 meals: far under what a meal out is in naira.)
    expect(detect([...old(), ...mealsOut()], {}, 'NGN')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
describe('"what have you noticed": how the ask is read', () => {
  it('reads the ways people ask', () => {
    for (const t of [
      'what have you noticed', 'What have you noticed?', 'what have you noticed about my spending', 'have you noticed anything', 'noticed anything',
      'anything you\'ve noticed', 'habits', 'my habits', 'my spending habits', 'what are my spending habits?', 'show me my habits', 'any patterns in my spending',
      'any insights', 'give me an insight', 'what am i like with money', "what's my spending like", 'what do you know about my spending',
      'hey stash what have you spotted lately', 'tell me something about my spending', 'anything i should know',
    ]) expect(noticedAsked(t), t).toBe(true);
  });

  it('FAIL-SAFE: a spending question, a notification choice, or a long sentence is left to what read it before', () => {
    for (const t of [
      'what did i spend on takeaways', 'how much do i spend on eating out', 'stop the habit texts', 'my notifications', 'i noticed a payment i did not make',
      'did you notice my rent went up', 'what have you noticed about how sam pays me back every month and whether that should count as income for my plan',
      'i want to change my habits', '', 'pay sam 20',
    ]) expect(noticedAsked(t), t).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// End to end, through the fake bank.

const MON = '2026-11-30';
const WED = addDays(MON, 2);
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const buy = (id: string, day: string, desc: string, pounds: number, hhmm = '13:00'): BankItem =>
  ({ id, at: `${day}T${hhmm}:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE' });
const salaryItem = (m: string): BankItem => ({ id: `p${m}`, at: `2026-${m}-28T09:00:00Z`, desc: 'BIGCORP LTD SALARY', amount: 2400, type: 'CREDIT', category: 'OTHER' });
/** Eating out every other Saturday since August (the owner's example), and a coffee most days in November. */
const habitItems = (): BankItem[] => [
  ...['2026-08-22', '2026-09-05', '2026-09-19', '2026-10-03', '2026-10-17', '2026-10-31', '2026-11-14', '2026-11-28']
    .map((d, i) => buy(`m${i}`, d, ['NANDOS LEEDS', 'WAGAMAMA', 'THE IVY'][i % 3], 34 + (i % 3))),
  ...Array.from({ length: 12 }, (_, i) => buy(`c${i}`, addDays('2026-11-28', -i * 2), 'COSTA COFFEE', 3.8, '08:40')),
];
/** A plain weekly food shop, so there is everyday spending besides the habits. */
const shops = (): BankItem[] => Array.from({ length: 24 }, (_, i) => buy(`g${i}`, addDays('2026-11-26', -i * 7), 'TESCO STORES', 40, '17:00'));
const world = (o: { start?: string; items?: BankItem[] } = {}) => bankWorld({
  clock: 'virtual', start: o.start ?? at(MON, '09:30'),
  history: [...['06', '07', '08', '09', '10', '11'].map(salaryItem), ...shops(), ...(o.items ?? habitItems())],
});
const state = (w: BankWorld) => w.store.require(w.userId);
const edit = (w: BankWorld, f: (s: UserState) => void) => { const s = state(w); f(s); w.store.put(s); };
const say = async (w: BankWorld, text: string) => (await handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' })).map((m) => m.text);
const sent = (w: BankWorld, kind: OutboundKind): OutboundMessage[] => state(w).outbox.filter((m) => m.kind === kind);
const proactiveOn = (w: BankWorld, day: string): OutboundMessage[] =>
  state(w).outbox.filter((m) => m.kind !== 'reply' && localAt(day, '00:00').toISOString() <= m.at && m.at < localAt(addDays(day, 1), '00:00').toISOString());
/** The joined day put back, so a person in a test is not a new one. */
const longAgo = (w: BankWorld) => edit(w, (s) => { s.profile.joinedAt = at('2026-10-01', '09:00'); });

describe('off: nothing changes', () => {
  it('the ask is not read, nothing by itself, nothing stored, and the notification list has no line for it', async () => {
    const w = await world();
    longAgo(w);
    const s = state(w);
    expect(noticingTurn(s, 'what have you noticed', { snap: {} as Snapshot, linking: false })).toBeNull();
    expect(noticedDue(s, {} as Snapshot, WED)).toBeNull();
    expect(habitFacts(s, {} as Snapshot)).toBeNull();
    expect(kindsFor()).not.toContain('noticed');
    const reply = (await say(w, 'my habits')).join('\n');
    expect(reply).not.toContain("Here's what I've noticed");
    await advanceTo(w.deps, localAt(addDays(MON, 7), '09:00'));
    expect(sent(w, 'noticed')).toEqual([]);
    expect(state(w).outbox.some((m) => m.text.includes("Something I've noticed"))).toBe(false);
    const f = state(w).flags;
    expect([f.noticedTold, f.noticedWeek, f.noticedSent]).toEqual([undefined, undefined, undefined]);
  });
});

describe('on: "what have you noticed"', () => {
  it('lists what was noticed, the costliest first, and marks them told', async () => {
    on();
    const w = await world();
    const [reply] = await say(w, 'What have you noticed?');
    expect(reply.split('\n')[0]).toBe("Here's what I've noticed in your spending:");
    expect(reply).toMatch(/You eat out about every 2 weeks, around £3\d a time: about £\d+ a month\./);
    expect(reply).toMatch(/12 small payments at coffee shops in the last 30 days: £46\./);
    expect(reply.indexOf('You eat out')).toBeLessThan(reply.indexOf('small payments'));
    clean(reply, 'reply');
    expect((state(w).flags.noticedTold ?? []).map((t) => t.key)).toEqual(['rhythm:meal_out', 'small:coffee']);
    for (const t of ['my habits', 'any patterns in my spending']) expect((await say(w, t))[0], t).toBe(reply);
  });

  it('nothing to say yet, and nothing that stands out, each have their own plain answer', async () => {
    on();
    const none = await world({ items: [] });
    expect(await say(none, 'what have you noticed')).toEqual([NOTHING]);
    const s = state(none);
    const thin = { today: MON, analysis: { asOf: MON, historyDays: 5, txns: [], incomes: [], obligations: [], spending: [], questions: [], rules: [] } } as unknown as Snapshot;
    expect(noticingTurn(s, 'what have you noticed', { snap: thin, linking: false })?.reply).toBe(NOT_YET);
    expect(noticingTurn(s, 'what have you noticed', { snap: thin, linking: true })).toBeNull();
  });

  it('a spending question is still answered as before', async () => {
    on();
    const w = await world();
    const reply = (await say(w, 'how much have i spent this week')).join('\n');
    expect(reply).not.toContain("Here's what I've noticed");
    expect(state(w).flags.noticedTold).toBeUndefined();
  });
});

describe('on: one notice a week, by itself', () => {
  it('goes once between Wednesday and Saturday, as the day\'s only message, then not again that week', async () => {
    on();
    const w = await world();
    longAgo(w);
    await advanceTo(w.deps, localAt(addDays(MON, 1), '23:00'));
    expect(sent(w, 'noticed')).toEqual([]); // Monday and Tuesday: not its days
    await advanceTo(w.deps, localAt(addDays(MON, 6), '23:00'));
    const got = sent(w, 'noticed');
    expect(got).toHaveLength(1);
    const day = got[0].at.slice(0, 10);
    expect(weekdayOf(day)).toBeGreaterThanOrEqual(3);
    expect(weekdayOf(day)).toBeLessThanOrEqual(6);
    expect(got[0].text).toMatch(/^Something I've noticed: you eat out about every 2 weeks, around £3\d a time\. That comes to about £\d+ a month, £\d+ a year\./);
    // (Notification choices are not switched on here, so "stop the habit texts" is not promised.)
    expect(got[0].text.endsWith(HOW_TO_LIST)).toBe(true);
    expect(got[0].text).not.toContain('stop the habit texts');
    clean(got[0].text);
    // The daily rule: it was that day's one message.
    expect(proactiveOn(w, day)).toHaveLength(1);
    const f = state(w).flags;
    expect(f.noticedWeek).toBe(MON);
    expect(f.noticedSent).toBe(1);
    expect((f.noticedTold ?? []).map((t) => t.key)).toEqual(['rhythm:meal_out']);
  });

  it('the week after, it is a different one; after the first few it no longer says how to stop them', async () => {
    on();
    const w = await world();
    longAgo(w);
    await advanceTo(w.deps, localAt(addDays(MON, 13), '23:00'));
    const got = sent(w, 'noticed');
    expect(got).toHaveLength(2);
    expect(got[1].text).toMatch(/^Something I've noticed: \d+ small payments at coffee shops/);
    expect(HOW_TO_TIMES).toBe(2);
    await advanceTo(w.deps, localAt(addDays(MON, 20), '23:00'));
    // Both are told and nothing else is noticed: the third week has nothing to say, and says nothing.
    expect(sent(w, 'noticed')).toHaveLength(2);
  });

  it('what was listed on request is not sent again by itself', async () => {
    on();
    const w = await world();
    longAgo(w);
    await say(w, 'my habits');
    await advanceTo(w.deps, localAt(addDays(MON, 6), '23:00'));
    expect(sent(w, 'noticed')).toEqual([]);
  });

  it('a new person hears nothing by itself in their first days', async () => {
    on();
    const w = await world({ start: at(WED, '09:30') });
    const s = state(w);
    const snap = { today: WED, analysis: s.analysis } as unknown as Snapshot;
    expect(noticedDue(s, snap, WED)).toBeNull();
    expect(noticedDue(s, snap, addDays(WED, 3))?.notice.key).toBe('rhythm:meal_out');
    // (Sunday and Monday are never its days.)
    expect(noticedDue(s, snap, addDays(WED, 4))).toBeNull();
    expect(noticedDue(s, snap, addDays(WED, 5))).toBeNull();
  });

  it('"stop the habit texts" stops them, "my notifications" shows the line, and turning them back on works', async () => {
    on({ NOTIFY_PREFS_ENABLED: '1' });
    const w = await world();
    longAgo(w);
    expect(kindsFor()).toContain('noticed');
    expect(wants(state(w), 'noticed')).toBe(true);
    const s0 = state(w);
    expect(noticedDue(s0, refresh(s0, w.clock.now()), WED)?.text.endsWith(HOW_TO)).toBe(true);
    const off = (await say(w, 'stop the habit texts')).join('\n');
    clean(off, 'reply');
    expect(wants(state(w), 'noticed')).toBe(false);
    expect((await say(w, 'my notifications')).join('\n')).toMatch(/habit/i);
    await advanceTo(w.deps, localAt(addDays(MON, 6), '23:00'));
    expect(sent(w, 'noticed')).toEqual([]);
    // Asking is still answered: only the unprompted text is off.
    expect((await say(w, 'what have you noticed'))[0]).toContain("Here's what I've noticed");
    await say(w, 'turn the habit texts back on');
    expect(wants(state(w), 'noticed')).toBe(true);
  });

  it('paused: nothing by itself', async () => {
    on();
    const w = await world();
    longAgo(w);
    edit(w, (s) => { s.profile.paused = true; });
    await advanceTo(w.deps, localAt(addDays(MON, 6), '23:00'));
    expect(sent(w, 'noticed')).toEqual([]);
    expect(state(w).flags.noticedWeek).toBeUndefined();
  });
});

describe('on: the same notices as facts for a reply', () => {
  it('each is one plain sentence with every figure it carries listed for the number check', async () => {
    on();
    const w = await world();
    const s = state(w);
    const snap = { today: MON, analysis: s.analysis } as unknown as Snapshot;
    const facts = habitFacts(s, snap);
    expect(facts?.lines).toHaveLength(2);
    expect(facts?.lines[0]).toMatch(/^You eat out about every 2 weeks, around £3\d a time\. That comes to about £\d+ a month, £\d+ a year\.$/);
    expect(facts?.lines[1]).toMatch(/^12 small payments at coffee shops \(mostly Costa\) in the last 30 days, £46 in all\./);
    expect(facts?.amounts).toContain(4560);
    expect(facts?.counts).toEqual(expect.arrayContaining([12, 30]));
    // Listing them for a reply does not mark them told: only saying them to the person does.
    expect(s.flags.noticedTold).toBeUndefined();
  });

  it('a question about cutting back carries them, with their figures let through the number check; another question does not', async () => {
    on();
    const w = await world();
    const s = state(w);
    const snap = refresh(s, w.clock.now());
    const facts = moneyFacts(s, snap, { ask: 'how do i spend less on eating out' });
    const habits = (facts.prompt.spendingHabits as { noticed: string[] }).noticed;
    expect(habits[0]).toMatch(/^You eat out about every 2 weeks/);
    expect(facts.figures).toEqual(expect.arrayContaining(['£46 spent', '£45.60 spent', '£46 amount']));
    expect(facts.counts).toContain('12 times');
    expect(moneyFacts(s, snap, { ask: 'when is my next pay' }).prompt.spendingHabits).toBeUndefined();
    setEnv({ NOTICING_ENABLED: undefined });
    expect(moneyFacts(s, snap, { ask: 'how do i spend less on eating out' }).prompt.spendingHabits).toBeUndefined();
  });
});

describe('on: private mode', () => {
  it('nothing by itself, no facts for a reply, and the list goes behind the link', async () => {
    on({ PASSKEY_ENABLED: '1' });
    const w = await world();
    longAgo(w);
    edit(w, (s) => { s.lock = { ...(s.lock ?? {}), privateSince: at(MON, '09:00') } as UserState['lock']; });
    const s = state(w);
    const snap = refresh(s, w.clock.now());
    expect(noticedDue(s, snap, WED)).toBeNull();
    expect(habitFacts(s, snap)).toBeNull();
    await advanceTo(w.deps, localAt(addDays(MON, 6), '23:00'));
    expect(sent(w, 'noticed')).toEqual([]);
    const reply = (await say(w, 'what have you noticed')).join('\n');
    expect(reply).toContain("That's private.");
    expect(reply).not.toMatch(/eat out|small payments|noticed/);
  });
});
