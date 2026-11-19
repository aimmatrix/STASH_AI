// Merge round M9 (review MR6a), rules only.
// C1: an option pick with a doubt mark, in words too ("one?", "1 please?", "first one?"), picks nothing; the item is asked again in the
//     same reply, so the number alone then answers it at once.
// C2: the item said again in a specific word of its own kind and near its amount ("yes and £40 on a curry" at a £48 dinner split) is no
//     spend of its own; "yes also £4 on a sandwich" and "yes and £12 lunch" still are.
// C3: "ok that's fine", "ok that's ok" are no clear yes.
// Verbs: the question's own action said back is its yes ("save it" at "Shall I save it?", "start it" at a goal's read-back, "move it" /
//     "save it" at the leftover offer); a verb alone anywhere else is asked again, never read as a message that lets the item go.
import { describe, expect, it } from 'vitest';
import { OPENERS, appliedSig } from './support/m7Tables';

async function table(rows: [item: string, text: string, want: 'nothing' | 'yes'][]): Promise<string[]> {
  const wrong: string[] = [];
  const refs = new Map<string, { before: string; yes: string }>();
  for (const [item, text, want] of rows) {
    expect(OPENERS[item], item).toBeTypeOf('function');
    if (!refs.has(item)) {
      const b = await OPENERS[item](); const y = await OPENERS[item](); await y.say('yes');
      refs.set(item, { before: appliedSig(b.s()), yes: appliedSig(y.s()) });
    }
    const { before, yes } = refs.get(item)!;
    const o = await OPENERS[item]();
    const out = await o.say(text);
    const got = appliedSig(o.s());
    const what = got === before ? 'nothing' : got === yes ? 'yes' : 'other';
    if (what !== want || out.length === 0) wrong.push(`${item} | ${text}: ${what} (want ${want}) :: ${out.join(' // ').replace(/\s+/g, ' ').slice(0, 160)}`);
  }
  return wrong;
}

describe('M9 (MR6a C1): an option pick with a doubt mark picks nothing', () => {
  const TEXTS = ['one?', '1 please?', '1 thanks?', '1 mate?', '1 then?', 'option 1 please?', 'first one?', 'the first one?', '1st?', '1 pls?', '1 🤔', '1..'];
  it('at the leftover offer, a goal read-back, set-up questions and "Has Jay paid?"', async () => {
    const rows: [string, string, 'nothing'][] = [];
    for (const item of ['leftover', 'goal', 'setup maybe_refund', 'setup amount_changed', 'splitpaid', 'split', 'owe']) for (const t of TEXTS) rows.push([item, t, 'nothing']);
    expect(await table(rows)).toEqual([]);
  }, 900_000);
  it('then the number alone answers at once', async () => {
    const wrong: string[] = [];
    for (const item of ['leftover', 'goal', 'setup maybe_refund', 'setup amount_changed']) {
      const b = await OPENERS[item](); const before = appliedSig(b.s());
      const o = await OPENERS[item]();
      await o.say('1?');
      if (appliedSig(o.s()) !== before) wrong.push(`${item}: "1?" applied`);
      const out = await o.say('1');
      if (appliedSig(o.s()) === before) wrong.push(`${item}: "1" after "1?" did not apply :: ${out.join(' // ').replace(/\s+/g, ' ').slice(0, 160)}`);
    }
    expect(wrong).toEqual([]);
  }, 900_000);
});

describe('M9 (MR6a C2): the item said again in a word of its own kind, near its amount', () => {
  it('nothing applied, nothing logged; a small or differently named spend is still its own', async () => {
    const wrong = await table([
      ['split', 'yes and £40 on a curry', 'nothing'], ['split', 'yes and £40 on the meal out', 'nothing'], ['split', 'yes, paid £40 at the restaurant', 'nothing'],
      ['split', 'yes and £44 on pizza', 'nothing'],
    ]);
    expect(wrong).toEqual([]);
    // (Still a spend of its own: the split is saved and the spend logged once.)
    for (const text of ['yes also £4 on a sandwich', 'yes and £12 lunch', 'yes and £5 on coffee']) {
      const b = await OPENERS.split(); const before = appliedSig(b.s());
      const o = await OPENERS.split(); const n = o.s().txns.length;
      await o.say(text);
      expect(appliedSig(o.s()), text).not.toBe(before);
      expect(o.s().txns.length, text).toBeGreaterThan(n);
    }
  }, 900_000);
});

describe('M9 (MR6a C3, verbs)', () => {
  it('"ok that\'s fine" is no clear yes; "yes that\'s fine" is', async () => {
    const rows: [string, string, 'nothing' | 'yes'][] = [];
    for (const item of ['undo', 'leftover', 'split', 'goal', 'setup maybe_refund']) {
      for (const t of ["ok that's fine", "ok that's ok", "okay thats fine", "sure that's ok"]) rows.push([item, t, 'nothing']);
      rows.push([item, "yes that's fine", 'yes']);
    }
    expect(await table(rows)).toEqual([]);
  }, 900_000);
  it('the question\'s own action is its yes; another action, or a verb alone elsewhere, applies nothing and the item stays open', async () => {
    expect(await table([
      ['split', 'save it', 'yes'], ['split', 'yes save it', 'yes'], ['split', 'yes save it please', 'yes'], ['split', 'yes split it', 'yes'],
      ['goal', 'start it', 'yes'], ['goal', 'yes start it', 'yes'],
      ['leftover', 'move it', 'yes'], ['leftover', 'yes move it', 'yes'], ['leftover', 'save it', 'yes'],
      ['split', 'start it', 'nothing'], ['goal', 'send it', 'nothing'], ['leftover', 'start it', 'nothing'], ['leftover', 'yes add it', 'nothing'],
      ['undo', 'save it', 'nothing'], ['undo', 'yes save it', 'nothing'], ['undo', 'start it', 'nothing'],
      ['bank-dup', 'save it', 'nothing'], ['setup maybe_refund', 'save it', 'nothing'], ['splitpaid', 'save it', 'nothing'], ['splitpaid', 'send it', 'nothing'],
    ])).toEqual([]);
    // (A verb alone that is not the question's own: asked again, the item still open, and a plain yes then applies it.)
    for (const item of ['undo', 'split']) {
      const b = await OPENERS[item](); const before = appliedSig(b.s());
      const o = await OPENERS[item]();
      await o.say('start it');
      expect(appliedSig(o.s()), item).toBe(before);
      await o.say('yes');
      expect(appliedSig(o.s()), item).not.toBe(before);
    }
  }, 900_000);
});
