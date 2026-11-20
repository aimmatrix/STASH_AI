// Fix round 5 (18 Nov 2026): the YR4 review of feat/ahr-polish-fix4 (630b6adb). The rule of this round: when a reader is unsure which
// record or which meaning, it asks or does nothing, never acts on a guess. Every reader touched here has its negative table (texts that
// must NOT match) kept as a test. Hand-back: docs/stash-assistant/AHR-POLISH-FIX5.md.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { run, cashOf, goalsOf, G0, type Step } from './support/fix5Play';
import { sameWord } from '../src/brain/router';

afterEach(() => { vi.unstubAllEnvs(); });
const last = (r: { replies: string[] }) => r.replies[r.replies.length - 1] ?? '';

describe('C1: undo by label matches whole words only (a plural either way)', () => {
  it('sameWord: the word itself or its plural, never a prefix or a substring', () => {
    for (const [a, b] of [['coffee', 'coffee'], ['coffees', 'coffee'], ['coffee', 'coffees'], ['buses', 'bus'], ['trainers', 'trainers'], ['pizzas', 'pizza']]) expect(sameWord(a, b), `${a}/${b}`).toBe(true);
    for (const [a, b] of [['trainers', 'train'], ['barbers', 'bar'], ['business', 'bus'], ['carpet', 'car'], ['teapot', 'tea'], ['sandwich', 'sand'], ['pineapple', 'apple'], ['headphones', 'phone'], ['', 'x'], ['x', '']]) {
      expect(sameWord(a, b), `${a}/${b}`).toBe(false);
    }
  });

  // [what was logged, the undo text, the person's logs after]. Each near-miss changes nothing and never falls through to a plain undo.
  const NEAR: [string[], string, string[]][] = [
    [['bought trainers for £65'], 'undo the train', ['6500:TRAINERS']],
    [['spent £20 at the barbers'], 'remove the bar', ['2000:BARBERS']],
    [['spent £4 on business cards'], 'undo the bus', ['400:BUSINESS CARDS']],
    [['spent £5 on a sandwich'], 'undo the sand', ['500:SANDWICH']],
    [['bought a carpet for £60'], 'delete the car', ['6000:CARPET']],
    [['bought a teapot for £15'], 'undo the tea', ['1500:TEAPOT']],
    [['bought a bookshelf for £40'], 'undo the book', ['4000:BOOKSHELF']],
    [['spent £3 on a pineapple'], 'undo the apple', ['300:PINEAPPLE']],
    [['spent £4 on a hotdog'], 'undo the hot', ['400:HOTDOG']],
    [['spent £2 on cabbage'], 'undo the cab', ['200:CABBAGE']],
    [['bought pencils for £3'], 'undo the pen', ['300:PENCILS']],
    [['spent £3 on ginger beer'], 'undo the gin', ['300:GINGER BEER']],
    [['spent £30 on artwork'], 'undo the art', ['3000:ARTWORK']],
    [['bought a lunchbox for £8'], 'undo the lunch', ['800:LUNCHBOX']],
    [['spent £6 on passport photos'], 'undo the pass', ['600:PASSPORT PHOTOS']],
    [['spent £3 on a bagel'], 'undo the bag', ['300:BAGEL']],
    [['spent £7 on a hamburger'], 'undo the ham', ['700:HAMBURGER']],
    [['bought a crowbar for £12'], 'remove the bar', ['1200:CROWBAR']],
    [['spent £4 on a watermelon'], 'undo the water', ['400:WATERMELON']],
    [['bought headphones for £30'], 'undo the phone', ['3000:HEADPHONES']],
    [['spent £5 on coffee', 'bought trainers for £65'], 'undo the train', ['500:COFFEE', '6500:TRAINERS']],
    [['spent £4 on business cards', 'spent £5 on coffee'], 'undo the bus', ['400:BUSINESS CARDS', '500:COFFEE']],
    [['£4 bus, £12 lunch and £3 coffee'], 'undo the coff', ['400:BUS', '1200:LUNCH', '300:COFFEE']],
  ];
  it.each(NEAR)('%j then "%s": nothing removed, says it cannot find it', async (logged, text, after) => {
    const o = await run([...logged, text]);
    expect(cashOf(o.s)).toEqual(after);
    expect(last(o)).toMatch(/can't find that to undo/);
  });

  it('two spends with the same label: asks which, by amount; a yes after it removes nothing', async () => {
    const o = await run(['spent £5 on coffee', 'spent £3 on coffee', 'undo the coffee', 'yes']);
    expect(o.replies[2]).toMatch(/Which one: the £3 on coffee or the £5 on coffee/);
    expect(cashOf(o.s)).toEqual(['500:COFFEE', '300:COFFEE']);
  });
  it('a bank payment with that name is never removed', async () => {
    const o = await run([{ bank: [400, 'Costa Coffee'] }, 'undo the coffee']);
    expect(o.s.txns.some((t) => t.id === 'tl_costacoffee')).toBe(true);
    expect(last(o)).toMatch(/can't find that to undo/);
  });
  it('a bank payment with that name and a logged one: only the logged one goes', async () => {
    const o = await run([{ bank: [400, 'Costa Coffee'] }, 'spent £5 on coffee', 'undo the coffee']);
    expect(o.s.txns.some((t) => t.id === 'tl_costacoffee')).toBe(true);
    expect(cashOf(o.s)).toEqual([]);
  });
  it('a spend outside the undo window is not removed', async () => {
    const o = await run(['spent £5 on coffee', { hours: 25 }, 'undo the coffee']);
    expect(cashOf(o.s)).toEqual(['500:COFFEE']);
  });
  it.each([
    [['spent £3 on buses'], 'undo the bus', []],
    [['spent £5 on coffee'], 'undo the coffees', []],
    [['bought trainers for £65'], 'undo the trainers', []],
    [['spent £20 at the barbers'], 'remove the barbers', []],
    [['£4 bus, £12 lunch and £3 coffee'], 'undo the bus', ['1200:LUNCH', '300:COFFEE']],
    [['spent £12 on lunch and £5 on coffee'], 'undo the coffee', ['1200:LUNCH']],
  ] as [string[], string, string[]][])('whole word: %j then "%s" removes exactly that one', async (logged, text, after) => {
    expect(cashOf((await run([...logged, text])).s)).toEqual(after);
  });
  it('"remove the bar" with nothing like it logged is routed as before (never an undo)', async () => {
    const o = await run(['spent £5 on coffee', 'remove the bar']);
    expect(cashOf(o.s)).toEqual(['500:COFFEE']);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
import { parseCorrection } from '../src/brain/rules';
import type { Txn } from '../src/types';

const L = 'spent £12 on lunch';
/** 30 ways to say "the £12 lunch was £15". */
const CORRECTIONS = [
  'actually £15', 'make that £15', 'change it to £15', 'it was £15 not £12', 'actually it was £15 not £12', 'sorry it was £15 not £12',
  'it should be £15', 'it should have been £15', 'the £12 should be £15', 'the £12 was actually £15', '£15 not £12', 'sorry £15',
  '£15 actually', 'correction: £15', 'no wait £15', 'oops £15', 'my bad, £15', 'the lunch was £15', 'the lunch was £15 not £12',
  'the lunch was actually £15', 'the lunch cost £15', 'lunch was actually £15', 'nope £15', 'actually it came to £15', 'it was £15 actually lol',
  "it's £15 actually", 'it was actually £15', 'it was £15', 'that should be £15', 'the lunch came to £15',
];
const amounts = (s: { txns: Txn[] }) => new Map(s.txns.map((t) => [t.id, t.amount]));
/** Did any payment there before `T` change its amount (or go)? */
async function changedBy(setup: Step[], text: string): Promise<string[]> {
  const before = amounts((await run(setup)).s);
  const after = amounts((await run([...setup, text])).s);
  return [...before].filter(([id, a]) => after.get(id) !== a).map(([id, a]) => `${id}:${a}->${after.get(id)}`);
}

describe('H1 + M5: a new amount changes a spend only when it is the last thing, logged today', () => {
  it.each(CORRECTIONS)('same day, the last thing: "%s" changes the lunch to £15', async (text) => {
    const o = await run([L, text]);
    expect(cashOf(o.s)).toEqual(['1500:LUNCH']);
    expect(last(o)).toMatch(/Changed lunch from £12 to £15/);
  });
  // (Terra round 3, S4: a fix that names today's spend by its thing AND its old amount is certain, so it changes that spend with things in
  // between: "the lunch was £15 not £12" was "changes nothing" here, which was the bug (R#20). Every less sure wording still changes nothing.)
  it.each(CORRECTIONS.filter((t) => t !== 'the lunch was £15 not £12'))('same day, something changed since (a top-up): "%s" changes nothing', async (text) => {
    expect(await changedBy([L, 'add £30 to holiday'], text)).toEqual([]);
    expect(goalsOf((await run([L, 'add £30 to holiday', text])).s)).toEqual(['Italy holiday=5000', 'Holiday=8000']);
  });
  it('same day, a top-up since: "the lunch was £15 not £12" names the lunch surely and changes it; the goals stay', async () => {
    const o = await run([L, 'add £30 to holiday', 'the lunch was £15 not £12']);
    expect(cashOf(o.s)).toEqual(['1500:LUNCH']);
    expect(goalsOf(o.s)).toEqual(['Italy holiday=5000', 'Holiday=8000']);
  });
  it.each(CORRECTIONS)('logged yesterday (23 h ago): "%s" changes nothing', async (text) => {
    expect(await changedBy([{ hours: 4 }, L, { hours: 23 }], text)).toEqual([]);
  });
  it.each(CORRECTIONS)('a split spend: "%s" changes nothing', async (text) => {
    const setup: Step[] = ['split £12 lunch with Jay', 'yes'];
    expect(await changedBy(setup, text)).toEqual([]);
    const o = await run([...setup, text]);
    expect((o.s.splits ?? []).filter((sp) => !sp.cancelledAt)).toHaveLength(1);
  });
  it.each(CORRECTIONS)('a bank payment: "%s" changes nothing', async (text) => {
    expect(await changedBy([{ bank: [1200, 'Lunch Box'] }], text)).toEqual([]);
  });

  it('the reviewer\'s case: "the lunch was £14" the next day is a new £14 lunch today; yesterday\'s stays', async () => {
    const o = await run([{ hours: 4 }, L, { hours: 23 }, 'the lunch was £14']);
    expect(cashOf(o.s)).toEqual(['1200:LUNCH', '1400:LUNCH']);
    expect(last(o)).not.toMatch(/Changed/);
  });
  it('L2: a correction that says so, of an older spend, names it and never says there is no such payment', async () => {
    const o = await run([{ hours: 4 }, L, { hours: 23 }, 'the lunch was £14 not £12']);
    expect(cashOf(o.s)).toEqual(['1200:LUNCH']);
    expect(last(o)).toBe("That £12 on lunch isn't the last thing you logged today, so I haven't changed anything.");
    expect(last(o)).not.toMatch(/can't find/);
  });
  it('two-spend text: "the coffee was £6" changes the coffee only (both are the last thing)', async () => {
    const o = await run(['spent £12 on lunch and £5 on coffee', 'the coffee was £6']);
    expect(cashOf(o.s)).toEqual(['1200:LUNCH', '600:COFFEE']);
  });
  it('two coffees in the last thing: "the coffee was £4" asks which and changes nothing', async () => {
    const o = await run(['spent £5 on coffee and £3 on coffee', 'the coffee was £4']);
    expect(cashOf(o.s).filter((c) => c.endsWith('COFFEE')).sort()).toEqual(['300:COFFEE', '500:COFFEE']);
  });
  it('label by whole word: "the train was £15" never changes the trainers', async () => {
    expect(await changedBy(['bought trainers for £65'], 'the train was £15')).toEqual([]);
  });

  // The negative table: texts that must NOT be read as a correction (new spends or the menu).
  const NOT_CORRECTIONS = ['actually £20 on taxi', '£15 actually on drinks', 'it was £14 at tesco', 'lunch was £15', 'nope', 'nope not today',
    'the bus was late', 'lunch was actually great', 'it came to me', 'it was £14 at tesco lol', 'actually i spent £20 on taxi', 'oh and £4 on cake',
    'wait £3 on coffee too', 'sorry £3 coffee as well'];
  it.each(NOT_CORRECTIONS)('"%s" is no amount correction', (text) => {
    const r = parseCorrection(text, '2026-11-11' as never);
    expect(r === null || r.type !== 'amount').toBe(true);
  });
  it.each(['actually £20 on taxi', '£15 actually on drinks', 'it was £14 at tesco'])('"%s" after the lunch: the lunch stays £12', async (text) => {
    expect(await changedBy([L], text)).toEqual([]);
  });
});

describe('M2: undo after a correction says the figure as it is now', () => {
  it('"undo the lunch" after "actually it was £15 not £12" says £15', async () => {
    const o = await run([L, 'actually it was £15 not £12', 'undo the lunch']);
    expect(last(o)).toMatch(/Removed: £15 on lunch/);
    expect(cashOf(o.s)).toEqual([]);
  });
});

describe('M6 + L1: "saved £X to <goal>" is one reading, alone or with a spend', () => {
  it.each([
    [['saved £20 to holiday'], [], ['Italy holiday=5000', 'Holiday=7000']],
    [['saved £20 to holiday and spent £20 on lunch'], ['2000:LUNCH'], ['Italy holiday=5000', 'Holiday=7000']],
    [['spent £20 on lunch and saved £20 to holiday'], ['2000:LUNCH'], ['Italy holiday=5000', 'Holiday=7000']],
    [['I saved £50 into my holiday goal'], [], ['Italy holiday=5000', 'Holiday=10000']],
  ] as [string[], string[], string[]][])('exactly named: %j adds at once', async (steps, cash, goals) => {
    const o = await run(steps);
    expect(cashOf(o.s)).toEqual(cash);
    expect(goalsOf(o.s)).toEqual(goals);
  });
  it('a near name asks first, alone and with a spend; nothing moves until a yes', async () => {
    const alone = await run(['saved £20 to italy']);
    expect(last(alone)).toMatch(/Add £20 to Italy holiday\? Reply yes or no/);
    expect(goalsOf(alone.s)).toEqual(G0);
    const both = await run(['spent £8 on lunch and saved £20 to italy']);
    expect(cashOf(both.s)).toEqual(['800:LUNCH']);
    expect(goalsOf(both.s)).toEqual(G0);
  });
  // The negative table: "saved" that is no top-up. The spend (if any) is logged alone, nothing moves, never "I can't find that goal".
  it.each([
    ['saved £20 in the sale', []], ['saved £20 to bike', []], ['saved £20 to my mum', []],
    ['spent £40 on shoes and saved £20 in the sale', ['4000:SHOES']], ['spent £8 on lunch and saved £20 to my mum', ['800:LUNCH']],
    ['bought lunch for £8 and saved £2 with a voucher', ['800:LUNCH']], ['spent £8 on lunch and saved £20 by walking', ['800:LUNCH']],
    ['spent £8 on lunch and saved £5 on my phone bill', ['800:LUNCH']], ['spent £8 on lunch and saved £20 for jay', ['800:LUNCH']],
    ['bought shoes for £40, saved £15 on them', ['4000:SHOES']],
  ] as [string, string[]][])('"%s": no top-up', async (text, cash) => {
    const o = await run([text]);
    expect(goalsOf(o.s)).toEqual(G0);
    expect(cashOf(o.s)).toEqual(cash);
    expect(last(o)).not.toMatch(/can't find that goal/);
  });
});

describe('M1: the bank-duplicate question asked again is that question alone', () => {
  const DUP: Step[] = [{ bank: [1200, 'Pret A Manger'] }, 'spent £12 on lunch and £5 on coffee'];
  const Q = 'Is that the £12 Pret A Manger from your bank?';
  it.each([
    ['a nudge', [{ nudge: 'Heads up: your Holiday pot is at £50.' }]],
    ['the reminder tick', [{ min: 1 }, { reminder: true }]],
    ['"undo the coffee"', ['undo the coffee']],
    ['"the coffee was £6"', ['the coffee was £6']],
  ] as [string, Step[]][])('after %s, a "yes" gets only the question, never "Logged £5 coffee. Got it, £12 on lunch."', async (_n, between) => {
    const o = await run([...DUP, ...between, 'yes']);
    expect(last(o)).toBe(Q);
    expect(last(o)).not.toMatch(/Logged|Got it/);
  });
  it('"the coffee was £6" with the question waiting changes the coffee (both spends are the last thing), never logs a second coffee', async () => {
    const o = await run([...DUP, 'the coffee was £6']);
    expect(cashOf(o.s)).toEqual(['600:COFFEE', '1200:LUNCH']);
  });
  it('one spend: the question asked again after an unclear text is the question alone', async () => {
    const o = await run([{ bank: [1200, 'Pret A Manger'] }, L, 'banana phone']);
    expect(last(o)).toMatch(/Is that the £12 Pret A Manger from your bank\?$/);
    expect(last(o)).not.toMatch(/Got it, £12/);
  });
});

describe('M4: never a summed menu option for parts of a whole, or while a question is open', () => {
  const menuOf = (r: string) => [...r.matchAll(/^\d Log (£[\d.,]+) you spent$/gm)].map((m) => m[1]);
  it.each([
    ['dinner was £60, my share was £30', ['£60', '£30']],
    ['spent £30 on drinks and £10 of it was mine', ['£30', '£10']],
    ['£40 shop and £15 of that was booze', ['£40', '£15']],
    ['paid £45 for the groceries, £10 of it was cleaning stuff', ['£45', '£10']],
    ['£30 for the meal including £5 tip', ['£30', '£5']],
  ])('"%s": the parts only', async (text, want) => {
    const o = await run([text]);
    expect(menuOf(last(o))).toEqual(want);
    expect(cashOf(o.s)).toEqual([]);
  });
  // ("spent £8 on lunch and add £30 to holiday" with a question open is H3's now: the £8 is logged alone, see below.)
  it.each([
    ['a £2 coffee and a £3 cake', ['£2', '£3']],
  ])('with a split read-back open, "%s": no sum offered, nothing logged until a pick', async (text, want) => {
    const o = await run(['split £30 dinner with Jay', text]);
    const opts = menuOf(last(o));
    if (opts.length) expect(opts).toEqual(want);
    expect(last(o)).not.toMatch(/£38|£5 you spent/);
  });
  it('two spends with nothing open still log both (no menu, never the sum)', async () => {
    expect(cashOf((await run(['a £2 coffee and a £3 cake'])).s)).toEqual(['200:COFFEE', '300:CAKE']);
  });
});

describe('H3: a spend said with a question or a top-up is never lost, open question or not', () => {
  /** [the text, the spend in it (pence:LABEL)]. */
  const SPEND_PLUS: [string, string][] = [
    ['spent £12 on lunch, how much is left today?', '1200:LUNCH'], ['spent £8 on lunch, add £30 to holiday?', '800:LUNCH'],
    ['spent £8 on lunch and add £30 to holiday', '800:LUNCH'], ['bought trainers for £65 - can I afford a meal out too?', '6500:TRAINERS'],
    ['spent £5 on coffee, am I on track?', '500:COFFEE'], ['spent £20 on petrol, what did I spend this week?', '2000:PETROL'],
    ['paid £15 for a haircut, how much can I spend today?', '1500:HAIRCUT'], ["bought lunch for £9, what's left this week?", '900:LUNCH'],
    ['spent £4 on a bus, how am I doing?', '400:BUS'], ['spent £30 on groceries and put £20 in holiday', '3000:GROCERIES'],
    ['spent £6 on a sandwich, can I afford drinks tonight?', '600:SANDWICH'], ['put £50 in my holiday pot and spent £8 on lunch', '800:LUNCH'],
    ['spent £3 on tea, how much is left today?', '300:TEA'], ['spent £25 on dinner, how much have I spent today?', '2500:DINNER'],
    ['spent £10 on cinema, what can I spend tomorrow?', '1000:CINEMA'], ['bought a £15 shirt, also add £30 to holiday', '1500:SHIRT'],
    ['spent £7 on a pizza, how much is left?', '700:PIZZA'], ['spent £2 on gum, whats my budget today?', '200:GUM'],
    ['spent £45 on shoes, can I still afford the gym?', '4500:SHOES'], ['spent £12 on lunch, how much is left this week?', '1200:LUNCH'],
  ];
  const OPEN: [string, Step[]][] = [['nothing open', []], ['a split read-back open', ['split £30 dinner with Jay']]];
  const rows = OPEN.flatMap(([o, setup]) => SPEND_PLUS.map(([t, want]) => [o, t, want, setup] as [string, string, string, Step[]]));
  it.each(rows)('%s: "%s" logs the spend alone, never a sum', async (_o, text, want, setup) => {
    const o = await run([...setup, text]);
    const amounts = text.match(/£\d+/g)!.map((a) => Number(a.slice(1)) * 100);
    expect(cashOf(o.s)).toEqual([want]);
    if (amounts.length > 1) expect(cashOf(o.s).some((c) => Number(c.split(':')[0]) === amounts.reduce((n, a) => n + a, 0))).toBe(false);
  });

  // (Merge M3, MR1b sweep, principle 4: the question said with the spend is now answered, after the spend and before the split, which is
  // still asked again last; before, one line asked for the question on its own.)
  it('with the split read-back open: the spend, the question answered, then the split asked again last; a yes saves it', async () => {
    const o = await run(['split £30 dinner with Jay', 'spent £3 on tea, how much is left today?']);
    const lines = last(o).split('\n').filter(Boolean);
    expect(lines[0]).toBe('Got it, £3 on tea. £43 left for today.');
    expect(lines.slice(1, -1).join('\n')).toMatch(/£43 left to spend today/);
    expect(lines.at(-1)).toBe('Split £30 for dinner: £15 each for you and Jay. Shall I save it?');
    expect((await run(['split £30 dinner with Jay', 'spent £3 on tea, how much is left today?', 'yes'])).s.splits).toHaveLength(1);
  });
  it('with the goal read-back open: the open question is not answered by the text ("1" is never read from it)', async () => {
    const o = await run(['save £500 for a bike by march', 'spent £12 on lunch, how much is left today?']);
    expect(cashOf(o.s)).toEqual(['1200:LUNCH']);
    expect(o.s.goals.some((g) => g.name === 'Bike')).toBe(false);
    expect(last(o)).toMatch(/Still want the Bike goal\?/);
  });
  it('with the undo question open: the undo is not done by the text; asked again last', async () => {
    const o = await run([L, { min: 40 }, 'what can I spend today?', 'undo', 'spent £3 on tea, how much is left today?']);
    expect(cashOf(o.s)).toEqual(['1200:LUNCH', '300:TEA']);
    expect(last(o)).toMatch(/Undo the £12 on lunch\? Reply yes or no\.$/);
  });
  it('a top-up with the spend while a question is open is never done: one line asks for it alone', async () => {
    const o = await run(['split £30 dinner with Jay', 'spent £8 on lunch and add £30 to holiday']);
    expect(goalsOf(o.s)).toEqual(G0);
    expect(last(o)).toMatch(/To put money in a goal, send that on its own too\./);
  });
  it('"spent £8 on lunch, add £30 to holiday?" with nothing open: the spend is logged; the question is answered as alone (nothing moves)', async () => {
    const o = await run(['spent £8 on lunch, add £30 to holiday?']);
    expect(cashOf(o.s)).toEqual(['800:LUNCH']);
    expect(goalsOf(o.s)).toEqual(G0);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
import { guessCategory } from '../src/brain/intents';

describe('lows: someone else got it, ticket categories, filler labels', () => {
  it.each(['mum got me a £30 jumper', 'my mum got me a £30 jumper', 'dad bought me a £12 lunch', 'jay got me a £5 coffee'])('"%s" is not their spend', async (text) => {
    const o = await run([text]);
    expect(cashOf(o.s)).toEqual([]);
    expect(last(o)).toMatch(/someone else paid|money between you and someone/);
  });
  it.each(['bought a £30 gift for my mum', 'got mum a £20 card', 'spent £12 on lunch with my dad'])('"%s" is still their spend', async (text) => {
    expect(cashOf((await run([text])).s)).toHaveLength(1);
  });
  it('a cinema, football or Euromillions ticket is Entertainment; a train or bus ticket is Transport', () => {
    for (const l of ['cinema ticket', 'football ticket', 'euromillions ticket', 'gig tickets', 'lottery ticket']) expect(guessCategory(l, {}), l).toBe('Entertainment');
    for (const l of ['train ticket', 'bus ticket', 'ticket']) expect(guessCategory(l, {}), l).toBe('Transport');
  });
  it.each([['wait £3 on coffee too', '300:COFFEE'], ['actually £20 more on drinks', '2000:DRINKS'], ['wait, also £4 on cake', '400:CAKE'], ['cheeky £7 nandos', '700:NANDOS']])(
    '"%s" is labelled by the thing, never WAIT / MORE / ALSO / CHEEKY', async (text, want) => {
      expect(cashOf((await run([text])).s)).toEqual([want]);
    });
});
