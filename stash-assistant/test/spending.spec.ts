import { describe, expect, it } from 'vitest';
import { spendingProfile, usualByCategory, usualWeek } from '../src/engine/spending';
import { addDays } from '../src/clock';
import type { IsoDay, Obligation, Txn, TxnType } from '../src/types';

const ASOF = '2026-11-09'; // Monday: the 8 full weeks are 14 Sep .. 8 Nov

let n = 0;
const tx = (date: IsoDay, amount: number, description: string, type: TxnType = 'card'): Txn => ({
  id: `s${++n}`, date, amount, description, type,
});
const mondays = (count: number, from: IsoDay = '2026-09-14') => Array.from({ length: count }, (_, i) => addDays(from, 7 * i));

function obligation(txnIds: string[]): Obligation {
  return {
    id: 'obl_x', key: 'X', label: 'X', kind: 'bill', category: 'Bills', cadence: 'monthly', amount: 1, weeklyEquivalent: 1,
    txnIds, confidence: 1, status: 'assumed', counted: true, reasons: [],
  };
}

describe('spendingProfile', () => {
  const base: Txn[] = [
    ...mondays(8).map((d) => tx(d, -4000, 'TESCO STORES 3317')),
    ...mondays(4).map((d) => tx(d, -2000, 'TFL TRAVEL CH')),
    ...mondays(8).map((d) => tx(d, -500, 'COSTA COFFEE')),
    ...mondays(2).map((d) => tx(d, -3200, 'PRIMARK')),
  ];

  it('averages each category over 8 weeks, sorted descending, with top merchants', () => {
    const p = spendingProfile(base, [], ASOF);
    expect(p.map((c) => c.category)).toEqual(['Food', 'Transport', 'Shopping']);
    expect(p[0]).toMatchObject({ category: 'Food', weeklyAverage: 4500 }); // (32000 + 4000) / 8
    expect(p[0].topMerchants).toEqual([{ label: 'Tesco', weeklyAverage: 4000 }, { label: 'Costa', weeklyAverage: 500 }]);
    expect(p[1]).toMatchObject({ category: 'Transport', weeklyAverage: 1000 });
    expect(p[2]).toMatchObject({ category: 'Shopping', weeklyAverage: 800 });
    expect(p.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1, 10);
    expect(p[0].share).toBeCloseTo(36000 / (36000 + 6400 + 8000), 10);
  });

  it('keeps only the top 3 merchants per category', () => {
    const txns = [
      tx('2026-09-14', -4000, 'TESCO STORES 3317'), tx('2026-09-14', -3000, 'LIDL GB LONDON'),
      tx('2026-09-14', -2000, 'GREGGS PLC'), tx('2026-09-14', -1000, 'NANDOS'),
    ];
    const food = spendingProfile(txns, [], ASOF)[0];
    expect(food.topMerchants.map((m) => m.label)).toEqual(['Tesco', 'Lidl', 'Greggs']);
  });

  it('only looks at the last 8 full Mon-Sun weeks before asOf', () => {
    const txns = [
      ...base,
      tx('2026-09-13', -99900, 'ARGOS'),  // Sunday before the window
      tx('2026-11-09', -99900, 'CURRYS'), // asOf itself
      tx('2026-11-10', -99900, 'CURRYS'),
    ];
    expect(spendingProfile(txns, [], ASOF)).toEqual(spendingProfile(base, [], ASOF));
  });

  it('a mid-week asOf excludes the partial current week', () => {
    const txns = [...base, tx('2026-11-11', -99900, 'CURRYS')];
    // asOf is Thursday 12 Nov: the window is still the 8 full weeks before Mon 9 Nov
    expect(spendingProfile(txns, [], '2026-11-12')).toEqual(spendingProfile(base, [], ASOF));
  });

  it('leaves out obligation payments, own transfers, savings and money in', () => {
    const rent = tx('2026-10-01', -85000, 'LANDLORD LTD RENT', 'standing_order');
    const txns = [
      ...base, rent,
      tx('2026-10-02', -20000, 'TO SAVINGS POT', 'transfer_own'),
      tx('2026-10-03', -5000, 'MONZO SAVINGS ISA', 'standing_order'),
      tx('2026-10-04', 214000, 'ACME LTD SALARY', 'bacs'),
    ];
    const p = spendingProfile(txns, [obligation([rent.id])], ASOF);
    expect(p.map((c) => c.category)).toEqual(['Food', 'Transport', 'Shopping']);
    expect(usualWeek(txns, [obligation([rent.id])], ASOF)).toBe(4500 + 800 + 1000);
  });

  it('averages over the weeks of history when there are fewer than 8', () => {
    const txns = [tx('2026-10-19', -3000, 'TESCO STORES 3317'), tx('2026-10-26', -3000, 'TESCO STORES 3317')];
    // first txn is 21 days before 9 Nov: 3 weeks of history
    expect(spendingProfile(txns, [], ASOF)[0].weeklyAverage).toBe(2000);
  });

  it('categorises txns that have no category yet and respects ones that do', () => {
    const set: Txn = { ...tx('2026-09-14', -5000, 'MYSTERY SHOP'), category: 'Health' };
    const p = spendingProfile([set, tx('2026-09-14', -1000, 'BOOTS')], [], ASOF);
    expect(p).toHaveLength(1);
    expect(p[0].category).toBe('Health');
    expect(p[0].topMerchants[0].label).toBe('Mystery Shop');
  });

  it('cash withdrawals show as Cash under Other', () => {
    const p = spendingProfile([tx('2026-09-14', -4000, 'CASH WITHDRAWAL', 'atm')], [], ASOF);
    expect(p[0]).toMatchObject({ category: 'Other', weeklyAverage: 500 });
    expect(p[0].topMerchants[0].label).toBe('Cash');
  });

  it('empty history gives an empty profile', () => {
    expect(spendingProfile([], [], ASOF)).toEqual([]);
    expect(usualWeek([], [], ASOF)).toBe(0);
  });
});

describe('usualByCategory and usualWeek', () => {
  const txns = [...mondays(8).map((d) => tx(d, -4000, 'TESCO STORES 3317')), ...mondays(4).map((d) => tx(d, -2000, 'TFL TRAVEL CH'))];
  it('map categories to weekly averages; usualWeek is their sum', () => {
    expect(usualByCategory(txns, [], ASOF)).toEqual({ Food: 4000, Transport: 1000 });
    expect(usualWeek(txns, [], ASOF)).toBe(5000);
  });
});
