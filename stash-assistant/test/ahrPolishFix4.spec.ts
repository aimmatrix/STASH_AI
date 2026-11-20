// Fix round 4 (18 Nov 2026): the round-4 review of feat/ahr-polish-fix3 (affed043). The rules: a plain yes to the question just asked
// works first time; a person is never trapped (any way-out word lets an open question go); Stash never silently logs a figure the person
// did not spend; a spend is never lost because something else was in the same text. Every test here fails on affed043 and passes on
// feat/ahr-polish-fix4 (hand-back: docs/stash-assistant/AHR-POLISH-FIX4.md).
import { describe, it, expect, afterEach, vi } from 'vitest';
import { play, playSend, changed, NUDGE, REMIND, SPLIT, GOAL, MENU, UNDO, FORGET, OWE, CANCEL_PICK, TOPUP_PICK, notes, splits, bike, type Step, type Played } from './support/consentPlay';
import { wayOutWord } from '../src/brain/setupAnswer';
import * as interruptCopy from '../src/copy/interrupt';

afterEach(() => { vi.unstubAllEnvs(); });

const NOT_CAUGHT = interruptCopy.NOT_CAUGHT;
const last = (o: Played) => o.replies[o.replies.length - 1] ?? '';
const count = (s: string, part: string) => s.split(part).length - 1;

/** Every flow that waits on a yes, a no or a pick, with the step that asks it. */
export const WAY_FLOWS: [string, Step[]][] = [
  ['split read-back', [SPLIT]], ['goal read-back', [GOAL]], ['"did you mean" menu', [MENU]], ['undo question', UNDO],
  ['forget-everything ask', FORGET], ['owe read-back', [OWE]], ['which goal to cancel', [CANCEL_PICK]], ['which goal to top up', [TOPUP_PICK]],
];
/** The ways out the reviewer found trapped (and the flows' own). */
export const WAY_WORDS = ['skip', 'nvm', 'never mind', 'later', 'drop it', 'move on', 'whatever', 'ignore that', 'forget it', 'stop asking',
  'no idea', 'leave it', 'not now', 'scrap that', 'cancel that', 'dunno'];

describe('H-1: a way-out word lets an open question go, first time, in one line', () => {
  it('the reader knows every way out, and never a yes, a no or a request', () => {
    for (const w of [...WAY_WORDS, 'Skip.', 'nvm thanks', 'just skip it', 'ok whatever', 'stop asking me', 'move on please']) expect(wayOutWord(w), w).toBe(true);
    for (const t of ['yes', 'no', 'ok', '1', 'skip lunch tomorrow', 'spent £5', 'later today i spent £4', 'what can I spend today?', 'never mind the bike, save £20']) {
      expect(wayOutWord(t), t).toBe(false);
    }
  });

  // The reviewer's cases: split, menu, undo and owe questions with these words got "I didn't catch that." and stayed open.
  it.each([
    ['split read-back', 'skip', [SPLIT]], ['split read-back', 'stop asking', [SPLIT]], ['split read-back', 'nvm', [SPLIT]],
    ['split read-back', 'drop it', [SPLIT]], ['split read-back', 'later', [SPLIT]], ['split read-back', 'whatever', [SPLIT]],
    ['split read-back', 'move on', [SPLIT]], ['split read-back', 'no idea', [SPLIT]], ['split read-back', 'ignore that', [SPLIT]],
    ['"did you mean" menu', 'forget it', [MENU]], ['"did you mean" menu', 'skip', [MENU]], ['undo question', 'forget it', UNDO],
    ['undo question', 'nvm', UNDO], ['owe read-back', 'move on', [OWE]], ['owe read-back', 'stop asking', [OWE]],
  ] as [string, string, Step[]][])('%s, "%s"', async (_n, w, setup) => {
    const base = await play(setup);
    const o = await play([...setup, w]);
    expect(last(o)).not.toContain(NOT_CAUGHT);
    expect(o.s.flow).toBeUndefined();
    expect(changed(base.s, o.s)).toEqual([]);
    expect(last(o).split('\n').filter(Boolean)).toHaveLength(1);
    // Nothing is waiting: a yes next saves nothing.
    const after = await play([...setup, w, 'yes']);
    expect(changed(base.s, after.s)).toEqual([]);
  });

  it('"scrap that" with a split open lets the split go (never "nothing to undo" with the split still open)', async () => {
    const o = await play([SPLIT, 'scrap that']);
    expect(o.s.flow).toBeUndefined();
    expect(last(o)).not.toMatch(/nothing to undo/);
  });

  it('"forget it" with the goal read-back open drops the goal (never the menu again)', async () => {
    const o = await play([GOAL, 'forget it']);
    expect(o.s.flow).toBeUndefined();
    expect(last(o)).not.toMatch(/1 Yes, start it/);
    expect(bike((await play([GOAL, 'forget it', '1'])).s)).toBe(false);
  });

  it('"cancel" with "Reply yes to forget all of it." waiting keeps every note (never the subscription line)', async () => {
    const o = await play([...FORGET, 'cancel']);
    expect(last(o)).not.toMatch(/subscribed/);
    expect(notes((await play([...FORGET, 'cancel', 'yes'])).s)).toBe(1);
  });

  it('the re-ask fires at most once per flow: a second unclear text lets the flow go and is answered as itself', async () => {
    const o = await play([SPLIT, 'hmm let me think', 'banana phone']);
    expect(o.replies[1]).toContain(NOT_CAUGHT);
    expect(o.replies[2]).not.toContain(NOT_CAUGHT);
    expect(o.replies[2]).toMatch(/not sure what you mean/);
    expect(o.replies[2]).toMatch(/let the split question go/);
    expect(o.s.flow).toBeUndefined();
    expect(splits((await play([SPLIT, 'hmm let me think', 'banana phone', 'yes'])).s)).toBe(0);
  });
});

describe('H-2: the re-ask never stacks, and a clear yes is never answered "I didn\'t catch that."', () => {
  it('six unclear texts: one "I didn\'t catch that." in all', async () => {
    const o = await play([SPLIT, 'asdfgh', 'hmm let me think', 'banana phone', 'the weather is grim', 'lol what', 'brb']);
    expect(count(o.replies.join('\n'), NOT_CAUGHT)).toBe(1);
  });

  it('a yes after the re-ask and a nudge gets the plain question again, never "I didn\'t catch that."', async () => {
    const o = await play([SPLIT, 'hmm let me think', NUDGE, 'yes']);
    expect(last(o)).not.toContain(NOT_CAUGHT);
    expect(last(o)).toContain('Split £30 for dinner');
    expect(splits(o.s)).toBe(0);
    // and the yes to that saves it
    expect(splits((await play([SPLIT, 'hmm let me think', NUDGE, 'yes', 'yes'])).s)).toBe(1);
  });

  it('a yes to a menu re-asked twice never stacks the prefix', async () => {
    const o = await play([MENU, 'yes', 'yes']);
    for (const r of o.replies) expect(count(r, NOT_CAUGHT)).toBeLessThanOrEqual(1);
  });
});

describe('M-1: the re-ask never fires inside a parked turn (one consistent outcome)', () => {
  it('goal set-up, "banana phone": never the re-ask AND "I\'ve left the Bike goal" in one turn', async () => {
    const o = await play([GOAL, 'banana phone']);
    expect(last(o)).not.toContain(NOT_CAUGHT);
    expect(last(o)).not.toMatch(/left the Bike goal/);
    // the goal is still offered, and "1" starts it, as the reply says
    expect(last(o)).toMatch(/Bike/);
    expect(bike((await play([GOAL, 'banana phone', '1'])).s)).toBe(true);
  });
});

describe('M-4: the re-ask never resurrects an old or superseded flow', () => {
  it('72 hours later, an unclear text does not re-ask the split, and a yes logs nothing', async () => {
    const o = await play([SPLIT, { min: 72 * 60 }, 'hmm let me think']);
    expect(last(o)).not.toContain(NOT_CAUGHT);
    const y = await play([SPLIT, { min: 72 * 60 }, 'hmm let me think', 'yes']);
    expect(splits(y.s)).toBe(0);
    expect(changed((await play([SPLIT])).s, y.s)).toEqual([]);
  });

  it('a newer set-up question asked since: the older split is not re-asked over it', async () => {
    const o = await play([SPLIT, { setupQ: true }, REMIND, 'banana phone']);
    expect(last(o)).not.toContain(NOT_CAUGHT);
    expect(last(o)).not.toContain('Split £30 for dinner');
  });
});

describe('sends (guard: already held on affed043): a way out cancels a payment read-back (never re-asked)', () => {
  it.each(['skip', 'nvm', 'stop asking', 'forget it'])('"%s"', async (w) => {
    const r = await playSend([w]);
    expect(r.payments).toBe(0);
    expect(r.replies.at(-1)).toMatch(/nothing sent/i);
  });
});

describe('H-4: a plain yes at the send read-back is never a cancel', () => {
  // Fast transfer (owner, 20 Nov 2026): these are a yes, so they send at once, exactly as a plain yes does (no plain-YES ask).
  it.each(['yeah go on', 'yes yes', 'yes send it to jay', 'yh go on', 'aye go on then', 'yeah sure', 'Yes send it to Jay please'])('"%s" sends, exactly as a plain yes', async (ph) => {
    const r = await playSend([ph]);
    expect(r.payments).toBeGreaterThan(0);
    expect(r.payments).toBe((await playSend(['yes'])).payments); // one payment, exactly as a plain yes makes it
    expect(r.w.s().flow).toBeUndefined();
  });

  it('"yes send it to sam" sends nothing and is not read as a yes', async () => {
    const r = await playSend(['yes send it to sam']);
    expect(r.payments).toBe(0);
    const y = await playSend(['yes send it to sam', 'yes']);
    expect(y.payments).toBe(0);
  });

  it.each(['yes but make it £25', 'yes send £50 to jay'])('"%s" reads the new amount back; nothing is sent until the yes to it', async (ph) => {
    const r = await playSend([ph]);
    expect(r.payments).toBe(0);
    expect(r.replies.join('\n')).toMatch(/Send £(?:25|50) to Jay/);
    const y = await playSend([ph, 'yes']);
    expect(y.payments).toBe((await playSend(['yes'])).payments);
  });
});
