// Owner, 5 Dec 2026 (NOTICING_ENABLED=1), third round: "do those things you haven't done, extensively test them, cover different use
// cases and parameters and see how it works".
//
//   - a weekly limit ("one takeaway a week", "limit coffee to £10 a week"); a number that could be pounds or a count is ASKED;
//   - an aim for one shop they pay at ("I want to spend less at Amazon");
//   - a habit to START ("I want to cook at home more"): proposed as less of something and ASKED, a yes sets it;
//   - a subject they do not want to hear about ("stop telling me about coffee");
//   - a subscription or bill whose price went up;
//   - nothing is counted, and nothing goes by itself, while the bank cannot be read.
//
// With the switch off every message and stored field is exactly as before. Every bank call goes through the fake bank; clocks are the
// virtual clock.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDays, localAt } from '../src/clock';
import { handleInbound } from '../src/brain/router';
import { advanceTo } from '../src/scheduler/scheduler';
import { checkMessage } from '../src/copy/format';
import { NOTICE_THRESHOLDS, detectNotices, noticeAmounts, noticeSubject, type Notice } from '../src/brain/noticing';
import { NOTICED_ANSWER_MS, bankReadable, habitFacts, noticedDue, noticesFor } from '../src/brain/noticingTurn';
import { AIM_BARE_COUNT_MAX, AIM_TIMES_MAX, muteSubject, readAim, sameShop, shopAimed } from '../src/brain/aims';
import { AIMS_NONE, PROPOSE_MARK, PROPOSE_NO, aimFact, aimLine, aimPropose, aimSet, aimsList, limitUnclear, muted, noticeFact, noticeLine, noticeText, unmuted } from '../src/copy/noticing';
import { moneyFacts } from '../src/brain/openChat';
import { refresh } from '../src/brain/context';
import type { Analysis, Obligation, OutboundKind, OutboundMessage, Txn, TxnType, UserState } from '../src/types';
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
  entries.map(([date, pounds]) => { n += 1; return { id: `m${n}`, date, amount: -Math.round(pounds * 100), description, type: 'card' as TxnType, category: 'Food' as Txn['category'], ...more }; });
const old = (): Txn[] => rows('TESCO STORES', [['2026-05-10', 22]]);
const analysis = (txns: Txn[], more: Partial<Analysis> = {}): Analysis =>
  ({ asOf: AS_OF, historyDays: 200, txns, incomes: [], obligations: [], spending: [], questions: [], rules: [], ...more });
const clean = (text: string, kind: OutboundKind = 'reply', questions = 0) => {
  expect(checkMessage(text, kind), text).toEqual([]);
  expect(text).not.toMatch(/[—–]/);
  expect(text.split('?').length - 1, text).toBe(questions);
};

// ---------------------------------------------------------------------------
describe('a weekly limit: how it is read', () => {
  it('a count, in the ways people say it', () => {
    for (const [t, topic, times] of [
      ['one takeaway a week', 'takeaway', 1], ['a takeaway a week', 'takeaway', 1], ['I want only 2 coffees a week', 'coffee', 2], ['no more than one takeaway a week', 'takeaway', 1],
      ['limit takeaways to one a week', 'takeaway', 1], ['limit my takeaways to 2 a week', 'takeaway', 2], ['keep takeaways down to one a week', 'takeaway', 1],
      ['hold taxis to 3 a week', 'taxis', 3], ['limit coffee shops to 10 times a week', 'coffee', 10], ['i want one meal out a week', 'meal_out', 1],
      ["let's say 2 takeaways a week", 'takeaway', 2], ['we should have one takeaway a week', 'takeaway', 1], ['I want to eat out once a week', 'meal_out', 1],
      ['get a takeaway once a week', 'takeaway', 1], ['takeaways twice a week at most', 'takeaway', 2], ['coffee 3 times a week', 'coffee', 3],
      ['I want to go to Costa once a week', 'coffee', 1], ['two nights out a week', 'entertainment', 2], ['One takeaway per week.', 'takeaway', 1], ['max 2 ubers each week', 'taxis', 2],
    ] as const) expect(readAim(t), t).toMatchObject({ kind: 'set', topic, mode: 'less', target: { times } });
  });

  it('an amount, in the ways people say it', () => {
    for (const [t, topic, amount] of [
      ['limit takeaways to £20 a week', 'takeaway', 2000], ['keep coffee under 10 pounds a week', 'coffee', 1000], ['max £20 a week on takeaways', 'takeaway', 2000],
      ['spend no more than 15 a week on coffee', 'coffee', 1500], ['£15 a week on coffee', 'coffee', 1500], ['i have to limit eating out to £40 a week', 'meal_out', 4000],
      ['cap my shopping at 50 quid a week', 'shopping', 5000], ['limit coffee to £7.50 a week', 'coffee', 750], ['I want to spend less than £30 a week on eating out', 'meal_out', 3000],
      ['limit groceries to £60 a week', 'groceries', 6000], ['limit takeaways to ₦20,000 a week', 'takeaway', 2_000_000], ['keep taxis below $25 per week', 'taxis', 2500],
    ] as const) expect(readAim(t), t).toMatchObject({ kind: 'set', topic, mode: 'less', target: { amount } });
  });

  it('a number that could be pounds or a count is not guessed', () => {
    expect(readAim('limit coffee to 10 a week')).toMatchObject({ kind: 'unclear', topic: 'coffee', n: 10 });
    expect(readAim('5 a week on coffee')).toMatchObject({ kind: 'unclear', topic: 'coffee', n: 5 });
    // (Up to seven with "limit … to" is a count; with "times" it always is; with a sign or "on" and a bigger number it is money.)
    expect(readAim(`limit coffee to ${AIM_BARE_COUNT_MAX} a week`)).toMatchObject({ kind: 'set', target: { times: AIM_BARE_COUNT_MAX } });
    expect(readAim(`limit coffee to ${AIM_BARE_COUNT_MAX + 1} a week`)).toMatchObject({ kind: 'unclear', n: AIM_BARE_COUNT_MAX + 1 });
    const ask = limitUnclear({ topic: 'coffee' }, 10);
    expect(ask).toBe('Is that £10 a week or 10 times a week? Tell me like "limit coffee shops to £10 a week" or "limit coffee shops to 10 times a week".');
    clean(ask, 'reply', 1);
    // Both ways it offers are read.
    expect(readAim('limit coffee shops to £10 a week')).toMatchObject({ kind: 'set', topic: 'coffee', target: { amount: 1000 } });
    expect(readAim('limit coffee shops to 10 times a week')).toMatchObject({ kind: 'set', topic: 'coffee', target: { times: 10 } });
  });

  it('FAIL-SAFE: a fact about themselves, a silly number, saving, or something else a week is not a limit', () => {
    for (const t of [
      'I have one takeaway a week', 'i get 2 coffees a week', 'i eat out once a week', 'i spend £20 a week on coffee', 'we get a takeaway every week',
      `limit coffee to ${AIM_TIMES_MAX + 9} times a week`, 'limit takeaways to £0 a week', 'limit takeaways to 0 a week', 'twenty takeaways a week',
      'i want to save £20 a week', 'save £20 a week on takeaways', 'i get paid once a week', 'remind me once a week', 'text me once a week', 'check in twice a week',
      'one takeaway a month', 'limit takeaways to £20', '£20 a week',
    ]) { const r = readAim(t); expect(r === null || !('topic' in r), t).toBe(true); }
    // (Words that could be a shop's name stay with what read them before unless the person pays at a shop of that name: below.)
    for (const t of ['I have one takeaway a week', 'i eat out once a week', 'i want to save £20 a week', 'limit takeaways to £0 a week', 'one takeaway a month']) expect(readAim(t), t).toBeNull();
  });

  it('every kind of spending can be limited, said less of, stopped, asked about, dropped and switched off', () => {
    const said: Record<string, string> = { takeaway: 'takeaways', meal_out: 'eating out', coffee: 'coffee', taxis: 'taxis', shopping: 'shopping', entertainment: 'nights out', groceries: 'groceries' };
    for (const [topic, words] of Object.entries(said)) {
      expect(readAim(`limit ${words} to £25 a week`), words).toMatchObject({ kind: 'set', topic, target: { amount: 2500 } });
      expect(readAim(`limit ${words} to 2 a week`), words).toMatchObject({ kind: 'set', topic, target: { times: 2 } });
      expect(readAim(`max £25 a week on ${words}`), words).toMatchObject({ kind: 'set', topic, target: { amount: 2500 } });
      expect(readAim(`I want to cut down on ${words}`), words).toMatchObject({ kind: 'set', topic, mode: 'less' });
      expect(readAim(`no more ${words}`), words).toMatchObject({ kind: 'set', topic, mode: topic === 'groceries' ? 'less' : 'stop' });
      expect(readAim(`how am i doing with ${words}`), words).toMatchObject({ kind: 'progress', topic });
      expect(readAim(`drop ${words}`), words).toMatchObject({ kind: 'drop', topic });
      expect(readAim(`stop telling me about ${words}`), words).toMatchObject({ kind: 'mute', subject: topic, on: true });
      expect(readAim(`tell me about ${words} again`), words).toMatchObject({ kind: 'mute', subject: topic, on: false });
    }
  });
});

// ---------------------------------------------------------------------------
describe('a shop, a subject to leave out, a habit to start: how they are read', () => {
  it('a shop is only words until the person is seen paying there', () => {
    expect(readAim('I want to spend less at Amazon')).toEqual({ kind: 'set', words: 'amazon', mode: 'less' });
    expect(readAim('no more Greggs')).toEqual({ kind: 'set', words: 'greggs', mode: 'stop' });
    expect(readAim('one Greggs a week')).toEqual({ kind: 'set', words: 'greggs', mode: 'less', target: { times: 1 } });
    expect(readAim('max £10 a week at Greggs')).toEqual({ kind: 'set', words: 'greggs', mode: 'less', target: { amount: 1000 } });
    const a = analysis([...old(), ...rows('AMAZON.CO.UK', [['2026-11-20', 18], ['2026-11-28', 22]], { category: 'Shopping' }), ...rows('GREGGS', [['2026-07-01', 4]])]);
    // "amazon" is the start of the bank's own name for it.
    expect(shopAimed(a, 'amazon', AS_OF)).toEqual({ topic: 'shop:AMAZON.CO.UK', shop: 'Amazon.co.uk' });
    // Greggs was five months ago: not a shop they pay at now.
    expect(shopAimed(a, 'greggs', AS_OF)).toBeNull();
    for (const w of ['smoking', 'the reminders', 'my sister', 'netflix', 'it', '']) expect(shopAimed(a, w, AS_OF), w).toBeNull();
    expect(sameShop('amazon', 'shop:AMAZON.CO.UK')).toBe(true);
    expect(sameShop('amazon', 'shop:AMAZONIA CAFE')).toBe(false);
    expect(sameShop('amazon', 'takeaway')).toBe(false);
  });

  it('FAIL-SAFE: a subscription, a bill, a transfer or a payment to a person is never a shop to aim at', () => {
    const a = analysis([
      ...old(),
      ...rows('NETFLIX.COM', [['2026-10-15', 12.99], ['2026-11-15', 12.99]], { category: 'Subscriptions' as Txn['category'] }),
      ...rows('DAVE', [['2026-11-10', 30], ['2026-11-20', 30]], { type: 'faster_payment' as TxnType }),
      ...rows('CORNER CAFE', [['2026-11-10', 6], ['2026-11-20', 6]], { cardProven: false }),
      ...rows('BRITISH GAS', [['2026-11-03', 80]], { category: 'Bills' as Txn['category'] }),
    ]);
    for (const w of ['netflix', 'dave', 'corner cafe', 'british gas']) expect(shopAimed(a, w, AS_OF), w).toBeNull();
  });

  it('a subject to leave out: a kind of spending, or a notice by its kind', () => {
    for (const [t, subject] of [
      ['stop telling me about coffee', 'coffee'], ["don't tell me about takeaways anymore", 'takeaway'], ['dont mention eating out', 'meal_out'],
      ['stop telling me about bank fees', 'charges'], ['stop telling me about my overdraft fees', 'charges'], ['stop reminding me about payday', 'after_pay'],
      ['stop telling me about weekends', 'big_day'], ['stop telling me about my biggest day', 'big_day'], ["don't mention price rises", 'price_up'],
      ["I don't want to hear about taxis", 'taxis'], ['no more texts about shopping', 'shopping'], ['please stop texting me about groceries', 'groceries'],
    ] as const) expect(readAim(t), t).toMatchObject({ kind: 'mute', subject, on: true });
    expect(readAim('tell me about bank fees again')).toMatchObject({ kind: 'mute', subject: 'charges', on: false });
    expect(readAim('you can tell me about coffee again')).toMatchObject({ kind: 'mute', subject: 'coffee', on: false });
    expect(muteSubject('the weather')).toBeNull();
    // Stopping every habit text is the notification choice, read elsewhere; "tell me about my week" is not an undo.
    for (const t of ['stop the habit texts', 'stop telling me', 'stop texting me', 'tell me about my week', 'tell me about coffee']) { const r = readAim(t); expect(r === null || r.kind !== 'mute' || r.subject === undefined, t).toBe(true); }
    for (const [subject, name] of [['coffee', 'coffee shops'], ['charges', 'bank fees'], ['after_pay', 'the week after payday'], ['big_day', 'your biggest spending day'], ['price_up', 'price rises']] as const) {
      clean(muted(name)); clean(unmuted(name));
      expect(muted(name)).toContain(`I won't bring up ${name} again.`);
      // The way to undo it that the message gives is read as the undo.
      const undo = /Text "([^"]+)" to undo/.exec(muted(name))?.[1] as string;
      expect(readAim(undo), undo).toMatchObject({ kind: 'mute', subject, on: false });
    }
  });

  it('a habit to start that shows up as less of something is proposed, never set', () => {
    for (const [t, topic] of [
      ['I want to cook at home more', 'takeaway'], ['i want to start cooking more', 'takeaway'], ['I need to cook for myself', 'takeaway'], ['start cooking at home', 'takeaway'],
      ['I should eat at home more', 'takeaway'], ['I want to start bringing lunch to work', 'meal_out'], ['i want to make my own lunch', 'meal_out'], ['help me take a packed lunch', 'meal_out'],
      ['I want to make coffee at home', 'coffee'], ['start making my own coffee at home', 'coffee'], ['i should bring my own coffee', 'coffee'],
    ] as const) expect(readAim(t), t).toEqual({ kind: 'propose', topic });
    // (Said as a fact, or with no wish in it, it is not one.)
    for (const t of ['cooking at home', 'i cook at home', 'i cooked at home tonight', 'i brought lunch to work', 'lunch', 'I want to start saving']) expect(readAim(t), t).toBeNull();
    for (const topic of ['takeaway', 'meal_out', 'coffee'] as const) { clean(aimPropose(topic), 'reply', 1); expect(aimPropose(topic).endsWith(PROPOSE_MARK)).toBe(true); }
    clean(PROPOSE_NO);
  });
});

// ---------------------------------------------------------------------------
describe('the words for a limit, a shop and a bank that cannot be read', () => {
  const base = { topic: 'takeaway', mode: 'less' as const, usualWeek: 2400, usualTimes: 8 };
  const count = { ...base, target: { times: 1 } };
  const amount = { ...base, target: { amount: 2000 } };
  const shop = { topic: 'shop:AMAZON.CO.UK', shop: 'Amazon.co.uk', mode: 'less' as const, usualWeek: 1500, usualTimes: 6 };

  it('a count limit: kept, gone over, and not yet a week', () => {
    expect(aimSet(count)).toBe('Got it: takeaways, 1 a week at most. Over the last 8 weeks takeaways came to about £24 a week (8 times in all). I\'ll tell you each week how it\'s going. Text "my aims" to see it any time.');
    expect(aimLine(count, { days: 7, total: 2400, times: 1 })).toBe('Takeaways, the last 7 days: £24 (1 time). Your limit is 1 a week, so you kept to it.');
    expect(aimLine(count, { days: 7, total: 0, times: 0 })).toBe('Takeaways, the last 7 days: nothing. Your limit is 1 a week, so you kept to it.');
    // Over: only the figures, never a telling-off.
    expect(aimLine(count, { days: 7, total: 4800, times: 2 })).toBe('Takeaways, the last 7 days: £48 (2 times). Your limit is 1 a week.');
    // Three days in and inside the limit: not yet said as kept (the week is not over).
    expect(aimLine(count, { days: 3, total: 0, times: 0 })).toBe('Takeaways, the last 3 days: nothing. Your limit is 1 a week.');
    expect(aimLine(count, { days: 1, total: 2400, times: 1 })).toBe('Takeaways, since yesterday: £24 (1 time). Your limit is 1 a week.');
    expect(aimLine(count, { days: 0, total: 0, times: 0 })).toBe('Takeaways: you set this today. Your limit is 1 a week.');
  });

  it('an amount limit: to the penny it was given in, and exactly at the limit is kept', () => {
    expect(aimLine(amount, { days: 7, total: 2000, times: 1 })).toBe('Takeaways, the last 7 days: £20 (1 time). Your limit is £20 a week, so you kept to it.');
    expect(aimLine(amount, { days: 7, total: 2001, times: 1 })).toBe('Takeaways, the last 7 days: £20 (1 time). Your limit is £20 a week.');
    expect(aimLine({ ...base, target: { amount: 750 } }, { days: 7, total: 700, times: 2 })).toBe('Takeaways, the last 7 days: £7 (2 times). Your limit is £7.50 a week, so you kept to it.');
    expect(aimSet({ ...base, target: { amount: 1250 } })).toContain('Got it: takeaways, £12.50 a week at most.');
  });

  it('one shop: named as the bank names it', () => {
    expect(aimSet(shop)).toBe('Got it: less at Amazon.co.uk. Over the last 8 weeks Amazon.co.uk came to about £15 a week (6 times in all). I\'ll tell you each week how it\'s going. Text "my aims" to see it any time.');
    expect(aimSet({ ...shop, mode: 'stop' })).toContain('Got it: nothing at Amazon.co.uk.');
    expect(aimLine(shop, { days: 7, total: 500, times: 1 })).toBe("Amazon.co.uk, the last 7 days: £5 (1 time). Before, it was about £15 a week, so that's about £10 kept.");
    expect(aimLine({ ...shop, target: { times: 1 } }, { days: 7, total: 500, times: 1 })).toBe('Amazon.co.uk, the last 7 days: £5 (1 time). Your limit is 1 a week, so you kept to it.');
  });

  it('a bank that cannot be read: not counted, and never said as kept', () => {
    for (const a of [base, count, amount, shop]) {
      const line = aimLine(a, { days: 7, total: 0, times: 0, stale: true });
      expect(line).toMatch(/: I've not seen any new payments from your bank lately, so I can't count this yet\.$/);
      expect(line).not.toMatch(/kept|nothing\./);
    }
  });

  it('every one of them is plain: no question, no dash, none of the words Stash never uses, and three fit one message', () => {
    const lines = [
      aimLine(count, { days: 7, total: 4800, times: 2 }), aimLine(amount, { days: 7, total: 2000, times: 1 }), aimLine(shop, { days: 7, total: 500, times: 1 }),
      aimLine(count, { days: 7, total: 0, times: 0, stale: true }),
    ];
    for (const t of [...lines, aimSet(count), aimSet(amount), aimSet(shop), aimFact(count, { days: 7, total: 2400, times: 1 }), AIMS_NONE]) clean(t);
    clean(aimsList(lines.slice(0, 3)), 'noticed');
  });
});

// ---------------------------------------------------------------------------
describe('a price that went up', () => {
  const MONTHS = ['2026-06-15', '2026-07-15', '2026-08-15', '2026-09-15', '2026-10-15', '2026-11-15'];
  const sub = (description: string, prices: number[], days: string[] = MONTHS): Txn[] =>
    rows(description, prices.map((p, i) => [days[i], p]), { category: 'Subscriptions' as Txn['category'] });
  const ob = (label: string, key: string, txns: Txn[], more: Partial<Obligation> = {}): Obligation => ({
    id: `o_${key}`, key, label, kind: 'subscription', category: 'Subscriptions' as Obligation['category'], cadence: 'monthly', amount: -txns[txns.length - 1].amount,
    weeklyEquivalent: 300, txnIds: txns.map((t) => t.id), confidence: 1, status: 'confirmed', counted: true, reasons: [], ...more,
  });
  const find = (txns: Txn[], o: Obligation, currency: 'GBP' | 'NGN' = 'GBP'): Notice[] =>
    detectNotices(analysis([...old(), ...txns], { obligations: [o] }), currency).filter((x) => x.kind === 'price_up');

  it('Netflix from £10.99 to £12.99: the old price, the new one, the month and what it is a year', () => {
    const txns = sub('NETFLIX.COM', [10.99, 10.99, 10.99, 10.99, 12.99, 12.99]);
    const [found] = find(txns, ob('Netflix', 'NETFLIX', txns));
    expect(found).toMatchObject({ kind: 'price_up', key: 'price_up:NETFLIX', name: 'Netflix', from: 1099, to: 1299, month: 10, yearly: 2400 });
    expect(noticeText(found)).toBe("Something I've noticed: Netflix went up from £10.99 to £12.99 a month in October. That's £24 more a year. Worth a look if you still use it.");
    expect(noticeLine(found)).toBe('Netflix went up from £10.99 to £12.99 a month.');
    expect(noticeFact(found)).toBe("Netflix went up from £10.99 to £12.99 a month in October. That's £24 more a year.");
    expect(noticeAmounts(found)).toEqual(expect.arrayContaining([1099, 1299, 2400]));
    expect(noticeSubject(found)).toBe('price_up');
    for (const t of [noticeText(found), noticeLine(found), noticeFact(found)]) clean(t, 'noticed');
  });

  it('a bill a company takes is said the same way', () => {
    const txns = sub('EE LIMITED', [22, 22, 22, 22, 24.5, 24.5]);
    expect(find(txns, ob('EE', 'EE', txns, { kind: 'bill' }))).toHaveLength(1);
  });

  it('FAIL-SAFE: one odd month, too few payments, a small or a huge change, a fall, or a rise long ago is not said', () => {
    const none = (prices: number[], days?: string[], more: Partial<Obligation> = {}) => {
      const txns = sub('NETFLIX.COM', prices, days);
      expect(find(txns, ob('Netflix', 'NETFLIX', txns, more)), JSON.stringify(prices)).toEqual([]);
    };
    none([10.99, 10.99, 10.99, 10.99, 10.99, 12.99]); // the new price paid once: could be one odd month
    none([10.99, 10.99, 10.99, 10.99, 14.99, 12.99]); // two different new prices
    none([10.99, 12.99, 12.99, 12.99, 12.99, 12.99]); // the old price paid once
    none([10.99, 12.99, 12.99]); // three payments in all
    none([10.99, 10.99, 10.99, 10.99, 11.2, 11.2]); // 21p: under what is worth a text
    none([10, 10, 10, 10, 10.2, 10.2]); // under 3%
    none([10, 10, 10, 10, 25, 25]); // more than double: a different plan, not a price rise
    none([12.99, 12.99, 12.99, 12.99, 10.99, 10.99]); // it went down
    none([10.99, 10.99, 10.99, 10.99, 12.99, 12.99], ['2025-12-15', '2026-01-15', '2026-02-15', '2026-03-15', '2026-04-15', '2026-05-15']); // the first new price was over 120 days ago
    none([10.99, 10.99, 10.99, 10.99, 12.99, 12.99], undefined, { status: 'excluded' });
    none([10.99, 10.99, 10.99, 10.99, 12.99, 12.99], undefined, { cadence: 'weekly' });
    none([10.99, 10.99, 10.99, 10.99, 12.99, 12.99], undefined, { kind: 'debt' });
    none([10.99, 10.99, 10.99, 10.99, 12.99, 12.99], undefined, { kind: 'housing' });
  });

  it("FAIL-SAFE: a person's name is never said: rent to a landlord that went up is not a price rise Stash names", () => {
    const txns = sub('J SMITH', [600, 600, 600, 600, 650, 650]);
    expect(find(txns, ob('J Smith', 'J SMITH', txns, { kind: 'bill' }))).toEqual([]);
    // (A name Stash does not know as a company is not said either: it could be anyone.)
    const unknown = sub('ACME WIDGETS', [20, 20, 20, 20, 25, 25]);
    expect(find(unknown, ob('Acme Widgets', 'ACME WIDGETS', unknown))).toEqual([]);
    // A gym is one, whatever it is called.
    const gym = sub('SOME LOCAL GYM', [20, 20, 20, 20, 25, 25]);
    expect(find(gym, ob('Some Local Gym', 'SOME LOCAL GYM', gym))).toMatchObject([{ name: 'Some Local Gym', from: 2000, to: 2500, yearly: 6000 }]);
  });

  it('naira: the least rise worth a text is the currency\'s own', () => {
    expect(NOTICE_THRESHOLDS.price_min.NGN).toBeGreaterThan(NOTICE_THRESHOLDS.price_min.GBP);
    const small = sub('NETFLIX.COM', [4400, 4400, 4400, 4400, 4900, 4900]); // ₦500 more
    expect(find(small, ob('Netflix', 'NETFLIX', small), 'NGN')).toEqual([]);
    const big = sub('NETFLIX.COM', [4400, 4400, 4400, 4400, 5500, 5500]); // ₦1,100 more
    expect(find(big, ob('Netflix', 'NETFLIX', big), 'NGN')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
describe('how often and what it comes to agree', () => {
  /** Roughly how many times a month each way of saying it means. */
  const PER_MONTH = { most_days: 20, twice_week: 8.6, weekly: 4.3, three_month: 3, fortnightly: 2.15, three_weekly: 1.43, monthly: 1 } as const;
  const visitsFrom = (gaps: number[]): string[] => { let d = '2026-12-03'; const out = [d]; for (const g of gaps) { d = addDays(d, -g); out.push(d); } return out; };

  it('a weekly takeaway with two breaks in it is said as what it averages, and the month figure is the two figures multiplied', () => {
    const days = visitsFrom([7, 7, 21, 7, 7, 21, 7]); // eight takeaways over 11 weeks: not "once a week"
    const [found] = detectNotices(analysis([...old(), ...rows('DELIVEROO', days.map((d) => [d, 15]))]), 'GBP').filter((x) => x.kind === 'rhythm');
    expect(found).toMatchObject({ kind: 'rhythm', key: 'rhythm:takeaway', every: 'fortnightly', typical: 1500 });
    if (found.kind !== 'rhythm') throw new Error('not a rhythm');
    // 8 visits over 77 days and one more gap (11 days): £15 x 8 / 88 x 30 = £40.
    expect(found.monthly).toBe(4000);
  });

  it('one dear visit does not move the month figure', () => {
    const days = visitsFrom([14, 14, 14, 14, 14]);
    const amounts = [35, 35, 150, 35, 35, 35];
    const [found] = detectNotices(analysis([...old(), ...rows('NANDOS LEEDS', days.map((d, i) => [d, amounts[i]]))]), 'GBP').filter((x) => x.kind === 'rhythm');
    expect(found).toMatchObject({ kind: 'rhythm', every: 'fortnightly', typical: 3500, monthly: 7500 });
  });

  it('across gaps, amounts, counts and breaks: whatever is said, the month figure is within reach of the two figures multiplied', () => {
    let said = 0;
    for (const gap of [1, 2, 3, 5, 7, 9, 10, 12, 14, 17, 21, 25, 30]) for (const pounds of [4, 9, 15, 24, 38, 60]) for (const count of [3, 4, 6, 8, 12]) for (const breakAt of [-1, 1, 2]) {
      if (gap * count > 115) continue;
      const gaps = Array.from({ length: count - 1 }, (_, i) => (i === breakAt ? gap * 3 : gap));
      if (gaps.reduce((a, b) => a + b, 0) > 115) continue;
      const days = visitsFrom(gaps);
      for (const n2 of detectNotices(analysis([...old(), ...rows('DELIVEROO', days.map((d, i) => [d, pounds + (i % 3)]))]), 'GBP')) {
        if (n2.kind !== 'rhythm') continue;
        said += 1;
        const implied = n2.typical * PER_MONTH[n2.every];
        const label = `gap ${gap}, £${pounds}, ${count} visits, break at ${breakAt}: ${n2.every}, ${n2.typical}, ${n2.monthly}`;
        expect(n2.monthly / implied, label).toBeGreaterThan(0.55);
        expect(n2.monthly / implied, label).toBeLessThan(1.7);
        expect(n2.yearly, label).toBe(n2.monthly * 12);
        expect(n2.monthly, label).toBeGreaterThanOrEqual(NOTICE_THRESHOLDS.month_min.GBP);
      }
    }
    expect(said).toBeGreaterThan(100);
  });
});

// ---------------------------------------------------------------------------
describe('fuel and fares are how they get about, not a habit', () => {
  it('a weekly fill-up or a train ticket most days is never a rhythm, small payments or the big day', () => {
    const tuesdays = Array.from({ length: 10 }, (_, i) => addDays('2026-12-01', -7 * i));
    const days = Array.from({ length: 20 }, (_, i) => addDays('2026-12-04', -2 * i));
    const found = detectNotices(analysis([
      ...old(),
      ...rows('SHELL 4412', tuesdays.map((d) => [d, 45]), { category: 'Transport' as Txn['category'] }),
      ...rows('TRAINLINE.COM', days.map((d) => [d, 6.4]), { category: 'Transport' as Txn['category'] }),
      ...rows('TFL TRAVEL CH', days.map((d) => [addDays(d, -1), 3.4]), { category: 'Transport' as Txn['category'] }),
    ]), 'GBP');
    expect(found.map((x) => x.key)).toEqual([]);
  });

  it('a taxi habit is still one', () => {
    const fridays = Array.from({ length: 8 }, (_, i) => addDays('2026-12-04', -7 * i));
    const found = detectNotices(analysis([...old(), ...rows('UBER TRIP', fridays.map((d) => [d, 14]), { category: 'Transport' as Txn['category'] })]), 'GBP');
    expect(found.map((x) => x.key)).toContain('rhythm:taxis');
  });
});

// ---------------------------------------------------------------------------
const MON = '2026-11-30';
const WED = addDays(MON, 2);
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const buy = (id: string, day: string, desc: string, pounds: number, hhmm = '13:00'): BankItem =>
  ({ id, at: `${day}T${hhmm}:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE' });
const salaryItem = (m: string): BankItem => ({ id: `p${m}`, at: `2026-${m}-28T09:00:00Z`, desc: 'BIGCORP LTD SALARY', amount: 2400, type: 'CREDIT', category: 'OTHER' });
/** A weekly food shop that carries on through December (the bank shows a payment only once its time has come), so the bank is never quiet. */
const shops = (): BankItem[] => Array.from({ length: 29 }, (_, i) => buy(`g${i}`, addDays('2026-12-31', -i * 7), 'TESCO STORES', 40, '17:00'));
/** A takeaway every Thursday (£24), a coffee every other day (£3.80), Amazon about every ten days, Netflix that went up in October. */
const person = (): BankItem[] => [
  ...Array.from({ length: 8 }, (_, i) => buy(`d${i}`, addDays('2026-11-26', -i * 7), 'DELIVEROO', 24, '19:30')),
  ...Array.from({ length: 12 }, (_, i) => buy(`c${i}`, addDays('2026-11-28', -i * 2), 'COSTA COFFEE', 3.8, '08:40')),
  ...Array.from({ length: 6 }, (_, i) => buy(`a${i}`, addDays('2026-11-25', -i * 10), 'AMAZON.CO.UK', 18 + i, '21:00')),
  ...['06', '07', '08', '09'].map((m, i) => buy(`nf${i}`, `2026-${m}-15`, 'NETFLIX.COM', 10.99, '03:00')),
  buy('nf4', '2026-10-15', 'NETFLIX.COM', 12.99, '03:00'), buy('nf5', '2026-11-15', 'NETFLIX.COM', 12.99, '03:00'),
];
const world = (o: { items?: BankItem[]; quiet?: boolean } = {}) => bankWorld({
  clock: 'virtual', start: at(MON, '09:30'),
  history: [...['06', '07', '08', '09', '10', '11'].map(salaryItem), ...(o.quiet ? shops().filter((i) => i.at < `${MON}T00:00:00Z`) : shops()), ...(o.items ?? person())],
});
const state = (w: BankWorld) => w.store.require(w.userId);
const edit = (w: BankWorld, f: (s: UserState) => void) => { const s = state(w); f(s); w.store.put(s); };
const say = async (w: BankWorld, text: string) => (await handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' })).map((m) => m.text);
const sent = (w: BankWorld, kind: OutboundKind): OutboundMessage[] => state(w).outbox.filter((m) => m.kind === kind);
const longAgo = (w: BankWorld) => edit(w, (s) => { s.profile.joinedAt = at('2026-10-01', '09:00'); });
const until = (w: BankWorld, days: number) => advanceTo(w.deps, localAt(addDays(MON, days), '23:00'));
const weekly = (w: BankWorld) => sent(w, 'noticed').filter((m) => m.text.includes('the last 7 days'));

describe('on: a weekly limit', () => {
  it('"one takeaway a week": two in the first week is only its figures, one in the second is kept', async () => {
    on();
    const w = await world();
    longAgo(w);
    expect(await say(w, 'one takeaway a week')).toEqual(['Got it: takeaways, 1 a week at most. Over the last 8 weeks takeaways came to about £24 a week (8 times in all). I\'ll tell you each week how it\'s going. Text "my aims" to see it any time.']);
    expect(state(w).flags.noticedAims).toEqual([{ topic: 'takeaway', mode: 'less', since: MON, usualWeek: 2400, usualTimes: 8, target: { times: 1 } }]);
    expect(await say(w, 'my aims')).toEqual(['Takeaways: you set this today. Your limit is 1 a week.']);
    w.bank.items.push(buy('x1', addDays(MON, 2), 'DELIVEROO', 22, '19:30'), buy('x2', addDays(MON, 5), 'DELIVEROO', 26, '19:30'), buy('x3', addDays(MON, 10), 'DELIVEROO', 21, '19:30'));
    await until(w, 6);
    expect(weekly(w)).toEqual([]); // not yet a week since it was set
    await until(w, 13);
    expect(weekly(w)).toHaveLength(1);
    expect(weekly(w)[0].text).toContain('Takeaways, the last 7 days: £48 (2 times). Your limit is 1 a week.');
    expect(weekly(w)[0].text).not.toMatch(/kept|over|too/);
    clean(weekly(w)[0].text, 'noticed');
    await until(w, 20);
    expect(weekly(w)).toHaveLength(2);
    expect(weekly(w)[1].text).toContain('Takeaways, the last 7 days: £21 (1 time). Your limit is 1 a week, so you kept to it.');
  });

  it('an amount, to the penny; said again with a new limit it is one aim with the same start', async () => {
    on();
    const w = await world();
    expect((await say(w, 'limit coffee to £7.50 a week'))[0]).toMatch(/^Got it: coffee shops, £7\.50 a week at most\. Over the last 8 weeks coffee shops came to about £\d+ a week \(\d+ times in all\)\./);
    expect(state(w).flags.noticedAims).toMatchObject([{ topic: 'coffee', mode: 'less', since: MON, target: { amount: 750 } }]);
    await until(w, 2);
    expect(await say(w, 'limit coffee to 3 a week')).toEqual(['Got it: coffee shops, 3 a week at most. So far, the last 2 days: nothing.']);
    expect(state(w).flags.noticedAims).toMatchObject([{ topic: 'coffee', since: MON, target: { times: 3 } }]);
    // Said again without a limit: the limit stays.
    await say(w, 'I want fewer coffees');
    expect(state(w).flags.noticedAims).toMatchObject([{ topic: 'coffee', target: { times: 3 } }]);
    expect(state(w).flags.noticedAims).toHaveLength(1);
  });

  it('"limit coffee to 10 a week": asked which it means, nothing set until they say', async () => {
    on();
    const w = await world();
    expect(await say(w, 'limit coffee to 10 a week')).toEqual(['Is that £10 a week or 10 times a week? Tell me like "limit coffee shops to £10 a week" or "limit coffee shops to 10 times a week".']);
    expect(state(w).flags.noticedAims).toBeUndefined();
    await say(w, 'limit coffee shops to £10 a week');
    expect(state(w).flags.noticedAims).toMatchObject([{ topic: 'coffee', target: { amount: 1000 } }]);
  });

  it('a reply model is told the limit, with its figure let through the number check', async () => {
    on();
    const w = await world();
    await say(w, 'max £20 a week on takeaways');
    await say(w, 'limit coffee to 3 a week');
    const s = state(w);
    const facts = moneyFacts(s, refresh(s, w.clock.now()), { ask: 'how do i spend less' });
    const lines = (facts.prompt.spendingHabits as { noticed: string[] }).noticed;
    expect(lines).toContain('They told Stash they want takeaways, £20 a week at most. Takeaways: you set this today. Your limit is £20 a week.');
    expect(facts.figures).toContain('£20 spent');
    expect(facts.counts).toContain('3 times');
  });
});

describe('on: one shop', () => {
  it('"I want to spend less at Amazon": found in their payments, counted each week, asked about and dropped by its short name', async () => {
    on();
    const w = await world();
    longAgo(w);
    expect((await say(w, 'I want to spend less at Amazon'))[0]).toMatch(/^Got it: less at Amazon\.co\.uk\. Over the last 8 weeks Amazon\.co\.uk came to about £\d+ a week \(\d times in all\)\./);
    expect(state(w).flags.noticedAims).toMatchObject([{ topic: 'shop:AMAZON.CO.UK', shop: 'Amazon.co.uk', mode: 'less', since: MON }]);
    w.bank.items.push(buy('ax', addDays(MON, 8), 'AMAZON.CO.UK', 9, '21:00'));
    await until(w, 13);
    expect(weekly(w)).toHaveLength(1);
    expect(weekly(w)[0].text).toMatch(/Amazon\.co\.uk, the last 7 days: £9 \(1 time\)\. Before, it was about £\d+ a week/);
    expect((await say(w, 'how am I doing at amazon'))[0]).toMatch(/^Amazon\.co\.uk, the last 7 days: /);
    expect(await say(w, 'drop amazon')).toEqual(["Done. I've stopped keeping count of Amazon.co.uk."]);
    expect(state(w).flags.noticedAims).toEqual([]);
  });

  it('FAIL-SAFE: a shop they do not pay at, a subscription, a habit Stash cannot see or a person gets the same reply as with the switch off', async () => {
    const texts = ['no more Greggs', 'stop netflix', 'I want to stop smoking', 'I want to spend less on my sister', 'stop telling me about dave', 'drop it', 'one pint a week', 'limit vaping to £10 a week'];
    const off = await world();
    const before: string[][] = [];
    for (const t of texts) before.push(await say(off, t));
    on();
    const w = await world();
    for (const [i, t] of texts.entries()) expect(await say(w, t), t).toEqual(before[i]);
    const f = state(w).flags;
    expect([f.noticedAims, f.noticedAimAsk, f.noticedMuted]).toEqual([undefined, undefined, undefined]);
  });
});

describe('on: a habit to start', () => {
  it('"I want to cook at home more": Stash says how it will show and asks; yes sets it', async () => {
    on();
    const w = await world();
    expect(await say(w, 'I want to cook at home more')).toEqual(['Good plan. The way that shows up in your money is fewer takeaways. Shall I keep count of that?']);
    expect(state(w).flags.noticedAims).toBeUndefined();
    expect(state(w).flags.noticedAimAsk).toMatchObject({ mode: 'less', topic: 'takeaway' });
    expect((await say(w, 'yes'))[0]).toMatch(/^Got it: fewer takeaways\. Over the last 8 weeks takeaways came to about £24 a week/);
    expect(state(w).flags.noticedAims).toMatchObject([{ topic: 'takeaway', mode: 'less', since: MON }]);
    expect(state(w).flags.noticedAimAsk).toBeUndefined();
    // Said again once it is being counted: how it is going, not a second question.
    expect(await say(w, 'I want to cook at home more')).toEqual(['Takeaways: you set this today. Before, it was about £24 a week.']);
  });

  it('no leaves it; a yes two days later, or after Stash asked something else, sets nothing', async () => {
    on();
    const w = await world();
    await say(w, 'I want to make coffee at home');
    expect(await say(w, 'no')).toEqual([PROPOSE_NO]);
    expect(state(w).flags.noticedAims).toBeUndefined();
    expect(state(w).flags.noticedAimAsk).toBeUndefined();
    await say(w, 'I want to start bringing lunch to work');
    edit(w, (s) => { s.flags.noticedAimAsk = { ...s.flags.noticedAimAsk!, at: new Date(w.clock.now().getTime() - NOTICED_ANSWER_MS - 60_000).toISOString() as never }; });
    await say(w, 'yes');
    expect(state(w).flags.noticedAims).toBeUndefined();
    // Another question from Stash in between: the yes is not ours.
    await say(w, 'I want to cook at home more');
    edit(w, (s) => { s.outbox.push({ ...s.outbox[s.outbox.length - 1], id: 'other', at: new Date(w.clock.now().getTime() + 1000).toISOString(), text: 'Was the £40 from Sam a gift?' } as OutboundMessage); });
    await say(w, 'yes');
    expect(state(w).flags.noticedAims).toBeUndefined();
  });
});

describe('on: "stop telling me about coffee"', () => {
  it('it is left out of the list, never sent by itself, never given to a reply model, and comes back when they say', async () => {
    on();
    const w = await world();
    longAgo(w);
    const s0 = state(w);
    const before = noticesFor(s0, refresh(s0, w.clock.now())).map(noticeSubject);
    expect(before).toEqual(expect.arrayContaining(['coffee', 'takeaway', 'price_up']));
    expect(await say(w, 'stop telling me about coffee')).toEqual(['Done. I won\'t bring up coffee shops again. Text "tell me about coffee shops again" to undo.']);
    expect(state(w).flags.noticedMuted).toEqual(['coffee']);
    const list = (await say(w, 'my habits')).join('\n');
    expect(list).not.toMatch(/coffee/i);
    expect(list).toMatch(/takeaway/);
    await say(w, 'stop telling me about price rises');
    await say(w, 'stop telling me about Amazon');
    expect(state(w).flags.noticedMuted).toEqual(['coffee', 'price_up', 'shop:AMAZON.CO.UK']);
    const s = state(w);
    const facts = habitFacts(s, refresh(s, w.clock.now()));
    expect((facts?.lines ?? []).join('\n')).not.toMatch(/coffee|Netflix|Amazon/i);
    await until(w, 27);
    expect(sent(w, 'noticed').map((m) => m.text).join('\n')).not.toMatch(/coffee|Netflix|Amazon/i);
    expect(await say(w, 'tell me about coffee shops again')).toEqual(["Done. I'll tell you about coffee shops again when I spot something."]);
    await say(w, 'tell me about amazon again');
    expect(state(w).flags.noticedMuted).toEqual(['price_up']);
    // An aim they set is theirs: muting the subject does not stop its count.
    await say(w, 'stop telling me about takeaways');
    expect((await say(w, 'I want fewer takeaways'))[0]).toMatch(/^Got it: fewer takeaways/);
    expect((await say(w, 'my aims'))[0]).toMatch(/^Takeaways: you set this today/);
  });
});

describe('on: a price that went up, from the bank', () => {
  it('Netflix that went up in October is on the list, and goes by itself in its turn', async () => {
    on();
    const w = await world();
    longAgo(w);
    const s = state(w);
    const all = noticesFor(s, refresh(s, w.clock.now()));
    expect(all.find((x) => x.kind === 'price_up')).toMatchObject({ name: 'Netflix', from: 1099, to: 1299, month: 10, yearly: 2400 });
    // The costliest go first: a £24-a-year rise is told by itself in a later week.
    await until(w, 27);
    const texts = sent(w, 'noticed').map((m) => m.text);
    expect(texts.some((t) => t.startsWith("Something I've noticed: Netflix went up from £10.99 to £12.99 a month in October. That's £24 more a year."))).toBe(true);
    // On request it is one line of the list.
    const other = await world();
    expect((await say(other, 'my habits')).join('\n')).toContain('Netflix went up from £10.99 to £12.99 a month.');
  });
});

describe('on: the bank cannot be read', () => {
  it('a bank that needs linking again: nothing by itself, and an aim is not counted or said as kept', async () => {
    on();
    const w = await world();
    longAgo(w);
    await say(w, 'I want fewer takeaways');
    await until(w, 8);
    const before = sent(w, 'noticed').length;
    edit(w, (s) => { s.bank!.status = 'needs_relink'; });
    const s = state(w);
    const snap = refresh(s, w.clock.now());
    expect(bankReadable(s, snap, snap.today)).toBe(false);
    expect(noticedDue(s, snap, addDays(MON, 9))).toBeNull();
    expect(await say(w, 'my aims')).toEqual(["Takeaways: I've not seen any new payments from your bank lately, so I can't count this yet."]);
    await until(w, 27);
    expect(sent(w, 'noticed')).toHaveLength(before);
    // What it has noticed before is still there to ask for.
    expect((await say(w, 'my habits'))[0]).toContain("Here's what I've noticed");
  });

  it('a bank last read days ago, or one with no payment of any kind for a week, is the same', async () => {
    on();
    const w = await world();
    longAgo(w);
    const s = state(w);
    const snap = refresh(s, w.clock.now());
    expect(bankReadable(s, snap, MON)).toBe(true);
    expect(bankReadable(s, snap, addDays(MON, 1))).toBe(true);
    expect(bankReadable(s, snap, addDays(MON, 2))).toBe(false); // read on Monday, it is now Wednesday
    s.bank!.lastSyncDay = WED;
    expect(bankReadable(s, snap, WED)).toBe(true);
    expect(noticedDue(s, snap, WED)).not.toBeNull();
    // Nothing at all from the bank since Saturday: by the Wednesday after next it has been quiet for over a week.
    const quiet = await world({ quiet: true });
    longAgo(quiet);
    await say(quiet, 'I want fewer takeaways');
    await until(quiet, 20);
    expect(weekly(quiet)).toEqual([]);
    expect((await say(quiet, 'my aims'))[0]).toBe("Takeaways: I've not seen any new payments from your bank lately, so I can't count this yet.");
    const facts = habitFacts(state(quiet), refresh(state(quiet), quiet.clock.now()));
    expect((facts?.lines ?? []).join('\n')).not.toMatch(/kept|nothing\./);
  });
});

describe('on: private mode, paused, and off', () => {
  it('private mode: an aim is still set and counted on request behind the link, and nothing goes by itself', async () => {
    on({ PASSKEY_ENABLED: '1' });
    const w = await world();
    longAgo(w);
    edit(w, (s) => { s.lock = { ...(s.lock ?? {}), privateSince: at(MON, '09:00') } as UserState['lock']; });
    const set = (await say(w, 'one takeaway a week')).join('\n');
    expect(set).toContain("That's private.");
    expect(set).not.toMatch(/£24|8 times/);
    expect(state(w).flags.noticedAims).toMatchObject([{ topic: 'takeaway', target: { times: 1 } }]);
    w.bank.items.push(buy('x1', addDays(MON, 9), 'DELIVEROO', 22, '19:30'));
    await until(w, 20);
    expect(sent(w, 'noticed')).toEqual([]);
    expect(habitFacts(state(w), refresh(state(w), w.clock.now()))).toBeNull();
    // A subject switched off names nothing private.
    expect((await say(w, 'stop telling me about coffee')).join('\n')).toContain("I won't bring up coffee shops again");
  });

  it('paused: nothing is read', async () => {
    on();
    const w = await world();
    edit(w, (s) => { s.profile.paused = true; });
    for (const t of ['one takeaway a week', 'stop telling me about coffee', 'I want to cook at home more']) await say(w, t);
    const f = state(w).flags;
    expect([f.noticedAims, f.noticedAimAsk, f.noticedMuted]).toEqual([undefined, undefined, undefined]);
  });

  it('off: none of it is read or stored, and every reply is what it was', async () => {
    const texts = ['one takeaway a week', 'limit coffee to £10 a week', 'limit coffee to 10 a week', 'I want to spend less at Amazon', 'I want to cook at home more', 'stop telling me about coffee', 'tell me about coffee again', 'my aims'];
    const w = await world();
    longAgo(w);
    for (const t of texts) expect((await say(w, t)).join('\n'), t).not.toMatch(/Got it:|Is that £|Shall I keep count|won't bring up|not told me one/);
    await until(w, 27);
    expect(sent(w, 'noticed')).toEqual([]);
    const f = state(w).flags;
    expect([f.noticedAims, f.noticedAimAsk, f.noticedMuted, f.noticedTold, f.noticedWeek]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });
});
