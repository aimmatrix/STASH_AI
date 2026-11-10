// Task 2.3 review round 3: the money-firm check (MONEY_FIRM_RULE, engine/income.ts) reads the PAYER, never routing words.
//
// A steady monthly salary or pension that the code before task 2.3 (8f70eb35) counted must count exactly the same: routing words
// a bank writes before or after the payer ('BANK TRANSFER FROM', 'BANK GIRO CREDIT', 'VIA ZENITH BANK') and ordinary employer
// words (PENSIONS, INVESTMENTS, EXCHANGE, a bank's name inside a longer company name) do not make a payer a money firm.
// Money from a named e-money, payment or investment firm, from a bank or card company itself, or expenses still waits for an answer.
//
// The expected figures in the sweep were computed by running 8f70eb35's engine (a `git archive` copy) on these same rows, and are
// written out here, not taken from today's engine.
import { describe, expect, it } from 'vitest';
import { localAt } from '../src/clock';
import { analyse } from '../src/engine/analyse';
import { planWeek } from '../src/engine/budget';
import { detectIncome } from '../src/engine/income';
import { mapMonoTxn } from '../src/bank/mono';
import { mapTrueLayerTxn } from '../src/bank/truelayer';
import type { IsoDay, Pence, Txn } from '../src/types';

const ASOF = '2026-11-09';
/** Six monthly pay days, the last working day of May to October 2026 (31 Aug is a bank holiday: paid Fri 28 Aug). */
const PAY_DAYS: IsoDay[] = ['2026-05-29', '2026-06-30', '2026-07-31', '2026-08-28', '2026-09-30', '2026-10-30'];

let n = 0;
type Source = 'raw' | 'tl' | 'mono';
/** One credit as the source writes it: a plain BACS row (£2,500), a TrueLayer CREDIT row (£2,500), or a Mono credit (₦350,000). */
function credit(src: Source, day: IsoDay, description: string): Txn {
  if (src === 'tl') {
    return mapTrueLayerTxn({
      transaction_id: `mf${++n}`, timestamp: localAt(day, '09:30').toISOString(), description, amount: 2500, currency: 'GBP',
      transaction_type: 'CREDIT', transaction_category: 'CREDIT',
    });
  }
  if (src === 'mono') return mapMonoTxn({ id: `mf${++n}`, narration: description, amount: 350000 * 100, type: 'credit', date: `${day}T09:00:00.000Z` });
  return { id: `mf${++n}`, date: day, amount: 250000, description, type: 'bacs' };
}
const monthly = (src: Source, description: string): Txn[] => PAY_DAYS.map((d) => credit(src, d, description));

function counted(txns: Txn[], asOf: IsoDay = ASOF): { incomeWeekly: Pence; questions: number } {
  const a = analyse({ txns, asOf });
  return {
    incomeWeekly: planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: asOf, usualWeek: 0 }).incomeWeekly,
    questions: a.questions.length,
  };
}

/** £2,500 a month x 12 / 52, and ₦350,000 a month x 12 / 52, in minor units: what 8f70eb35 counts for each row below. */
const GBP_8F70 = 57692;
const NGN_8F70 = 8076923;

/** Ordinary UK and Nigerian salary and pension shapes, routing words before and after the payer, and 8f70eb35's counted weekly figure. */
const SWEEP: [Source, string, Pence][] = [
  // UK: routing words before the payer
  ['raw', 'BANK TRANSFER FROM ACME LTD', GBP_8F70],
  ['raw', 'BANK CREDIT ACME LTD', GBP_8F70],
  ['tl', 'BANK GIRO CREDIT REF ACME LTD', GBP_8F70],
  ['raw', 'BGC ACME LTD', GBP_8F70],
  ['tl', 'FASTER PAYMENTS RECEIVED FROM ACME LTD', GBP_8F70],
  ['tl', 'BANK GIRO CREDIT ACME LTD SALARY', GBP_8F70],
  ['raw', 'BACS CREDIT ACME LTD WAGES', GBP_8F70],
  // UK: routing words after the payer
  ['raw', 'ACME LTD BANK GIRO CREDIT', GBP_8F70],
  ['raw', 'ACME LTD BANK TRANSFER', GBP_8F70],
  ['tl', 'ACME LTD VIA BANK TRANSFER', GBP_8F70],
  ['tl', 'ACME LTD PAYROLL BANK CREDIT', GBP_8F70],
  ['tl', 'ACME LTD FP 10/11/26', GBP_8F70],
  ['tl', 'ACME LTD SALARY', GBP_8F70],
  // UK: pensions, and employers whose names hold a finance word or a bank's name
  ['raw', 'TEACHERS PENSIONS', GBP_8F70],
  ['raw', 'NHS PENSIONS', GBP_8F70],
  ['raw', 'CIVIL SERVICE PENSION SCHEME', GBP_8F70],
  ['raw', 'ACME PENSION TRUSTEES LTD', GBP_8F70],
  ['raw', 'ACME INVESTMENTS LTD', GBP_8F70],
  ['raw', 'CORN EXCHANGE LTD', GBP_8F70],
  ['raw', 'ACME SECURITIES LTD', GBP_8F70],
  ['raw', 'ACME WEALTH MANAGEMENT LTD', GBP_8F70],
  ['raw', 'LLOYDS PHARMACY LTD', GBP_8F70],
  ['raw', 'NATIONWIDE LOGISTICS LTD', GBP_8F70],
  ['raw', 'FLUID DESIGN LTD', GBP_8F70],
  ['raw', 'CHASE FARM HOSPITAL', GBP_8F70],
  ['tl', 'BGC STARLING ENGINEERING LTD', GBP_8F70],
  // Nigeria (Mono narrations, naira)
  ['mono', 'NIP TRF FROM ACME NIG LTD VIA ZENITH BANK', NGN_8F70],
  ['mono', 'NIP TRF FROM ACME NIG LTD VIA OPAY', NGN_8F70],
  ['mono', 'TRANSFER FROM ACME NIG LTD ACCESS BANK', NGN_8F70],
  ['mono', 'ACME NIG LTD SALARY VIA GTBANK', NGN_8F70],
  ['mono', 'TRF FROM ACME NIG LTD/SALARY', NGN_8F70],
  ['mono', 'NIP/ACME NIGERIA LTD/SALARY', NGN_8F70],
  ['mono', 'SAL ACME NIG LTD', NGN_8F70],
  ['mono', 'NIP TRF FROM FEDERAL MINISTRY OF FINANCE VIA CBN', NGN_8F70],
  ['mono', 'ACME NIG LTD PENSION FUND ADMINISTRATORS', NGN_8F70],
  // Fix round (task 2.3): employers whose names contain a money firm's name, or a firm only in their reference. The firm is not the
  // payer, so the pay counts as at 8f70eb35.
  ['raw', 'WISE OWL NURSERY LTD', GBP_8F70],
  ['raw', 'THE WISE GROUP', GBP_8F70],
  ['tl', 'BGC THE WISE GROUP', GBP_8F70],
  ['raw', 'KRAKEN TECHNOLOGIES LTD', GBP_8F70],
  ['raw', 'VANGUARD SECURITY LTD', GBP_8F70],
  ['raw', 'NUTMEG RESTAURANTS LTD', GBP_8F70],
  ['mono', 'NIP TRF FROM WISE LOGISTICS NIG LTD', NGN_8F70],
  ['raw', 'ACME LTD REF PAYPAL FEES', GBP_8F70],
  ['raw', 'ACME LTD SALARY AND EXPENSES', GBP_8F70],
  // Probes: more employer names holding a firm's or bank's name (all counted by 8f70eb35, checked on a `git archive` copy).
  ['raw', 'WISEMAN BUILDERS LTD', GBP_8F70],
  ['raw', 'PAYPOINT LTD', GBP_8F70],
  ['raw', 'REVOLUTION FITNESS LTD', GBP_8F70],
  ['raw', 'BINANCE CAFE LTD', GBP_8F70],
  ['raw', 'SKRILLEX TOURING LTD', GBP_8F70],
  ['raw', 'VANGUARD HEALTHCARE LTD', GBP_8F70],
  ['raw', 'COINBASE COFFEE LTD', GBP_8F70],
  ['raw', 'ETORO RESTAURANT GROUP', GBP_8F70],
  ['raw', 'FREETRADE MOTORS LTD', GBP_8F70],
  ['raw', 'KRAKEN PLUMBING LTD', GBP_8F70],
  ['raw', 'PAYONEER EVENTS LTD', GBP_8F70],
  // Fix round 2: an employer named beside a firm used only for routing.
  ['raw', 'ACME LTD VIA WISE', GBP_8F70],
  ['tl', 'ACME LTD VIA WISE', GBP_8F70],
];

describe('MONEY_FIRM_RULE reads the payer, not routing words: steady pay counts as it did before task 2.3', () => {
  for (const [src, description, expected] of SWEEP) {
    it(`${src} "${description}": counted at 8f70eb35's weekly figure, with no question`, () => {
      expect(counted(monthly(src, description))).toEqual({ incomeWeekly: expected, questions: 0 });
    });
  }

  it('the sweep covers at least 15 shapes, UK and Nigerian, with routing words before and after the payer', () => {
    expect(SWEEP.length).toBeGreaterThanOrEqual(15);
    expect(SWEEP.some(([s]) => s === 'mono')).toBe(true);
  });
});

describe('MONEY_FIRM_RULE still holds back money that is not clearly pay', () => {
  it('a steady monthly credit from a named money firm, a bank or card company itself, or expenses: £0 and one question', () => {
    for (const [src, description] of [
      ['raw', 'WISE PAYMENTS LIMITED'], ['raw', 'COINBASE UK LTD'], ['raw', 'REVOLUT LTD'], ['raw', 'PAYPAL TRANSFER'],
      ['raw', 'VANGUARD ASSET MANAGEMENT LTD'], ['raw', 'AMERICAN EXPRESS SERVICES EUROPE LTD'], ['raw', 'BARCLAYCARD'],
      ['raw', 'HSBC UK BANK PLC'], ['raw', 'LLOYDS BANK PLC'], ['raw', 'NATIONWIDE BUILDING SOCIETY'], ['raw', 'HALIFAX'],
      ['raw', 'FROM MONZO'], ['raw', 'FROM MONZO SALARY'], ['raw', 'MONZO SALARY POT'], ['raw', 'ACME LTD EXPENSES'],
      ['tl', 'BANK GIRO CREDIT REF WISE PAYMENTS LTD'],
    ] as [Source, string][]) {
      const txns = monthly(src, description);
      expect(counted(txns), description).toEqual({ incomeWeekly: 0, questions: 1 });
      expect(detectIncome(txns, ASOF)[0], description).toMatchObject({ status: 'needs_answer', counted: false });
    }
  });

  // Fix round 2 (fail-safe): a firm's name is released only when the other words make up an employer (a name with a company
  // marker that is not the firm's own). A person's name, the user's own words, or another bank beside the firm hold the credit.
  it('a person or the user\'s own money moved through a firm waits: £0 and one question', () => {
    for (const [src, description] of [
      ['tl', 'PAYPAL TRANSFER JOHN SMITH'], ['tl', 'J SMITH SENT FROM REVOLUT'], ['tl', 'JOHN SMITH VIA WISE'],
      ['raw', 'JOHN SMITH SENT FROM WISE'], ['raw', 'FROM MONZO VIA WISE'], ['raw', 'FROM MY REVOLUT'],
      // Moved here from the counted sweep (it was a probe row last round): no company marker, so nothing shows it is an employer
      // and not a firm's product. Held on purpose: one question, never uncertain money counted.
      ['raw', 'NUTMEG TREE NURSERY'],
    ] as [Source, string][]) {
      const txns = monthly(src, description);
      expect(counted(txns), description).toEqual({ incomeWeekly: 0, questions: 1 });
      expect(detectIncome(txns, ASOF)[0], description).toMatchObject({ status: 'needs_answer', counted: false });
    }
  });

  it('a firm\'s own registered name or payout code, even with LTD or INC, waits: £0 and one question', () => {
    for (const [src, description] of [
      ['raw', 'NUTMEG SAVING AND INVESTMENT LTD'], ['raw', 'REVOLUT BANK UAB'], ['raw', 'PAYPAL (EUROPE) S.A R.L. ET CIE S.C.A.'],
      ['raw', 'HARGREAVES LANSDOWN NOMINEES LTD'], ['raw', 'COINBASE GLOBAL INC'], ['raw', 'PAYPAL PPWDL ABCXYZQ'],
      ['raw', 'WISE HOLDINGS'], ['raw', 'KRAKEN DIGITAL ASSET EXCHANGE'], ['raw', 'REVOLUT PAYMENTS UAB'], ['raw', 'PAYPAL PTE LTD'],
      ['raw', 'REVOLUT TOPUP'], ['raw', 'PAYONEER CLIENT PAYMENT'], ['tl', 'COINBASE GLOBAL INC'], ['tl', 'PAYPAL PPWDL ABCXYZQ'],
    ] as [Source, string][]) {
      const txns = monthly(src, description);
      expect(counted(txns), description).toEqual({ incomeWeekly: 0, questions: 1 });
      expect(detectIncome(txns, ASOF)[0], description).toMatchObject({ status: 'needs_answer', counted: false });
    }
  });

  it('a firm\'s own name and legal form followed by a reference in words waits: £0 and one question', () => {
    for (const [src, description] of [
      ['raw', 'WISE PAYMENTS LIMITED JOHN SMITH'], ['tl', 'WISE PAYMENTS LIMITED JOHN SMITH'], ['raw', 'PAYPAL UK LTD JOHN SMITH'],
      ['raw', 'REVOLUT LTD JOHN SMITH'], ['raw', 'WISE PAYMENTS LIMITED RENT SHARE'], ['raw', 'REVOLUT LTD RENT'],
      ['raw', 'COINBASE UK LTD CASHOUT'], ['raw', 'COINBASE UK LTD CB WITHDRAWAL'], ['raw', 'TRADING 212 UK LTD WITHDRAWAL ABCDEF'],
      ['raw', 'WISE PAYMENTS LTD JSMITH'], ['raw', 'PAYPAL EUROPE LTD JOHN'],
    ] as [Source, string][]) {
      const txns = monthly(src, description);
      expect(counted(txns), description).toEqual({ incomeWeekly: 0, questions: 1 });
    }
  });

  it('a firm with nothing beside its name but firm words, legal form or routing is still the payer: £0 and one question', () => {
    for (const [src, description] of [
      ['raw', 'TRADING 212 UK LTD'], ['raw', 'PAYPAL UK LTD'], ['raw', 'PAYPAL EUROPE SARL ET CIE SCA'], ['raw', 'WISE EUROPE SA'],
      ['raw', 'TRANSFERWISE'], ['raw', 'FROM WISE'], ['raw', 'PAYPAL PAYMENT'], ['raw', 'HARGREAVES LANSDOWN'], ['raw', 'CRYPTO.COM'],
      ['mono', 'NIP TRF FROM WISE'],
    ] as [Source, string][]) {
      const txns = monthly(src, description);
      expect(counted(txns), description).toEqual({ incomeWeekly: 0, questions: 1 });
      expect(detectIncome(txns, ASOF)[0], description).toMatchObject({ status: 'needs_answer', counted: false });
    }
  });

  it('SALARY with a company marker wins over EXPENSES; EXPENSES alone still waits', () => {
    expect(counted(monthly('raw', 'ACME LTD SALARY AND EXPENSES'))).toEqual({ incomeWeekly: GBP_8F70, questions: 0 });
    expect(detectIncome(monthly('raw', 'ACME LTD SALARY AND EXPENSES'), ASOF)[0]).toMatchObject({ status: 'assumed', counted: true });
    expect(counted(monthly('raw', 'ACME LTD EXPENSES'))).toEqual({ incomeWeekly: 0, questions: 1 });
    expect(detectIncome(monthly('raw', 'ACME LTD EXPENSES'), ASOF)[0]).toMatchObject({ status: 'needs_answer', counted: false });
  });

  it('a firm named only in the reference of a credit with no other payer still waits; an employer\'s reference naming a firm does not', () => {
    expect(counted(monthly('tl', 'BANK GIRO CREDIT REF WISE PAYMENTS LTD'))).toEqual({ incomeWeekly: 0, questions: 1 });
    expect(counted(monthly('raw', 'ACME LTD REF PAYPAL FEES'))).toEqual({ incomeWeekly: GBP_8F70, questions: 0 });
  });

  it('a bank employer whose credit says SALARY with a company marker is still pay', () => {
    expect(counted(monthly('raw', 'BARCLAYS BANK UK PLC SALARY'))).toEqual({ incomeWeekly: GBP_8F70, questions: 0 });
    expect(counted(monthly('raw', 'LLOYDS BANK PLC PAYROLL'))).toEqual({ incomeWeekly: GBP_8F70, questions: 0 });
  });

  it('irregular Revolut credits wait like Wise, Coinbase and Amex ones', () => {
    const days: [IsoDay, number][] = [['2026-05-12', 200], ['2026-06-09', 350], ['2026-06-23', 500], ['2026-07-21', 300], ['2026-08-11', 450], ['2026-09-15', 250], ['2026-10-06', 400]];
    const txns: Txn[] = [
      { id: 'mf-start', date: '2026-05-01', amount: -500, description: 'TESCO STORES 3317', type: 'card' },
      ...days.map(([d, p]) => mapTrueLayerTxn({
        transaction_id: `mf${++n}`, timestamp: localAt(d, '09:30').toISOString(), description: 'REVOLUT LTD', amount: p, currency: 'GBP',
        transaction_type: 'CREDIT', transaction_category: 'CREDIT',
      })),
    ];
    expect(detectIncome(txns, ASOF).find((s) => s.key === 'REVOLUT LTD')).toMatchObject({ status: 'needs_answer', counted: false });
    expect(counted(txns).incomeWeekly).toBe(0);
  });

  it('one salary-like credit that only names a bank as routing is kept and asked about; one from the user\'s own bank is not', () => {
    const one = (description: string) => detectIncome([{ id: `mf${++n}`, date: '2026-10-30', amount: 250000, description, type: 'bacs' }], ASOF);
    for (const text of ['BANK TRANSFER FROM ACME LTD SALARY', 'ACME LTD SALARY BANK GIRO CREDIT', 'ACME INVESTMENTS LTD SALARY', 'TEACHERS PENSIONS PAYROLL']) {
      expect(one(text), text).toHaveLength(1);
      expect(one(text)[0], text).toMatchObject({ status: 'needs_answer', counted: false });
    }
    for (const text of ['FROM MONZO SALARY', 'MONZO SALARY POT', 'FROM REVOLUT SALARY', 'HALIFAX SALARY'])expect(one(text), text).toEqual([]);
  });
});
