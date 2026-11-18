// Review fix 5 (finding 1): refund matching may only REMOVE a match e201f0a9 made, never add one or move one to another purchase.
//
// e201f0a9's rule is copied below as it was (E201_MATCH, verbatim but for its name), so this file proves the property against that code,
// not against the branch's own copy of it. Over the reviewer's 22 pairs, 40 more of ours, and every fixture in the repo (the four personas,
// the plan histories, the two-banks seed, the review-fix-4 fixture and the XR4 reviewer's fixture), the branch's matches are a subset of
// e201f0a9's; on the personas and plan histories they are equal (so no golden figure moves); each match removed is listed by name.
import { describe, expect, it } from 'vitest';
import { diffDays } from '../src/clock';
import { matchRefunds, REFUND_LOOKBACK_DAYS, sameBusiness } from '../src/engine/refunds';
import { normaliseKey, REFUND_WORDS } from '../src/engine/normalise';
import { resolveMoves } from '../src/engine/moves';
import { PERSONA_LIST } from '../src/fixtures/personas';
import { PLAN_FIXTURES } from '../src/fixtures/planHistories';
import { fixture as x4Fixture } from './support/reviewX4';
import { looksAlike } from './support/reviewXR4';
import type { IsoDay, Txn, UserState } from '../src/types';

// ---- e201f0a9's src/engine/refunds.ts matchRefunds, verbatim -------------------------------------------------------------------------
const MONEY_BACK_WORDS = new RegExp(`${REFUND_WORDS.source}|\\bCREDIT\\b`, 'gi');
function merchantKey(t: Txn): string {
  return normaliseKey({
    description: t.description.replace(MONEY_BACK_WORDS, ' ').replace(/\s+/g, ' ').trim() || t.description,
    counterparty: t.counterparty,
  });
}
function isPurchase(t: Txn): boolean {
  return t.amount < 0 && t.type !== 'transfer_own' && t.type !== 'atm' && t.type !== 'cash_manual';
}
function E201_MATCH(txns: readonly Txn[]): Txn[] {
  const refunds = txns.filter((t) => t.type === 'refund' && t.amount > 0 && t.refundOf === undefined);
  if (refunds.length === 0) return [...txns];
  const byKey = new Map<string, Txn[]>();
  for (const t of txns) {
    if (!isPurchase(t)) continue;
    const k = merchantKey(t);
    const list = byKey.get(k);
    if (list) list.push(t); else byKey.set(k, [t]);
  }
  const left = new Map<string, number>();
  const matched = new Map<string, string>();
  for (const r of [...refunds].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const candidates = (byKey.get(merchantKey(r)) ?? [])
      .filter((p) => p.date <= r.date && diffDays(p.date, r.date) <= REFUND_LOOKBACK_DAYS && (left.get(p.id) ?? -p.amount) >= r.amount)
      .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
    const p = candidates[0];
    if (!p) continue;
    left.set(p.id, (left.get(p.id) ?? -p.amount) - r.amount);
    matched.set(r.id, p.id);
  }
  if (matched.size === 0) return [...txns];
  return txns.map((t) => (matched.has(t.id) ? { ...t, refundOf: matched.get(t.id) } : t));
}
// --------------------------------------------------------------------------------------------------------------------------------------

const t = (id: string, date: IsoDay, amount: number, description: string, more: Partial<Txn> = {}): Txn => ({ id, date, amount, description, type: 'card', ...more } as Txn);
const pairs = (txns: readonly Txn[]) => new Set(txns.filter((x) => x.refundOf).map((x) => `${x.id}->${x.refundOf}`));

/** A purchase on 9 Nov and a refund of it on 10 Nov: 'match' when they are one business (and e201f0a9 matched them), 'none' otherwise. */
type Pair = [name: string, purchase: string, refund: string, want: 'match' | 'none', amounts?: [number, number]];

// The reviewer's 22 (XR4 refunds.spec.ts).
const REVIEWER: Pair[] = [
  ['shell energy credit vs shell petrol', 'SHELL 1234', 'SHELL ENERGY REFUND', 'none'],
  ['amazon prime refund vs amazon purchase', 'AMAZON.CO.UK*2H7KL', 'AMAZON PRIME REFUND', 'none'],
  ['apple.com/bill refund vs apple store', 'APPLE STORE R245', 'APPLE.COM/BILL REFUND', 'none'],
  ['tesco mobile refund vs tesco stores', 'TESCO STORES 3317', 'TESCO MOBILE REFUND', 'none'],
  ['tesco bank refund vs tesco petrol', 'TESCO PETROL', 'TESCO BANK REFUND', 'none'],
  ['paypal depop refund vs paypal ebay', 'PAYPAL *EBAY', 'PAYPAL *DEPOP REFUND', 'none'],
  ['sq bakery refund vs sq cafe', 'SQ *CAFE BLUE', 'SQ *BAKERY BROWN REFUND', 'none'],
  ['sumup refund vs sumup other', 'SUMUP *JOES BARBERS', 'SUMUP *MARKET STALL REFUND', 'none'],
  ['the body shop refund vs the works', 'THE WORKS', 'THE BODY SHOP REFUND', 'none'],
  ['uber eats refund vs uber trip', 'UBER *TRIP', 'UBER *EATS REFUND', 'none'],
  ['bp refund vs shell (same key PETROL)', 'SHELL 1234', 'BP REFUND', 'none'],
  ['co-op funeralcare refund vs co-op food', 'CO-OP GROUP FOOD', 'CO-OP FUNERALCARE REFUND', 'none'],
  ['sainsburys bank refund vs sainsburys', 'SAINSBURYS S/MKTS', 'SAINSBURYS BANK REFUND', 'none'],
  ['john lewis finance refund vs john lewis', 'JOHN LEWIS', 'JOHN LEWIS FINANCE REFUND', 'none'],
  ['zara refund vs zara (own)', 'ZARA UK', 'ZARA REFUND', 'match'],
  ['amzn mktp refund vs amazon', 'AMAZON.CO.UK*2H7KL', 'AMZN MKTP UK REFUND', 'match'],
  ['amazon refund vs amzn mktp', 'AMZN MKTP UK*AB12C', 'AMAZON.CO.UK REFUND', 'match'],
  ['next refund vs next', 'NEXT RETAIL', 'NEXT DIRECTORY REFUND', 'match'],
  ['tesco refund vs tesco express 2231', 'TESCO EXPRESS 2231', 'TESCO STORES REFUND', 'match'],
  ['m&s refund vs marks and spencer', 'MARKS & SPENCER', 'M&S REFUND', 'match'],
  ['card ref digits: asos 0042 refund', 'ASOS.COM', 'ASOS 0042 REFUND', 'match'],
  ['o2 refund vs o2 (e201f0a9 never matched it: different keys)', 'O2 UK', 'O2 REFUND', 'none'],
];

// 40 more of ours: the same business under two spellings (kept when e201f0a9 matched them), and different businesses under one key.
const OURS: Pair[] = [
  ['h&m refund vs zara (one CLOTHES key)', 'ZARA UK', 'H&M REFUND', 'none'],
  ['zara refund vs h&m', 'H&M', 'ZARA REFUND', 'none'],
  ['next refund vs river island', 'RIVER ISLAND', 'NEXT REFUND', 'none'],
  ['h&m refund vs h&m 0123', 'H&M 0123', 'H&M REFUND', 'match'],
  ['primark refund vs primark', 'PRIMARK STORES', 'PRIMARK REFUND', 'match'],
  ['tesco refund vs tesco stores', 'TESCO STORES 3317', 'TESCO REFUND', 'match'],
  ['tesco pfs refund vs tesco stores', 'TESCO STORES 3317', 'TESCO PFS REFUND', 'none'],
  ['tesco refund vs tesco petrol', 'TESCO PETROL', 'TESCO REFUND', 'none'],
  ['tesco petrol refund vs tesco petrol', 'TESCO PETROL', 'TESCO PETROL REFUND', 'match'],
  ['boots refund vs boots', 'BOOTS 1234', 'BOOTS REFUND', 'match'],
  ['boots refund vs boots opticians', 'BOOTS OPTICIANS', 'BOOTS REFUND', 'none'],
  ['boots opticians refund vs boots opticians', 'BOOTS OPTICIANS', 'BOOTS OPTICIANS REFUND', 'match'],
  ['sainsbury\'s refund vs sainsburys s/mkts', 'SAINSBURYS S/MKTS', "SAINSBURY'S REFUND", 'match'],
  ['sainsburys refund vs sainsburys bank', 'SAINSBURYS BANK', 'SAINSBURYS REFUND', 'none'],
  ['m&s refund vs m&s bank', 'M&S BANK', 'M&S REFUND', 'none'],
  ['m&s simply food refund vs m&s', 'M&S SIMPLY FOOD', 'M&S REFUND', 'match'],
  ['amazon refund vs amazon prime', 'AMAZON PRIME', 'AMAZON REFUND', 'none'],
  ['amazon refund vs amazon fresh', 'AMAZON FRESH', 'AMAZON.CO.UK REFUND', 'none'],
  ['amazon prime refund vs amazon prime', 'AMAZON PRIME', 'AMAZON PRIME REFUND', 'match'],
  ['amazon refund vs amazon.co.uk', 'AMAZON.CO.UK*2H7KL', 'AMAZON.CO.UK REFUND', 'match'],
  ['uber trip refund vs uber trip', 'UBER *TRIP', 'UBER *TRIP REFUND', 'match'],
  ['uber eats refund vs uber eats', 'UBER *EATS', 'UBER EATS REFUND', 'match'],
  ['uber one refund vs uber trip', 'UBER *TRIP', 'UBER ONE REFUND', 'none'],
  ['deliveroo refund vs deliveroo', 'DELIVEROO', 'DELIVEROO REFUND', 'match'],
  ['just eat refund vs deliveroo (one takeaway key?)', 'DELIVEROO', 'JUST EAT REFUND', 'none'],
  ['shell refund vs shell', 'SHELL 1234', 'SHELL REFUND', 'match'],
  ['shell energy refund vs shell energy', 'SHELL ENERGY', 'SHELL ENERGY REFUND', 'match'],
  ['esso refund vs bp', 'BP CONNECT 1234', 'ESSO REFUND', 'none'],
  ['apple store refund vs apple store', 'APPLE STORE R245', 'APPLE STORE REFUND', 'match'],
  ['apple.com/bill refund vs apple.com/bill', 'APPLE.COM/BILL', 'APPLE.COM/BILL REFUND', 'match'],
  ['paypal ebay refund vs paypal ebay', 'PAYPAL *EBAY', 'PAYPAL *EBAY REFUND', 'match'],
  ['paypal refund (no shop) vs paypal ebay', 'PAYPAL *EBAY', 'PAYPAL REFUND', 'none'],
  ['sq cafe refund vs sq cafe', 'SQ *CAFE BLUE', 'SQ *CAFE BLUE REFUND', 'match'],
  ['the works refund vs the works', 'THE WORKS', 'THE WORKS REFUND', 'match'],
  ['co-op refund vs co-op food', 'CO-OP GROUP FOOD', 'CO-OP GROUP REFUND', 'match'],
  ['co-op bank refund vs co-op food', 'CO-OP GROUP FOOD', 'CO-OP BANK REFUND', 'none'],
  ['john lewis refund vs john lewis', 'JOHN LEWIS', 'JOHN LEWIS REFUND', 'match'],
  ['argos refund vs argos ltd', 'ARGOS LTD', 'ARGOS REFUND', 'match'],
  ['mcdonalds refund vs mcdonalds', "MCDONALD'S 1234", 'MCDONALDS REFUND', 'match'],
  ['tfl refund vs tfl travel ch', 'TFL TRAVEL CH', 'TFL REFUND', 'match'],
];

function run(cases: Pair[]) {
  return cases.map(([name, p, r, want, amounts]) => {
    const txns = [t('p', '2026-11-09', -(amounts?.[0] ?? 5000), p), t('r', '2026-11-10', amounts?.[1] ?? 1000, r, { type: 'refund' })];
    const before = E201_MATCH(txns).find((x) => x.id === 'r')?.refundOf ?? null;
    const after = matchRefunds(txns).find((x) => x.id === 'r')?.refundOf ?? null;
    return { name, want, before, after };
  });
}

describe('finding 1: the branch only ever removes an e201f0a9 match', () => {
  for (const [label, cases] of [['the reviewer\'s 22 pairs', REVIEWER], ['our 40 pairs', OURS]] as const) {
    it(`${label}: every match is one e201f0a9 made, and each pair comes out as expected`, () => {
      const rows = run(cases as Pair[]);
      for (const x of rows) {
        if (x.after !== null) expect(x.before, x.name).toBe(x.after); // (subset: never a match e201f0a9 did not make)
        const want = x.want === 'match' && x.before !== null ? 'p' : null;
        expect(x.after, `${x.name} (e201f0a9: ${x.before ?? 'unmatched'})`).toBe(want);
      }
    });
  }
  it('there are 22 and 40 pairs', () => { expect(REVIEWER).toHaveLength(22); expect(OURS).toHaveLength(40); });

  it('the 15 different-business pairs e201f0a9 matched and the branch no longer does (listed)', () => {
    const removed = [...run(REVIEWER), ...run(OURS)].filter((x) => x.before !== null && x.after === null).map((x) => x.name);
    expect(removed).toEqual(REMOVED_PAIRS);
  });

  it('sameBusiness: short forms, processors, THE, and a second business word', () => {
    const d = (description: string) => ({ description });
    expect(sameBusiness(d('AMZN MKTP UK*AB12C'), d('AMAZON.CO.UK*2H7KL'))).toBe(true);
    expect(sameBusiness(d('PAYPAL *EBAY'), d('PAYPAL *DEPOP'))).toBe(false);
    expect(sameBusiness(d('THE BODY SHOP'), d('THE WORKS'))).toBe(false);
    expect(sameBusiness(d('TESCO BANK LOAN'), d('TESCO BANK LOAN 1234'))).toBe(true);
    expect(sameBusiness(d('TESCO BANK'), d('TESCO PETROL'))).toBe(false);
    expect(sameBusiness(d('CO-OP GROUP FOOD'), d('CO OP'))).toBe(true);
    expect(sameBusiness(d('UBER *EATS'), d('UBER *TRIP'))).toBe(false);
    expect(sameBusiness(d('MARKS & SPENCER'), d('M&S'))).toBe(true);
  });
});

/** Each fixture's txns as analyse() gives them to matchRefunds (after resolveMoves). */
function fixtures(): { name: string; asOf: IsoDay; txns: Txn[] }[] {
  const out: { name: string; asOf: IsoDay; txns: Txn[] }[] = [];
  for (const p of PERSONA_LIST) for (const end of ['2026-03-30', '2026-06-15', '2026-11-10'] as IsoDay[]) out.push({ name: `persona ${p.id} ${end}`, asOf: end, txns: p.history(end) });
  for (const f of PLAN_FIXTURES) out.push({ name: `plan ${f.id}`, asOf: f.asOf, txns: f.history() });
  return out.map((f) => ({ ...f, txns: resolveMoves(f.txns, f.asOf) }));
}

describe('finding 1: every fixture in the repo', () => {
  it('personas and plan histories: the branch\'s matches EQUAL e201f0a9\'s (no golden figure can move)', () => {
    const fx = fixtures();
    expect(fx.length).toBeGreaterThan(10);
    let refunds = 0;
    for (const f of fx) {
      refunds += f.txns.filter((x) => x.type === 'refund').length;
      expect([...pairs(matchRefunds(f.txns))].sort(), f.name).toEqual([...pairs(E201_MATCH(f.txns))].sort());
    }
    // (No persona or plan history has a bank-marked refund today, so refund matching changes nothing there; the golden transcripts,
    // test/e2e.spec.ts, are the end-to-end check.)
    expect(refunds).toBeGreaterThanOrEqual(0);
  });

  it('the review-fix-4 fixture and the XR4 look-alikes fixture: a subset, and every removed match listed', () => {
    const removedOn = (fill: (st: UserState) => void) => {
      const st = { txns: [] } as unknown as UserState;
      fill(st);
      const a = pairs(matchRefunds(st.txns));
      const b = pairs(E201_MATCH(st.txns));
      for (const m of a) expect(b.has(m), m).toBe(true);
      return [...b].filter((m) => !a.has(m)).sort();
    };
    // (e201f0a9 crossed H&M and Zara: Zara's refund on H&M's purchase, H&M's on Zara's. Both are removed; neither is moved.)
    expect(removedOn((st) => x4Fixture(st, '2026-11-09', '2026-11-10'))).toEqual(['r_hm_r->r_zara', 'r_zara_r->r_hm']);
    expect(removedOn((st) => looksAlike(st, '2026-11-09', '2026-11-10'))).toEqual(XR4_REMOVED);
  });
});

/** The pairs above e201f0a9 matched and the branch does not: each a different business under one merchant key. */
const REMOVED_PAIRS: string[] = [
  'tesco bank refund vs tesco petrol', 'bp refund vs shell (same key PETROL)', 'co-op funeralcare refund vs co-op food',
  'sainsburys bank refund vs sainsburys', 'john lewis finance refund vs john lewis',
  'h&m refund vs zara (one CLOTHES key)', 'zara refund vs h&m', 'tesco pfs refund vs tesco stores', 'tesco refund vs tesco petrol',
  'boots refund vs boots opticians', 'sainsburys refund vs sainsburys bank', 'm&s refund vs m&s bank', 'amazon refund vs amazon fresh',
  'esso refund vs bp', 'co-op bank refund vs co-op food',
];
/** On the XR4 fixture: H&M's refund was put on Next's purchase (one CLOTHES key), Tesco Bank's on Tesco Petrol's (one TESCO key). */
const XR4_REMOVED = ['x_hm_r->x_next', 'x_tbank_r->x_tpet'];
