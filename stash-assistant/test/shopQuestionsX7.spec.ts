// Review fix 7 (XR5 findings A, D, E, F, G): the XR5 reviewer's 60 shop questions (xr5-scratch/shops.spec.ts), on the XR4 look-alike
// fixture plus the reviewer's extra payments, rules only. Before review fix 7, 5 were wrong: Tesco without its contactless £11.11 (D),
// "99p stores" and "through paypal" got the week's status (F, E), eBay £25 without VIS PAYPAL *EBAY (A), Tesco Petrol without TESCO PFS
// (G); Vinted got the honest line (A). The other 54 are as they were on the branch head before this round (a07ea978).
import { describe, expect, it } from 'vitest';
import { lookAlikes, t } from './support/reviewXR4';

const CANT = /^I can't work that one out without my assistant model right now\./;
const CANT_WEEK = /^I can't answer that exactly, but here's your week: /;
type Row = [q: string, head: string | RegExp, lines: string[]];
const ROWS: Row[] = [
  ["how much did i spend at tesco this week", "*£125.10 at Tesco this week so far.*", ["TESCO PFS £45", "TESCO STORES £43.60", "TESCO PETROL £30", "TESCO EXPRESS £6.50"]],
  ["how much at tescos this week", CANT, []],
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
  ["how much did i spend at tescp this week", CANT, []],
  ["how much did i spend at boots this week", "*£15.49 at Boots this week so far.*", ["BOOTS PHARMACY £8.99", "BOOTS £6.50"]],
  ["how much did i spend at boots opticians this week", "*£120 at Boots Opticians this week so far.*", []],
  ["how much did i spend at next this week", "*£40 at Next this week so far.*", []],
  ["how much did i spend at shell this week", "*£50 at Shell this week so far.*", []],
  ["how much did i spend on shell energy this week", "*£60 at Shell Energy this week so far.*", []],
  ["how much did i spend at apple this week", "*£99 at Apple this week so far.*", []],
  ["how much did i spend at orange this week", CANT, []],
  ["how much did i spend at monzo this week", CANT, []],
  ["how much did i spend at tesco and asda this week", CANT, []],
  ["how much did i spend at tesco last month", "*£201 at Tesco last month (October).*", []],
  ["how much did i spend at tesco in october", "*£201 at Tesco in October.*", []],
  ["how much did i spend on uber this week", "*£36.25 at Uber this week so far.*", ["UBER EATS £23.50", "UBER TRIP £12.75"]],
  ["how much did i spend on uber eats this week", "*£24 at Uber Eats this week so far.*", []],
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
