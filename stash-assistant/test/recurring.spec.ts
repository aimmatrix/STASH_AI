import { describe, expect, it } from 'vitest';
import { detectObligations } from '../src/engine/recurring';
import { addMonthsClamped } from '../src/engine/cadence';
import { addDays } from '../src/clock';
import type { AnswerRule, IsoDay, Obligation, Txn, TxnType } from '../src/types';

const ASOF = '2026-11-09'; // a Monday

let n = 0;
const tx = (date: IsoDay, amount: number, description: string, type: TxnType, counterparty?: string): Txn => ({
  id: `o${++n}`, date, amount, description, type, counterparty,
});
const monthly = (start: IsoDay, count: number, amount: number, description: string, type: TxnType, cp?: string) =>
  Array.from({ length: count }, (_, i) => tx(addMonthsClamped(start, i), amount, description, type, cp));
const every = (start: IsoDay, step: number, count: number, amount: number, description: string, type: TxnType) =>
  Array.from({ length: count }, (_, i) => tx(addDays(start, step * i), amount, description, type));
const find = (list: Obligation[], includes: string) => list.find((o) => o.key.includes(includes));

describe('known bills and subscriptions', () => {
  it('a price rise keeps the latest amount and a high confidence', () => {
    const txns = [
      ...monthly('2025-12-20', 6, -1099, 'NETFLIX.COM', 'card'),
      ...monthly('2026-06-20', 5, -1299, 'NETFLIX.COM', 'card'),
    ]; // last 2026-10-20
    const o = find(detectObligations(txns, ASOF), 'NETFLIX')!;
    expect(o).toMatchObject({
      id: 'obl_netflix', label: 'Netflix', kind: 'subscription', category: 'Subscriptions', cadence: 'monthly',
      amount: 1299, weeklyEquivalent: 300, status: 'assumed', counted: true, dayOfMonth: 20, nextDue: '2026-11-20',
    });
    expect(o.confidence).toBeGreaterThanOrEqual(0.8);
    expect(o.txnIds).toHaveLength(11);
  });

  it('housing, bills and gyms get the right kind, label and weekly equivalent', () => {
    const txns = [
      ...monthly('2025-12-01', 12, -85000, 'LANDLORD LTD RENT', 'standing_order'),
      ...monthly('2025-12-01', 12, -11800, 'LBH COUNCIL TAX', 'direct_debit'),
      ...monthly('2025-12-03', 12, -2499, 'PUREGYM LTD', 'direct_debit'),
      ...monthly('2025-12-15', 11, -1800, 'THREE MOBILE', 'direct_debit'),
      ...monthly('2025-12-05', 12, -1099, 'APPLE.COM/BILL', 'card', 'Apple Music'),
    ];
    const out = detectObligations(txns, ASOF);
    expect(out.map((o) => o.label).sort()).toEqual(['Apple Music', 'Council tax', 'PureGym', 'Rent', 'Three']);
    expect(find(out, 'LANDLORD')).toMatchObject({ kind: 'housing', category: 'Housing', weeklyEquivalent: 19615, amount: 85000 });
    expect(find(out, 'COUNCIL')).toMatchObject({ kind: 'bill', category: 'Bills', weeklyEquivalent: 2723 });
    expect(find(out, 'PUREGYM')).toMatchObject({ kind: 'subscription', weeklyEquivalent: 577 });
    expect(find(out, 'THREE')).toMatchObject({ kind: 'bill', weeklyEquivalent: 415 });
    expect(find(out, 'APPLE MUSIC')).toMatchObject({ kind: 'subscription', weeklyEquivalent: 254 });
    expect(out.every((o) => o.counted && o.status === 'assumed')).toBe(true);
  });

  it('mortgage is labelled Mortgage; quarterly rent is spread over 52 weeks', () => {
    const mortgage = monthly('2025-12-01', 12, -112000, 'NATIONWIDE MORTGAGE', 'standing_order');
    expect(detectObligations(mortgage, ASOF)[0]).toMatchObject({ label: 'Mortgage', kind: 'housing' });
    const rent = ['2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01'].map((d) => tx(d, -165000, 'STUDENT HALLS LTD RENT', 'standing_order'));
    const o = detectObligations(rent, ASOF)[0];
    expect(o).toMatchObject({ label: 'Rent', kind: 'housing', cadence: 'quarterly', amount: 165000, weeklyEquivalent: 12692, nextDue: '2027-01-01' });
  });

  it('weekly subscriptions need 3 sightings', () => {
    const three = every('2026-10-19', 7, 4, -299, 'DUOLINGO', 'card'); // 19 Oct .. 9 Nov would include asOf; 4 -> last 2 Nov
    const o = detectObligations(three, ASOF)[0];
    expect(o).toMatchObject({ label: 'Duolingo', cadence: 'weekly', amount: 299, weeklyEquivalent: 299 });
    expect(detectObligations(every('2026-10-26', 7, 2, -299, 'DUOLINGO', 'card'), ASOF)).toEqual([]);
  });

  it('a debt shows payments left when the bank text says "3 OF 6"', () => {
    const txns = [1, 2, 3].map((k) => tx(addDays('2026-10-12', 14 * (k - 1)), -3300, `KLARNA*ASOS ${k} OF 6`, 'card'));
    const o = detectObligations(txns, ASOF)[0];
    expect(o).toMatchObject({ label: 'Klarna', kind: 'debt', cadence: 'fortnightly', amount: 3300 });
    expect(o.reasons.join(' ')).toContain('3 payments left');
  });

  it('a debt without a count simply omits payments left', () => {
    const o = detectObligations(every('2026-09-14', 14, 4, -3300, 'KLARNA*ASOS', 'card'), ASOF)[0];
    expect(o.kind).toBe('debt');
    expect(o.reasons.join(' ')).not.toContain('left');
  });
});

describe('what never becomes an obligation', () => {
  it('everyday card spends, however regular', () => {
    const txns = [
      ...every('2026-05-04', 7, 26, -4000, 'TESCO STORES 3317', 'card'),
      ...every('2026-05-04', 1, 150, -280, 'TFL TRAVEL CH', 'card'),
      ...every('2026-05-04', 7, 26, -1500, 'UNKNOWN SHOP 12', 'card'),
    ];
    expect(detectObligations(txns, ASOF)).toEqual([]);
  });

  it('a single sighting (a yearly AA paid once) is ignored', () => {
    expect(detectObligations([tx('2026-03-14', -15900, 'THE AA MEMBERSHIP', 'direct_debit')], ASOF)).toEqual([]);
  });

  it('own transfers, ATM and credits are never candidates', () => {
    const txns = [
      ...monthly('2026-05-01', 6, -20000, 'TO SAVINGS POT', 'transfer_own'),
      ...monthly('2026-05-02', 6, -5000, 'CASH WITHDRAWAL', 'atm'),
      ...monthly('2026-05-03', 6, 5000, 'NETFLIX.COM', 'card'),
    ];
    expect(detectObligations(txns, ASOF)).toEqual([]);
  });

  it('series with no cycle are skipped', () => {
    const dates = ['2026-01-03', '2026-01-20', '2026-03-29', '2026-04-02', '2026-07-15'];
    expect(detectObligations(dates.map((d) => tx(d, -5000, 'PAYPAL TRANSFER', 'direct_debit')), ASOF)).toEqual([]);
  });
});

describe('people', () => {
  const jones = () => monthly('2025-12-02', 12, -65000, 'R JONES', 'standing_order', 'R JONES');

  it('regular payments to a person are asked about but set aside (counted), capped at 0.6', () => {
    const o = detectObligations(jones(), ASOF)[0];
    expect(o).toMatchObject({
      id: 'obl_r_jones', label: 'R Jones', kind: 'other', cadence: 'monthly', amount: 65000,
      weeklyEquivalent: 15000, status: 'needs_answer', counted: true,
    });
    expect(o.confidence).toBeLessThanOrEqual(0.6);
  });

  it('a big share of income makes it housing, still a question', () => {
    expect(detectObligations(jones(), ASOF, { incomeWeekly: 70000 })[0]).toMatchObject({ kind: 'housing', status: 'needs_answer', counted: true });
    expect(detectObligations(jones(), ASOF, { incomeWeekly: 76250 })[0].kind).toBe('other'); // 15,000 < 20%
  });
});

describe('stopped series', () => {
  it('returns Disney+ as stopped, not counted', () => {
    const txns = monthly('2026-03-12', 6, -799, 'DISNEY PLUS', 'card'); // last 2026-08-12, 89 days ago
    const o = detectObligations(txns, ASOF)[0];
    expect(o).toMatchObject({ label: 'Disney+', status: 'needs_answer', counted: false });
    expect(o.reasons.join(' ')).toContain('stopped');
    expect(o.nextDue).toBeUndefined();
  });

  it('a payment that is a little late is not stopped', () => {
    const txns = monthly('2026-03-24', 7, -799, 'DISNEY PLUS', 'card'); // last 2026-09-24, 46 days
    expect(detectObligations(txns, '2026-11-09')[0].counted).toBe(false);
    expect(detectObligations(txns, '2026-11-08')[0].counted).toBe(true); // 45 days
  });
});

describe('unknown direct debits and answer rules', () => {
  it('an unknown regular direct debit is an obligation of kind other', () => {
    const o = detectObligations(monthly('2025-12-09', 11, -4000, 'JB PLUMBING SERVICES', 'direct_debit'), ASOF)[0];
    expect(o).toMatchObject({ kind: 'other', category: 'Other', label: 'Jb Plumbing Services', status: 'assumed', counted: true });
  });

  const jones = monthly('2025-12-02', 12, -65000, 'R JONES', 'standing_order', 'R JONES');

  it.each([
    ['rent', 'housing', 'Rent'],
    ['bill', 'bill', 'R Jones'],
    ['savings', 'savings', 'R Jones'],
  ] as const)('meaning %s confirms and counts', (meaning, kind, label) => {
    const rules: AnswerRule[] = [{ key: 'R JONES', meaning }];
    const o = detectObligations(jones, ASOF, { rules })[0];
    expect(o).toMatchObject({ status: 'confirmed', counted: true, kind, label });
  });

  it.each(['one_off', 'ignore', 'payback'] as const)('meaning %s excludes it', (meaning) => {
    const o = detectObligations(jones, ASOF, { rules: [{ key: 'r jones', meaning }] })[0];
    expect(o).toMatchObject({ status: 'excluded', counted: false });
    expect(o.nextDue).toBeUndefined();
  });

  it('a rent rule also makes a non-bill-like card series an obligation', () => {
    const txns = monthly('2026-01-05', 8, -40000, 'BLUE DOOR ESTATES', 'card');
    expect(detectObligations(txns, ASOF)).toEqual([]);
    expect(detectObligations(txns, ASOF, { rules: [{ key: 'BLUE DOOR ESTATES', meaning: 'rent' }] })[0]).toMatchObject({ kind: 'housing', counted: true });
  });
});

describe('ids and ordering', () => {
  it('stable ids and largest weekly cost first', () => {
    const txns = [
      ...monthly('2025-12-20', 12, -1299, 'NETFLIX.COM', 'card'),
      ...monthly('2025-12-01', 12, -85000, 'LANDLORD LTD RENT', 'standing_order'),
    ];
    const a = detectObligations(txns, ASOF);
    const b = detectObligations([...txns].reverse(), ASOF);
    expect(a.map((o) => o.id)).toEqual(['obl_landlord_ltd_rent', 'obl_netflix']);
    expect(b.map((o) => o.id)).toEqual(a.map((o) => o.id));
  });
});
