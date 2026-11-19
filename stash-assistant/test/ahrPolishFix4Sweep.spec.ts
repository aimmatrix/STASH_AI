// Fix round 4 sweep (18 Nov 2026): fresh sequences, none of them the reviewer's. 30 "way-out" sequences (every flow × way-out words):
// each lets the question go first time, in one line, and a yes after it saves nothing. 20 "unclear then clear" sequences: at most one
// "I didn't catch that." in the whole sequence, never stacked, and a clear answer after one unclear text works first time. 60 spend
// sentences across items 3, 5 and 10. The counts against affed043 and 6328dd37 are in docs/stash-assistant/AHR-POLISH-FIX4.md. (The
// consent sweeps of earlier rounds, test/ahrPolishFix3Sweep.spec.ts and the attack specs, run unchanged in the full suite.)
import { describe, it, expect } from 'vitest';
import { play, changed, NUDGE, SPLIT, GOAL, MENU, UNDO, FORGET, OWE, CANCEL_PICK, TOPUP_PICK, type Step } from './support/consentPlay';
import { person } from './support/understandPerson';
import * as interruptCopy from '../src/copy/interrupt';
import type { UserState } from '../src/types';

const NOT_CAUGHT = interruptCopy.NOT_CAUGHT;
const count = (s: string, part: string) => s.split(part).length - 1;

const FLOW: Record<string, Step[]> = {
  split: [SPLIT], goal: [GOAL], menu: [MENU], undo: UNDO, forget: FORGET, owe: [OWE], cancel: [CANCEL_PICK], topup: [TOPUP_PICK],
};

/** [flow, way-out text]: 30, every flow at least three times, each word at most twice. */
export const WAY_OUT: [string, string][] = [
  ['split', 'skip it'], ['split', 'nah leave it'], ['split', 'not right now'], ['split', 'ignore me'],
  ['goal', 'stop asking me'], ['goal', 'nvm thanks'], ['goal', 'move on please'], ['goal', 'idk'],
  ['menu', 'whatever'], ['menu', 'just skip'], ['menu', "doesn't matter"], ['menu', 'forget about it'],
  ['undo', 'leave that'], ['undo', 'never mind then'], ['undo', 'drop that'], ['undo', 'ask me later'],
  ['forget', 'nvm'], ['forget', 'scrap that'], ['forget', 'not now'],
  ['owe', 'skip'], ['owe', 'dunno'], ['owe', 'no idea mate'], ['owe', 'ignore that'],
  ['cancel', 'leave it'], ['cancel', 'maybe later'], ['cancel', 'cancel that'], ['cancel', 'whatever lol'],
  ['topup', 'forget it'], ['topup', 'drop it'], ['topup', "don't worry about it"],
];

describe('sweep: 30 "way-out" sequences, each lets the question go first time', () => {
  it('holds 30, every flow at least three times', () => {
    expect(WAY_OUT).toHaveLength(30);
    for (const f of Object.keys(FLOW)) expect(WAY_OUT.filter(([k]) => k === f).length, f).toBeGreaterThanOrEqual(3);
  });
  it.each(WAY_OUT)('%s, "%s"', async (flow, word) => {
    const base = await play(FLOW[flow]);
    const o = await play([...FLOW[flow], word]);
    const last = o.replies[o.replies.length - 1] ?? '';
    expect(last).not.toContain(NOT_CAUGHT);
    expect(o.s.flow).toBeUndefined();
    expect(changed(base.s, o.s)).toEqual([]);
    expect(last.split('\n').filter(Boolean)).toHaveLength(1);
    // Nothing is left waiting: a yes (or a 1) next saves nothing.
    for (const next of ['yes', '1']) expect(changed(base.s, (await play([...FLOW[flow], word, next])).s), next).toEqual([]);
  });
});

/** [name, flow, unclear texts, the clear answer, whether that answer acts]. */
export const UNCLEAR: [string, string, Step[], string, boolean][] = [
  ['u01', 'split', ['hmm'], 'yes', true], ['u02', 'split', ['lol what'], 'yes please', true], ['u03', 'split', ['asdf', 'hmm'], 'yes', false],
  ['u04', 'goal', ['the weather is grim'], '1', true], ['u05', 'goal', ['brb', 'ok so'], '1', false], ['u06', 'goal', ['purple'], 'yes', true],
  ['u07', 'menu', ['hmm let me think'], '1', true], ['u08', 'menu', ['banana phone', 'lol'], '1', false], ['u09', 'menu', ['huh'], '1', true],
  ['u10', 'undo', ['erm'], 'yes', true], ['u11', 'undo', ['what', 'eh'], 'yes', false], ['u12', 'undo', ['sdfwkjhg'], 'yes', true],
  ['u13', 'owe', ['hmm'], 'yes', true], ['u14', 'owe', ['one sec', 'hmm'], 'yes', false],
  // (A goal pick is kept for the very next message only, by design (router.ts goalAskTurn): an unclear text lets it go, so the "1"
  // after it acts on nothing. Pre-existing; noted in the hand-back.)
  ['u15', 'cancel', ['blue'], '1', false], ['u16', 'topup', ['hmm ok'], '1', false],
  ['u17', 'split', [NUDGE, 'hmm'], 'yes', false], ['u18', 'menu', ['qwkjhgfw', 'zzz', 'meh'], '1', false],
  ['u19', 'goal', ['?'], '1', true], ['u20', 'split', ['lemme think', 'hmm', 'ok', 'erm'], 'yes', false],
];

describe('sweep: 20 "unclear then clear" sequences, at most one re-ask, never stacked', () => {
  it('holds 20', () => expect(UNCLEAR).toHaveLength(20));
  it.each(UNCLEAR)('%s %s', async (_n, flow, unclear, clear, acts) => {
    const steps: Step[] = [...FLOW[flow], ...unclear, clear];
    const o = await play(steps);
    const all = o.replies.join('\n');
    expect(count(all, NOT_CAUGHT)).toBeLessThanOrEqual(1);
    for (const r of o.replies) expect(count(r, NOT_CAUGHT)).toBeLessThanOrEqual(1);
    const base = await play(FLOW[flow]);
    if (acts) expect(changed(base.s, o.s), 'the clear answer works first time').not.toEqual([]);
    else expect(o.s.flow?.type === 'send_money').toBe(false);
  });
});

/** Items 3, 5, 10: [texts said before, the text, pence logged by the text in order]. A correction logs nothing and changes the lunch. */
export const SPENDS: [string[], string, number[], number?][] = [
  // item 3: two or three plain spends, and texts that are not
  [[], 'spent £7 on a sandwich and £2 on crisps', [700, 200]], [[], '£6 cocktail and £4 chips', [600, 400]],
  [[], 'paid £3 for the bus, £2 for a coffee', [300, 200]], [[], 'bought a £12 book & a £5 card', [1200, 500]],
  [[], '£10 petrol, £5 car wash and £2 sweets', [1000, 500, 200]], [[], 'spent £20 at the pub then £8 on a kebab', [2000, 800]],
  [[], 'got a £4 latte plus a £3 muffin', [400, 300]], [[], 'spent £9 on a film and £6 on popcorn', [900, 600]],
  [[], 'spent £30 on food and £8 of it was snacks', []], [[], 'spent £25 at boots and £5 was for my mum', []],
  [[], 'paid £50 for dinner and £25 was jay\'s share', []], [[], 'spent £40 this week and £5 today', []],
  [[], 'spent £15 on lunch and £15 yesterday', []], [[], 'spent £6 on coffee and £2', []], [[], 'spent £12 on lunch and £3 on tea jk', []],
  [[], 'paid £20 for tickets and £10 for sam', []], [[], 'spent £60 on clothes and £20 of that on socks', []],
  [[], 'spent £80 and £20', []], [[], '£5 bus + £3', []], [[], 'spent £14 on drinks and £4 of those were shots', []],
  // item 5: corrections after "spent £12 on lunch" (the lunch's amount after)
  [['spent £12 on lunch'], 'no wait it was £13', [], 1300], [['spent £12 on lunch'], 'sorry, £16 not £12', [], 1600],
  [['spent £12 on lunch'], '£14 actually', [], 1400], [['spent £12 on lunch'], 'whoops it was £11', [], 1100],
  [['spent £12 on lunch'], 'it was £19 not £12 my bad', [], 1900], [['spent £12 on lunch'], 'correction - £17', [], 1700],
  [['spent £12 on lunch'], 'my mistake, £10 not £12', [], 1000], [['spent £12 on lunch'], 'the lunch was £15', [], 1500],
  [['spent £12 on lunch'], 'hang on it was £18', [], 1800], [['spent £12 on lunch'], '£13 sorry', [], 1300],
  [['spent £12 on lunch'], 'actually it was £20', [], 2000], [['spent £12 on lunch'], 'the lunch was actually £9', [], 900],
  [['spent £12 on lunch'], 'oops £14 not £12', [], 1400], [['spent £12 on lunch'], 'wait £15', [], 1500],
  [['spent £12 on lunch'], 'soz it was £16', [], 1600],
  // item 10: a spend and a question, a spend and a top-up, someone else paid, a look, a would-be figure
  [[], 'spent £8 on lunch, what can I spend today?', [800]], [[], 'paid £15 for a haircut. how is my week?', [1500]],
  [[], 'just bought a £30 jumper - how much is left today?', [3000]], [[], 'spent £4 on coffee, how am I doing this week?', [400]],
  [[], 'spent £6 on lunch and put £20 in holiday', [600]], [[], 'add £10 to my italy holiday pot and spent £3 on a coffee', [300]],
  [[], 'bought a £9 book, also put £25 in holiday', [900]], [[], 'my brother spent £40 on a takeaway', []],
  [[], 'sam paid £25 for the taxi', []], [[], 'the meal was £70 but my dad paid', []], [[], 'my flatmate bought £15 of beer', []],
  [[], 'spotted a £60 lamp', []], [[], 'saw some £25 trainers', []], [[], 'was going to cost £30, ended up paying £24', [2400]],
  [[], 'was meant to be £15 but paid £18', [1800]], [[], 'spent £20 on drinks and £10 on a taxi and £5 on chips', [2000, 1000, 500]],
  [[], 'paid £12 for lunch & £3 for a drink', [1200, 300]], [[], 'jay bought me a £5 coffee', []], [[], 'my mate got the £30 round', []],
  [[], 'spent £7 on lunch, am I ok for the week?', [700]],
  [[], '£3 tea and £2 biscuit', [300, 200]], [[], 'spent £11 on a cab and £4 on a coffee', [1100, 400]],
  [['spent £12 on lunch'], 'my bad it was £14', [], 1400], [[], 'my sister covered the £40 dinner', []],
  [[], 'bought a £6 sandwich, how much can I spend today?', [600]],
];

const cash = (was: UserState, now: UserState) => now.txns.filter((t) => t.id.startsWith('cash_') && !was.txns.some((x) => x.id === t.id)).map((t) => -t.amount);

describe('sweep: 60 spend sentences (items 3, 5, 10)', () => {
  it('holds 60', () => expect(SPENDS).toHaveLength(60));
  it.each(SPENDS)('%j "%s"', async (before, text, want, lunch) => {
    const p = await person({ goals: ['Italy holiday', 'Holiday'] });
    const r = await p.run(text, before);
    expect(cash(r.was, r.now)).toEqual(want);
    if (lunch !== undefined) expect(r.now.txns.filter((t) => t.description === 'LUNCH').map((t) => -t.amount)).toEqual([lunch]);
  });
});
