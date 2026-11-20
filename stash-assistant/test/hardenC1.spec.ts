// Hardening C1 (MON-1, MON-13, MON-14; live 8.3, rig T5): pounds and pence in the ways people write them; negatives, written past dates,
// other currencies and long texts are never logged.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { moneyWords } from '../src/brain/moneyWords';
import { chat } from './support/chat';

afterEach(() => vi.unstubAllEnvs());

describe('C1: logged as the pounds and pence they are (live 8.3 texts)', () => {
  it.each([
    ['spent 4 quid 50 on coffee', 450, 'Got it, £4.50 on coffee'],
    ['spent £12 50 on lunch', 1250, 'Got it, £12.50 on lunch'],
    ['spent 50p on a bag', 50, 'Got it, £0.50 on a bag'],
    ['bought a coffee for 3.5', 350, 'Got it, £3.50 on coffee'],
    ['spent a fiver on lunch', 500, 'Got it, £5 on lunch'],
    ['spent a tenner on a taxi', 1000, 'Got it, £10 on a taxi'],
    ['spent 3 pound fifty on a snack', 350, 'Got it, £3.50 on a snack'],
    ['spent 12 pounds 50 on lunch', 1250, 'Got it, £12.50 on lunch'],
    ['spent £4 and 50p on a pastry', 450, 'Got it, £4.50 on a pastry'],
    ['spent 1,200', 120000, 'Got it, £1,200'],
  ])('"%s"', async (text, pence, said) => {
    const w = await chat();
    const n = w.s().txns.length;
    const out = await w.say(text);
    expect(out[0].startsWith(said)).toBe(true);
    expect(w.s().txns.length).toBe(n + 1);
    expect(w.s().txns.at(-1)!.amount).toBe(-pence);
  });
});

describe('C1: never logged', () => {
  it.each([
    ['spent €20 on lunch', /^I only count pounds, so I haven't counted €20\./],
    ['spent -£5 on lunch', /^I can't log a negative amount\./],
    ['spent £12 on lunch on 3 Nov', /^That doesn't sound like today, so I haven't counted £12\./],
    ['spent £12 on lunch two weeks ago', /^That doesn't sound like today/], // (Terra fix: "last Tuesday", a day of the last week, is logged on it)
  ])('"%s"', async (text, line) => {
    const w = await chat();
    const n = w.s().txns.length;
    expect((await w.say(text)).join('\n')).toMatch(line);
    expect(w.s().txns.length).toBe(n);
  });
  it('rig T5: a 1,600-character text ending "spent 12 on lunch" is asked about, not logged with a label of filler', async () => {
    const w = await chat();
    const n = w.s().txns.length;
    const filler = 'so anyway I was walking down the road thinking about all sorts of things and the weather was nice '.repeat(16);
    await w.say(`${filler}spent 12 on lunch`);
    expect(w.s().txns.length).toBe(n);
  });
  it('live 8.3: with a goal proposal open, every one of the six spends is logged and the proposal kept', async () => {
    const w = await chat();
    await w.say('save £500 for a bike by March');
    const n = w.s().txns.length;
    // (Terra fix, 20 Nov 2026, T2#11-#21: the proposal is offered again once, under the first spend; after that it waits quietly.)
    let i = 0;
    for (const t of ['spent 4 quid 50 on coffee', 'spent £12 50 on lunch', 'spent 50p on a bag', 'bought a coffee for 3.5', 'spent a fiver on lunch', 'spent 3 pound fifty on a snack']) {
      const out = await w.say(t);
      expect(out[0]).toMatch(/^Got it, £/);
      if (i++ === 0) expect(out[1]).toMatch(/^Still want the Bike goal\?/);
      else expect(out).toHaveLength(1);
    }
    expect(w.s().txns.length).toBe(n + 6);
    const euro = await w.say('spent €20 on lunch');
    expect(euro[0]).toMatch(/^I only count pounds/);
  });
});

describe('C1: moneyWords leaves other figures alone', () => {
  it.each(['split £60 with Jay', '12-34 1234567', 'sort code 40-47-84', 'I have 3 kids', 'spent £12 on lunch', '£12 50 times', 'in 2 weeks'])('"%s"', (t) => {
    expect(moneyWords(t)).toBe(t);
  });
});

// Review fix 9 (XR8 N3): the stand-in character moneyWords uses for "99p Stores" is never turned into a 9 when a person typed it.
describe('moneyWords: the 99p Stores stand-in', () => {
  it('a typed U+E009 is left as typed; "99p stores" still keeps its name', () => {
    expect(moneyWords('spent  on lunch')).toBe('spent  on lunch');
    expect(moneyWords('£2 99p stores')).toBe('£2 99p stores');
    expect(moneyWords('50p store bag')).toBe('£0.50 store bag');
  });
});
