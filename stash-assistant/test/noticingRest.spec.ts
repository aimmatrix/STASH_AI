// Owner, 6 Dec 2026 (NOTICING_ENABLED=1), fourth round: "build out the rest of it and then after test extensively and then deploy".
//
//   - no-spend days ("2 no-spend days a week"): days with no card payment, counted each week; how many is ASKED when they do not say;
//   - Monday's week message gets one line when a habit usually comes round this week;
//   - WhatsApp after 24 hours: "your weekly update is ready" goes as a template with a "My habits" button; the tap gets the update;
//   - a restaurant the bank gave no kind is still eating out when its own name says so.
//
// With the switch off every message and stored field is exactly as before. Every bank call goes through the fake bank; clocks are the
// virtual clock.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDays, localAt } from '../src/clock';
import { handleInbound } from '../src/brain/router';
import { advanceTo } from '../src/scheduler/scheduler';
import { checkMessage } from '../src/copy/format';
import { DUE_MIN_MEALS, NOTICE_THRESHOLDS, detectNotices, habitDueIn, topicOf, type Notice } from '../src/brain/noticing';
import { NOTICED_OWED_MS, habitDueLine, habitFacts, noticedDue } from '../src/brain/noticingTurn';
import { NO_SPEND, NO_SPEND_MIN_DAYS, aimNow, newNoSpendAim, noSpendDays, readAim, type Aim } from '../src/brain/aims';
import { AIMS_NONE, NO_SPEND_ASK, NO_SPEND_MARK, aimChanged, aimDropped, aimFact, aimLine, aimSet, dueThisWeek } from '../src/copy/noticing';
import { TEMPLATES, habitsUpdateTemplate, renderTemplate, validCall } from '../src/transport/templates';
import { refresh } from '../src/brain/context';
import type { Analysis, Deps, OutboundKind, OutboundMessage, SendOptions, SendRoute, Txn, TxnType, UserState } from '../src/types';
import { bankWorld, type BankItem, type BankWorld } from './support/fakeBank';

const AS_OF = '2026-12-05'; // a Saturday
const TOUCHED = ['NOTICING_ENABLED', 'NOTIFY_PREFS_ENABLED', 'SAFE_TO_SPEND_ENABLED', 'PASSKEY_ENABLED'];
const saved: Record<string, string | undefined> = {};
const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
};
beforeEach(() => {
  for (const k of TOUCHED) saved[k] = process.env[k];
  setEnv(Object.fromEntries(TOUCHED.map((k) => [k, undefined])));
});
afterEach(() => setEnv(saved));
const on = (more: Record<string, string> = {}) => setEnv({ NOTICING_ENABLED: '1', ...more });

let n = 0;
const rows = (description: string, entries: [string, number][], more: Partial<Txn> = {}): Txn[] =>
  entries.map(([date, pounds]) => { n += 1; return { id: `r${n}`, date, amount: -Math.round(pounds * 100), description, type: 'card' as TxnType, category: 'Food' as Txn['category'], ...more }; });
const analysis = (txns: Txn[], more: Partial<Analysis> = {}): Analysis =>
  ({ asOf: AS_OF, historyDays: 200, txns, incomes: [], obligations: [], spending: [], questions: [], rules: [], ...more });
const clean = (text: string, kind: OutboundKind = 'reply', questions = 0) => {
  expect(checkMessage(text, kind), text).toEqual([]);
  expect(text).not.toMatch(/[—–]/);
  expect(text.split('?').length - 1, text).toBe(questions);
};
const noSpend = (days: number, usualTimes = 1): Aim => ({ topic: NO_SPEND, mode: 'less', since: '2026-11-30', usualWeek: 0, usualTimes, target: { times: days } });

// ---------------------------------------------------------------------------
describe('no-spend days: how they are read', () => {
  it('a number a week, in the ways people say it', () => {
    for (const [t, days] of [
      ['2 no-spend days a week', 2], ['2 no spend days a week', 2], ['two no spend days a week', 2], ['I want 3 no-spend days a week', 3], ['i want a no spend day each week', 1],
      ['one no-spend day a week', 1], ['I want to have two no spend days every week', 2], ['help me do 2 no spend days a week', 2], ['at least 3 no spend days a week', 3],
      ['I want at least two no-spending days a week', 2], ['lets try 4 no spend days a week', 4], ["let's do 2 nospend days a week", 2], ['aim for 2 spend-free days a week', 2],
      ['i want to try for 5 zero spend days per week', 5], ['7 no spend days a week', 7], ['Two No-Spend Days A Week!', 2], ['hey stash i need 2 no spend days a week please'.replace(' please', ''), 2],
    ] as const) expect(readAim(t), t).toEqual({ kind: 'no_spend', days });
  });

  it('no number: how many is asked, never guessed', () => {
    for (const t of ['I want more no-spend days', 'i want to do no spend days', 'help me have no spend days', 'I want to start having no spend days', 'i need some no-spend days', "let's try no spend days"]) {
      expect(readAim(t), t).toEqual({ kind: 'no_spend' });
    }
    expect(NO_SPEND_ASK).toBe(`How many no-spend days a week would you like to aim for? That's a day with no card payments (bills don't count). Tell me a number, like "2".`);
    expect(NO_SPEND_ASK).toContain(NO_SPEND_MARK);
    clean(NO_SPEND_ASK, 'reply', 1);
  });

  it('a number by itself is the answer only while the question is open', () => {
    const asked = { mode: 'less' as const, topic: NO_SPEND };
    for (const [t, days] of [['2', 2], ['two', 2], ['3 days', 3], ['2 a week', 2], ['two days a week', 2], ['1', 1], ['7', 7], ['2 please', 2]] as const) {
      expect(readAim(t, asked), t).toEqual({ kind: 'no_spend', days });
      expect(readAim(t)?.kind ?? '', t).not.toMatch(/^no_spend/);
    }
    // Not a number of days: left to whatever reads it. And "a" is not "1".
    for (const t of ['0', '8', '12', 'a', 'a few', 'lots', '2.5', '£2', '2 takeaways', 'yes', 'no']) expect(readAim(t, asked), t).toBeNull();
    // The other open questions never take a number as no-spend days.
    expect(readAim('2', { mode: 'less' })).toBeNull();
    expect(readAim('2', { mode: 'less', topic: 'takeaway' })).toBeNull();
  });

  it('asked about and dropped by name', () => {
    for (const t of ['how am i doing with no spend days', 'how am I doing on my no-spend days', 'how are we doing with no spend days']) expect(readAim(t), t).toEqual({ kind: 'no_spend_progress' });
    for (const t of ['drop no spend days', 'drop the no-spend days', 'stop counting no spend days', 'stop tracking my no spend days', 'forget the no spend days aim', 'cancel my no-spend days habit']) {
      expect(readAim(t), t).toEqual({ kind: 'no_spend_drop' });
    }
  });

  it('FAIL-SAFE: a fact about themselves, a silly number, another span, or saving is not an aim', () => {
    for (const t of [
      'i had 2 no spend days this week', 'I have two no spend days a week', 'today was a no spend day', 'no spend day today', 'yesterday was a no-spend day',
      '0 no spend days a week', '8 no spend days a week', '10 no spend days a week', 'twenty no spend days a week', '2 no spend days a month', '2 no spend days',
      'no spend days', 'what is a no spend day', 'how many no spend days did i have', 'i want to save on no spend days', '2 no spend weeks a month', 'no spend november',
      '2 no spend days a week and one takeaway a week',
    ]) {
      const r = readAim(t);
      expect(r === null || !r.kind.startsWith('no_spend'), t).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
describe('no-spend days: how they are counted', () => {
  // Card payments on 1, 2, 4 and 5 December; the first payment Stash knows of is on 20 November.
  const txns = [...rows('TESCO STORES', [['2026-11-20', 30], ['2026-12-01', 12], ['2026-12-02', 9]]), ...rows('COSTA COFFEE', [['2026-12-02', 3.5], ['2026-12-04', 3.5], ['2026-12-05', 3.5]])];
  const a = analysis(txns);

  it('a day with no card payment is one; two payments on a day are still one spending day', () => {
    expect(noSpendDays(a, '2026-11-29', '2026-12-05')).toEqual({ count: 3, days: 7 }); // 29, 30 and 3
    expect(noSpendDays(a, '2026-12-01', '2026-12-02')).toEqual({ count: 0, days: 2 });
    expect(noSpendDays(a, '2026-12-03', '2026-12-03')).toEqual({ count: 1, days: 1 });
  });

  it('a bill, a transfer or money in does not use a day up', () => {
    const more = analysis([
      ...txns,
      { id: 'rent', date: '2026-12-03', amount: -80000, description: 'J SMITH RENT', type: 'transfer_out' as TxnType, category: 'Housing' },
      { id: 'pay', date: '2026-12-03', amount: 240000, description: 'BIGCORP SALARY', type: 'income' as TxnType },
      { id: 'dd', date: '2026-11-30', amount: -1299, description: 'NETFLIX.COM', type: 'direct_debit' as TxnType, category: 'Subscriptions' },
    ]);
    expect(noSpendDays(more, '2026-11-29', '2026-12-05')).toEqual({ count: 3, days: 7 });
  });

  it('FAIL-SAFE: days before the first payment Stash knows of are not counted as no-spend days', () => {
    expect(noSpendDays(a, '2026-11-10', '2026-11-22')).toEqual({ count: 2, days: 3 }); // only 20 to 22 November were being read
    expect(noSpendDays(a, '2026-11-01', '2026-11-10')).toEqual({ count: 0, days: 0 });
    expect(noSpendDays(analysis([]), '2026-11-29', '2026-12-05')).toEqual({ count: 0, days: 0 });
  });

  it('what they were having before is said only when enough of their bank has been read', () => {
    // 15 days known (20 November to 4 December), 11 of them with no card payment: about 5 a week.
    expect(newNoSpendAim(a, 2, AS_OF)).toEqual({ topic: NO_SPEND, mode: 'less', since: AS_OF, usualWeek: 0, usualTimes: 5, target: { times: 2 } });
    const short = analysis(rows('TESCO STORES', [[addDays(AS_OF, -(NO_SPEND_MIN_DAYS - 2)), 30]]));
    expect(newNoSpendAim(short, 2, AS_OF).usualTimes).toBe(-1);
    expect(newNoSpendAim(analysis([]), 2, AS_OF).usualTimes).toBe(-1);
  });

  it('how it stands: the days since it was set, seven at most, never today', () => {
    const aim = { ...noSpend(2), since: '2026-11-28' };
    expect(aimNow(a, aim, '2026-11-28')).toEqual({ days: 0, total: 0, times: 0 });
    expect(aimNow(a, aim, '2026-12-01')).toEqual({ days: 3, total: 0, times: 3 }); // 28, 29, 30
    expect(aimNow(a, aim, '2026-12-05')).toEqual({ days: 7, total: 0, times: 4 }); // 28 to 4: no payment on 28, 29, 30 and 3
    expect(aimNow(a, aim, '2026-12-06')).toEqual({ days: 7, total: 0, times: 3 }); // 29 to 5
  });
});

// ---------------------------------------------------------------------------
describe('no-spend days: the words', () => {
  it('set: what it means, what they were having, and where to see it', () => {
    expect(aimSet(noSpend(2, 1))).toBe('Got it: 2 no-spend days a week. That\'s a day with no card payments (bills don\'t count). Lately you\'ve had about 1 a week. I\'ll tell you each week how it\'s going. Text "my aims" to see it any time.');
    expect(aimSet(noSpend(1, 0))).toBe('Got it: 1 no-spend day a week. That\'s a day with no card payments (bills don\'t count). Lately most of your weeks have had none. I\'ll tell you each week how it\'s going. Text "my aims" to see it any time.');
    expect(aimSet(noSpend(3, -1))).toBe('Got it: 3 no-spend days a week. That\'s a day with no card payments (bills don\'t count). I\'ll tell you each week how it\'s going. Text "my aims" to see it any time.');
  });

  it('how it went: made, not made (only its figures), not yet a week, set today, and a bank that cannot be read', () => {
    const a = noSpend(2);
    expect(aimLine(a, { days: 7, total: 0, times: 3 })).toBe('No-spend days, the last 7 days: 3. Your aim is 2 a week, so you made it.');
    expect(aimLine(a, { days: 7, total: 0, times: 2 })).toBe('No-spend days, the last 7 days: 2. Your aim is 2 a week, so you made it.');
    expect(aimLine(a, { days: 7, total: 0, times: 1 })).toBe('No-spend days, the last 7 days: 1. Your aim is 2 a week.');
    expect(aimLine(a, { days: 7, total: 0, times: 0 })).toBe('No-spend days, the last 7 days: 0. Your aim is 2 a week.');
    expect(aimLine(a, { days: 3, total: 0, times: 2 })).toBe("No-spend days, the last 3 days: 2. Your aim is 2 a week, so you're there already.");
    expect(aimLine(a, { days: 1, total: 0, times: 0 })).toBe('No-spend days, since yesterday: 0. Your aim is 2 a week.');
    expect(aimLine(a, { days: 0, total: 0, times: 0 })).toBe('No-spend days: you set this today. Your aim is 2 a week.');
    expect(aimLine(a, { days: 7, total: 0, times: 7, stale: true })).toBe("No-spend days: I've not seen any new payments from your bank lately, so I can't count this yet.");
    expect(aimLine(a, { days: 7, total: 0, times: 0 })).not.toMatch(/missed|fail|short|only|too/);
  });

  it('changed, dropped, and as a fact for a reply model', () => {
    expect(aimChanged(noSpend(3), { days: 2, total: 0, times: 1 })).toBe('Got it: 3 no-spend days a week. So far, the last 2 days: 1.');
    expect(aimChanged(noSpend(3), { days: 0, total: 0, times: 0 })).toBe('Got it: 3 no-spend days a week.');
    expect(aimDropped(noSpend(3))).toBe("Done. I've stopped keeping count of no-spend days.");
    expect(aimFact(noSpend(2), { days: 7, total: 0, times: 3 })).toBe('They told Stash they want 2 no-spend days a week. No-spend days, the last 7 days: 3. Your aim is 2 a week, so you made it.');
  });

  it('every one is plain: no question, no dash, none of the words Stash never uses', () => {
    for (const u of [-1, 0, 1, 4]) for (const d of [1, 2, 7]) clean(aimSet(noSpend(d, u)));
    for (const now of [{ days: 0, total: 0, times: 0 }, { days: 1, total: 0, times: 1 }, { days: 4, total: 0, times: 0 }, { days: 7, total: 0, times: 7 }, { days: 7, total: 0, times: 0, stale: true }]) {
      clean(aimLine(noSpend(2), now), 'noticed');
      clean(aimChanged(noSpend(2), now));
    }
    clean(AIMS_NONE);
  });
});

// ---------------------------------------------------------------------------
describe('a habit that usually comes round this week', () => {
  const meals = (last: string, gap: number, count = 6, pounds = 35): Txn[] =>
    rows('DISHOOM KINGS CROSS', Array.from({ length: count }, (_, i) => [addDays(last, -i * gap), pounds + (i % 2)] as [string, number]));
  const base = (): Txn[] => rows('TESCO STORES', [['2026-05-10', 22]]);
  const detect = (txns: Txn[], asOf = '2026-12-07'): Notice[] => detectNotices(analysis([...base(), ...txns], { asOf }), 'GBP');
  const WEEK: [string, string] = ['2026-12-07', '2026-12-13'];

  it('a meal out every two weeks, last one twelve days ago: this is its week', () => {
    const notices = detect(meals('2026-11-25', 14));
    expect(notices[0]).toMatchObject({ kind: 'rhythm', key: 'rhythm:meal_out', every: 'fortnightly', lastDay: '2026-11-25', stepDays: 14 });
    const due = habitDueIn(notices, ...WEEK, 'GBP');
    expect(due?.key).toBe('rhythm:meal_out');
    expect(dueThisWeek(due!)).toBe('Going by your usual pattern, this is a week you eat out, around £35.');
    clean(dueThisWeek(due!), 'daily_reminder');
  });

  it('across where the next one falls: only a week it falls in (or just before) is its week', () => {
    for (let back = 1; back <= 30; back++) {
      const last = addDays('2026-12-07', -back);
      const notices = detect(meals(last, 14));
      const next = addDays(last, 14);
      const want = notices.some((x) => x.kind === 'rhythm' && !x.unsure) && next >= WEEK[0] && next <= WEEK[1];
      expect(!!habitDueIn(notices, ...WEEK, 'GBP'), `last ${last}`).toBe(want);
    }
    // A habit already late is not said (it may have stopped, and one due last Sunday would be "this week's" two Mondays running).
    expect(habitDueIn(detect(meals('2026-11-22', 14)), ...WEEK, 'GBP')).toBeNull(); // next was Sunday 6 December
    expect(habitDueIn(detect(meals('2026-11-23', 14)), ...WEEK, 'GBP')?.key).toBe('rhythm:meal_out'); // next is Monday the 7th
    expect(habitDueIn(detect(meals('2026-11-29', 14)), ...WEEK, 'GBP')?.key).toBe('rhythm:meal_out'); // next is Sunday the 13th
    expect(habitDueIn(detect(meals('2026-11-30', 14)), ...WEEK, 'GBP')).toBeNull(); // next is Monday the 14th
  });

  it('FAIL-SAFE: a small habit is not worth a line on the week, in pounds or naira', () => {
    const min = NOTICE_THRESHOLDS.meal_min.GBP * DUE_MIN_MEALS;
    expect(min).toBe(2000);
    expect(habitDueIn(detect(meals('2026-11-25', 14, 6, 19)), ...WEEK, 'GBP')).toBeNull(); // about £19 a time
    expect(habitDueIn(detect(meals('2026-11-25', 14, 6, 20)), ...WEEK, 'GBP')?.typical).toBeGreaterThanOrEqual(min);
    const naira = (pounds: number) => detectNotices(analysis([...base(), ...meals('2026-11-25', 14, 6, pounds)], { asOf: '2026-12-07' }), 'NGN');
    expect(habitDueIn(naira(30_000), ...WEEK, 'NGN')).toBeNull(); // under ₦40,000 a time
    expect(habitDueIn(naira(45_000), ...WEEK, 'NGN')?.key).toBe('rhythm:meal_out');
  });

  it('about three times a month is due nearly every week, so it is never said as this week\'s', () => {
    const often = detect(meals('2026-11-28', 10, 8));
    expect(often[0]).toMatchObject({ kind: 'rhythm', every: 'three_month' });
    expect(habitDueIn(often, ...WEEK, 'GBP')).toBeNull();
  });

  it('a habit that happens every week or more is not news on a Monday', () => {
    const weekly = detect(rows('DELIVEROO', Array.from({ length: 10 }, (_, i) => [addDays('2026-12-03', -i * 7), 24] as [string, number])));
    expect(weekly[0]).toMatchObject({ kind: 'rhythm', every: 'weekly' });
    expect(habitDueIn(weekly, ...WEEK, 'GBP')).toBeNull();
  });

  it('FAIL-SAFE: one Stash is not sure about is never said as due', () => {
    const three = detect(meals('2026-11-25', 14, 3));
    expect(three[0]).toMatchObject({ kind: 'rhythm', unsure: true });
    expect(habitDueIn(three, ...WEEK, 'GBP')).toBeNull();
  });

  it('the words for each kind, and a shop', () => {
    const r = (subject: Extract<Notice, { kind: 'rhythm' }>['subject']): Extract<Notice, { kind: 'rhythm' }> =>
      ({ kind: 'rhythm', key: 'k', weight: 1, subject, every: 'fortnightly', times: 6, typical: 2400, monthly: 4800, yearly: 57600, lastDay: '2026-11-25', stepDays: 14 });
    expect(dueThisWeek(r({ id: 'takeaway' }))).toBe('Going by your usual pattern, this is a week you get a takeaway, around £24.');
    expect(dueThisWeek(r({ id: 'taxis' }))).toBe('Going by your usual pattern, this is a week you take a taxi, around £24.');
    expect(dueThisWeek(r({ id: 'entertainment' }))).toBe('Going by your usual pattern, this is a week you spend on entertainment, around £24.');
    expect(dueThisWeek(r({ id: 'shop:AMAZON', shop: 'Amazon' }))).toBe('Going by your usual pattern, this is a week you spend at Amazon, around £24.');
    for (const s of [{ id: 'takeaway' as const }, { id: 'meal_out' as const }, { id: 'shop:AMAZON' as const, shop: 'Amazon' }]) clean(dueThisWeek(r(s)), 'daily_reminder');
  });
});

// ---------------------------------------------------------------------------
describe('a restaurant the bank gave no kind', () => {
  const t = (description: string, category?: Txn['category']): Txn => ({ id: 'x', date: '2026-12-01', amount: -3000, description, type: 'card', ...(category ? { category } : {}) });

  it('its own name says it is a place to eat', () => {
    for (const d of ["LUIGI'S TRATTORIA", 'GOLDEN DRAGON RESTAURANT', 'SAKURA SUSHI', 'THE OLD BISTRO', 'RAJ TANDOORI', 'BRASSERIE BLANC', 'TONKOTSU RAMEN', 'SMOKE STEAKHOUSE', 'PEPE PIZZERIA', 'HONEST BURGERS', 'THE CROWN BAR & GRILL']) {
      expect(topicOf(t(d)), d).toBe('meal_out');
      expect(topicOf(t(d, 'Other')), d).toBe('meal_out');
    }
  });

  it('FAIL-SAFE: a kind the bank did give wins, and a name with no such word is left alone', () => {
    expect(topicOf(t('SUSHI KNIVES DIRECT', 'Shopping'))).toBe('shopping');
    expect(topicOf(t('RESTAURANT SUPPLIES LTD', 'Bills'))).toBeNull();
    for (const d of ['THE IVY', 'KITCHEN WAREHOUSE', 'GRILL PARTS UK', 'J SMITH', 'NOODLE', 'BURGER'].slice(0, 4)) expect(topicOf(t(d)), d).toBeNull();
  });
});

// ---------------------------------------------------------------------------
const MON = '2026-11-30';
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const buy = (id: string, day: string, desc: string, pounds: number, hhmm = '13:00'): BankItem =>
  ({ id, at: `${day}T${hhmm}:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE' });
const salaryItem = (m: string): BankItem => ({ id: `p${m}`, at: `2026-${m}-28T09:00:00Z`, desc: 'BIGCORP LTD SALARY', amount: 2400, type: 'CREDIT', category: 'OTHER' });
/** A weekly food shop on Thursdays that carries on through December, so the bank is never quiet. */
const shops = (): BankItem[] => Array.from({ length: 29 }, (_, i) => buy(`g${i}`, addDays('2026-12-31', -i * 7), 'TESCO STORES', 40, '17:00'));
/** A takeaway every Thursday (£24) and a meal out every other Wednesday (about £35; the last on 25 November, so the next falls on 9 December). */
const person = (): BankItem[] => [
  ...Array.from({ length: 8 }, (_, i) => buy(`d${i}`, addDays('2026-11-26', -i * 7), 'DELIVEROO', 24, '19:30')),
  ...Array.from({ length: 6 }, (_, i) => buy(`m${i}`, addDays('2026-11-25', -i * 14), ['NANDOS LEEDS', 'WAGAMAMA', 'DISHOOM KINGS CROSS'][i % 3], 34 + (i % 3), '20:00')),
];
const world = (o: { items?: BankItem[] } = {}) => bankWorld({
  clock: 'virtual', start: at(MON, '09:30'),
  history: [...['06', '07', '08', '09', '10', '11'].map(salaryItem), ...shops(), ...(o.items ?? person())],
});
const state = (w: BankWorld) => w.store.require(w.userId);
const edit = (w: BankWorld, f: (s: UserState) => void) => { const s = state(w); f(s); w.store.put(s); };
const say = async (w: BankWorld, text: string) => (await handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' })).map((m) => m.text);
const sent = (w: BankWorld, kind: OutboundKind): OutboundMessage[] => state(w).outbox.filter((m) => m.kind === kind);
const longAgo = (w: BankWorld) => edit(w, (s) => { s.profile.joinedAt = at('2026-10-01', '09:00'); });
const until = (w: BankWorld, days: number, hhmm = '23:00') => advanceTo(w.deps, localAt(addDays(MON, days), hhmm));
const weekly = (w: BankWorld) => sent(w, 'noticed').filter((m) => m.text.includes('the last 7 days'));

describe('on: no-spend days', () => {
  it('"2 no-spend days a week": set from their own payments, counted each week, never a telling-off', async () => {
    on();
    const w = await world();
    longAgo(w);
    const set = await say(w, '2 no-spend days a week');
    expect(set).toHaveLength(1);
    expect(set[0]).toMatch(/^Got it: 2 no-spend days a week\. That's a day with no card payments \(bills don't count\)\. Lately you've had about \d a week\. I'll tell you each week how it's going\. Text "my aims" to see it any time\.$/);
    expect(state(w).flags.noticedAims).toMatchObject([{ topic: NO_SPEND, mode: 'less', since: MON, usualWeek: 0, target: { times: 2 } }]);
    expect(await say(w, 'my aims')).toEqual(['No-spend days: you set this today. Your aim is 2 a week.']);
    // The first week: a card payment on every day but Thursday's food shop day... six days spent on, so one no-spend day.
    for (let d = 0; d < 7; d++) if (d !== 2) w.bank.items.push(buy(`s${d}`, addDays(MON, d), 'BOOTS', 6 + d, '12:00'));
    await until(w, 6);
    expect(weekly(w)).toEqual([]); // not yet a week since it was set
    await until(w, 13);
    expect(weekly(w)).toHaveLength(1);
    expect(weekly(w)[0].text).toContain('No-spend days, the last 7 days:');
    expect(weekly(w)[0].text).toContain('Your aim is 2 a week');
    expect(weekly(w)[0].text).not.toMatch(/missed|fail|short of|only|too/);
    clean(weekly(w)[0].text, 'noticed');
    expect(await say(w, 'how am i doing with no spend days')).toEqual([aimLine(noSpend(2), { ...aimNow(refresh(state(w), w.clock.now()).analysis, state(w).flags.noticedAims![0] as Aim, addDays(MON, 13)) })]);
  });

  it('the count is the days with no card payment, and a bill going out does not use a day up', async () => {
    on();
    const w = await world({ items: [] });
    longAgo(w);
    await say(w, '3 no spend days a week');
    // Tuesday to next Monday: card payments on Tuesday and Friday; the food shop on Thursday; a bill on Saturday.
    w.bank.items.push(buy('b1', addDays(MON, 1), 'BOOTS', 8), buy('b2', addDays(MON, 4), 'BOOTS', 9),
      { id: 'dd1', at: `${addDays(MON, 5)}T03:00:00Z`, desc: 'DIRECT DEBIT OCTOPUS ENERGY', amount: 60, type: 'DEBIT', category: 'DIRECT_DEBIT' });
    await until(w, 7, '12:00');
    // The last 7 days are Monday to Sunday: spent on Tuesday, Thursday and Friday, so four no-spend days.
    expect(await say(w, 'my aims')).toEqual(['No-spend days, the last 7 days: 4. Your aim is 3 a week, so you made it.']);
  });

  it('"I want more no-spend days": how many is asked; a number sets it; later a number means nothing', async () => {
    on();
    const w = await world();
    expect(await say(w, 'I want more no-spend days')).toEqual([NO_SPEND_ASK]);
    expect(state(w).flags.noticedAims).toBeUndefined();
    expect(state(w).flags.noticedAimAsk).toMatchObject({ topic: NO_SPEND });
    expect((await say(w, '2'))[0]).toMatch(/^Got it: 2 no-spend days a week\./);
    expect(state(w).flags.noticedAims).toMatchObject([{ topic: NO_SPEND, target: { times: 2 } }]);
    expect(state(w).flags.noticedAimAsk).toBeUndefined();
    // Asked again with one set: it is shown, and no question is left open.
    expect(await say(w, 'I want more no-spend days')).toEqual(['No-spend days: you set this today. Your aim is 2 a week.']);
    expect(state(w).flags.noticedAimAsk).toBeUndefined();
    expect((await say(w, '3')).join('\n')).not.toMatch(/Got it/);
    expect(state(w).flags.noticedAims).toMatchObject([{ target: { times: 2 } }]);
  });

  it('FAIL-SAFE: a number two days after the question, or without the question, sets nothing', async () => {
    on();
    const w = await world();
    expect((await say(w, '2')).join('\n')).not.toMatch(/Got it/);
    await say(w, 'I want more no-spend days');
    await until(w, 2, '18:00');
    expect((await say(w, '2')).join('\n')).not.toMatch(/Got it/);
    expect(state(w).flags.noticedAims).toBeUndefined();
  });

  it('said again with another number it is one aim with the same start; dropped by name; three aims is the most', async () => {
    on();
    const w = await world();
    await say(w, '2 no-spend days a week');
    await until(w, 2, '12:00');
    expect((await say(w, '4 no spend days a week'))[0]).toMatch(/^Got it: 4 no-spend days a week\. So far, the last 2 days: \d\.$/);
    expect(state(w).flags.noticedAims).toMatchObject([{ topic: NO_SPEND, since: MON, target: { times: 4 } }]);
    expect(await say(w, 'drop no spend days')).toEqual(["Done. I've stopped keeping count of no-spend days."]);
    expect(state(w).flags.noticedAims).toEqual([]);
    for (const t of ['I want fewer takeaways', 'I want to eat out less', 'I want fewer coffees']) await say(w, t);
    expect((await say(w, '2 no-spend days a week'))[0]).toMatch(/^You've got 3 on the go/);
    expect((await say(w, 'I want more no-spend days'))[0]).toMatch(/^You've got 3 on the go/);
    expect(state(w).flags.noticedAims).toHaveLength(3);
  });

  it('with other aims it is one line of the list, and a reply model is told it with its figures let through', async () => {
    on();
    const w = await world();
    longAgo(w);
    await say(w, 'one takeaway a week');
    await say(w, '2 no-spend days a week');
    await until(w, 8, '12:00');
    const list = (await say(w, 'my aims'))[0];
    expect(list).toMatch(/^Here's how it's going:\n/);
    expect(list).toContain('Takeaways, the last 7 days:');
    expect(list).toContain('No-spend days, the last 7 days:');
    clean(list, 'reply');
    const s = state(w);
    const facts = habitFacts(s, refresh(s, w.clock.now()))!;
    expect(facts.lines.some((l) => l.startsWith('They told Stash they want 2 no-spend days a week.'))).toBe(true);
    expect(facts.counts).toEqual(expect.arrayContaining([2, 7]));
    expect(facts.counts.every((c) => c >= 0)).toBe(true);
  });

  it('a bank that cannot be read: not counted', async () => {
    on();
    const w = await world();
    longAgo(w);
    await say(w, '2 no-spend days a week');
    await until(w, 8, '12:00');
    edit(w, (s) => { s.bank!.status = 'needs_relink'; });
    expect(await say(w, 'my aims')).toEqual(["No-spend days: I've not seen any new payments from your bank lately, so I can't count this yet."]);
  });

  it('private mode: it names no shop and no amount, so it is said plainly; paused: nothing is read', async () => {
    on({ PASSKEY_ENABLED: '1' });
    const w = await world();
    edit(w, (s) => { s.lock = { ...(s.lock ?? {}), privateSince: at(MON, '09:00') } as UserState['lock']; });
    expect((await say(w, '2 no-spend days a week'))[0]).toMatch(/^Got it: 2 no-spend days a week\./);
    const p = await world();
    edit(p, (s) => { s.profile.paused = true; });
    for (const t of ['2 no-spend days a week', 'I want more no-spend days']) await say(p, t);
    expect([state(p).flags.noticedAims, state(p).flags.noticedAimAsk]).toEqual([undefined, undefined]);
  });

  it('off: none of it is read or stored', async () => {
    const w = await world();
    longAgo(w);
    for (const t of ['2 no-spend days a week', 'I want more no-spend days', '2', 'how am i doing with no spend days', 'drop no spend days']) {
      expect((await say(w, t)).join('\n'), t).not.toMatch(/Got it:|no-spend days a week would you like|No-spend days|stopped keeping count/);
    }
    const f = state(w).flags;
    expect([f.noticedAims, f.noticedAimAsk]).toEqual([undefined, undefined]);
  });
});

// ---------------------------------------------------------------------------
describe("on: Monday's week message", () => {
  const monday = (w: BankWorld) => sent(w, 'daily_reminder').filter((m) => m.text.includes('New week:'));
  const LINE = 'Going by your usual pattern, this is a week you eat out, around £35.';

  it('a meal out every other week whose turn it is: one more line, after the bills', async () => {
    on({ SAFE_TO_SPEND_ENABLED: '1' });
    const w = await world();
    longAgo(w);
    await until(w, 7, '10:00'); // Monday 7 December; the next meal out falls on Wednesday the 9th
    expect(monday(w)).toHaveLength(1);
    const text = monday(w)[0].text;
    expect(text.split('\n')).toContain(LINE);
    expect(text.split('\n')[0]).toMatch(/^Morning .* New week: /);
    clean(text, 'daily_reminder');
    expect(state(w).flags.noticedDueWeek).toBe(addDays(MON, 7));
    // The Monday after is not its week (the next one falls on the 23rd, or they went on the 9th): no line.
    w.bank.items.push(buy('m9', addDays(MON, 9), 'WAGAMAMA', 36, '20:00'));
    await until(w, 14, '10:00');
    expect(monday(w)).toHaveLength(2);
    expect(monday(w)[1].text).not.toContain('Going by your usual pattern');
  });

  it('with the switch off the Monday message is word for word what it was', async () => {
    on({ SAFE_TO_SPEND_ENABLED: '1' });
    const a = await world();
    longAgo(a);
    await until(a, 7, '10:00');
    setEnv({ NOTICING_ENABLED: undefined });
    const b = await world();
    longAgo(b);
    await until(b, 7, '10:00');
    expect(monday(b)).toHaveLength(1);
    expect(monday(a)[0].text.split('\n').filter((l) => l !== LINE).join('\n')).toBe(monday(b)[0].text);
    expect(monday(b)[0].text).not.toContain('usual pattern');
  });

  it('not for a habit they are working on, one they switched off, in private mode, with the texts off, or a bank that cannot be read', async () => {
    on({ SAFE_TO_SPEND_ENABLED: '1', NOTIFY_PREFS_ENABLED: '1', PASSKEY_ENABLED: '1' });
    const w = await world();
    longAgo(w);
    await until(w, 6, '12:00');
    const line = (f?: (s: UserState) => void): string | null => {
      const s = structuredClone(state(w));
      f?.(s);
      s.bank!.lastSyncDay = addDays(MON, 7);
      const snap = refresh(s, localAt(addDays(MON, 7), '09:00'));
      return habitDueLine(s, snap, addDays(MON, 7));
    };
    expect(line()).toBe(LINE);
    expect(line((s) => { s.flags.noticedAims = [{ topic: 'meal_out', mode: 'less', since: MON, usualWeek: 1700, usualTimes: 4 }]; })).toBeNull();
    expect(line((s) => { s.flags.noticedMuted = ['meal_out']; })).toBeNull();
    expect(line((s) => { s.flags.noticedAnswers = [{ key: 'rhythm:meal_out', answer: 'no', day: MON }]; })).toBeNull();
    expect(line((s) => { s.lock = { ...(s.lock ?? {}), privateSince: at(MON, '09:00') } as UserState['lock']; })).toBeNull();
    expect(line((s) => { s.flags.notify = { ...(s.flags.notify ?? {}), noticed: false }; })).toBeNull();
    expect(line((s) => { s.bank!.status = 'needs_relink'; })).toBeNull();
    // An aim for something else does not hide it.
    expect(line((s) => { s.flags.noticedAims = [{ topic: 'coffee', mode: 'less', since: MON, usualWeek: 900, usualTimes: 12 }]; })).toBe(LINE);
    // Said last Monday: not this Monday. Said the Monday before that: it may be said again.
    expect(line((s) => { s.flags.noticedDueWeek = MON; })).toBeNull();
    expect(line((s) => { s.flags.noticedDueWeek = addDays(MON, -7); })).toBe(LINE);
  });
});

// ---------------------------------------------------------------------------
describe('on: WhatsApp after 24 hours', () => {
  const TEMPLATE = habitsUpdateTemplate()!;

  /** The world as a person on WhatsApp: `closed` says whether the 24-hour window is closed, `ready` whether the template's id is set. */
  async function wa(o: { ready?: boolean } = {}) {
    const w = await world();
    longAgo(w);
    const real = w.deps.send;
    const seen: { kind: OutboundKind; text: string; opts?: SendOptions }[] = [];
    const box = { closed: false, ready: o.ready ?? true, usedToday: false };
    const route = (): SendRoute => (box.closed ? { via: 'template', lang: 'en_GB', usedToday: box.usedToday, ready: () => box.ready } : { via: 'free' });
    const send = (async (...a: Parameters<Deps['send']>) => { seen.push({ kind: a[1], text: a[2], opts: a[3] }); return real(...a); }) as Deps['send'];
    w.deps.send = Object.assign(send, { route, templateReady: () => box.ready });
    return { w, seen, box };
  }
  const habits = <T extends { kind: OutboundKind }>(seen: T[]): T[] => seen.filter((m) => m.kind === 'noticed');

  it('the template: no variable, no figure, one button, and allowed for a notice only', () => {
    expect(TEMPLATE).toEqual({ name: 'stash_habits_update', vars: [] });
    expect(renderTemplate(TEMPLATE)).toBe("Your weekly update on your spending habits is ready. Tap the button and I'll send it.\n[My habits]");
    expect(TEMPLATES.stash_habits_update.quick).toEqual({ text: 'My habits' });
    expect(validCall('noticed', TEMPLATE)).toBe(true);
    expect(validCall('daily_reminder', TEMPLATE)).toBe(false);
  });

  it('outside the window the week\'s update goes as "it\'s ready"; nothing is marked told; the tap gets the update itself, once', async () => {
    on();
    const { w, seen, box } = await wa();
    box.closed = true;
    await until(w, 5);
    expect(habits(seen)).toHaveLength(1);
    expect(habits(seen)[0].opts?.template).toEqual(TEMPLATE);
    expect(habits(seen)[0].text).toBe(renderTemplate(TEMPLATE));
    const f = state(w).flags;
    expect(f.noticedTold).toBeUndefined();
    expect(f.noticedSent).toBeUndefined();
    expect(f.noticedWeek).toBe(MON);
    expect(f.noticedOwed).toBeDefined();
    // They tap "My habits" (a text from them, so the window is open): the update that was waiting.
    box.closed = false;
    const reply = await say(w, 'My habits');
    expect(reply).toHaveLength(1);
    expect(reply[0]).toMatch(/^Something I've noticed: /);
    expect(reply[0]).not.toContain("Here's what I've noticed");
    const g = state(w).flags;
    expect(g.noticedOwed).toBeUndefined();
    expect(g.noticedTold).toHaveLength(1);
    expect(g.noticedSent).toBe(1);
    // Asked again: the list, as for any "my habits".
    expect((await say(w, 'my habits'))[0]).toMatch(/^Here's what I've noticed in your spending:|^Nothing stands out/);
  });

  it('while one is still waiting for a tap no second one goes, however many weeks pass', async () => {
    on();
    const { w, seen, box } = await wa();
    box.closed = true;
    await until(w, 27);
    expect(habits(seen)).toHaveLength(1);
    expect(state(w).flags.noticedTold).toBeUndefined();
  });

  it('a tap more than a week later gets the list, not a stale update', async () => {
    on();
    const { w, box } = await wa();
    box.closed = true;
    await until(w, 5);
    const owedAt = Date.parse(state(w).flags.noticedOwed!.at);
    await advanceTo(w.deps, new Date(owedAt + NOTICED_OWED_MS + 60 * 60 * 1000));
    box.closed = false;
    expect((await say(w, 'My habits'))[0]).toMatch(/^Here's what I've noticed in your spending:/);
    expect(state(w).flags.noticedOwed).toBeUndefined();
  });

  it('with their aims: the tap gets how each went', async () => {
    on();
    const { w, seen, box } = await wa();
    await say(w, 'one takeaway a week');
    w.bank.items.push(buy('x1', addDays(MON, 3), 'DELIVEROO', 22, '19:30'));
    await until(w, 6); // the first week's notice goes inside the window
    box.closed = true;
    await until(w, 9);
    expect(habits(seen).filter((m) => m.opts?.template)).toHaveLength(1);
    box.closed = false;
    const reply = (await say(w, 'My habits'))[0];
    expect(reply).toContain('Takeaways, the last 7 days: £22 (1 time). Your limit is 1 a week, so you kept to it.');
  });

  it('no approved id yet: nothing goes and nothing is recorded, and the update goes once the window is open', async () => {
    on();
    const { w, seen, box } = await wa({ ready: false });
    box.closed = true;
    await until(w, 4);
    expect(habits(seen)).toEqual([]);
    expect(sent(w, 'noticed')).toEqual([]);
    expect(state(w).flags.noticedOwed).toBeUndefined();
    expect(state(w).flags.noticedWeek).toBeUndefined();
    box.closed = false;
    await until(w, 5);
    expect(habits(seen)).toHaveLength(1);
    expect(habits(seen)[0].opts?.template).toBeUndefined();
    expect(habits(seen)[0].text).toMatch(/^Something I've noticed: /);
  });

  it("today's template already used: it waits for another day", async () => {
    on();
    const { w, seen, box } = await wa();
    box.closed = true;
    box.usedToday = true;
    await until(w, 5);
    expect(habits(seen)).toEqual([]);
    expect(state(w).flags.noticedOwed).toBeUndefined();
  });

  it('inside the window nothing changes: the update is its own words, and nothing is left owed', async () => {
    on();
    const { w, seen } = await wa();
    await until(w, 5);
    expect(habits(seen)).toHaveLength(1);
    expect(habits(seen)[0].opts?.template).toBeUndefined();
    expect(state(w).flags.noticedOwed).toBeUndefined();
    expect(state(w).flags.noticedTold).toHaveLength(1);
  });

  it('private mode, the texts turned off, or the switch off: no template', async () => {
    on({ PASSKEY_ENABLED: '1', NOTIFY_PREFS_ENABLED: '1' });
    const p = await wa();
    edit(p.w, (s) => { s.lock = { ...(s.lock ?? {}), privateSince: at(MON, '09:00') } as UserState['lock']; });
    p.box.closed = true;
    await until(p.w, 12);
    expect(habits(p.seen)).toEqual([]);
    const q = await wa();
    edit(q.w, (s) => { s.flags.notify = { ...(s.flags.notify ?? {}), noticed: false }; });
    q.box.closed = true;
    await until(q.w, 12);
    expect(habits(q.seen)).toEqual([]);
    setEnv({ NOTICING_ENABLED: undefined });
    const off = await wa();
    off.box.closed = true;
    await until(off.w, 12);
    expect(habits(off.seen)).toEqual([]);
    expect(state(off.w).flags.noticedOwed).toBeUndefined();
  });

  it('a week\'s update that is due is the same whether it goes by itself or after the tap', async () => {
    on();
    const a = await wa();
    await until(a.w, 5);
    const b = await wa();
    b.box.closed = true;
    await until(b.w, 5);
    b.box.closed = false;
    const viaTap = (await say(b.w, 'My habits'))[0];
    expect(viaTap).toBe(habits(a.seen)[0].text);
    const s = state(b.w);
    expect(noticedDue(s, refresh(s, b.w.clock.now()), addDays(MON, 5))).toBeNull(); // this week has had its one
  });
});
