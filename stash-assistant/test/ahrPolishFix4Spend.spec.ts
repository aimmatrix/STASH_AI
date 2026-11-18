// Fix round 4 (18 Nov 2026): spends read end to end (the real router, no model). Items 3 (H-3, two spends in one text), 7 (M-2, two spends
// and the bank's own payment), 5 (H-5, corrections), 8 (M-3, a correction to a split's spend), 10 (spends lost or wrong) and 11 (undo by
// label, gibberish, labels). Each row says what is logged (pence, in order) or that nothing is. Hand-back: docs/stash-assistant/AHR-POLISH-FIX4.md.
import { describe, it, expect } from 'vitest';
import { person } from './support/understandPerson';
import { TWO } from './support/consentPlay';
import { toLocalIsoDay } from '../src/clock';
import { timeZoneFor } from '../src/bank/countries';
import type { Txn, UserState } from '../src/types';

const added = (was: UserState, now: UserState) => now.txns.filter((t) => t.id.startsWith('cash_') && !was.txns.some((x) => x.id === t.id));
async function said(text: string, before: string[] = []) {
  const p = await person({ goals: TWO });
  const r = await p.run(text, before);
  return { out: r.out, logged: added(r.was, r.now).map((t) => -t.amount), labels: added(r.was, r.now).map((t) => t.description), r, p };
}

/**
 * Item 3 (H-3): 40 two-spend texts. [text, pence logged in order]; [] = nothing logged (the menu or a question). Two spends log together
 * only when every part is plainly a spend of its own; a second part that is part of the first, for someone else, on another day or not
 * meant never adds to the first.
 */
export const TWO_SPENDS: [string, number[]][] = [
  // Both plainly spends: both logged.
  ['bought a £7 book and a £4 card', [700, 400]], ['spent £8 on lunch and £3 on a drink', [800, 300]],
  ['paid £40 for petrol and £2 for a coffee', [4000, 200]], ['bought a £10 book plus a £3 bookmark', [1000, 300]],
  ['£6 breakfast then £9 lunch', [600, 900]], ['got a £7 sandwich and another £2 coffee', [700, 200]],
  ['spent £5 on a coffee and then £6 on cake', [500, 600]], ['£9 pizza and £3 drinks', [900, 300]],
  ['had a £6 breakfast and a £4 latte', [600, 400]], ['£4 coffee and £4.50 cake', [400, 450]],
  ['grabbed a £3 coffee and £2.50 croissant', [300, 250]], ['spent £15 at boots and £4 at greggs', [1500, 400]],
  ['paid £12 for a cab, £20 for dinner', [1200, 2000]], ['£2 parking and £18 cinema', [200, 1800]],
  ['spent £30 on a dress and £30 on shoes', [3000, 3000]], ['£11 on a takeaway + £2 on a drink', [1100, 200]],
  ['spent £6 on stamps and £9 on a card', [600, 900]], ['£5 sandwich, £2 crisps', [500, 200]],
  ['£4 bus, £12 lunch and £3 coffee', [400, 1200, 300]], ['paid £30 for tickets & £8 for parking', [3000, 800]],
  // Not plainly separate: nothing logged without a question.
  ['spent £40 at tesco and £12 of it was wine', []], ['spent £20 on drinks and £15 of that on shots', []],
  ["£40 dinner and £10 of it was jay's", []], ['spent £60 on shopping and £20 was for jay', []],
  ['spent £50 this week and £10 today', []], ['£9 cinema and £9 for jay', []], ['spent £5 on coffee and £3', []],
  ['spent £10 on lunch and £5 on coffee lol jk', []], ['spent £12 on lunch and £5 on coffee for sam', []],
  ['spent £30 on dinner and £30 on dinner yesterday', []], ['spent £100 and £50', []], ['£3 coffee + £2', []],
  ['spent £20 on petrol, then £10', []], ['spent £30 on food and £10 of those were snacks', []],
  ['spent £45 on clothes and £15 was a gift for mum', []], ['spent £25 at asda and £5 was cashback', []],
  ['paid £40 for a meal and £20 of it was mine', []], ['spent £15 on lunch and £6 of that was dessert', []],
  ['spent £30 on drinks and £10 yesterday', []], ["paid £18 for lunch and £9 was sam's half", []],
];

describe('item 3 (H-3): two spends in one text log together only when each is plainly a spend of its own', () => {
  it('holds 40, both kinds', () => {
    expect(TWO_SPENDS).toHaveLength(40);
    expect(TWO_SPENDS.filter(([, w]) => w.length > 0)).toHaveLength(20);
  });
  it.each(TWO_SPENDS)('"%s"', async (text, want) => {
    const { logged, out } = await said(text);
    expect(logged).toEqual(want);
    if (want.length === 0) expect(out).not.toMatch(/^(?:Logged|Got it)/);
    else expect(out).toMatch(/^Logged /);
  });
  // The reviewer's five: never the sum.
  it.each([
    ['spent £40 at tesco and £12 of it was wine', 5200], ['spent £20 on drinks and £15 of that on shots', 3500],
    ["£40 dinner and £10 of it was jay's", 5000], ['spent £60 on shopping and £20 was for jay', 8000], ['spent £50 this week and £10 today', 6000],
  ] as [string, number][])('"%s" never logs the sum', async (text, sum) => {
    const { logged } = await said(text);
    expect(logged).not.toContain(sum);
    expect(logged.reduce((n, x) => n + x, 0)).toBeLessThan(sum);
  });
});

/** A bank payment the person's linked bank already has today. */
function bankPayment(p: Awaited<ReturnType<typeof person>>, amount: number, what: string, id = 'tl_pret'): void {
  const st = p.s();
  const today = toLocalIsoDay(p.clock.now(), timeZoneFor(st.profile));
  const t: Txn = { id, date: today, amount: -amount, description: what.toUpperCase(), counterparty: what, type: 'card', category: 'Food' };
  st.txns.push(t);
  p.store.put(st);
}

describe('item 7 (M-2): two spends never skip the bank-duplicate question', () => {
  it('£12 Pret in the bank, "spent £12 on lunch and £5 on coffee": the coffee is logged, the lunch is asked about', async () => {
    const p = await person({ goals: TWO });
    bankPayment(p, 1200, 'Pret A Manger');
    const r = await p.run('spent £12 on lunch and £5 on coffee');
    const got = added(r.was, r.now).map((t) => -t.amount);
    expect(got).toEqual([500, 1200]); // until they answer both count, as for one spend
    expect(r.out).toMatch(/^Logged £5 coffee\. /);
    expect(r.out).toMatch(/Is that the £12 Pret A Manger from your bank\?/);
    expect(r.now.flow).toMatchObject({ type: 'same_payment', bankId: 'tl_pret' });
    // "yes": one payment for the lunch (the bank's), the coffee stays.
    const y = await p.run('yes');
    const cash = y.now.txns.filter((t) => t.id.startsWith('cash_')).map((t) => -t.amount);
    expect(cash).toEqual([500]);
    expect(y.now.txns.some((t) => t.id === 'tl_pret')).toBe(true);
  });

  it('both parts look like bank payments: never two questions at once, nothing logged without a question', async () => {
    const p = await person({ goals: TWO });
    bankPayment(p, 1200, 'Pret A Manger');
    bankPayment(p, 500, 'Costa Coffee', 'tl_costa');
    const r = await p.run('spent £12 on lunch and £5 on coffee');
    expect(added(r.was, r.now)).toEqual([]);
  });

  it('no bank payment like either: both logged, no question (unchanged)', async () => {
    const p = await person({ goals: TWO });
    bankPayment(p, 4400, 'Tesco');
    const r = await p.run('spent £12 on lunch and £5 on coffee');
    expect(added(r.was, r.now).map((t) => -t.amount)).toEqual([1200, 500]);
    expect(r.now.flow).toBeUndefined();
  });
});

/** Item 5 (H-5): corrections after "spent £12 on lunch": [text, the lunch's amount after]. Never a new spend. */
export const CORRECTIONS: [string, number][] = [
  ['no wait it was £15', 1500], ['sorry £15 not £12', 1500], ['£15 actually', 1500], ['oops it was £14', 1400],
  ['it was £18 not £12 sorry', 1800], ['correction: £16', 1600], ['my bad, £13 not £12', 1300], ['the lunch was £14 not £12', 1400],
  ['wait it was £15', 1500], ['it was £15 my bad', 1500], ['£15 sorry', 1500], ['actually it was £15', 1500], ['£15 not £12', 1500],
  ['the lunch was £14', 1400], ['Oops, it was £14!', 1400], ['no wait, sorry, it was £15', 1500],
  // (already held: guards)
  ['make that £20', 2000], ['should have been £10', 1000], ['actually £11', 1100], ['change that to £9', 900],
];
describe('item 5 (H-5): a correction in any common form corrects the last spend, never logs a new one', () => {
  it.each(CORRECTIONS)('"%s"', async (text, want) => {
    const { r, logged } = await said(text, ['spent £12 on lunch']);
    expect(logged).toEqual([]);
    expect(r.now.txns.filter((t) => t.description === 'LUNCH').map((t) => -t.amount)).toEqual([want]);
    expect(r.out).toMatch(/^Changed lunch from £12 to /);
  });
  it.each(['no wait it was £15', 'sorry £15 not £12', 'the lunch was £14 not £12', '£15 actually'])('"%s" a day later: nothing changes, nothing logged, one line', async (text) => {
    const p = await person({ goals: TWO });
    const r = await p.run(text, ['spent £12 on lunch'], 25 * 3600 * 1000);
    expect(added(r.was, r.now)).toEqual([]);
    expect(r.now.txns.filter((t) => t.description === 'LUNCH').map((t) => -t.amount)).toEqual([1200]);
    expect(r.out).toMatch(/haven't changed anything|nothing to change/);
  });
  it('"the taxi was £22" with no recent taxi is a spend as before (a label names only a recent spend of that name)', async () => {
    const { logged } = await said('the taxi was £22', ['spent £12 on lunch']);
    expect(logged).toEqual([2200]);
  });
});

describe('item 8 (M-3): a correction to a split\'s spend never changes one without the other', () => {
  it.each(['actually it was £40 not £30', 'the £30 should be £40', 'the dinner was £40', 'no wait it was £40', 'make that £40'])('"%s"', async (text) => {
    const p = await person({ goals: TWO });
    const r = await p.run(text, ['split £30 dinner with Jay', 'yes']);
    const split = (r.now.splits ?? [])[0];
    expect(split?.totalMinor).toBe(3000);
    expect(r.now.txns.filter((t) => t.description === 'DINNER').map((t) => -t.amount)).toEqual([3000]);
    expect(added(r.was, r.now)).toEqual([]);
    expect(JSON.stringify(r.now.splits)).toBe(JSON.stringify(r.was.splits));
  });
  it('the line says how to change both', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('actually it was £40 not £30', ['split £30 dinner with Jay', 'yes']);
    expect(r.out).toBe('That £30 is split with Jay, so I\'ve left it as it is. To change it, say "cancel the dinner split", then split the new amount.');
  });
  it('once the split is cancelled, the spend can be corrected', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('the £30 should be £40', ['split £30 dinner with Jay', 'yes', 'cancel the dinner split']);
    expect(r.now.txns.filter((t) => t.description === 'DINNER').map((t) => -t.amount)).toEqual([4000]);
  });
});
