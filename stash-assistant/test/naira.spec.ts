// Task 2.4: naira and currency. Naira users get the right amounts, signs and thresholds, and Nigerian bank feeds follow the
// "ask, don't assume" rule. Most blocks here fail on the code before the task (ed33f304) and pass after; on ed33f304 itself (with
// throwing stubs for the six new names only) 89 of the first 125 failed and 36 passed. The ones that pass on ed33f304 are GUARDS that
// behaviour which was already right has not moved:
//   - parseMoney of the amounts the old parser already read ("500000 NGN", "ngn 2k", "500,000 naira", pounds, k, quid, decimals);
//   - the pound formats, the pound cap (a pound user is still stopped above £1,000,000), and the pound-user question wording;
//   - the "not a bank" lists (ACCESS STORAGE, FIRST BUS, ...) and "a plain transfer to a Nigerian bank is asked about" (the old default);
//   - the Mono mapping rows the old adapter already mapped right (debit/credit, NIP, POS, ATM, fees, REV/ reversals, own-name, held credits);
//   - the transfer-key guards (a month before a number stays a name; pound keys unchanged);
//   - "an employer that pays through a wallet is still an employer" and the two wallet spellings an old person-like row already held;
//   - the threshold-table checks that need the table to exist (they only pass on the stub).
// Everything else (the rest of sections 1, 2, 4, 5, 6, 7, 8 and 9, and the reversal-of-a-charge row in 3) fails on ed33f304.
//
// Amounts are minor units (pence, kobo). Mono rows are shaped like Mono's API (kobo, type 'debit' | 'credit', a narration string);
// anything this file assumes about Mono's real narrations is marked UNVERIFIED (the format has not been checked against the live API).
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { IntentSchema, parseIntent } from '../src/brain/intents';
import { eventRoom } from '../src/brain/memory';
import { amountOf, detectTopic, parseBareAmount, parseGoalPhrase, parseRules } from '../src/brain/rules';
import { mapMonoTxn, type MonoTxn } from '../src/bank/mono';
import { analyse, obligationTxnIds } from '../src/engine/analyse';
import { spentBetween } from '../src/engine/day';
import { proposeGoal } from '../src/engine/goals';
import { namesInstitution, transferKey, unmatchedTransferOut } from '../src/engine/moves';
import { weekReview } from '../src/engine/week';
import * as afford from '../src/copy/afford';
import * as copy from '../src/copy/messages';
import { exampleMoney } from '../src/copy/format';
import { THRESHOLDS, foreignMoney, formatExact, formatMoney, moneyMentions, parseMoney, threshold, withCurrency, type ThresholdName } from '../src/money';
import type { CurrencyCode, DayState, Deps, IncomeStream, IsoDay, Pence, Txn, WeekPlan, WeekReview } from '../src/types';

const NGN = <T>(fn: () => T): T => withCurrency('NGN', fn);
const GBP = <T>(fn: () => T): T => withCurrency('GBP', fn);

// ===========================================================================
describe('1. parsing: "₦1.5m", NGN words, a space as the thousands separator', () => {
  it.each([
    ['₦1.5m', 150_000_000], ['£1.5m', 150_000_000], ['1.5m naira', 150_000_000], ['spent ₦2m on a car', 200_000_000],
    ['£2m', 200_000_000], ['₦1.5 million', 150_000_000], ['2m naira', 200_000_000], ['₦1.25m', 125_000_000],
    ['NGN 500000', 50_000_000], ['NGN500,000', 50_000_000], ['500000 NGN', 50_000_000], ['ngn 2k', 200_000], ['500,000 naira', 50_000_000],
    ['₦ 500 000', 50_000_000], ['₦500 000', 50_000_000], ['500 000 naira', 50_000_000], ['I paid ₦ 1 500 000 for rent', 150_000_000],
  ])('parseMoney(%j) is %i minor units', (text, minor) => {
    expect(parseMoney(text)).toBe(minor);
  });

  it('keeps every amount the old parser read the same (pounds, k, quid, decimals, bare decimals)', () => {
    expect(parseMoney('£12')).toBe(1200);
    expect(parseMoney('4.50 coffee')).toBe(450);
    expect(parseMoney('12 quid')).toBe(1200);
    expect(parseMoney('£1,200')).toBe(120_000);
    expect(parseMoney('£2k')).toBe(200_000);
    expect(parseMoney('save 5k')).toBe(500_000);
    expect(parseMoney('spent ₦5,000 on suya')).toBe(500_000);
    expect(parseMoney('2000 naira for data')).toBe(200_000);
  });

  it('a space only merges for naira (straight after the sign or before a naira word, in groups of three): it never merges ordinary numbers', () => {
    expect(parseMoney('£5 10 times')).toBe(500);
    expect(parseMoney('spent 20 on 3 coffees')).toBeNull();
    expect(parseMoney('spent 5 000 on rent')).toBeNull(); // no sign and no word: not an amount at all
    expect(parseMoney('£12 coffee and 100 other things')).toBe(1200);
    expect(moneyMentions('₦500 000 and ₦20')).toHaveLength(2);
  });

  it('FAIL-SAFE: digits left over after a space are ambiguous, so nothing is read (log nothing rather than a wrong figure)', () => {
    expect(parseMoney('₦1500 000')).toBeNull();
    expect(parseMoney('₦12 200ml')).toBeNull();
    expect(parseMoney('₦200 100 times')).toBeNull();
    expect(parseMoney('2m')).toBeNull(); // minutes or metres, with no sign or currency word
    expect(parseMoney('walked 5 kg')).toBeNull();
  });

  it('the amount patterns in the rules parser agree with parseMoney', () => {
    expect(amountOf('spent ₦1.5m on rent')).toBe(150_000_000);
    expect(amountOf('paid NGN 500000 for the car')).toBe(50_000_000);
    expect(amountOf('I spent ₦ 500 000 on a phone')).toBe(50_000_000);
    expect(amountOf('spent 1500000 on rent')).toBe(150_000_000);
    expect(amountOf('spent 20 on 3 coffees')).toBe(2000); // 20, never 203 or 20,003
    expect(parseBareAmount('₦1.5m')).toBe(150_000_000);
    expect(parseBareAmount('NGN 500000')).toBe(50_000_000);
    expect(parseBareAmount('₦ 500 000')).toBe(50_000_000);
    expect(parseBareAmount('1,500,000')).toBe(150_000_000);
    expect(parseBareAmount('£400 a week')).toBe(40_000);
    expect(parseBareAmount('150 a week')).toBe(15_000);
    expect(parseBareAmount('₦5 10 times')).toBeNull();
    expect(parseGoalPhrase('save ₦1.5m for a house', '2026-11-09').target).toBe(150_000_000);
    expect(parseGoalPhrase('I want to save ₦ 2 000 000 for a car by March', '2026-11-09')).toMatchObject({ target: 200_000_000, name: 'Car' });
    expect(parseGoalPhrase('save £1.5m for a house', '2026-11-09').target).toBe(150_000_000);
    expect(detectTopic('can I afford a ₦1.5m car')).toMatchObject({ kind: 'afford', amount: 150_000_000 });
  });

  it('a spend sentence reads the figure, never the "1" of "1.5m", and the label drops the whole amount', () => {
    const r = parseRules('spent ₦1.5m on rent', { today: '2026-11-09' });
    expect(r.intent).toMatchObject({ type: 'log_spend', amount: 150_000_000, label: 'rent' });
    const put = parseRules('put ₦1.5m into holiday', { today: '2026-11-09' });
    expect(put.intent).toMatchObject({ type: 'goal_add_money', amount: 150_000_000 });
    const sp = parseRules('spent ₦ 20 000 on shoes', { today: '2026-11-09' });
    expect(sp.intent).toMatchObject({ type: 'log_spend', amount: 2_000_000 });
  });
});

// ===========================================================================
describe('1b. rework round 1: a single "m" is a million only when attached; a space groups digits only for naira', () => {
  it('"M&S", "m and s" and a spaced m are never millions', () => {
    expect(parseMoney('spent £12 M&S')).toBe(1200);
    expect(parseMoney('£4.50 M&S meal deal')).toBe(450);
    expect(parseMoney('spent £5 m and s')).toBe(500);
    expect(parseMoney('spent ₦12 M&S')).toBe(1200);
    expect(parseMoney('£12 m')).toBe(1200);
    expect(parseMoney('£12M&S')).toBeNull(); // attached m followed by & is unsure: nothing read
  });
  it('the millions that are meant still are', () => {
    expect(parseMoney('£1.5m')).toBe(150_000_000);
    expect(parseMoney('₦1.5m')).toBe(150_000_000);
    expect(parseMoney('₦1.5 million')).toBe(150_000_000);
    expect(parseMoney('£1.5 mn')).toBe(150_000_000);
    expect(parseMoney('1.5m naira')).toBe(150_000_000);
    expect(parseMoney('spent £1.5m on a flat')).toBe(150_000_000);
  });
  it('a pound amount is never merged with the digits after a space (pounds read exactly as before)', () => {
    expect(parseMoney('spent £5 100 times')).toBe(500);
    expect(parseMoney('paid £20 200 miles of fuel')).toBe(2000);
    expect(parseMoney('spent £4 150 calories of cake')).toBe(400);
    expect(parseMoney('spent £15 100% worth it')).toBe(1500);
    expect(parseMoney('£12 200ml')).toBe(1200);
    expect(parseMoney('£ 500 000')).toBe(50_000); // a pound sign does not take a spaced group
  });
  it('a naira amount followed by a count is never a bigger figure; real spaced thousands still are', () => {
    expect(parseMoney('spent ₦200 100 times')).not.toBe(20_010_000);
    expect(parseMoney('spent ₦200 100 times')).toBeNull();
    expect(parseMoney('₦15 100% worth it')).toBeNull();
    expect(parseMoney('₦ 500 000')).toBe(50_000_000);
    expect(parseMoney('500 000 naira')).toBe(50_000_000);
    expect(parseMoney('₦500 000 on rent')).toBe(50_000_000);
    expect(parseMoney('₦ 500 000.')).toBe(50_000_000);
    expect(parseMoney('I paid ₦ 1 500 000 for rent')).toBe(150_000_000);
  });
  it('the rules parser agrees', () => {
    expect(amountOf('spent £12 M&S')).toBe(1200);
    expect(parseRules('spent £12 M&S', { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount: 1200 });
    expect(parseRules('spent £5 100 times', { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount: 500 });
  });

  it('router: the wrong figures from the review are not logged (pounds and naira)', async () => {
    const gbp = await world('GBP');
    await gbp.say('spent £12 M&S');
    expect(gbp.store.require(gbp.userId).txns.at(-1)).toMatchObject({ amount: -1200 });
    await gbp.say('£4.50 M&S meal deal');
    expect(gbp.store.require(gbp.userId).txns.at(-1)!.amount).not.toBe(-450_000_000);
    await gbp.say('spent £5 m and s');
    expect(gbp.store.require(gbp.userId).txns.at(-1)!.amount).toBe(-500);
    await gbp.say('spent £5 100 times');
    expect(gbp.store.require(gbp.userId).txns.at(-1)!.amount).toBe(-500);
    const ngn = await world('NGN');
    await ngn.say('spent ₦12 M&S');
    expect(ngn.store.require(ngn.userId).txns.at(-1)).toMatchObject({ amount: -1200 });
    const before = ngn.store.require(ngn.userId).txns.length;
    await ngn.say('spent ₦200 100 times');
    const txns = ngn.store.require(ngn.userId).txns;
    expect(txns.every((t) => t.amount !== -20_010_000)).toBe(true);
    expect(txns.length).toBeLessThanOrEqual(before + 1);
  });

  it('router: "&" is not turned into a space on the way to the amount, so "£1M&S" and "₦12M&S" are never millions', async () => {
    const gbp = await world('GBP');
    const gb = gbp.store.require(gbp.userId).txns.length;
    const a = await gbp.say('spent £1M&S');
    expect(gbp.store.require(gbp.userId).txns).toHaveLength(gb);
    expect(a).toHaveLength(1);
    expect(a[0].text).not.toContain('1,000,000');
    const ngn = await world('NGN');
    const nb = ngn.store.require(ngn.userId).txns.length;
    for (const text of ['spent ₦12M&S', 'spent ₦5m&s']) {
      const out = await ngn.say(text);
      expect(ngn.store.require(ngn.userId).txns, text).toHaveLength(nb);
      expect(out, text).toHaveLength(1);
      expect(out[0].text, text).not.toMatch(/12,000,000|5,000,000/);
    }
    // the same amounts typed properly are still logged
    // (fresh users: the refusals above may leave a "did you mean" waiting for an answer)
    // (£1.5m is above the pound cap of £1,000,000, so a pound user gets the cap line; £1m, exactly the cap, is logged.)
    const flat = await world('GBP');
    await flat.say('spent £1m on a flat');
    await flat.say('yes'); // (Terra fix, 20 Nov 2026: over £10,000 is asked about first; the yes logs it)
    expect(flat.store.require(flat.userId).txns.at(-1)).toMatchObject({ amount: -100_000_000 });
    const over = await world('GBP');
    const overOut = await over.say('spent £1.5m on a flat');
    expect(overOut[0].text).toBe("That's more than I can log in one go. Try a smaller amount, like £12?");
    const rent = await world('NGN');
    await rent.say('spent ₦1.5m on rent');
    expect(rent.store.require(rent.userId).txns.at(-1)).toMatchObject({ amount: -150_000_000 });
    const ms = await world('GBP');
    await ms.say('spent £12 on M&S');
    expect(ms.store.require(ms.userId).txns.at(-1)).toMatchObject({ amount: -1200 });
  });

  it('the rules parser reads the same amount as parseMoney on these inputs', () => {
    for (const text of ['spent £1M&S', 'spent ₦12M&S', 'spent ₦5m&s', 'spent £12 M&S', 'spent £1.5m on a flat', 'spent ₦1.5m on rent']) {
      const r = parseRules(text, { today: '2026-11-09' });
      const read = r.intent.type === 'log_spend' ? r.intent.amount : null;
      expect(read, text).toBe(parseMoney(text));
    }
    expect(amountOf('spent £1M&S')).toBeNull();
  });

  it('a goal above the cap gets its own line and is not saved', async () => {
    const gbp = await world('GBP');
    const out = await gbp.say('I want to save £2,000,000 for a house by March');
    expect(out[0].text).toBe("That's more than I can plan for in one goal. Try a smaller target, like £400?");
    expect(gbp.store.require(gbp.userId).flow).toBeUndefined();
  });

  it('the amount cap is enforced on a rule-based spend log: above it, log nothing and say so in one short line', async () => {
    const gbp = await world('GBP');
    const before = gbp.store.require(gbp.userId).txns.length;
    const out = await gbp.say('spent £2,000,000 on a car');
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("That's more than I can log in one go. Try a smaller amount, like £12?");
    expect(gbp.store.require(gbp.userId).txns).toHaveLength(before);
    const ngn = await world('NGN');
    const nb = ngn.store.require(ngn.userId).txns.length;
    const big = await ngn.say('spent ₦2,000,000,001 on a car');
    expect(big[0].text).toBe("That's more than I can log in one go. Try a smaller amount, like ₦5,000?");
    expect(ngn.store.require(ngn.userId).txns).toHaveLength(nb);
    // a big but allowed naira spend is still logged
    await ngn.say('spent ₦1.5m on rent');
    expect(ngn.store.require(ngn.userId).txns.at(-1)).toMatchObject({ amount: -150_000_000 });
    // and exactly the cap is allowed
    await gbp.say('spent £1,000,000 on a house');
    await gbp.say('yes'); // (Terra fix: over £10,000 is asked about first; the yes logs it)
    expect(gbp.store.require(gbp.userId).txns.at(-1)).toMatchObject({ amount: -100_000_000 });
  });
});

// ===========================================================================
describe('1c. rework round 3: an amount is read whole or not at all (never a shorter reading of the number written)', () => {
  // The review's probes: on 832d6f35 an amount followed straight by '&' was refused and the regex backed off to '£2' or jumped to the
  // second amount. The '&' rule now sits on the single 'm' only (M&S), and no pattern can back off to a prefix of the number.
  const PROBES: [CurrencyCode, string, Pence][] = [
    ['GBP', 'spent £2,000&£500 on rent', 200_000],
    ['GBP', 'rent £600&bills £100', 60_000],
    ['GBP', 'spent £20&£10 on lunch', 2_000],
    ['GBP', '£5&£3 coffee', 500],
    ['GBP', '£12&change', 1_200],
    ['GBP', 'spent £5&tip', 500],
    ['NGN', 'spent ₦2,000&₦500 on suya', 200_000],
    ['NGN', '₦500&₦300 bread', 50_000],
  ];

  it.each(PROBES)('router (%s): %j logs the first amount in full (%i minor units)', async (currency, text, minor) => {
    const w = await world(currency);
    const before = w.store.require(w.userId).txns.length;
    await w.say(text);
    const txns = w.store.require(w.userId).txns;
    expect(txns).toHaveLength(before + 1);
    expect(txns.at(-1)!.amount).toBe(-minor);
  });

  it.each(PROBES)('parseMoney agrees (%s): %j is %i minor units', (_currency, text, minor) => {
    expect(parseMoney(text)).toBe(minor);
    expect(parseRules(text, { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount: minor });
  });

  // Each row: a number that a later part of the pattern rejects, or that has more digits after it. The reading is the FULL number or
  // nothing (null), never a prefix ('2' of '2,000', '12' of '12.505', '1' of '1 500 000').
  it.each([
    ['£2,000x', null], ['₦2,000x', null], ['gbp 2,000x', null], ['NGN 2,000x', null], ['£1,234,567x', null],
    ['£12.505', null], ['£12.50x', null], ['₦12.50x', null], ['£12,50m', null], ['£5,10', null], ['£5,000,00', null], ['₦1,50', null],
    ['12.11.2026', null], ['₦1 500k', null], ['₦1500 500 naira', null], ['1500 500 naira', null], ['1 5000 naira', null],
    ['£2,000&£500', 200_000], ['₦2,000&₦500', 200_000], ['£12.50&tip', 1_250], ['₦1,500,000&more', 150_000_000],
    ['₦1.5m&₦2m', 150_000_000], ['£1.5m&£2m', 150_000_000], ['£5k&£3k', 500_000], ['12,500 quid&change', 1_250_000],
  ] as [string, Pence | null][])('prefix-cut table: parseMoney(%j) is %s', (text, minor) => {
    expect(parseMoney(text)).toBe(minor);
    // an unclear number is not read anywhere in the text either (not its start, not its end: '₦1 500k' is never '500k')
    if (minor === null) expect(moneyMentions(text)).toEqual([]);
  });

  it('GUARD (already right on 832d6f35): full readings and a spaced naira run-on stay as they were', () => {
    expect(parseMoney('₦1 500 000x')).toBeNull();
    expect(moneyMentions('₦1 500 000x')).toEqual([]);
    expect(parseMoney('₦ 1 500 000 on rent')).toBe(150_000_000);
    expect(parseMoney('£1,234.56')).toBe(123_456);
    expect(parseMoney('4.50 coffee')).toBe(450);
  });

  it('the M&S rule still holds: a single m followed by "&" and a letter, a space or nothing is never a million', () => {
    expect(parseMoney('£12M&S')).toBeNull();
    expect(parseMoney('£1M& S')).toBeNull();
    expect(parseMoney('£1m&')).toBeNull();
    expect(parseMoney('spent ₦5m&s')).toBeNull();
    // the 'm' of '1.5m&₦2m' is a million because the '&' starts a second amount (832d6f35 read nothing here, then logged ₦2m)
    expect(parseMoney('spent ₦1.5m&₦2m on cars')).toBe(150_000_000);
  });

  it('router: a cut-off or run-on number logs nothing (never a smaller figure), and a stray "&" is not part of the label', async () => {
    for (const [currency, text] of [['GBP', 'spent £2,000x on rent'], ['GBP', 'spent £12.505 on lunch'], ['NGN', 'spent ₦1 500k on rent'],
      ['NGN', 'spent 1500 500 naira on rent']] as [CurrencyCode, string][]) {
      const w = await world(currency);
      const before = w.store.require(w.userId).txns.length;
      await w.say(text);
      expect(w.store.require(w.userId).txns, text).toHaveLength(before);
    }
    const cars = await world('NGN');
    await cars.say('spent ₦1.5m&₦2m on cars');
    expect(cars.store.require(cars.userId).txns.at(-1)).toMatchObject({ amount: -150_000_000 });
    expect(parseRules('spent £20&£10 on lunch', { today: '2026-11-09' }).intent).toMatchObject({ amount: 2_000, label: 'lunch' });
    expect(parseRules('£12&change', { today: '2026-11-09' }).intent).toMatchObject({ amount: 1_200, label: 'change' });
    expect(parseRules('spent £12 on m&s', { today: '2026-11-09' }).intent).toMatchObject({ amount: 1_200, label: 'm&s' });
  });

  it('the rules parser\'s own bare-number patterns read the whole number or nothing', () => {
    expect(parseGoalPhrase('I need 12,500 for a car', '2026-11-09').target).toBeUndefined(); // never £12
    expect(parseGoalPhrase('want 12.505 for a car', '2026-11-09').target).toBeUndefined();
    expect(parseGoalPhrase('I need 15 000 for school', '2026-11-09').target).toBeUndefined(); // never 15 of a spaced 15,000
    expect(parseGoalPhrase('I want to save 400 for a bike', '2026-11-09').target).toBe(40_000);
    expect(parseBareAmount('2,50')).toBeNull(); // never 250 for what may be 2.50
    expect(parseBareAmount('1,2,3')).toBeNull();
    expect(parseBareAmount('1,500,000')).toBe(150_000_000);
    expect(parseBareAmount('12.5')).toBe(1_250);
    expect(amountOf('spent 12,500 on rent')).toBeNull();
    expect(amountOf('spent 15 000 on rent')).toBeNull();
    expect(amountOf('spent 12.505 on rent')).toBeNull();
    expect(amountOf('spent 40 on rent')).toBe(4_000);
  });
});

// ===========================================================================
describe('10. naira shows whole naira with thousands commas, never kobo, never £', () => {
  it('formatExact and formatMoney', () => {
    expect(NGN(() => formatExact(150_000_000))).toBe('₦1,500,000');
    expect(NGN(() => formatExact(123_456))).toBe('₦1,235');
    expect(NGN(() => formatExact(-50_000_050))).toBe('-₦500,001');
    expect(NGN(() => formatMoney(150_000_000))).toBe('₦1,500,000');
    expect(NGN(() => formatMoney(150_000_000))).not.toContain('£');
  });
  it('pounds are unchanged', () => {
    expect(GBP(() => formatExact(1299))).toBe('£12.99');
    expect(GBP(() => formatExact(85_000))).toBe('£850');
    expect(GBP(() => formatMoney(123_400))).toBe('£1,234');
    expect(GBP(() => formatMoney(450))).toBe('£4.50');
  });
});

// ===========================================================================
async function world(currency: CurrencyCode) {
  const store = createStore();
  const clock = createClock('2026-11-09T10:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  state.profile.currency = currency;
  for (const q of state.questions) q.status = 'skipped';
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { deps, state, say, store, userId };
}

describe('4. currency follows the linked account', () => {
  it('a ₦ amount on a pound account is never logged and never shown back as pounds: one short line', async () => {
    const w = await world('GBP');
    const before = w.state.txns.length;
    const out = await w.say('spent ₦500,000 on rent');
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("Your Stash is in pounds, so I can't add ₦500,000. Send it in £?");
    expect(out[0].text).not.toContain('£500,000');
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  it('a £ amount (or "quid") on a naira account is never logged: one short line, shown back with the sign they typed', async () => {
    const w = await world('NGN');
    const before = w.state.txns.length;
    const a = await w.say('spent £20 on lunch');
    expect(a.map((m) => m.text)).toEqual(["Your Stash is in naira, so I can't add £20. Send it in ₦?"]);
    const b = await w.say('I spent 20 quid on lunch');
    expect(b[0].text).toBe("Your Stash is in naira, so I can't add £20. Send it in ₦?");
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  it('the same words in the account\'s own currency are logged, in the right size and sign', async () => {
    const naira = await world('NGN');
    const logged = await naira.say('spent ₦1.5m on rent');
    expect(logged[0].text).toContain('₦');
    expect(logged[0].text).not.toContain('£');
    expect(naira.store.require(naira.userId).txns.at(-1)).toMatchObject({ amount: -150_000_000, type: 'cash_manual' });
    const pounds = await world('GBP');
    await pounds.say('spent £8 on a haircut');
    expect(pounds.store.require(pounds.userId).txns.at(-1)).toMatchObject({ amount: -800 });
  });

  it('a bare number has no sign, so it uses the account\'s currency', async () => {
    const naira = await world('NGN');
    const out = await naira.say('spent 3000 on lunch');
    expect(naira.store.require(naira.userId).txns.at(-1)).toMatchObject({ amount: -300_000 });
    expect(out[0].text).not.toContain('£');
    expect(foreignMoney('spent 3000 on lunch', 'NGN')).toBeNull();
    expect(foreignMoney('spent 3000 on lunch', 'GBP')).toBeNull();
    expect(foreignMoney('₦500,000', 'GBP')).toMatchObject({ currency: 'NGN', pence: 50_000_000 });
    expect(foreignMoney('£20', 'NGN')).toMatchObject({ currency: 'GBP', pence: 2000 });
    expect(foreignMoney('500000 NGN', 'GBP')).toMatchObject({ currency: 'NGN' });
    expect(foreignMoney('£20', 'GBP')).toBeNull();
  });

  it('a goal in the other currency is not started either', async () => {
    const w = await world('GBP');
    const out = await w.say('I want to save ₦2,000,000 for a house by March');
    expect(out[0].text).toBe("Your Stash is in pounds, so I can't add ₦2,000,000. Send it in £?");
    expect(w.store.require(w.userId).flow).toBeUndefined();
    expect(w.store.require(w.userId).goals).toHaveLength(0);
  });

  it('the mismatch line is ONE named function in copy/, with one question mark', () => {
    const line = afford.currencyMismatch({ typed: 'NGN', mine: 'GBP', amount: 50_000_000 });
    expect(line).toBe("Your Stash is in pounds, so I can't add ₦500,000. Send it in £?");
    expect(line.split('?').length - 1).toBe(1);
    expect(afford.currencyMismatch({ typed: 'GBP', mine: 'NGN', amount: 1_250_000 })).toBe("Your Stash is in naira, so I can't add £12,500. Send it in ₦?");
  });

  it('no copy that reaches a naira user names a hard-coded £', () => {
    const day = { remainingWeek: 0, overWeek: false, overToday: false, spentToday: 0, allowanceToday: 0 } as unknown as DayState;
    const plan = { budget: 0, available: 0, shortfall: true, prorated: false, incomeWeekly: 0, obligationsWeekly: 0, goalsWeekly: 0, buffer: 0, notCounted: [] } as unknown as WeekPlan;
    const texts = NGN(() => [
      afford.amountAgain(), afford.goalTargetAgain(), afford.noGoalYet(), copy.goalsList({ goals: [] }), copy.help(), copy.todayLine(day),
      copy.explain({ plan, incomes: [], obligations: [] }),
      copy.welcome({ name: 'Ada', plan, allowanceToday: 0, usualWeek: 0, questionCount: 0 }),
    ]);
    for (const t of texts) expect(t, t).not.toContain('£');
    expect(texts.join(' ')).toContain('₦');
    // and the pound versions are exactly what they were
    expect(GBP(() => afford.amountAgain())).toBe('I need an amount, like £150. How much a week should I plan on?');
    expect(GBP(() => afford.goalTargetAgain())).toBe('I need an amount, like £400. How much do you want to save?');
    expect(GBP(() => afford.noGoalYet())).toBe('You don\'t have a goal yet. Text something like "save £400 for a holiday by March" to start one.');
    expect(GBP(() => copy.todayLine(day))).toContain('£0 to spend today.');
    expect(GBP(() => exampleMoney('lunch'))).toBe('£12');
  });
});

// ===========================================================================
describe('2. goals above ₦1,000,000 (a cap per currency)', () => {
  it('a naira user can set a ₦1,500,000 goal in the chat', async () => {
    const w = await world('NGN');
    await w.say('I want to save for a house');
    expect(w.store.require(w.userId).flow).toMatchObject({ type: 'goal', awaiting: 'target' });
    await w.say('₦1,500,000');
    const flow = w.store.require(w.userId).flow;
    expect(flow).toMatchObject({ type: 'goal', draft: { target: 150_000_000 } });
  });

  it('a pound user is still stopped above £1,000,000', async () => {
    const w = await world('GBP');
    await w.say('I want to save for a house');
    const out = await w.say('£1,000,001');
    expect(out[0].text).toBe('I need an amount, like £400. How much do you want to save?');
  });

  it('the cap for what a model may return is per currency too', () => {
    const intent = { type: 'goal_add_money', amount: 150_000_000, goalName: 'House' };
    expect(NGN(() => parseIntent(intent))).toEqual(intent);
    expect(GBP(() => parseIntent(intent))).toBeNull();
    expect(GBP(() => parseIntent({ ...intent, amount: 100_000_000 }))).not.toBeNull();
    expect(NGN(() => IntentSchema.safeParse({ type: 'log_spend', amount: 200_000_000_001 }).success)).toBe(false);
  });
});

// ===========================================================================
// Mono fixtures: kobo, type 'debit' | 'credit', narrations as a Nigerian bank writes them (UNVERIFIED against the live API).
let n = 0;
function mono(narration: string, naira: number, day: IsoDay = '2026-11-03'): MonoTxn {
  return { id: `nr${++n}`, narration, amount: Math.abs(naira) * 100, type: naira < 0 ? 'debit' : 'credit', date: `${day}T10:00:00.000Z` };
}
const map = (narration: string, naira: number, day?: IsoDay, own: string[] = []): Txn => mapMonoTxn(mono(narration, naira, day), own);
const WEEK_FROM = '2026-11-02';
const WEEK_TO = '2026-11-08';
const run = (txns: Txn[]) => analyse({ txns, asOf: '2026-11-06', rules: [] });
const spentInWeek = (txns: Txn[]): Pence => { const a = run(txns); return spentBetween(a.txns, obligationTxnIds(a), WEEK_FROM, WEEK_TO); };

describe('3. Mono type mapping against realistic fixtures', () => {
  it('debit and credit signs, and amounts in kobo', () => {
    expect(map('POS PURCHASE SHOPRITE LEKKI 1234', -12_000)).toMatchObject({ amount: -1_200_000, type: 'card', description: 'SHOPRITE LEKKI 1234' });
    expect(map('NIP/ACCESS/ADA OBI/RENT SHARE', 40_000)).toMatchObject({ amount: 4_000_000, type: 'faster_payment', description: 'ADA OBI' });
  });

  it('NIP transfers out and in are person-to-person: the counterparty is the description', () => {
    expect(map('NIP/GTB/JOHN DOE/TRF FOR RENT', -150_000)).toMatchObject({ type: 'faster_payment', description: 'JOHN DOE', amount: -15_000_000 });
    expect(map('NIP/KUDA/ADA OBI/lunch', 5000)).toMatchObject({ type: 'faster_payment', description: 'ADA OBI' });
    expect(map('NIP TRANSFER TO ADA OBI', -1000).type).toBe('faster_payment');
  });

  it('POS and web purchases are card spending at the shop; an ATM withdrawal is cash', () => {
    expect(map('WEB PURCHASE JUMIA NG', -30_000)).toMatchObject({ type: 'card', description: 'JUMIA NG' });
    expect(map('ATM WITHDRAWAL ZENITH LEKKI', -20_000).type).toBe('atm');
    expect(map('CASH WITHDRAWAL 0123 LAGOS', -20_000).type).toBe('atm');
  });

  it('airtime, data, bank charges, stamp duty and VAT on fees are all spending, counted once and never asked about', () => {
    const rows = [
      map('AIRTIME TOPUP 08012345678', -1000), map('MTN DATA BUNDLE', -3000), map('SMS ALERT CHARGES', -4), map('STAMP DUTY', -50),
      map('VAT ON SMS ALERT CHARGES', -0.3 * 100 / 100), map('COMMISSION ON TURNOVER', -2), map('NIP TRANSFER FEE', -10.75),
    ];
    for (const t of rows) expect(t.type, t.description).toBe('card');
    const a = run(rows);
    expect(a.questions).toEqual([]);
    expect(spentBetween(a.txns, obligationTxnIds(a), WEEK_FROM, WEEK_TO)).toBe(rows.reduce((s, t) => s - t.amount, 0));
  });

  it('a credit of a stamp duty or fee charge given back is matched to the charge ("REVERSAL OF STAMP DUTY") and nets it off', () => {
    const charge = map('STAMP DUTY', -50, '2026-11-02');
    const back = map('REVERSAL OF STAMP DUTY', 50, '2026-11-04');
    expect(back).toMatchObject({ type: 'refund', description: 'STAMP DUTY' });
    const a = run([charge, back, map('POS PURCHASE SHOPRITE LEKKI', -1000, '2026-11-03')]);
    expect(a.txns.find((t) => t.id === back.id)!.refundOf).toBe(charge.id);
    expect(spentBetween(a.txns, obligationTxnIds(a), WEEK_FROM, WEEK_TO)).toBe(100_000);
  });

  it('reversals: "REV/..." and "REVERSAL ..." give the money back to the purchase, charge or transfer they name', () => {
    const buy = map('POS PURCHASE SHOPRITE LEKKI', -12_000, '2026-11-02');
    const back = map('REV/POS PURCHASE SHOPRITE LEKKI', 12_000, '2026-11-04');
    const fee = map('SMS ALERT CHARGES', -4, '2026-11-02');
    const feeBack = map('REV/SMS ALERT CHARGES', 4, '2026-11-03');
    const a = run([buy, back, fee, feeBack]);
    expect(a.txns.find((t) => t.id === back.id)!.refundOf).toBe(buy.id);
    expect(a.txns.find((t) => t.id === feeBack.id)!.refundOf).toBe(fee.id);
    expect(spentBetween(a.txns, obligationTxnIds(a), WEEK_FROM, WEEK_TO)).toBe(0);
  });

  it('money in from a person is asked about, never counted as income; a transfer to the user\'s own name is not spending', () => {
    const a = run([map('NIP/GTB/CHIDI OKAFOR/rent share', 40_000, '2026-11-03'), map('NIP/GTB/CHIDI OKAFOR/rent share', 40_000, '2026-11-10')]);
    expect(a.incomes.every((s) => !s.counted)).toBe(true);
    expect(a.questions.some((q) => q.kind === 'p2p_in')).toBe(true);
    const own = map('NIP/KUDA/SAMUEL OLAMIDE/savings', -50_000, '2026-11-03', ['Samuel Olamide']);
    expect(own.type).toBe('transfer_own');
    expect(spentInWeek([own])).toBe(0);
  });

  it('a transfer out nothing explains counts as spending while ONE question waits (UNCERTAIN_MONEY_RULE)', () => {
    const out = map('TRANSFER TO GTBANK 0123456789', -50_000, '2026-11-03');
    const a = run([out]);
    expect(a.txns[0]).toMatchObject({ unsure: true });
    expect(a.questions.filter((q) => q.kind === 'own_or_spend')).toHaveLength(1);
    expect(spentBetween(a.txns, obligationTxnIds(a), WEEK_FROM, WEEK_TO)).toBe(5_000_000);
  });
});

// ===========================================================================
describe('5. the transfer (own_or_spend) question shows a naira amount with ₦', () => {
  it('whoever reads the user (a panel view, a re-link, a sync), the question is written in the user\'s own currency', async () => {
    const w = await world('NGN');
    const state = w.store.require(w.userId);
    state.txns = [map('TRANSFER TO GTBANK 0123456789', -150_000, '2026-11-08')];
    // No withCurrency here on purpose: the panel's view and a re-link build the analysis outside any user's context.
    refresh(state, w.deps.clock.now());
    const q = state.questions.find((x) => x.kind === 'own_or_spend');
    expect(q?.prompt).toContain('₦150,000');
    expect(q?.prompt).not.toContain('£');
  });

  it('a pound user still reads pounds', async () => {
    const w = await world('GBP');
    const state = w.store.require(w.userId);
    state.txns = [{ id: 'tl_x', date: '2026-11-08', amount: -15_000, description: 'ONLINE TRANSFER 20-45-45 31204455', type: 'faster_payment' }];
    refresh(state, w.deps.clock.now());
    expect(state.questions.find((x) => x.kind === 'own_or_spend')?.prompt).toContain('£150');
  });
});

// ===========================================================================
describe('6. Nigerian banks are in the one INSTITUTIONS list', () => {
  it.each([
    'TRANSFER TO GTBANK 0123456789', 'GTB TRANSFER', 'GUARANTY TRUST BANK', 'ACCESS BANK PLC', 'ACCESSBANK', 'ZENITH BANK', 'ZENITH', 'FIRST BANK OF NIGERIA',
    'FIRSTBANK', 'FIRST BANK', 'UBA', 'UNITED BANK FOR AFRICA', 'FIDELITY BANK', 'UNION BANK', 'STERLING BANK', 'STANBIC IBTC', 'ECOBANK', 'FCMB',
    'FIRST CITY MONUMENT BANK', 'WEMA BANK', 'ALAT BY WEMA', 'POLARIS BANK', 'KEYSTONE BANK', 'PROVIDUS BANK', 'JAIZ BANK', 'HERITAGE BANK', 'UNITY BANK',
  ])('%s is a bank', (text) => {
    expect(namesInstitution(text)).toBe(true);
  });

  it.each([
    'ACCESS STORAGE', 'ACCESS CONTROL LTD', 'FIRST BUS', 'FIRST CLASS TRAVEL', 'HERITAGE FOODS', 'HERITAGE CAFE', 'UNITY GYM', 'UNION STREET CAFE',
    'STERLING SILVER JEWELLERS', 'POLARIS DESIGN', 'KEYSTONE LAW', 'FIDELITY INTERNATIONAL', 'FIRST AID SUPPLIES', 'UNION JACK PUB',
  ])('%s is not a bank', (text) => {
    expect(namesInstitution(text)).toBe(false);
  });

  it('a plain transfer to a Nigerian bank is asked about, as one to a UK bank is', () => {
    const t = (description: string): Txn => ({ id: 'mono_a', date: '2026-11-03', amount: -5_000_000, description, type: 'faster_payment' });
    for (const d of ['GTBANK 0123456789', 'ZENITH BANK 0123456789', 'ACCESS BANK 0123456789', 'FIRST BANK 0123456789', 'UBA 0123456789']) {
      expect(unmatchedTransferOut(t(d)), d).toBe('ask');
    }
  });
});

// ===========================================================================
describe('7. transfer keys: the account number is kept, the month is dropped, the NIP reference is not the key', () => {
  const key = (description: string, amount?: Pence) => transferKey({ description, ...(amount !== undefined ? { amount } : {}) });

  it('two 10-digit account numbers at one bank are two payees (one answer never covers the other)', () => {
    expect(key('TRANSFER TO GTBANK 0123456789')).not.toBe(key('TRANSFER TO GTBANK 9876543210'));
    expect(key('TRANSFER TO GTBANK 0123456789')).toBe(key('TRANSFER TO GTBANK 0123456789'));
    expect(key('GTBANK 0123456789')).toContain('0123456789');
    expect(key('TRANSFER TO ZENITH BANK 1111111111')).not.toBe(key('TRANSFER TO ZENITH BANK 2222222222'));
    expect(key('TRANSFER TO ADA OBI 0123456789')).not.toBe(key('TRANSFER TO ADA OBI 9876543210'));
  });

  it('the same bank and account in another month, or with another reference number, is the same payee', () => {
    expect(key('TRANSFER TO GTBANK 0123456789 SEPT')).toBe(key('TRANSFER TO GTBANK 0123456789 OCT'));
    expect(key('TRANSFER TO GTBANK 0123456789 NOV 2026')).toBe(key('TRANSFER TO GTBANK 0123456789'));
  });

  it('"MOBILE TRANSFER TO 0123456789 SEPT" and "... OCT" are one payee (and differ from another account)', () => {
    expect(key('MOBILE TRANSFER TO 0123456789 SEPT', 5_000_000)).toBe(key('MOBILE TRANSFER TO 0123456789 OCT', 5_000_000));
    expect(key('MOBILE TRANSFER TO 0123456789 SEPT')).not.toBe(key('MOBILE TRANSFER TO 9876543210 SEPT'));
    // After the Mono adapter the narration arrives as "0123456789 SEPT".
    const sept = map('MOBILE TRANSFER TO 0123456789 SEPT', -50_000, '2026-09-20');
    const oct = map('MOBILE TRANSFER TO 0123456789 OCT', -50_000, '2026-10-20');
    expect(transferKey(sept)).toBe(transferKey(oct));
    expect(transferKey(sept)).toContain('0123456789');
  });

  it('FAIL-SAFE: a month BEFORE the number is a name, and stays', () => {
    expect(key('TO JUNE 0123456789')).not.toBe(key('TO MAY 0123456789'));
  });

  it('Mono NIP narrations key on the counterparty, not on the changing reference', () => {
    expect(key('NIP/GTB/JOHN DOE/TRF FOR RENT 001')).toBe(key('NIP/GTB/JOHN DOE/TRF FOR RENT 002'));
    expect(key('NIP/GTB/JOHN DOE/TRF FOR RENT')).toBe(key('NIP/GTB/JOHN DOE/BIRTHDAY GIFT'));
    expect(key('NIP/GTB/JOHN DOE/TRF FOR RENT')).not.toBe(key('NIP/GTB/JANE ROE/TRF FOR RENT'));
    expect(key('NIP/GTB/JOHN DOE/TRF FOR RENT')).toBe('JOHN DOE');
  });

  it('pound keys are unchanged', () => {
    expect(key('TO HALIFAX 12345678 JUL')).toBe('TO HALIFAX 12345678');
    expect(key('NATIONWIDE JUL')).toBe('NATIONWIDE');
    expect(key('ONLINE PAYMENT REF DINNER')).toBe('ONLINE PAYMENT REF DINNER');
    expect(key('FASTER PAYMENT 2045 100', 15_000)).toBe('FASTER PAYMENT 150.00');
  });

  it('an answer about one Nigerian account is not applied to another account at the same bank', () => {
    const a = (acct: string): Txn => map(`TRANSFER TO GTBANK ${acct}`, -50_000, '2026-11-03');
    const rule = (key: string) => ({ key, direction: 'out' as const, meaning: 'own_account' as const, answeredAt: '2026-11-04T10:00:00Z' });
    const first = run([a('0123456789')]);
    const ownRule = rule(transferKey(a('0123456789')));
    const after = analyse({ txns: [a('0123456789'), a('9876543210')], asOf: '2026-11-06', rules: [ownRule as never] });
    expect(after.txns.find((t) => t.description.includes('0123456789'))!.type).toBe('transfer_own');
    expect(after.txns.find((t) => t.description.includes('9876543210'))!.type).toBe('faster_payment');
    expect(first.questions).toHaveLength(1);
  });
});

// ===========================================================================
describe('8. Nigerian wallets are money firms: a credit from one is held with one question', () => {
  const PAY_DAYS: IsoDay[] = ['2026-07-31', '2026-08-28', '2026-09-30', '2026-10-30'];
  const credits = (narration: string): Txn[] => PAY_DAYS.map((d) => map(narration, 350_000, d));
  const counted = (txns: Txn[]) => analyse({ txns, asOf: '2026-11-09' }).incomes.filter((s) => s.counted).length;

  it.each([
    'NIP TRF FROM OPAY DIGITAL SERVICES LIMITED', 'TRANSFER FROM O PAY', 'TRANSFER FROM OPAY', 'TRANSFER FROM KUDA MICROFINANCE BANK',
    'TRANSFER FROM KUDA', 'TRANSFER FROM PALMPAY LIMITED', 'TRANSFER FROM PALM PAY', 'TRANSFER FROM MONIEPOINT MICROFINANCE BANK LTD',
    'TRANSFER FROM MONIE POINT', 'TRANSFER FROM MONIEPOINT INC',
  ])('%s: not counted as pay, held and asked about', (narration) => {
    const a = analyse({ txns: credits(narration), asOf: '2026-11-09' });
    expect(counted(credits(narration))).toBe(0);
    expect(a.incomes.length).toBeGreaterThan(0);
    expect(a.questions.filter((q) => q.kind === 'p2p_in' || q.kind === 'few_sightings' || q.kind === 'variable_income').length).toBeLessThanOrEqual(1);
    expect(a.questions.length).toBeGreaterThan(0);
  });

  // The same wallets as a plain bank-transfer credit (how a steady monthly "salary-looking" credit reaches the engine): the code before
  // task 2.4 counted every one of these as regular pay.
  const bacs = (description: string): Txn[] => PAY_DAYS.map((d, i) => ({ id: `wb${n++}_${i}`, date: d, amount: 35_000_000, description, type: 'bacs' as const }));
  it.each([
    'OPAY', 'O PAY', 'OPAY DIGITAL SERVICES LIMITED', 'KUDA', 'KUDA MICROFINANCE BANK', 'PALMPAY', 'PALM PAY', 'PALMPAY LIMITED',
    'MONIEPOINT', 'MONIE POINT', 'MONIEPOINT MICROFINANCE BANK LTD', 'MONIEPOINT INC', 'TRANSFER FROM OPAY',
  ])('%s as a steady bank credit is held, not counted as pay', (description) => {
    expect(counted(bacs(description)), description).toBe(0);
    const a = analyse({ txns: bacs(description), asOf: '2026-11-09' });
    expect(a.questions.length, description).toBeGreaterThan(0);
  });

  it('an employer that pays through a wallet is still an employer', () => {
    expect(counted(credits('NIP TRF FROM ACME NIG LTD VIA OPAY'))).toBe(1);
    expect(counted(credits('TRANSFER FROM ACME NIG LTD SALARY VIA KUDA'))).toBe(1);
    expect(counted(credits('ACME NIG LTD SALARY'))).toBe(1);
  });

  it('a company whose name only starts with the wallet\'s letters is not a wallet', () => {
    expect(counted(credits('NIP TRF FROM KUDAL FARMS NIG LTD'))).toBe(1);
  });
});

// ===========================================================================
describe('9. per-currency thresholds, in one table', () => {
  const NAMES = Object.keys(THRESHOLDS) as ThresholdName[];

  it('every threshold has a whole, positive value for both currencies, and threshold() reads the table', () => {
    for (const name of NAMES) {
      for (const c of ['GBP', 'NGN'] as const) {
        const v = THRESHOLDS[name][c];
        expect(Number.isInteger(v) && v > 0, `${name} ${c}`).toBe(true);
        expect(threshold(name, c)).toBe(v);
      }
      expect(GBP(() => threshold(name))).toBe(THRESHOLDS[name].GBP);
      expect(NGN(() => threshold(name))).toBe(THRESHOLDS[name].NGN);
    }
  });

  it('the pound values are exactly what the code held before the table existed', () => {
    expect(Object.fromEntries(NAMES.map((k) => [k, THRESHOLDS[k].GBP]))).toEqual({
      amount_cap: 100_000_000, round_step: 100, show_minor_below: 1000, bill_exact_below: 2000, whole_figure_from: 1000, about_usual_band: 300,
      second_bill_min: 2000, event_pool_min: 100, event_stretch_min: 500, goal_min_weekly: 100, leftover_min: 100, scenario_unit: 100,
      over_note_min: 200, outing_day_min: 1000, // new with SAFE_TO_SPEND_ENABLED (3 Dec 2026): read only when that switch is on
    });
  });

  it('eventRoom: the "under £5 of room" rule is under ₦10,000 for a naira user', () => {
    // 4 days, ₦60,000 left: usual ₦15,000; keep 60% each for 3 other days (₦9,000): stretch = 60,000 - 27,000 = ₦33,000 (room ₦18,000).
    expect(NGN(() => eventRoom(6_000_000, 4))).toMatchObject({ usual: 1_500_000, stretch: 3_300_000 });
    // ₦40,000 over 3 days: usual ₦13,333, keep ₦7,999 each for 2 others: stretch ₦24,002: room ₦10,669 is enough.
    expect(NGN(() => eventRoom(4_000_000, 3))).toMatchObject({ usual: 1_333_300, stretch: 2_400_200 });
    // ₦20,000 over 2 days: usual ₦10,000, keep ₦6,000: stretch ₦14,000, room ₦4,000: under ₦10,000, so no second number.
    expect(NGN(() => eventRoom(2_000_000, 2))).toMatchObject({ usual: 1_000_000, stretch: 1_000_000 });
    // The same shape in pounds: £10 over 2 days, room £2: under £5, no second number; £100 over 3 days, room £29: shown.
    expect(GBP(() => eventRoom(1000, 2))).toMatchObject({ usual: 500, stretch: 500 });
    expect(GBP(() => eventRoom(10_000, 3))).toMatchObject({ usual: 3300, stretch: 6200 });
  });

  const plan = (p: Partial<WeekPlan> = {}): WeekPlan => ({
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 0, obligationsWeekly: 0, goalsWeekly: 0, buffer: 0,
    budget: 5_000_000, available: 5_000_000, prorated: false, countFrom: '2026-11-09', notCounted: [], billsThisWeek: [], tight: false, shortfall: false, ...p,
  });
  const review = (spent: Pence): WeekReview => withCurrency('NGN', () => weekReview({
    plan: plan(), txns: [{ id: 't1', date: '2026-11-10', amount: -spent, description: 'X', type: 'card', category: 'Food' }],
    obligationTxnIds: new Set(), usualByCategory: { Food: 0 }, priorStreak: 0, nextPlan: plan({ weekStart: '2026-11-16', weekEnd: '2026-11-22', countFrom: '2026-11-16' }),
    goals: [{ id: 'g1', name: 'Holiday', target: 40_000_000, saved: 0, weeklyContribution: 0, status: 'active', createdAt: '2026-11-01T09:00:00.000Z' }],
  }));

  it('the leftover offer needs ₦2,000 left, not ₦1', () => {
    expect(review(4_850_000).leftoverOffer).toBeUndefined(); // ₦1,500 left
    expect(review(4_700_000).leftoverOffer).toMatchObject({ amount: 300_000 }); // ₦3,000 left
    expect(GBP(() => weekReview({
      plan: plan({ available: 23_000, budget: 23_000 }), txns: [{ id: 't1', date: '2026-11-10', amount: -22_850, description: 'X', type: 'card' }],
      obligationTxnIds: new Set(), usualByCategory: {}, priorStreak: 0, nextPlan: plan(), goals: [{ id: 'g1', name: 'Holiday', target: 40_000, saved: 0, weeklyContribution: 0, status: 'active', createdAt: '2026-11-01T09:00:00.000Z' }],
    })).leftoverOffer).toMatchObject({ amount: 100 }); // £1.50 left: still offered in pounds
  });

  it('the weekly review calls a category "about usual" within ₦6,000, not ₦3', () => {
    const r = (diff: Pence): WeekReview => ({ ...review(4_000_000), topCategory: { category: 'Food', spent: 4_000_000 + diff, usual: 4_000_000, diff } });
    const text = (x: WeekReview) => NGN(() => copy.weeklyReview(x));
    expect(text(r(500_000))).toContain('Food was ₦45,000, about usual.'); // ₦5,000 more
    expect(text(r(-500_000))).toContain('about usual');
    expect(text(r(700_000))).toContain('₦7,000 more than usual');
    expect(text(r(-700_000))).toContain('₦7,000 less than usual');
    const g = (diff: Pence): WeekReview => ({ ...review(4_000_000), topCategory: { category: 'Food', spent: 4000 + diff, usual: 4000, diff } });
    expect(GBP(() => copy.weeklyReview(g(300)))).toContain('about usual');
    expect(GBP(() => copy.weeklyReview(g(301)))).toContain('£3.01 more than usual');
  });

  it('a goal with no date plans on at least ₦2,000 a week, not ₦1', () => {
    const income = { counted: true, weeklyEstimate: 1_500_000 } as IncomeStream; // ₦15,000 a week
    const p = NGN(() => proposeGoal({ name: 'Phone', target: 60_000_000, today: '2026-11-09', incomes: [income], obligations: [], goals: [], usualWeek: 0 }));
    expect(p.weeklyContribution).toBe(200_000);
    const small = { counted: true, weeklyEstimate: 5000 } as IncomeStream; // £50 a week
    expect(GBP(() => proposeGoal({ name: 'Phone', target: 60_000, today: '2026-11-09', incomes: [small], obligations: [], goals: [], usualWeek: 0 })).weeklyContribution).toBe(500);
  });

  it('the bill and review amounts follow the table', () => {
    expect(NGN(() => threshold('second_bill_min'))).toBe(4_000_000);
    expect(GBP(() => threshold('second_bill_min'))).toBe(2000);
    expect(NGN(() => threshold('amount_cap'))).toBeGreaterThan(150_000_000);
  });
});
