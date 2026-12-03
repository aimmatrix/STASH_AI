// Conversation push, review fix 5 (18 Nov 2026): shops and refunds only. A fifth review (XR4, on feat/ahr-conversation-fix4 @d8a927f4)
// found that refund matching joined different businesses through a shared first word (finding 1), that Co-op, O2 and 7-Eleven could no
// longer be found and got the week's status (finding 2), that "amazon" left out AMZN Mktp (finding 7), that Tesco Petrol showed £15 for
// £30 and PayPal "nothing" for £25 at eBay through PayPal (H3 leftovers), and that a letters-only card reference split one merchant into
// lines (11b). The principles: a refund matches only a purchase of its own business (review fix X6: the latest such purchase e201f0a9's rule
// allows, else none; test/refundMatchSubset.spec.ts proves it); a shop is
// found by its own name, short forms read as the shop; a shop question is never answered with the week's status.
//
// The fixture is the XR4 reviewer's (test/support/reviewXR4.ts) plus a few more shops below. "Today" is Tue 10 Nov 2026.
import { describe, expect, it } from 'vitest';
import { lookAlikes, t } from './support/reviewXR4';
import { nameWords, ownName } from '../src/engine/refunds';

const CANT = /^I can't work that one out without my assistant model right now\./;
const LINK_LINE = /^That's private\. See it here: https:\/\/stash\.test\/verify\/[A-Za-z0-9_-]+$/;
const WEEK_STATUS = /of £[\d,]+ spent\*? this week|here's your week|Coming out this week/;

/** The XR4 fixture and the shops this round names: B&Q, EE, Three, Marks & Spencer, McDonald's, Sainsbury's / JS, TfL, two Uber references. */
async function shops(o: { private?: boolean } = {}) {
  const w = await lookAlikes(o);
  const s0 = w.snap();
  const mon = s0.plan.countFrom; const tue = s0.today;
  w.edit((st) => st.txns.push(
    t('y_bq', mon, -2400, 'B&Q 1234', { category: 'Shopping' }), t('y_ee', mon, -2000, 'EE LIMITED', { category: 'Bills' }),
    t('y_three', tue, -1000, 'THREE.CO.UK', { category: 'Bills' }), t('y_mands', tue, -800, 'MARKS&SPENCER 0412', { category: 'Food' }),
    t('y_mcd1', mon, -599, 'MCDONALDS 1234', { category: 'Food' }), t('y_mcd2', tue, -450, "MCDONALD'S", { category: 'Food' }),
    t('y_mcd3', tue, -300, 'MCD WATERLOO', { category: 'Food' }), t('y_sains2', tue, -900, "SAINSBURY'S", { category: 'Food' }),
    t('y_js', tue, -1500, 'JS ONLINE GROCERY', { category: 'Food' }), t('y_tfl1', mon, -280, 'TFL TRAVEL CH', { category: 'Transport' }),
    t('y_tfl2', tue, -560, 'TRANSPORT FOR LONDON', { category: 'Transport' }), t('y_ut1', mon, -890, 'UBER TRIP JACV', { category: 'Transport' }),
    t('y_ut2', tue, -1120, 'UBER TRIP HELP', { category: 'Transport' }),
  ));
  return w;
}

const bullets = (text: string) => text.split('\n').filter((x) => x.startsWith('• ')).map((x) => x.slice(2));

// ---------------------------------------------------------------------------------------------------------------------------------
describe('2 (finding 2). the first word of a name is never dropped: Co-op, 7-Eleven, O2, Three, B&Q, M&S, H&M, EE found by name', () => {
  it('the own name keeps its first word, digits and all; a store number or reference after it is dropped', () => {
    expect(ownName({ description: 'CO-OP GROUP FOOD' }).words).toEqual(['coop', 'group', 'food']);
    expect(ownName({ description: 'O2 UK' }).words).toEqual(['o2']);
    expect(ownName({ description: '7-ELEVEN' }).words).toEqual(['7eleven']);
    expect(ownName({ description: 'TESCO STORES 3317' }).words).toEqual(['tesco', 'stores']);
    expect(ownName({ description: 'APPLE STORE R245' }).words).toEqual(['apple', 'store']);
    expect(nameWords('02')).toEqual(['o2']);
    expect(nameWords('3')).toEqual(['three']);
    expect(nameWords('the co-op')).toEqual(['coop']);
  });
  it('a shop Stash can\'t find gets the honest line, never the week\'s status (hyphen, digit or plain word)', async () => {
    const w = await shops();
    for (const q of ['how much did i spend at foo-bar this week', 'how much did i spend at 3 in october', 'how much did i spend at selfridges this week', 'how much at xyz-123 this week']) {
      const out = await w.ask(q);
      expect(out, q).not.toMatch(WEEK_STATUS);
    }
  });
});

describe('3 (finding 7). known short forms are the same shop; Prime stays its own line, out of Amazon\'s total', () => {
  it('"amazon": AMAZON.CO.UK, AMZN MKTP and Fresh, £67.49, each its own line; never Prime', async () => {
    const w = await shops();
    const out = await w.ask('how much did i spend at amazon this week');
    expect(out.split('\n')[0]).toBe('*£67.49 at Amazon this week so far.*');
    expect(bullets(out)).toEqual(['AMAZON FRESH £35', 'AMAZON.CO.UK £19.99', 'AMZN MKTP UK £12.50']);
    expect(await w.ask('how much did i spend at amazon prime this week')).toBe('*£8.99 at Amazon Prime this week so far.*');
  });
  it('the short forms read as the shop, and only these', () => {
    expect(nameWords('AMZN MKTP UK')).toEqual(['amazon']);
    expect(nameWords('AMZ*SELLER')).toEqual(['amazon', 'seller']);
    expect(nameWords('AMAZON.CO.UK')).toEqual(['amazon']);
    expect(nameWords("MCDONALD'S")).toEqual(['mcdonalds']);
    expect(nameWords('MCD WATERLOO')).toEqual(['mcdonalds', 'waterloo']);
    expect(nameWords("SAINSBURY'S")).toEqual(['sainsburys']);
    expect(nameWords('JS ONLINE GROCERY')).toEqual(['sainsburys', 'online', 'grocery']);
    expect(nameWords('JS AUTOS')).toEqual(['js', 'autos']); // (never a JS that is not Sainsbury's)
    expect(nameWords('MARKS & SPENCER')).toEqual(['m&s']);
    expect(nameWords('MARKS&SPENCER')).toEqual(['m&s']);
    expect(nameWords('TRANSPORT FOR LONDON')).toEqual(['tfl']);
    expect(nameWords('TRANSPORT FOR WALES')).toEqual(['transport', 'for', 'wales']);
    expect(nameWords('AMAZON PRIME')).toEqual(['amazon', 'prime']);
  });
});

describe('4 (H3 leftovers). Tesco Petrol is its £30; PayPal is what went through it; eBay found by its own name', () => {
  it('"tesco this week": TESCO PETROL £30 (the Tesco Bank refund is no longer matched to it); never the bank or the phone', async () => {
    const w = await shops();
    const out = await w.ask('how much did i spend at tesco this week');
    expect(out.split('\n')[0]).toBe('*£113.99 at Tesco this week so far.*');
    expect(bullets(out)).toEqual(['TESCO PFS £45', 'TESCO STORES £32.49', 'TESCO PETROL £30', 'TESCO EXPRESS £6.50']);
    expect(w.snap().analysis.txns.find((x) => x.id === 'x_tbank_r')?.refundOf).toBeUndefined();
  });
  it('"paypal": £25 through PayPal; "ebay": £25 at eBay; the PayPal Depop refund is not eBay\'s money back', async () => {
    const w = await shops();
    expect(await w.ask('how much did i spend at paypal this week')).toBe('*£25 through PayPal this week so far.*');
    expect(await w.ask('how much did i spend at ebay this week')).toBe('*£25 at eBay this week so far.*');
    expect(w.snap().analysis.txns.find((x) => x.id === 'x_pp_depop_r')?.refundOf).toBeUndefined();
  });
  it('X6: H&M\'s refund (put on Next\'s purchase by e201f0a9) is H&M\'s own October purchase\'s money back; Next keeps only its own', async () => {
    const w = await shops();
    const txns = w.snap().analysis.txns;
    expect(txns.find((x) => x.id === 'x_hm_r')?.refundOf).toBe('x_hm');
    expect(txns.find((x) => x.id === 'x_next_r')?.refundOf).toBe('x_next');
    expect(await w.ask('how much did i spend at next this week')).toBe('*£40 at Next this week so far.*');
    expect(await w.ask('how much did i spend at h&m this week')).toMatch(/Money back £20 for something bought there before\./);
  });
});

describe('5 (finding 11b). a letters-only card reference never splits one merchant', () => {
  it('UBER TRIP, UBER TRIP JACV and UBER TRIP HELP are one line; UBER EATS stays its own', async () => {
    const w = await shops();
    const out = await w.ask('how much did i spend on uber this week');
    expect(bullets(out)).toEqual(['UBER TRIP £32.85', 'UBER EATS £23.50']);
  });
  it('one such line alone keeps its name; a two-word name is never cut', async () => {
    const w = await shops();
    const s0 = w.snap();
    w.edit((st) => st.txns.push(t('z_del', s0.today, -1450, 'DELIVEROO ABCD', { category: 'Food' }), t('z_del2', s0.today, -900, 'DELIVEROO', { category: 'Food' }),
      t('z_ms', s0.today, -700, 'M&S SIMPLY FOOD WXYZ', { category: 'Food' })));
    expect(bullets(await w.ask('how much did i spend at deliveroo this week'))).toEqual(['DELIVEROO ABCD £14.50', 'DELIVEROO £9']);
    // (One "M&S SIMPLY FOOD <ref>" line beside "M&S SIMPLY FOOD": only one such line, so nothing is joined.)
    expect(bullets(await w.ask('how much did i spend at m&s this week'))).toEqual(['M&S SIMPLY FOOD £12', 'MARKS&SPENCER £8', 'M&S SIMPLY FOOD WXYZ £7']);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Sweep: 54 NEW shop questions on the look-alike fixture. Before (d8a927f4): see docs/stash-assistant/conversation-eval.md "Review fix 5".
// After: 0 wrong totals, 0 week's status, and in private mode 0 shop names or figures in plain chat.
type Row = [q: string, head: string | RegExp, lines: string[]];
const SWEEP: Row[] = [
  ["how much did i spend at co-op this week", "*£8.99 at Co-op this week so far.*", []],
  ["how much at the co-op this week", "*£8.99 at Co-op this week so far.*", []],
  ["what did i spend at co op this week", "*£8.99 at Co-op this week so far.*", []],
  ["how much did i spend at 7-eleven this week", "*£3.20 at 7-Eleven this week so far.*", []],
  ["how much at 7 eleven this week", "*£3.20 at 7-Eleven this week so far.*", []],
  ["how much did i spend at o2 this week", "*£15 at O2 this week so far.*", []],
  ["how much did i spend at 02 this week", "*£15 at O2 this week so far.*", []],
  ["how much did i spend at three this week", "*£10 at Three this week so far.*", []],
  ["how much did i spend at 3 this week", "*£10 at Three this week so far.*", []],
  ["how much did i spend at b&q this week", "*£24 at B&Q this week so far.*", []],
  ["how much did i spend at ee this week", "*£20 at EE this week so far.*", []],
  ["how much did i spend at m&s this week", "*£20 at M&S this week so far.*", ["M&S SIMPLY FOOD £12", "MARKS&SPENCER £8"]],
  ["how much did i spend at marks and spencer this week", "*£20 at M&S this week so far.*", ["M&S SIMPLY FOOD £12", "MARKS&SPENCER £8"]],
  ["how much did i spend at marks & spencer this week", "*£20 at M&S this week so far.*", ["M&S SIMPLY FOOD £12", "MARKS&SPENCER £8"]],
  ["how much did i spend at h&m in october", "*£30 at H&M in October.*", []],
  ["how much did i spend at amazon this week", "*£67.49 at Amazon this week so far.*", ["AMAZON FRESH £35", "AMAZON.CO.UK £19.99", "AMZN MKTP UK £12.50"]],
  ["how much did i spend at amzn this week", "*£67.49 at Amazon this week so far.*", ["AMAZON FRESH £35", "AMAZON.CO.UK £19.99", "AMZN MKTP UK £12.50"]],
  ["how much did i spend at amazon prime this week", "*£8.99 at Amazon Prime this week so far.*", []],
  ["how much did i spend at amazon fresh this week", "*£35 at Amazon Fresh this week so far.*", []],
  ["how much did i spend at amazon.co.uk this week", "*£67.49 at Amazon this week so far.*", ["AMAZON FRESH £35", "AMAZON.CO.UK £19.99", "AMZN MKTP UK £12.50"]],
  ["how much did i spend at mcdonalds this week", "*£13.49 at McDonald's this week so far.*", ["MCDONALDS £10.49", "MCD WATERLOO £3"]],
  ["how much did i spend at mcdonald's this week", "*£13.49 at McDonald's this week so far.*", ["MCDONALDS £10.49", "MCD WATERLOO £3"]],
  ["how much at mcd this week", "*£13.49 at McDonald's this week so far.*", ["MCDONALDS £10.49", "MCD WATERLOO £3"]],
  ["how much did i spend at sainsburys this week", "*£45 at Sainsbury's this week so far.*", ["SAINSBURYS S/MKTS £21", "JS ONLINE GROCERY £15", "SAINSBURYS £9"]],
  ["how much did i spend at sainsbury's this week", "*£45 at Sainsbury's this week so far.*", ["SAINSBURYS S/MKTS £21", "JS ONLINE GROCERY £15", "SAINSBURYS £9"]],
  ["how much at js this week", "*£45 at Sainsbury's this week so far.*", ["SAINSBURYS S/MKTS £21", "JS ONLINE GROCERY £15", "SAINSBURYS £9"]],
  ["how much did i spend on tfl this week", "*£8.40 at TfL this week so far.*", ["TRANSPORT FOR LONDON £5.60", "TFL TRAVEL CH £2.80"]],
  ["how much did i spend on transport for london this week", "*£8.40 at TfL this week so far.*", ["TRANSPORT FOR LONDON £5.60", "TFL TRAVEL CH £2.80"]],
  ["how much did i spend at tesco this week", "*£113.99 at Tesco this week so far.*", ["TESCO PFS £45", "TESCO STORES £32.49", "TESCO PETROL £30", "TESCO EXPRESS £6.50"]],
  // (Review fix 7, finding G: PFS, FUEL and PETROL are one petrol station: Tesco Petrol is TESCO PFS and TESCO PETROL, never Tesco Stores.)
  ["how much at tesco petrol this week", "*£75 at Tesco Petrol this week so far.*", ["TESCO PFS £45", "TESCO PETROL £30"]],
  ["how much at tesco pfs this week", "*£75 at Tesco Pfs this week so far.*", ["TESCO PFS £45", "TESCO PETROL £30"]],
  ["how much did i spend at paypal this week", "*£25 through PayPal this week so far.*", []],
  ["how much did i spend at ebay this week", "*£25 at eBay this week so far.*", []],
  ["how much did i spend at depop this week", CANT, []],
  ["how much did i spend at shell this week", "*£50 at Shell this week so far.*", []],
  ["how much did i spend at shell energy this week", "*£60 at Shell Energy this week so far.*", []],
  ["how much did i spend at apple this week", "*£99 at Apple this week so far.*", []],
  ["how much did i spend at applebees this week", "*£25 at Applebees this week so far.*", []],
  ["how much did i spend at sky this week", "*£45 at Sky this week so far.*", []],
  ["how much did i spend at skyscanner this week", "*£3 at Skyscanner this week so far.*", []],
  ["how much did i spend on uber this week", "*£56.35 at Uber this week so far.*", ["UBER TRIP £32.85", "UBER EATS £23.50"]],
  ["how much did i spend on uber one this week", "*£4.99 at Uber One this week so far.*", []],
  ["how much did i spend at boots this week", "*£15.49 at Boots this week so far.*", ["BOOTS PHARMACY £8.99", "BOOTS £6.50"]],
  ["how much did i spend at boots pharmacy this week", "*£8.99 at Boots Pharmacy this week so far.*", []],
  ["how much did i spend at john lewis this week", "*Nothing at John Lewis this week so far that I can see.*", []],
  ["how much did i spend at john lewis finance this week", "*£20 at John Lewis Finance this week so far.*", []],
  ["how much did i spend at next this week", "*£40 at Next this week so far.*", []],
  ["how much did i spend at asos this week", "*£30 at Asos this week so far.*", []],
  ["how much did i spend at argos this week", "*Nothing at Argos this week so far that I can see.*", []],
  ["how much did i spend at selfridges this week", CANT, []],
  ["how much did i spend at zara this week", "*£20 at Zara this week so far.*", []],
  ["how much did i spend at foo-bar this week", CANT, []],
  ["what did i spend at costa this week", "*Nothing at Costa this week so far that I can see.*", []],
  ["how much did i spend at the co-op in october", "*Nothing at Co-op in October that I can see.*", []],
];

describe('review fix 5 sweep: 54 new shop questions, then the same in private mode', () => {
  it('there are 54, all new (none in the review-fix-4 sweep)', () => { expect(SWEEP).toHaveLength(54); });
  it('each total is that shop\'s own spending, each line its own merchant; never the week\'s status', async () => {
    const w = await shops();
    const wrong: string[] = [];
    for (const [q, head, lines] of SWEEP) {
      const out = await w.ask(q);
      const ok = (head instanceof RegExp ? head.test(out) : out.split('\n')[0] === head) && JSON.stringify(bullets(out)) === JSON.stringify(lines) && !WEEK_STATUS.test(out);
      if (!ok) wrong.push(`${q} -> ${out}`);
    }
    expect(wrong).toEqual([]);
    // (Argos: nothing bought this week, its October purchase's refund said as money back.)
    expect(await w.ask('how much did i spend at argos this week')).toMatch(/Money back £45 for something bought there before\./);
  }, 120_000);
  it('private mode: every shop answer is the verify link alone; an unfound one the honest line; no shop name or £ in plain chat', async () => {
    const w = await shops({ private: true });
    const leaks: string[] = [];
    for (const [q, head] of SWEEP) {
      const out = await w.asks(q);
      if (head === CANT) { if (!(out.length === 1 && CANT.test(out[0]))) leaks.push(`${q} -> ${out.join(' // ')}`); continue; }
      if (!(out.length === 1 && LINK_LINE.test(out[0]))) leaks.push(`${q} -> ${out.join(' // ')}`);
    }
    expect(leaks).toEqual([]);
  }, 120_000);
});
