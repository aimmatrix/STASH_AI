// Review fix 7 (XR5 findings A, D, E, F, G): the XR5 reviewer's 60 shop questions (xr5-scratch/shops.spec.ts), on the XR4 look-alike
// fixture plus the reviewer's extra payments, rules only. Before review fix 7, 5 were wrong: Tesco without its contactless £11.11 (D),
// "99p stores" and "through paypal" got the week's status (F, E), eBay £25 without VIS PAYPAL *EBAY (A), Tesco Petrol without TESCO PFS
// (G); Vinted got the honest line (A). The other 54 are as they were on the branch head before this round (a07ea978).
import { describe, expect, it } from 'vitest';
import { lookAlikes, t } from './support/reviewXR4';
import { person } from './support/reviewX4';
import type { IsoDay, UserState } from '../src/types';

const CANT = /^I can't work that one out without my assistant model right now\./;
const CANT_WEEK = /^I can't answer that exactly, but here's your week: /;
type Row = [q: string, head: string | RegExp, lines: string[]];
const ROWS: Row[] = [
  ["how much did i spend at tesco this week", "*£125.10 at Tesco this week so far.*", ["TESCO PFS £45", "TESCO STORES £43.60", "TESCO PETROL £30", "TESCO EXPRESS £6.50"]],
  ["how much at tescos this week", "*£125.10 at Tesco this week so far.*", ["TESCO PFS £45", "TESCO STORES £43.60", "TESCO PETROL £30", "TESCO EXPRESS £6.50"]], // (3 Dec 2026: a slip from a shop they pay is that shop, brain/slips.ts)
  ["how much did i spend at sainsburys this week", "*£21 at Sainsbury's this week so far.*", []],
  ["how much did i spend at sainsbury's this week", "*£21 at Sainsbury's this week so far.*", []],
  ["how much did i spend at js this week", "*£21 at Sainsbury's this week so far.*", []],
  ["how much did i spend at mcdonalds this week", "*£10.49 at McDonald's this week so far.*", ["MCDONALDS LEEDS £5.99", "MCDONALDS RESTAURANT £4.50"]],
  ["how much did i spend at mcdonald's this week", "*£10.49 at McDonald's this week so far.*", ["MCDONALDS LEEDS £5.99", "MCDONALDS RESTAURANT £4.50"]],
  ["how much did i spend at mcd this week", "*£10.49 at McDonald's this week so far.*", ["MCDONALDS LEEDS £5.99", "MCDONALDS RESTAURANT £4.50"]],
  ["how much did i spend at amazon this week", "*£67.49 at Amazon this week so far.*", ["AMAZON FRESH £35", "AMAZON.CO.UK £19.99", "AMZN MKTP UK £12.50"]],
  ["how much did i spend at amzn this week", "*£67.49 at Amazon this week so far.*", ["AMAZON FRESH £35", "AMAZON.CO.UK £19.99", "AMZN MKTP UK £12.50"]],
  ["how much did i spend on amazon prime this week", "*£8.99 at Amazon Prime this week so far.*", []],
  ["how much did i spend at m&s this week", "*£20 at M&S this week so far.*", ["M&S SIMPLY FOOD £12", "MARKS&SPENCER £8"]],
  ["how much did i spend at marks and spencer this week", "*£20 at M&S this week so far.*", ["M&S SIMPLY FOOD £12", "MARKS&SPENCER £8"]],
  ["how much did i spend at marks & spencer this week", "*£20 at M&S this week so far.*", ["M&S SIMPLY FOOD £12", "MARKS&SPENCER £8"]],
  ["how much did i spend on tfl this week", "*£2.80 at TfL this week so far.*", []],
  ["how much did i spend at o2 this week", "*£15 at O2 this week so far.*", []],
  ["how much did i spend at 02 this week", "*£15 at O2 this week so far.*", []],
  ["how much did i spend at three this week", "*£10 at Three this week so far.*", []],
  ["how much did i spend at 3 this week", "*£10 at Three this week so far.*", []],
  ["how much did i spend at 7-eleven this week", "*£3.20 at 7-Eleven this week so far.*", []],
  ["how much did i spend at 7 eleven this week", "*£3.20 at 7-Eleven this week so far.*", []],
  ["how much did i spend at b&q this week", "*£24 at B&Q this week so far.*", []],
  ["how much did i spend at h&m this week", "*£15 at H&M this week so far.*", []],
  ["how much did i spend at h and m this week", CANT, []],
  ["how much did i spend at ee this week", "*£20 at EE this week so far.*", []],
  ["how much did i spend at 99p stores this week", "*£1.99 at 99p Stores this week so far.*", []],
  ["how much did i spend through paypal this week", "*£50 through PayPal this week so far.*", ["PAYPAL EBAY £32", "PAYPAL VINTED £18"]],
  ["how much did i spend on paypal this week", "*£50 through PayPal this week so far.*", ["PAYPAL EBAY £32", "PAYPAL VINTED £18"]],
  ["how much did i spend at ebay this week", "*£32 at eBay this week so far.*", []],
  ["how much did i spend at depop this week", CANT, []],
  ["how much did i spend at selfridges this week", CANT, []],
  ["how much did i spend at waitrose this week", CANT, []],
  ["how much did i spend at tescp this week", "*£125.10 at Tesco this week so far.*", ["TESCO PFS £45", "TESCO STORES £43.60", "TESCO PETROL £30", "TESCO EXPRESS £6.50"]],
  ["how much did i spend at boots this week", "*£15.49 at Boots this week so far.*", ["BOOTS PHARMACY £8.99", "BOOTS £6.50"]],
  ["how much did i spend at boots opticians this week", "*£120 at Boots Opticians this week so far.*", []],
  ["how much did i spend at next this week", "*£40 at Next this week so far.*", []],
  ["how much did i spend at shell this week", "*£50 at Shell this week so far.*", []],
  ["how much did i spend on shell energy this week", "*£60 at Shell Energy this week so far.*", []],
  ["how much did i spend at apple this week", "*£99 at Apple this week so far.*", []],
  ["how much did i spend at orange this week", CANT, []],
  ["how much did i spend at monzo this week", CANT, []],
  ["how much did i spend at tesco and asda this week", CANT, []],
  ["how much did i spend at tesco last month", "*£201.21 at Tesco last month (October).*", []],
  ["how much did i spend at tesco in october", "*£201.21 at Tesco in October.*", []],
  ["how much did i spend on uber this week", "*£36.25 at Uber this week so far.*", ["UBER EATS £23.50", "UBER TRIP £12.75"]],
  ["how much did i spend on uber eats this week", "*£23.50 at Uber Eats this week so far.*", []],
  ["how much did i spend at co-op this week", "*£8.99 at Co-op this week so far.*", []],
  ["how much did i spend at the co-op this week", "*£8.99 at Co-op this week so far.*", []],
  ["how much did i spend at coop this week", "*£8.99 at Co-op this week so far.*", []],
  ["how much did i spend at argos this week", "*Nothing at Argos this week so far that I can see.*", []],
  ["how much did i spend at asos this week", "*£30 at Asos this week so far.*", []],
  ["how much did i spend at john lewis this week", "*Nothing at John Lewis this week so far that I can see.*", []],
  ["how much did i spend at sky this week", "*£45 at Sky this week so far.*", []],
  ["how much did i spend at greggs this week", "*£3.85 at Greggs this week so far.*", []],
  ["how much did i spend at tesco petrol this week", "*£75 at Tesco Petrol this week so far.*", ["TESCO PFS £45", "TESCO PETROL £30"]],
  ["how much did i spend at zara this week", "*£20 at Zara this week so far.*", []],
  ["how much did i spend at vinted this week", "*£18 at Vinted this week so far.*", []],
  ["how much did i spend at square this week", "*£4.50 through Square this week so far.*", []],
  ["how much at 7 this week", CANT_WEEK, []],
  ["how much did i spend at the shops this week", CANT, []],
];
/** The 6 answers this round changed (the other 54 are unchanged from a07ea978). */
const CHANGED = new Set([
  'how much did i spend at tesco this week', 'how much did i spend at 99p stores this week', 'how much did i spend through paypal this week',
  'how much did i spend at ebay this week', 'how much did i spend at tesco petrol this week', 'how much did i spend at vinted this week',
]);

async function world(o: { private?: boolean } = {}) {
  const w = await lookAlikes(o);
  const s0 = w.snap(); const mon = s0.plan.countFrom; const tue = s0.today;
  w.edit((st) => st.txns.push(
    t('z_bq', mon, -2400, 'B&Q 1234', { category: 'Shopping' }), t('z_ee', mon, -2000, 'EE LIMITED', { category: 'Bills' }),
    t('z_three', tue, -1000, 'THREE.CO.UK', { category: 'Bills' }), t('z_mands', tue, -800, 'MARKS&SPENCER 0412', { category: 'Food' }),
    t('z_mcd1', mon, -599, 'MCDONALDS 1234 LEEDS', { category: 'Food' }), t('z_mcd2', tue, -450, 'CARD PAYMENT TO MCDONALDS RESTAURANT', { category: 'Food' }),
    t('z_tfl', mon, -280, 'TFL TRAVEL CH', { category: 'Transport' }), t('z_99p', tue, -199, '99P STORES 12', { category: 'Shopping' }),
    t('z_ppv', tue, -1800, 'CARD PAYMENT TO PAYPAL *VINTED', { category: 'Shopping' }), t('z_ppe2', tue, -700, 'VIS PAYPAL *EBAY', { category: 'Shopping' }),
    t('z_tco', tue, -1111, 'CONTACTLESS TESCO STORES 3317', { category: 'Food' }), t('z_asda', tue, -2222, 'ASDA STORES 4421', { category: 'Food' }),
    t('z_greggs', mon, -385, 'GREGGS PLC', { category: 'Food' }), t('z_mon', mon, -5000, 'MONZO', { type: 'transfer_own' }),
    t('z_tlast', '2026-10-15', -4000, 'TESCO STORES 3317', { category: 'Food' }), t('z_hm2', tue, -1500, 'H & M 123', { category: 'Shopping' }),
  ));
  return w;
}
const bullets = (out: string) => out.split('\n').filter((l) => l.startsWith('• ')).map((l) => l.slice(2));
const WEEK_STATUS = /of £[\d,]+ spent\* this week/;

describe('X7: the XR5 reviewer\'s 60 shop questions', () => {
  it('there are 60; 6 changed by this round', () => { expect(ROWS).toHaveLength(60); expect(ROWS.filter(([q]) => CHANGED.has(q))).toHaveLength(6); });
  it('each answer is right: the shop\'s own payments, each line its own merchant; no other business; never the week\'s status for a found shop', async () => {
    const w = await world();
    const wrong: string[] = [];
    for (const [q, head, lines] of ROWS) {
      const out = await w.ask(q);
      const first = out.split('\n')[0];
      const ok = (head instanceof RegExp ? head.test(first) : first === head) && JSON.stringify(bullets(out)) === JSON.stringify(lines)
        && (head instanceof RegExp || !WEEK_STATUS.test(out));
      if (!ok) wrong.push(`${q} -> ${out}`);
    }
    expect(wrong).toEqual([]);
  }, 120_000);
  it('amounts still read as amounts: "spent 99p at tesco" logs 99p; "spent 12 at o2" logs £12', async () => {
    const w = await world();
    expect(await w.ask('spent 99p at tesco')).toMatch(/^Got it, (?:£0\.99|99p) on tesco\b/);
    expect(await w.ask('spent 12 at o2')).toMatch(/^Got it, £12 on o2\b/);
    expect(await w.ask('i spent 7 at tesco')).toMatch(/^Got it, £7 on tesco\b/);
  }, 60_000);
  it('private mode: every answer that finds payments (through PayPal, 99p Stores, eBay, Vinted, Tesco) is the verify link alone', async () => {
    const w = await world({ private: true });
    for (const [q, head] of ROWS) {
      if (head instanceof RegExp) continue;
      const out = await w.ask(q);
      expect(out, q).toMatch(/^That's private\. See it here: https:\/\/stash\.test\/verify\/[\w-]+$/);
    }
  }, 120_000);
});

// Review fix 8 (XR7 findings 3, 4, 7, 8, 10): the XR7 reviewer's own fixture (xr7-scratch/shops.spec.ts myFixture), rules only.
function xr7Fixture(st: UserState, mon: IsoDay, tue: IsoDay): void {
  st.txns.push(
    t('m_t1', mon, -1000, 'CONTACTLESS PAYMENT TESCO STORES 3317', { category: 'Food' }), t('m_t2', tue, -500, 'APPLE PAY TESCO EXPRESS 22', { category: 'Food' }),
    t('m_t3', tue, -300, 'GOOGLE PAY TESCO STORES 3317', { category: 'Food' }), t('m_t4', mon, -200, 'VISA DEBIT TESCO METRO', { category: 'Food' }),
    t('m_tpfs', mon, -4000, 'TESCO PFS 4421', { category: 'Transport' }), t('m_tfuel', tue, -1500, 'TESCO FUEL', { category: 'Transport' }),
    t('m_tbank', mon, -9000, 'TESCO BANK', { category: 'Bills' }), t('m_ppe', mon, -1200, 'POS PAYPAL *EBAY', { category: 'Shopping' }),
    t('m_ppv', tue, -800, 'PP*VINTED', { category: 'Shopping' }), t('m_ppet', mon, -600, 'CARD PAYMENT TO PAYPAL *ETSY', { category: 'Shopping' }),
    t('m_ppe2', tue, -400, 'PAYPAL EBAY', { category: 'Shopping' }), t('m_sq1', mon, -450, 'SQ *CAFE BLUE', { category: 'Food' }),
    t('m_sq2', tue, -350, 'VIS SQ *CAFE BLUE', { category: 'Food' }), t('m_su', mon, -1500, 'SUMUP *JOES BARBERS', { category: 'Other' }),
    t('m_99a', mon, -199, '99P STORES 12', { category: 'Shopping' }), t('m_99b', tue, -100, '99P STORES LTD', { category: 'Shopping' }),
    t('m_pl', mon, -300, 'POUNDLAND 1234', { category: 'Shopping' }), t('m_shell', mon, -3000, 'SHELL 4412', { category: 'Transport' }),
    t('m_shellen', mon, -5000, 'SHELL ENERGY', { category: 'Bills' }), t('m_bpc', mon, -2500, 'BP CONNECT 1234', { category: 'Transport' }),
    t('m_bpp', tue, -800, 'BP PULSE 99', { category: 'Transport' }), t('m_esso', tue, -2000, 'ESSO 1234', { category: 'Transport' }),
    t('m_asdap', mon, -3500, 'ASDA PETROL 4421', { category: 'Transport' }), t('m_asda', tue, -2222, 'ASDA STORES 4421', { category: 'Food' }),
    t('m_o2', mon, -1500, 'O2 UK', { category: 'Bills' }), t('m_three', tue, -1000, 'THREE.CO.UK', { category: 'Bills' }),
    t('m_7e', tue, -320, '7-ELEVEN', { category: 'Food' }), t('m_yt', mon, -1199, 'GOOGLE *YOUTUBEPREMIUM', { category: 'Subscriptions' }),
    t('m_sa', mon, -1600, 'GOOGLE PAY SAINSBURYS S/MKTS', { category: 'Food' }), t('m_sap', tue, -2700, 'CONTACTLESS SAINSBURYS PETROL', { category: 'Transport' }),
    t('m_mon', mon, -5000, 'MONZO', { type: 'transfer_own' }), t('m_toct', '2026-10-20', -4000, 'TESCO STORES 3317', { category: 'Food' }),
    t('m_99oct', '2026-10-21', -250, '99P STORES 12', { category: 'Shopping' }),
  );
}
async function xr7World(o: { private?: boolean } = {}) {
  const w = await person(o);
  const s0 = w.snap();
  w.edit((st) => { st.txns = st.txns.filter((x) => x.date < s0.plan.countFrom); xr7Fixture(st, s0.plan.countFrom, s0.today); });
  return w;
}
const PAYPAL_LINES = ['PAYPAL EBAY £16', 'PP VINTED £8', 'PAYPAL ETSY £6'];
const X8_ROWS: Row[] = [
  // (Finding 4: via / using, as through.)
  ['how much did i spend through paypal this week', '*£30 through PayPal this week so far.*', PAYPAL_LINES],
  ['how much did i spend via paypal this week', '*£30 through PayPal this week so far.*', PAYPAL_LINES],
  ['how much did i spend using paypal this week', '*£30 through PayPal this week so far.*', PAYPAL_LINES],
  ['what did i spend via paypal this week', '*£30 through PayPal this week so far.*', PAYPAL_LINES],
  // (Finding 3: "PAYPAL EBAY", no star, is eBay through PayPal: £12 + £4.)
  ['how much at ebay this week', '*£16 at eBay this week so far.*', []],
  // (Finding 7: BP is BP CONNECT too; BP Pulse, EV charging, only when asked by name.)
  ['how much did i spend at bp this week', '*£25 at BP this week so far.*', []],
  ['how much did i spend at bp connect this week', '*£25 at BP Connect this week so far.*', []],
  ['how much did i spend at bp pulse this week', '*£8 at BP Pulse this week so far.*', []],
];
/** The XR7 reviewer's 44 "99p" texts (xr7-scratch/money.spec.ts), each on a fresh person: what is logged ("DESCRIPTION -amount"), or null. */
// (Merge: on the combined branch the polish side's label rule applies to every shop alike: when the text names what was bought, that is
// the label, "paid tesco £2.50 for sweets" -> SWEETS, so the two "sweets" rows are SWEETS, not "99P STORE SWEETS". The amounts are unchanged.)
const MONEY_44: [text: string, logged: string | null][] = [
  ['spent 99p at tesco', 'TESCO -0.99'], ['99p store 3 quid', '99P STORE -3.00'], ['£5 at 99p stores', '99P STORES -5.00'], ['99p stores £5', '99P STORES -5.00'],
  ['spent 99p at the 99p store', '99P STORE -0.99'], ['99p', null], ['99p stores', null], ['got a 99p store bag for 50p', '99P STORE BAG -0.50'],
  ['50p at 99p stores', '99P STORES -0.50'], ['paid 99p store £2.50 for sweets', 'SWEETS -2.50'], ['how much at 99p stores this month', null],
  ['99p storage fee', 'STORAGE FEE -0.99'], ['99p store credit', 'STORE CREDIT -0.99'], ['spent £3 at 99p stores', '99P STORES -3.00'],
  ['spent 3 at 99p stores', '99P STORES -3.00'], ['99p stores 4.50', null], ['spent 4.50 in 99p stores', '99P STORES -4.50'],
  ['spent 99p in 99p stores', '99P STORES -0.99'], ['£2 99p stores', '99P STORES -2.00'], ['2 quid at the 99p store', '99P STORE -2.00'],
  ['spent 50p', 'CASH SPEND -0.50'], ['50p store bag', 'STORE BAG -0.50'], ['paid 5p store bag', 'STORE BAG -0.05'], ['spent 99p store', null],
  ['99p stores 3', null], ['spent 99 pence at tesco', 'TESCO -0.99'], ['99 pence store', 'STORE -0.99'], ['bought sweets at 99p stores for £1.98', 'SWEETS -1.98'],
  ['1.98 at 99p stores', null], ['spent 99p on a coffee', 'COFFEE -0.99'], ['i spent 20p', 'CASH SPEND -0.20'], ['spent 10p at the store', 'STORE -0.10'],
  ['99p at the store', 'STORE -0.99'], ['spent £1.99 at 99p stores', '99P STORES -1.99'], ['99p stores spent £2', '99P STORES -2.00'],
  ['spent 99p store 2 quid', '99P STORE -2.00'], ['how much did i spend at 99p stores', null], ['spent 75p at 99p store', '99P STORE -0.75'],
  ['paid 99p stores', null], ['spent 99p stores £1', '99P STORES -1.00'], ['2 quid 99p stores', '99P STORES -2.00'], ['£3 99p store', '99P STORE -3.00'],
  ['£4 and 99p stores', '99P STORES -4.00'], ['3 pounds 99p stores', '99P STORES -3.00'],
];

describe('X8: via / using PayPal, PayPal without a star, BP Connect and Pulse; the 44 "99p" texts (XR7 findings 3, 4, 7, 8, 10)', () => {
  it('each answer is the shop\'s own payments, never the week\'s status', async () => {
    const w = await xr7World();
    const wrong: string[] = [];
    for (const [q, head, lines] of X8_ROWS) {
      const out = await w.ask(q);
      if (!(out.split('\n')[0] === head && JSON.stringify(bullets(out)) === JSON.stringify(lines) && !WEEK_STATUS.test(out))) wrong.push(`${q} -> ${out}`);
    }
    expect(wrong).toEqual([]);
  }, 120_000);
  it('a way of paying after via / using is no shop: answered as before (the week)', async () => {
    const w = await xr7World();
    for (const q of ['how much did i spend using cash this week', 'how much did i spend using my card this week']) expect(await w.ask(q), q).toMatch(WEEK_STATUS);
  }, 60_000);
  it('private mode: via / using PayPal, eBay, BP, BP Pulse send only the verify link', async () => {
    const w = await xr7World({ private: true });
    for (const [q] of X8_ROWS) expect(await w.ask(q), q).toMatch(/^That's private\. See it here: https:\/\/stash\.test\/verify\/[\w-]+$/);
  }, 120_000);
  it('the 44 "99p" texts: "£2 99p stores" is £2 at 99p Stores; "50p store bag" is 50p; only the name "99p store(s)" is a shop', async () => {
    expect(MONEY_44).toHaveLength(44);
    const wrong: string[] = [];
    for (const [text, want] of MONEY_44) {
      const w = await person({});
      const before = new Set(w.s().txns.map((x) => x.id));
      await w.ask(text);
      const added = w.s().txns.filter((x) => !before.has(x.id)).map((x) => `${x.description} ${(x.amount / 100).toFixed(2)}`);
      if (JSON.stringify(added) !== JSON.stringify(want === null ? [] : [want])) wrong.push(`${text} -> ${JSON.stringify(added)}`);
    }
    expect(wrong).toEqual([]);
  }, 300_000);
});
