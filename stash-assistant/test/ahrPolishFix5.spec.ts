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
