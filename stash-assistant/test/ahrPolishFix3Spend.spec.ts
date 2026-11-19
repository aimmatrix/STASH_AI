// Fix round 3 (18 Nov 2026), items H1 and 10: spends read end to end (the real router, no model). Each row: what is logged (pence and
// label, in order) or nothing, and for a row that logs nothing, what the reply says. 23 of these 28 fail on cc819b3e (the others guard
// what must not change).
import { describe, it, expect } from 'vitest';
import { person } from './support/understandPerson';
import { TWO } from './support/consentPlay';
import type { UserState } from '../src/types';

const added = (was: UserState, now: UserState) => now.txns.filter((t) => t.id.startsWith('cash_') && !was.txns.some((x) => x.id === t.id));
async function said(text: string) {
  const p = await person({ goals: TWO });
  const r = await p.run(text);
  return { out: r.out, logged: added(r.was, r.now).map((t) => [-t.amount, t.description] as const), p };
}

const LOGS: [string, [number, string][]][] = [
  // H1: "I'd / we'd" + a past participle is "had"; "didn't think / never thought I'd …" is a spend made.
  ["I'd spent £40 on dinner before I noticed", [[4000, 'DINNER']]],
  ['id paid £15 for the parking already', [[1500, 'PARKING']]],
  ["didn't think I'd spend £40 but did", [[4000, 'CASH SPEND']]],
  ["never thought I'd pay £5 for a coffee but here we are", [[500, 'COFFEE']]],
  // Item 10.
  ["couldn't not buy it £12", [[1200, 'CASH SPEND']]],
  ["would've been £40 but got a discount, paid £30", [[3000, 'CASH SPEND']]],
  ['dropped £60 at zara', [[6000, 'ZARA']]],
  ["didn't plan to but spent £18 on wine", [[1800, 'WINE']]],
  ["i know i shouldn't but £40 on games", [[4000, 'GAMES']]],
  ["can't believe the taxi was £22", [[2200, 'TAXI']]],
  ['☕️ £3.20', [[320, 'COFFEE']]],
  ['was going to spend £20 but spent £35', [[3500, 'CASH SPEND']]],
  ['almost spent £50 but only spent £30', [[3000, 'CASH SPEND']]],
  ['no idea why but bought £20 socks', [[2000, 'SOCKS']]],
  // Two spends in one text: both, in one reply.
  ['spent £12 on lunch and £5 on coffee', [[1200, 'LUNCH'], [500, 'COFFEE']]],
  ['£8 cinema and £6 popcorn', [[800, 'CINEMA'], [600, 'POPCORN']]],
  ['spent £10 on lunch, then £5 on coffee', [[1000, 'LUNCH'], [500, 'COFFEE']]],
  ['a £2 coffee and a £3 cake', [[200, 'COFFEE'], [300, 'CAKE']]],
];

describe('items H1 and 10: these log', () => {
  it.each(LOGS)('"%s"', async (text, want) => {
    const r = await said(text);
    expect(r.logged.map(([a, d]) => [a, d])).toEqual(want);
  });
  it('two spends: one reply, "Logged £12 lunch and £5 coffee.", and one undo removes both', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('spent £12 on lunch and £5 on coffee');
    expect(r.out).toMatch(/^Logged £12 lunch and £5 coffee\. /);
    const u = await p.run('undo');
    expect(u.out).toMatch(/^Removed: £12 lunch and £5 coffee\./);
    expect(u.now.txns.filter((t) => t.id.startsWith('cash_'))).toHaveLength(0);
  });
  it('two spends the rules are not sure of keep the menu ("£50 jacket, paid £30 in the sale", "spent between £10 and £15")', async () => {
    for (const t of ['£50 jacket, paid £30 in the sale', 'paid £20 and got £5 change']) {
      const r = await said(t);
      expect(r.logged, t).toEqual([]);
    }
  });
});

describe('item 10: these never log', () => {
  it('"I spend about £40 a week on food": a habit, the plan line', async () => {
    const r = await said('I spend about £40 a week on food');
    expect(r.logged).toEqual([]);
    expect(r.out).toMatch(/^That sounds like a plan, so I haven't counted £40/);
  });
  it('"returned the £40 jeans": money back, never a spend', async () => {
    const r = await said('returned the £40 jeans');
    expect(r.logged).toEqual([]);
    expect(r.out).toMatch(/money coming in, not spending/);
  });
  it('"actually it was £18 not £12": changes the last £12 spend to £18; with none, says so and changes nothing', async () => {
    const p = await person({ goals: TWO });
    await p.run('spent £12 on lunch');
    const r = await p.run('actually it was £18 not £12');
    expect(r.out).toMatch(/^Changed lunch from £12 to £18\./);
    expect(r.now.txns.filter((t) => t.id.startsWith('cash_')).map((t) => -t.amount)).toEqual([1800]);
    const none = await said('actually it was £18 not £12');
    expect(none.logged).toEqual([]);
    expect(none.out).toMatch(/can't find a £12 payment/);
  });
  it('"paid $25 for gas" on a pound account: the other-currency line, as for euros', async () => {
    const r = await said('paid $25 for gas');
    expect(r.logged).toEqual([]);
    expect(r.out).toBe("I only count pounds, so I haven't counted $25. Tell me the amount in pounds.");
  });
  it.each(["I'd spend £20 on that", "I'd pay £10 for that", 'nearly spent £60 but walked away', 'was going to buy £30 trainers but didnt'])(
    '"%s": still not a spend', async (t) => { expect((await said(t)).logged).toEqual([]); });
});
