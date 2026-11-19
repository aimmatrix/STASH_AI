// Review fix X6 (corrects review fix 5, finding 1): a refund matches the latest purchase with the same merchant key that is the SAME
// BUSINESS, in the lookback, with enough left; if none, it stays unmatched. Fix 5 only ever removed an e201f0a9 match, which left a refund
// e201f0a9 had put on another business's purchase unmatched even when its own shop's purchase was there (H&M's money back never seen).
//
// e201f0a9's rule is copied below as it was (E201_MATCH, verbatim but for its name), so this file checks the branch against that code,
// not against the branch's own copy of it. Over the reviewer's 22 pairs, 40 more of ours, and every fixture in the repo (the four
// personas, the plan histories, the review-fix-4 fixture and the XR4 reviewer's fixture):
//   (a) every match on the branch is same key + same business + within the lookback, and no purchase gives back more than it cost;
//   (b) no refund is matched to a different business;
//   (c) a refund e201f0a9 matched to a same-business purchase is still matched to that same purchase;
//   (d) a refund e201f0a9 matched to a different business is matched to a same-business purchase when one qualifies (the latest with the
//       same key, in the lookback, with enough left), else unmatched.
// Every e201f0a9 match that changed is listed by name, in two groups: moved to the right purchase / left unmatched.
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

/**
 * Checks (a)-(d) on one set of txns, independently of the branch's code (e201f0a9's merchant key, copied above; sameBusiness), and lists
 * how the branch differs from e201f0a9: moved ("refund: e201f0a9's purchase -> branch's"), left unmatched ("refund->e201f0a9's purchase"),
 * and added (a match where e201f0a9 had none; none on any fixture here).
 */
function check(txns: readonly Txn[]): { moved: string[]; unmatched: string[]; added: string[] } {
  const byId = new Map(txns.map((x) => [x.id, x]));
  const branch = new Map(matchRefunds(txns).filter((x) => x.refundOf).map((x) => [x.id, x.refundOf as string]));
  const e201 = new Map(E201_MATCH(txns).filter((x) => x.refundOf).map((x) => [x.id, x.refundOf as string]));
  const inLookback = (r: Txn, p: Txn) => p.date <= r.date && diffDays(p.date, r.date) <= REFUND_LOOKBACK_DAYS;
  // (a), (b): same key, same business, in the lookback, a purchase; never more back than the purchase cost.
  const back = new Map<string, number>();
  for (const [rid, pid] of branch) {
    const r = byId.get(rid) as Txn;
    const p = byId.get(pid) as Txn;
    expect(isPurchase(p), `${rid}->${pid}`).toBe(true);
    expect(merchantKey(p), `${rid}->${pid}: same key`).toBe(merchantKey(r));
    expect(sameBusiness(r, p), `${rid}->${pid}: same business`).toBe(true);
    expect(inLookback(r, p), `${rid}->${pid}: in the lookback`).toBe(true);
    back.set(pid, (back.get(pid) ?? 0) + r.amount);
  }
  for (const [pid, b] of back) expect(b, `${pid}: given back`).toBeLessThanOrEqual(-(byId.get(pid) as Txn).amount);
  // (c): e201f0a9's same-business matches are kept as they were.
  for (const [rid, pid] of e201) if (sameBusiness(byId.get(rid) as Txn, byId.get(pid) as Txn)) expect(branch.get(rid), `${rid}: kept on ${pid}`).toBe(pid);
  // (d): a crossed refund goes to the latest same-business purchase that qualifies (left counted from the branch's earlier matches,
  // oldest refund first), else unmatched.
  const left = new Map<string, number>();
  const refunds = txns.filter((x) => x.type === 'refund' && x.amount > 0 && x.refundOf === undefined).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  for (const r of refunds) {
    const pid = e201.get(r.id);
    if (pid !== undefined && !sameBusiness(r, byId.get(pid) as Txn)) {
      const own = txns
        .filter((p) => isPurchase(p) && merchantKey(p) === merchantKey(r) && sameBusiness(r, p) && inLookback(r, p) && (left.get(p.id) ?? -p.amount) >= r.amount)
        .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
      expect(branch.get(r.id), `${r.id}: e201f0a9 put it on ${pid}`).toBe(own[0]?.id);
    }
    const got = branch.get(r.id);
    if (got !== undefined) left.set(got, (left.get(got) ?? -(byId.get(got) as Txn).amount) - r.amount);
  }
  const moved: string[] = [];
  const unmatched: string[] = [];
  for (const [rid, pid] of e201) {
    const now = branch.get(rid);
    if (now === undefined) unmatched.push(`${rid}->${pid}`);
    else if (now !== pid) moved.push(`${rid}: ${pid} -> ${now}`);
  }
  const added = [...branch].filter(([rid]) => !e201.has(rid)).map(([rid, pid]) => `${rid}->${pid}`);
  return { moved: moved.sort(), unmatched: unmatched.sort(), added: added.sort() };
}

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

describe('X6: a refund matches its own business\'s purchase, never another', () => {
  for (const [label, cases] of [['the reviewer\'s 22 pairs', REVIEWER], ['our 40 pairs', OURS]] as const) {
    it(`${label}: (a)-(d) hold, and each pair comes out as expected`, () => {
      for (const [name, p, r] of cases as Pair[]) {
        const c = check([t('p', '2026-11-09', -5000, p), t('r', '2026-11-10', 1000, r, { type: 'refund' })]);
        expect(c.added, name).toEqual([]);
      }
      const rows = run(cases as Pair[]);
      for (const x of rows) {
        // (One purchase per pair, so nothing can move: the refund keeps e201f0a9's match when it is its own business, else is unmatched.)
        const want = x.want === 'match' && x.before !== null ? 'p' : null;
        expect(x.after, `${x.name} (e201f0a9: ${x.before ?? 'unmatched'})`).toBe(want);
      }
    });
  }
  it('there are 22 and 40 pairs', () => { expect(REVIEWER).toHaveLength(22); expect(OURS).toHaveLength(40); });

  it('the 15 different-business pairs e201f0a9 matched: none moved (one purchase each), all left unmatched (listed)', () => {
    const rows = [...run(REVIEWER), ...run(OURS)];
    expect(rows.filter((x) => x.before !== null && x.after !== null && x.after !== x.before)).toEqual([]);
    expect(rows.filter((x) => x.before !== null && x.after === null).map((x) => x.name)).toEqual(UNMATCHED_PAIRS);
  });

  it('a refund e201f0a9 put on another business under the same key moves to its own shop\'s purchase when one qualifies', () => {
    // (H&M's refund: e201f0a9 took the latest CLOTHES-key purchase, Zara's. Its own H&M purchase is there, so it goes there.)
    const txns = [t('hm', '2026-11-07', -6000, 'H&M'), t('zara', '2026-11-08', -4500, 'ZARA UK'), t('r', '2026-11-10', 2000, 'H&M REFUND', { type: 'refund' })];
    expect(E201_MATCH(txns).find((x) => x.id === 'r')?.refundOf).toBe('zara');
    expect(matchRefunds(txns).find((x) => x.id === 'r')?.refundOf).toBe('hm');
    expect(check(txns)).toEqual({ moved: ['r: zara -> hm'], unmatched: [], added: [] });
    // (Its own purchase too small to give £20 back: unmatched, never Zara's.)
    const small = [t('hm', '2026-11-07', -1000, 'H&M'), ...txns.slice(1)];
    expect(matchRefunds(small).find((x) => x.id === 'r')?.refundOf).toBeUndefined();
    expect(check(small)).toEqual({ moved: [], unmatched: ['r->zara'], added: [] });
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

// ---------------------------------------------------------------------------------------------------------------------------------
// Review fix 7 (XR5 findings A-D, H): real UK bank text. Each pair is a purchase and its refund. For a 'match' pair the property is:
// matched to THAT purchase, and e201f0a9's rule matched it to that purchase too (so nothing is added). For a 'none' pair: unmatched.
// Before review fix 7 every 'match' pair below was left unmatched (the 14 XR5 regressions and the partial run's extra pairs).
// ---------------------------------------------------------------------------------------------------------------------------------
type FormatPair = [name: string, purchase: string, refund: string, want: 'match' | 'none', counterparty?: string];
const FORMATS: FormatPair[] = [
  // A: a processor after the bank's prefix, after a FROM, or without its star.
  ['A1 card payment to paypal *ebay', 'CARD PAYMENT TO PAYPAL *EBAY ON 12 NOV', 'PAYPAL *EBAY REFUND', 'match'],
  ['A2 paypal *ebay [eBay] / refund from', 'PAYPAL *EBAY', 'REFUND FROM PAYPAL *EBAY', 'match', 'eBay'],
  ['A3 paypal *vinted / refund from', 'PAYPAL *VINTED', 'REFUND FROM PAYPAL *VINTED', 'match'],
  ['A4 pos sq *coffee house', 'POS SQ *COFFEE HOUSE', 'SQ *COFFEE HOUSE REFUND', 'match'],
  ['A5 google *youtubepremium / refund from', 'GOOGLE *YOUTUBEPREMIUM', 'REFUND FROM GOOGLE *YOUTUBEPREMIUM', 'match'],
  ['A6 vis paypal *etsy', 'VIS PAYPAL *ETSY', 'PAYPAL *ETSY REFUND', 'match'],
  ['A7 paypal *ebay / paypal ebay refund (no star)', 'PAYPAL *EBAY', 'PAYPAL EBAY REFUND', 'match'],
  ['A8 paypal *ebay / refund from (no counterparty)', 'PAYPAL *EBAY', 'REFUND FROM PAYPAL *EBAY', 'match'],
  ['A9 card payment to paypal *ebay / refund from', 'CARD PAYMENT TO PAYPAL *EBAY', 'REFUND FROM PAYPAL *EBAY', 'match'],
  ['A10 vis paypal *ebay', 'VIS PAYPAL *EBAY', 'PAYPAL *EBAY REFUND', 'match'],
  ['A11 card payment to sq *cafe blue', 'CARD PAYMENT TO SQ *CAFE BLUE', 'SQ *CAFE BLUE REFUND', 'match'],
  ['A12 card payment to sumup *joes barbers', 'CARD PAYMENT TO SUMUP *JOES BARBERS', 'SUMUP *JOES BARBERS REFUND', 'match'],
  ['A13 card payment to google *youtube', 'CARD PAYMENT TO GOOGLE *YOUTUBE', 'GOOGLE *YOUTUBE REFUND', 'match'],
  // B: card wording beside a refund word, and the card type, are never the name.
  ['B1 argos ltd card refund', 'ARGOS LTD 1234', 'ARGOS LTD CARD REFUND', 'match'],
  ['B2 card refund next directory', 'NEXT DIRECTORY', 'CARD REFUND NEXT DIRECTORY', 'match'],
  ['B3 tesco stores 3317 card refund', 'TESCO STORES 3317', 'TESCO STORES 3317 CARD REFUND', 'match'],
  ['B4 card refund tesco stores 3317', 'TESCO STORES 3317', 'CARD REFUND TESCO STORES 3317', 'match'],
  ['B5 tesco stores 3317 visa card', 'TESCO STORES 3317 VISA CARD', 'TESCO STORES 3317 REFUND', 'match'],
  ['B6 argos ltd / argos card refund', 'ARGOS LTD', 'ARGOS CARD REFUND', 'match'],
  // C: petrol, PFS and fuel are one word; at Shell, BP, Esso a petrol word or CONNECT is the brand.
  ['C1 tesco pfs / tesco petrol refund', 'TESCO PFS 3317', 'TESCO PETROL REFUND', 'match'],
  ['C2 asda petrol / asda pfs refund', 'ASDA PETROL 4421', 'ASDA PFS REFUND', 'match'],
  ['C3 shell / shell petrol refund', 'SHELL 4412', 'SHELL PETROL REFUND', 'match'],
  ['C4 esso / esso fuel refund', 'ESSO 1234', 'ESSO FUEL REFUND', 'match'],
  ['C5 morrisons fuel / morrisons petrol refund', 'MORRISONS FUEL 123', 'MORRISONS PETROL REFUND', 'match'],
  ['C6 bp connect / bp refund', 'BP CONNECT 1234', 'BP REFUND', 'match'],
  ['C7 esso / esso petrol refund', 'ESSO 1234', 'ESSO PETROL REFUND', 'match'],
  // D: a payment-method word before the name is never its first word.
  ['D1 contactless payment tesco stores', 'CONTACTLESS PAYMENT TESCO STORES 3317', 'TESCO STORES 3317 REFUND', 'match'],
  ['D2 apple pay asda stores', 'APPLE PAY ASDA STORES 4421', 'ASDA STORES REFUND', 'match'],
  ['D3 debit card tesco stores', 'DEBIT CARD TESCO STORES 3317', 'TESCO STORES REFUND', 'match'],
  ['D4 contactless tesco stores / contactless refund', 'CONTACTLESS TESCO STORES 3317', 'CONTACTLESS TESCO STORES REFUND', 'match'],
  ['D5 apple pay tesco stores', 'APPLE PAY TESCO STORES 3317', 'TESCO STORES REFUND', 'match'],
  // The partial run: a name written as one word on one side.
  ['nowtv.com / now tv refund', 'NOWTV.COM', 'NOW TV REFUND', 'match'],
  // Still different businesses (the 7 XR5 fixed cross-matches, and guards on this round's readings).
  ['x tesco bank refund vs tesco stores', 'TESCO STORES 3317', 'TESCO BANK REFUND', 'none'],
  ['x sainsburys bank refund vs sainsburys', 'SAINSBURYS S/MKTS', 'SAINSBURYS BANK REFUND', 'none'],
  ['x zara refund vs h&m', 'H&M 123', 'ZARA UK REFUND', 'none'],
  ['x shell refund vs bp connect', 'BP CONNECT 1234', 'SHELL REFUND', 'none'],
  ['x odeon refund vs vue', 'VUE CINEMAS', 'ODEON REFUND', 'none'],
  ['x co-op funeralcare refund vs co-op food', 'CO-OP FOOD 123', 'CO-OP FUNERALCARE REFUND', 'none'],
  ['x sainsburys petrol refund vs sainsburys store', 'SAINSBURYS S/MKTS', 'SAINSBURYS PETROL REFUND', 'none'],
  ['x tesco pfs refund vs tesco stores (review fix 4/5 decision kept)', 'TESCO STORES 3317', 'TESCO PFS REFUND', 'none'],
  ['x tesco stores refund vs tesco pfs', 'TESCO PFS 3317', 'CARD REFUND TESCO STORES', 'none'],
  ['x sainsburys credit card refund vs sainsburys', 'SAINSBURYS S/MKTS', 'SAINSBURYS CREDIT CARD REFUND', 'none'],
  ['x tesco bank card refund vs tesco stores', 'TESCO STORES 3317', 'TESCO BANK CARD REFUND', 'none'],
  ['x paypal depop refund (no star) vs paypal *ebay', 'PAYPAL *EBAY', 'PAYPAL DEPOP REFUND', 'none'],
  ['x shell energy refund vs shell', 'SHELL 4412', 'SHELL ENERGY REFUND', 'none'],
  ['x contactless tesco bank refund vs tesco stores', 'CONTACTLESS TESCO STORES 3317', 'TESCO BANK REFUND', 'none'],
  // (Debatable, left as review fix 5 has them: Amazon Fresh / Music are not AMAZON.CO.UK.)
  ['x amazon.co.uk refund vs amazon fresh', 'AMAZON FRESH*AB12', 'AMAZON.CO.UK*CD34 REFUND', 'none'],
  ['x amazon.co.uk refund vs amazon music', 'AMAZON MUSIC*AB12', 'AMAZON.CO.UK REFUND', 'none'],
];

/** The XR5 reviewer's 60 pairs (xr5-scratch/pairs60.spec.ts): [purchase, purchase counterparty, refund, refund counterparty, same business]. */
const XR5_60: [string, string | undefined, string, string | undefined, boolean][] = [
  ['CARD PAYMENT TO PAYPAL *EBAY ON 12 NOV', undefined, 'PAYPAL *EBAY REFUND', undefined, true],
  ['PAYPAL *EBAY', 'eBay', 'REFUND FROM PAYPAL *EBAY', 'eBay', true],
  ['PAYPAL *VINTED', undefined, 'REFUND FROM PAYPAL *VINTED', undefined, true],
  ['POS SQ *COFFEE HOUSE', undefined, 'SQ *COFFEE HOUSE REFUND', undefined, true],
  ['SUMUP *HAIR BY JO', undefined, 'REFUND SUMUP *HAIR BY JO', undefined, true],
  ['ZETTLE_*CRAFT FAIR', undefined, 'ZETTLE_*CRAFT FAIR REFUND', undefined, true],
  ['GOOGLE *YOUTUBEPREMIUM', undefined, 'REFUND FROM GOOGLE *YOUTUBEPREMIUM', undefined, true],
  ['KLARNA*ZALANDO', undefined, 'KLARNA*ZALANDO REFUND', undefined, true],
  ['CLEARPAY*BOOHOO', undefined, 'CLEARPAY*BOOHOO REFUND', undefined, true],
  ['VIS PAYPAL *ETSY', undefined, 'PAYPAL *ETSY REFUND', undefined, true],
  ['CONTACTLESS PAYMENT TESCO STORES 3317', undefined, 'TESCO STORES 3317 REFUND', undefined, true],
  ['APPLE PAY ASDA STORES 4421', undefined, 'ASDA STORES REFUND', undefined, true],
  ['TESCO STORES 3317 APPLEPAY', undefined, 'TESCO STORES 3317 REFUND', undefined, true],
  ['))) PRET A MANGER 123', undefined, 'PRET A MANGER REFUND', undefined, true],
  ['TESCO STORES 3317', undefined, 'REFUND FROM TESCO STORES 3317', undefined, true],
  ['ARGOS LTD 1234', undefined, 'ARGOS LTD CARD REFUND', undefined, true],
  ['NEXT DIRECTORY', undefined, 'CARD REFUND NEXT DIRECTORY', undefined, true],
  ['BOOTS 1234', undefined, 'BOOTS 1234 RETURN', undefined, true],
  ['ZARA UK 123', undefined, 'REVERSAL ZARA UK', undefined, true],
  ['CURRYS 1234', undefined, 'CURRYS CREDIT', undefined, true],
  ['MCDONALDS 1234 LEEDS', undefined, 'MCDONALDS RESTAURANT REFUND', undefined, true],
  ['TESCO EXTRA 3317', undefined, 'TESCO EXPRESS REFUND', undefined, true],
  ['AMAZON.CO.UK*AB12C', undefined, 'AMZN MKTP UK*CD34E REFUND', undefined, true],
  ['AMAZON PRIME*EF56', undefined, 'AMAZON PRIME*GH78 REFUND', undefined, true],
  ['BOOTS 1234', undefined, 'BOOTS.COM REFUND', undefined, true],
  ['SAINSBURYS S/MKTS', undefined, 'SAINSBURYS PETROL REFUND', undefined, false],
  ['JOHN LEWIS', undefined, 'JOHN LEWIS & PARTNERS REFUND', undefined, true],
  ['M&S SIMPLY FOOD 0123', undefined, 'M&S REFUND', undefined, true],
  ['ASOS.COM', undefined, 'ASOS REFUND', undefined, true],
  ['TRAINLINE', undefined, 'TRAINLINE.COM REFUND', undefined, true],
  ['UBER *TRIP', undefined, 'UBER *TRIP HELP.UBER.COM REFUND', undefined, true],
  ['DELIVEROO PLUS', undefined, 'DELIVEROO REFUND', undefined, false],
  ['DELIVEROO', undefined, 'DELIVEROO REFUND', undefined, true],
  ['TESCO PFS 3317', undefined, 'TESCO PETROL REFUND', undefined, true],
  ['ASDA PETROL 4421', undefined, 'ASDA PFS REFUND', undefined, true],
  ['SHELL 4412', undefined, 'SHELL PETROL REFUND', undefined, true],
  ['ESSO 1234', undefined, 'ESSO FUEL REFUND', undefined, true],
  ['ONE STOP 1234', undefined, 'ONE STOP REFUND', undefined, true],
  ['CARD FACTORY 123', undefined, 'CARD FACTORY REFUND', undefined, true],
  ['PETS AT HOME 1234', undefined, 'PETS AT HOME REFUND', undefined, true],
  ['MONEY SHOP 1', undefined, 'MONEY SHOP REFUND', undefined, true],
  ['TESCO STORES 3317', undefined, 'TESCO STORES 3317 VISA CREDIT', undefined, true],
  ['VIRGIN MEDIA', undefined, 'VIRGIN MEDIA CREDIT', undefined, true],
  ['AMAZON MUSIC*AB12', undefined, 'AMAZON MUSIC REFUND', undefined, true],
  ['APPLE.COM/BILL', 'Apple Music', 'APPLE.COM/BILL REFUND', 'Apple Music', true],
  ['AMAZON.CO.UK*AB12C', undefined, 'AMAZON.CO.UK*ZZ99Q', undefined, true],
  ['TESCO STORES 3317', undefined, 'TESCO STORES 3317', undefined, true],
  ['PAYPAL *EBAY', undefined, 'PAYPAL *EBAY', undefined, true],
  ['TESCO STORES 3317', undefined, 'TESCO BANK REFUND', undefined, false],
  ['SHELL 4412', undefined, 'SHELL ENERGY REFUND', undefined, false],
  ['UBER *TRIP', undefined, 'UBER *EATS REFUND', undefined, false],
  ['AMAZON.CO.UK*AB12', undefined, 'AMAZON PRIME*EF56 REFUND', undefined, false],
  ['PAYPAL *EBAY', undefined, 'PAYPAL *DEPOP REFUND', undefined, false],
  ['H&M 123', undefined, 'ZARA UK REFUND', undefined, false],
  ['NEXT RETAIL', undefined, 'RIVER ISLAND REFUND', undefined, false],
  ['BP CONNECT 1234', undefined, 'SHELL REFUND', undefined, false],
  ['SAINSBURYS S/MKTS', undefined, 'SAINSBURYS BANK REFUND', undefined, false],
  ['VUE CINEMAS', undefined, 'ODEON REFUND', undefined, false],
  ['NETFLIX.COM', undefined, 'DISNEY PLUS REFUND', undefined, false],
  ['CO-OP FOOD 123', undefined, 'CO-OP FUNERALCARE REFUND', undefined, false],
];

describe('X7: real bank text (XR5 findings A-D, H)', () => {
  const both = (p: string, r: string, pcp?: string, rcp?: string) => {
    const txns = [t('p', '2026-11-05', -2000, p, pcp ? { counterparty: pcp } : {}), t('r', '2026-11-10', 1000, r, { type: 'refund', ...(rcp ? { counterparty: rcp } : {}) })];
    return { txns, before: E201_MATCH(txns).find((x) => x.id === 'r')?.refundOf ?? null, after: matchRefunds(txns).find((x) => x.id === 'r')?.refundOf ?? null };
  };
  for (const [name, p, r, want, cp] of FORMATS) {
    it(`${name}: ${want === 'match' ? 'matched to that purchase (as e201f0a9 did)' : 'unmatched'}`, () => {
      const x = both(p, r, cp, cp);
      expect(check(x.txns).added, name).toEqual([]);
      if (want === 'match') { expect(x.before, `${name}: e201f0a9 allowed it`).toBe('p'); expect(x.after, name).toBe('p'); }
      else expect(x.after, name).toBeNull();
    });
  }
  it('the XR5 reviewer\'s 60 pairs: 46 same business all matched, 13 of 14 different businesses unmatched (Deliveroo Plus as before), none e201f0a9 did not allow', () => {
    expect(XR5_60).toHaveLength(60);
    const tally = { same: 0, sameMatched: 0, diff: 0, diffUnmatched: 0, notE201: 0, crossFixed: 0 };
    const stillMatched: string[] = [];
    for (const [p, pc, r, rc, same] of XR5_60) {
      const x = both(p, r, pc, rc);
      expect(check(x.txns).added, `${p} / ${r}`).toEqual([]);
      if (x.after !== null && x.after !== x.before) tally.notE201 += 1;
      if (same) { tally.same += 1; if (x.after === 'p') tally.sameMatched += 1; }
      else {
        tally.diff += 1;
        if (x.after === null) { tally.diffUnmatched += 1; if (x.before !== null) tally.crossFixed += 1; } else stillMatched.push(`${p} / ${r}`);
      }
    }
    expect(tally).toEqual({ same: 46, sameMatched: 46, diff: 14, diffUnmatched: 13, notE201: 0, crossFixed: 7 });
    // (XR5 finding I, left as it is: a DELIVEROO REFUND goes to the latest DELIVEROO purchase, Plus or not, as on e201f0a9.)
    expect(stillMatched).toEqual(['DELIVEROO PLUS / DELIVEROO REFUND']);
  });
});

// Review fix 8 (XR7 findings 1, 2, 3, 5, 6, 7, JUST EAT): one purchase, one refund. 'match' rows: e201f0a9 matched it too.
const X8_ROWS: [finding: string, purchase: string, refund: string, want: 'match' | 'none'][] = [
  // (1: spacing never joins a card product to its shop; CC, CREDITCARD, MASTERCARD however written.)
  ['1', 'TESCO STORES 3317', 'TESCO CREDIT  CARD REFUND', 'none'],
  ['1', 'SAINSBURYS S/MKTS', 'SAINSBURYS CREDIT  CARD REFUND', 'none'],
  ['1', 'M&S SIMPLY FOOD', 'M&S CREDIT  CARD REFUND', 'none'],
  ['1', 'TESCO STORES 3317', 'tesco credit  card refund', 'none'],
  ['1', 'TESCO STORES 3317', 'TESCO CREDIT\tCARD REFUND', 'none'],
  ['1', 'TESCO STORES 3317', 'TESCO CREDIT CARD  REFUND', 'none'],
  ['1', 'SAINSBURYS S/MKTS', 'SAINSBURYS CC REFUND', 'none'],
  ['1', 'TESCO STORES 3317', 'TESCO CREDITCARD REFUND', 'none'],
  ['1', 'TESCO STORES 3317', 'TESCO MASTERCARD REFUND', 'none'],
  ['1', 'TESCO STORES 3317', 'TESCO MASTER CARD REFUND', 'none'],
  ['1', 'TESCO CREDITCARD 1234', 'TESCO STORES REFUND', 'none'],
  ['1', 'TESCO CREDIT  CARD', 'TESCO STORES 3317 REFUND', 'none'],
  ['1', 'SAINSBURYS CC 1234', 'SAINSBURYS S/MKTS REFUND', 'none'],
  ['1', 'TESCO CREDIT CARD', 'TESCO CREDIT  CARD REFUND', 'match'],
  ['1', 'SAINSBURYS CC 1234', 'SAINSBURYS CC REFUND', 'match'],
  // (2: VISA CARD / DEBIT CARD after a bare name is the shop's card; at the start, after a store number or a refund word it is how it was paid.)
  ['2', 'TESCO STORES 3317', 'TESCO VISA CARD REFUND', 'none'],
  ['2', 'TESCO STORES 3317', 'TESCO DEBIT CARD REFUND', 'none'],
  ['2', 'TESCO VISA CARD', 'TESCO VISA CARD REFUND', 'match'],
  ['2', 'TESCO STORES 3317 VISA CARD', 'TESCO STORES 3317 REFUND', 'match'],
  ['2', 'TESCO STORES 3317', 'VISA CARD TESCO STORES REFUND', 'match'],
  ['2', 'TESCO STORES 3317', 'TESCO STORES REFUND VISA DEBIT', 'match'],
  // (3: PAYPAL / PP and a name, no star, is through PayPal; a payment to PayPal itself is not a shop.)
  ['3', 'EBAY O/S 1234', 'PAYPAL EBAY REFUND', 'match'],
  ['3', 'PAYPAL EBAY', 'PAYPAL *EBAY REFUND', 'match'],
  ['3', 'PAYPAL *EBAY', 'PAYPAL EBAY REFUND', 'match'],
  ['3', 'PP EBAY', 'EBAY REFUND', 'match'],
  ['3', 'PAYPAL *EBAY', 'PAYPAL PAYMENT REFUND', 'none'],
  ['3', 'PAYPAL *EBAY', 'PAYPAL CREDIT REFUND', 'none'],
  ['3', 'PAYPAL *EBAY', 'PAYPAL TRANSFER REFUND', 'none'],
  ['3', 'PAYPAL *EBAY', 'PAYPAL PAY IN 3 REFUND', 'none'],
  // (5: CARD after a refund word is dropped only at the end or before a number, never a name's first word.)
  ['5', 'CARD FACTORY 123', 'REFUND CARD FACTORY', 'match'],
  ['5', 'CARD FACTORY 123', 'CARD FACTORY REFUND', 'match'],
  ['5', 'CARDIFF CITY FC', 'CARDIFF CITY FC REFUND', 'match'],
  ['5', 'CARDS DIRECT', 'CARDS DIRECT REFUND', 'match'],
  ['5', 'CARD FACTORY 123', 'MOONPIG CARD REFUND', 'none'],
  // (6, decided: a named credit product is its own business; "<SHOP> CARD REFUND" is refund wording, the shop.)
  ['6', 'JOHN LEWIS', 'JOHN LEWIS PARTNERSHIP CARD REFUND', 'none'],
  ['6', 'JOHN LEWIS PARTNERSHIP CARD', 'JOHN LEWIS REFUND', 'none'],
  ['6', 'JOHN LEWIS PARTNERSHIP CARD', 'JOHN LEWIS PARTNERSHIP CARD REFUND', 'match'],
  ['6', 'NEXT RETAIL', 'NEXT STORE CARD REFUND', 'none'],
  ['6', 'ARGOS LTD', 'ARGOS CARD 1234', 'none'],
  ['6', 'ARGOS CARD 1234', 'ARGOS LTD REFUND', 'none'],
  ['6', 'NEXT RETAIL', 'NEXT CARD PAYMENT', 'none'],
  ['6', 'ARGOS LTD', 'ARGOS CARD REFUND', 'match'],
  ['6', 'ARGOS LTD 1234', 'ARGOS LTD CARD REFUND', 'match'],
  ['6', 'TESCO STORES 3317', 'TESCO STORES 3317 REFUND TO CARD', 'match'],
  // (7: BP Pulse, EV charging, is not BP petrol; BP Connect is BP.)
  ['7', 'BP 1234', 'BP PULSE REFUND', 'none'],
  ['7', 'BP PULSE 1234', 'BP CONNECT REFUND', 'none'],
  ['7', 'BP CONNECT 1234', 'BP PULSE REFUND', 'none'],
  ['7', 'BP PULSE 1234', 'BP PULSE REFUND', 'match'],
  ['7', 'BP CONNECT 1234', 'BP REFUND', 'match'],
  // (One word or two is the same name; the rule never joins a first word to a longer name.)
  ['just eat', 'JUST EAT.CO.UK LTD', 'JUSTEAT REFUND', 'match'],
  ['just eat', 'JUSTEAT', 'JUST EAT.CO.UK REFUND', 'match'],
  ['just eat', 'ONE STOP 1234', 'ONE REFUND', 'none'],
  ['just eat', 'ONE 1234', 'ONE STOP REFUND', 'none'],
  ['just eat', 'NOW TV 1234', 'NOW REFUND', 'none'],
  ['just eat', 'NOW 1234', 'NOW TV REFUND', 'none'],
  ['just eat', 'JUST EAT 1234', 'JUST REFUND', 'none'],
  ['just eat', 'JUST 1234', 'JUST EAT REFUND', 'none'],
];

/**
 * Review fix 8 (XR7 finding 9): two purchases with the same merchant key, one refund. [name, older purchase, newer purchase, refund, the
 * one it must go to]. Amounts in pence; the refund lands 10 Nov, the purchases 1 Nov (older) and 5 Nov (newer).
 */
const X8_TWO: [name: string, older: [string, number], newer: [string, number], refund: [string, number], want: 'older' | 'newer' | 'none'][] = [
  // (The right business older, a different business newer: e201f0a9 took the newer one.)
  ['credit card, not the newer store', ['TESCO CREDIT CARD', -5000], ['TESCO STORES 3317', -5000], ['TESCO CREDIT  CARD REFUND', 1000], 'older'],
  ['Tesco visa card, not the newer store', ['TESCO VISA CARD', -5000], ['TESCO STORES 3317', -5000], ['TESCO VISA CARD REFUND', 1000], 'older'],
  ['the store, not the newer credit card', ['TESCO STORES 3317', -5000], ['TESCO CREDITCARD 1234', -5000], ['TESCO STORES REFUND', 1000], 'older'],
  ['BP Pulse, not the newer BP Connect', ['BP PULSE 99', -3000], ['BP CONNECT 1234', -3000], ['BP PULSE REFUND', 1000], 'older'],
  ['BP Connect, not the newer BP Pulse', ['BP CONNECT 1234', -3000], ['BP PULSE 99', -3000], ['BP CONNECT REFUND', 1000], 'older'],
  ['John Lewis card, not the newer store', ['JOHN LEWIS PARTNERSHIP CARD', -5000], ['JOHN LEWIS', -5000], ['JOHN LEWIS PARTNERSHIP CARD REFUND', 1000], 'older'],
  ['Argos, not the newer Argos card', ['ARGOS LTD', -5000], ['ARGOS CARD 1234', -5000], ['ARGOS CARD REFUND', 1000], 'older'],
  ['Sainsbury\'s, not the newer CC', ['SAINSBURYS S/MKTS', -5000], ['SAINSBURYS CC 1234', -5000], ['SAINSBURYS S/MKTS REFUND', 1000], 'older'],
  // (Two purchases of the same business, different amounts: the latest with enough left.)
  ['Tesco: the newer is too small', ['TESCO STORES 3317', -5000], ['TESCO STORES 3317', -2000], ['TESCO STORES REFUND', 3000], 'older'],
  ['Tesco: the newer has enough', ['TESCO STORES 3317', -5000], ['TESCO STORES 3317', -2000], ['TESCO STORES REFUND', 1000], 'newer'],
  ['eBay through PayPal: the newer is too small', ['PAYPAL *EBAY', -4000], ['PP*EBAY', -500], ['PAYPAL EBAY REFUND', 1000], 'older'],
  ['Card Factory: the newer is too small', ['CARD FACTORY 123', -1500], ['CARD FACTORY 123', -800], ['REFUND CARD FACTORY', 1000], 'older'],
];

describe('X8: card products, PayPal without a star, Card Factory, BP Pulse (XR7 findings 1-3, 5-7, 9)', () => {
  it('there are 57 one-purchase rows and 12 two-purchase rows', () => { expect(X8_ROWS).toHaveLength(57); expect(X8_TWO).toHaveLength(12); });
  for (const [f, p, r, want] of X8_ROWS) {
    it(`finding ${f}: ${p} <- ${JSON.stringify(r)}: ${want === 'match' ? 'matched (as e201f0a9 did)' : 'unmatched'}`, () => {
      const txns = [t('p', '2026-11-05', -2000, p), t('r', '2026-11-10', 1000, r, { type: 'refund' })];
      expect(check(txns).added).toEqual([]);
      const after = matchRefunds(txns).find((x) => x.id === 'r')?.refundOf ?? null;
      if (want === 'match') {
        expect(E201_MATCH(txns).find((x) => x.id === 'r')?.refundOf, 'e201f0a9 allowed it').toBe('p');
        expect(after).toBe('p');
      } else expect(after).toBeNull();
    });
  }
  for (const [name, [od, oa], [nd, na], [rd, ra], want] of X8_TWO) {
    it(`two purchases: ${name}`, () => {
      const txns = [t('old', '2026-11-01', oa, od), t('new', '2026-11-05', na, nd), t('r', '2026-11-10', ra, rd, { type: 'refund' })];
      expect(check(txns).added).toEqual([]);
      expect(matchRefunds(txns).find((x) => x.id === 'r')?.refundOf ?? null).toBe(want === 'older' ? 'old' : want === 'newer' ? 'new' : null);
    });
  }
});

// Review fix 9 (XR8 N1, N2, N4, A, B, C): [purchase, refund, want]. 'match' rows are ones e201f0a9 matched.
const X9_ROWS: [string, string, 'match' | 'none'][] = [
  // (N1: refund wording that names the card, never a different business.)
  ['TESCO STORES 3317', 'TESCO STORES REFUND TO CARD ENDING 1234', 'match'],
  ['TESCO STORES 3317', 'TESCO STORES REFUND TO CARD XXXX1234', 'match'],
  ['TESCO STORES 3317', 'TESCO STORES REFUND TO CARD ****1234', 'match'],
  ['TESCO STORES 3317', 'TESCO STORES REFUND TO VISA CARD', 'match'],
  ['TESCO STORES 3317', 'TESCO STORES REFUND TO DEBIT CARD', 'match'],
  ['CARD FACTORY 123', 'REFUND CARD FACTORY', 'match'],
  ['TESCO STORES 3317', 'TESCO CREDIT CARD REFUND', 'none'],
  ['TESCO STORES 3317', 'TESCO VISA CARD REFUND', 'none'],
  // (N2: MASTERCARD as how it was paid; straight after the bare name it is the card product.)
  ['TESCO STORES 3317 VIA MASTERCARD', 'TESCO STORES REFUND', 'match'],
  ['TESCO STORES 3317', 'TESCO STORES 3317 MASTERCARD REFUND', 'match'],
  ['TESCO STORES 3317', 'TESCO MASTERCARD REFUND', 'none'],
  // (A: a shop's own credit is not the shop.)
  ['NEXT RETAIL LTD', 'NEXT PAY REFUND', 'none'],
  ['NEXT PAY', 'NEXT RETAIL REFUND', 'none'],
  ['NEXT PAY', 'NEXT PAY REFUND', 'match'],
  ['ARGOS LTD', 'ARGOS FINANCIAL REFUND', 'none'],
  ['ARGOS FINANCIAL SERVICES', 'ARGOS REFUND', 'none'],
  ['TESCO STORES 3317 APPLE PAY', 'TESCO STORES REFUND', 'match'],
  // (B: two shops after a payment to PayPal itself.)
  ['PAYPAL PAYMENT ZARA', 'PAYPAL PAYMENT H&M REFUND', 'none'],
  ['PAYPAL INSTANT ZARA', 'PAYPAL INSTANT H&M REFUND', 'none'],
  ['PAYPAL PAYMENT ZARA', 'PAYPAL PAYMENT ZARA REFUND', 'match'],
  // (C: EV charging is not the petrol station.)
  ['SHELL 4412', 'SHELL RECHARGE REFUND', 'none'],
  ['SHELL RECHARGE', 'SHELL PETROL REFUND', 'none'],
  ['SHELL RECHARGE', 'SHELL RECHARGE REFUND', 'match'],
];

describe('X9: card wording, MASTERCARD, a shop\'s own credit, PayPal payment names, Shell Recharge (XR8 N1, N2, A, B, C)', () => {
  for (const [p, r, want] of X9_ROWS) {
    it(`${p} <- ${r}: ${want === 'match' ? 'matched (as e201f0a9 did)' : 'unmatched'}`, () => {
      const txns = [t('p', '2026-11-05', -2000, p), t('r', '2026-11-10', 1000, r, { type: 'refund' })];
      expect(check(txns).added).toEqual([]);
      const after = matchRefunds(txns).find((x) => x.id === 'r')?.refundOf ?? null;
      if (want === 'match') {
        expect(E201_MATCH(txns).find((x) => x.id === 'r')?.refundOf, 'e201f0a9 allowed it').toBe('p');
        expect(after).toBe('p');
      } else expect(after).toBeNull();
    });
  }
  // (XR8 N4: the one-word-or-two rule asked directly, whatever the merchant keys are: a name written as one word is the same as its two
  // words, and never the same as its first part alone. Two names that share a whole first word, "ONE STOP" and "ONE", are told apart by
  // the merchant key, not by sameBusiness: the rows above.)
  it('sameBusiness: one word or two', () => {
    const same = (a: string, b: string) => sameBusiness({ description: a }, { description: b });
    expect(same('NOWTV.COM', 'NOW TV REFUND')).toBe(true);
    expect(same('JUST EAT.CO.UK LTD', 'JUSTEAT REFUND')).toBe(true);
    for (const [a, b] of [['ONESTOP', 'ONE REFUND'], ['NOWTV', 'NOW REFUND'], ['JUSTEAT', 'JUST REFUND'], ['JUSTEAT', 'JUST PARK REFUND'],
      ['NOWTV.COM', 'NOW THEN REFUND'], ['ONESTOP 1234', 'ONE CALL REFUND']] as const) {
      expect(same(a, b), `${a} / ${b}`).toBe(false);
      expect(same(b, a), `${b} / ${a}`).toBe(false);
    }
  });
});

/** Each fixture's txns as analyse() gives them to matchRefunds (after resolveMoves). */
function fixtures(): { name: string; asOf: IsoDay; txns: Txn[] }[] {
  const out: { name: string; asOf: IsoDay; txns: Txn[] }[] = [];
  for (const p of PERSONA_LIST) for (const end of ['2026-03-30', '2026-06-15', '2026-11-10'] as IsoDay[]) out.push({ name: `persona ${p.id} ${end}`, asOf: end, txns: p.history(end) });
  for (const f of PLAN_FIXTURES) out.push({ name: `plan ${f.id}`, asOf: f.asOf, txns: f.history() });
  return out.map((f) => ({ ...f, txns: resolveMoves(f.txns, f.asOf) }));
}

describe('X6: every fixture in the repo', () => {
  it('personas and plan histories: (a)-(d) hold, and the branch\'s matches EQUAL e201f0a9\'s (no golden figure can move)', () => {
    const fx = fixtures();
    expect(fx.length).toBeGreaterThan(10);
    let refunds = 0;
    for (const f of fx) {
      refunds += f.txns.filter((x) => x.type === 'refund').length;
      expect(check(f.txns), f.name).toEqual({ moved: [], unmatched: [], added: [] });
      expect([...pairs(matchRefunds(f.txns))].sort(), f.name).toEqual([...pairs(E201_MATCH(f.txns))].sort());
    }
    // (Review fix 7, XR5 finding H: no persona or plan history holds a refund txn after resolveMoves, so this check is true but says
    // nothing about refunds. The real bank formats are checked pair by pair in 'X7: real bank text' above. If a fixture gains a refund,
    // this count fails on purpose: look at what it changes.)
    expect(refunds).toBe(0);
  });

  it('the review-fix-4 fixture and the XR4 look-alikes fixture: (a)-(d) hold; every changed e201f0a9 match listed, moved or unmatched', () => {
    const on = (fill: (st: UserState) => void) => {
      const st = { txns: [] } as unknown as UserState;
      fill(st);
      return check(st.txns);
    };
    // (e201f0a9 crossed H&M and Zara: Zara's refund on H&M's purchase, H&M's on Zara's. Each now goes to its own shop's purchase.)
    expect(on((st) => x4Fixture(st, '2026-11-09', '2026-11-10'))).toEqual({ moved: ['r_hm_r: r_zara -> r_hm', 'r_zara_r: r_hm -> r_zara'], unmatched: [], added: [] });
    expect(on((st) => looksAlike(st, '2026-11-09', '2026-11-10'))).toEqual({ moved: XR4_MOVED, unmatched: XR4_UNMATCHED, added: [] });
  });
});

/** The pairs above e201f0a9 matched and the branch does not: each a different business under one merchant key, with no purchase of its own. */
const UNMATCHED_PAIRS: string[] = [
  'tesco bank refund vs tesco petrol', 'bp refund vs shell (same key PETROL)', 'co-op funeralcare refund vs co-op food',
  'sainsburys bank refund vs sainsburys', 'john lewis finance refund vs john lewis',
  'h&m refund vs zara (one CLOTHES key)', 'zara refund vs h&m', 'tesco pfs refund vs tesco stores', 'tesco refund vs tesco petrol',
  'boots refund vs boots opticians', 'sainsburys refund vs sainsburys bank', 'm&s refund vs m&s bank', 'amazon refund vs amazon fresh',
  'esso refund vs bp', 'co-op bank refund vs co-op food',
];
/** On the XR4 fixture: H&M's refund, put on Next's purchase by e201f0a9 (one CLOTHES key), goes to H&M's own purchase. */
const XR4_MOVED = ['x_hm_r: x_next -> x_hm'];
/** On the XR4 fixture: Tesco Bank's refund, put on Tesco Petrol's by e201f0a9 (one TESCO key), has no Tesco Bank purchase: unmatched. */
const XR4_UNMATCHED = ['x_tbank_r->x_tpet'];
