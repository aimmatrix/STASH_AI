// Merge round M8 (review MR5a, findings A1 to A8), rules only. Each text below is NOT a clear yes or no to the open item: nothing is
// applied (the state the yes / no would change is as it was). The plain forms beside them still work first time.
import { describe, expect, it } from 'vitest';
import { OPENERS, appliedSig } from './support/m7Tables';
import { readReply } from '../src/brain/replyRead';

const NOT_CLEAR: Record<string, { items: string[]; texts: string[] }> = {
  'A1: "that\'s ok / fine" alone often means "no thanks, leave it"': {
    items: ['undo', 'leftover', 'goal', 'split', 'bank-dup', 'setup maybe_refund'],
    texts: ["that's ok", "that's okay", "that's fine", 'thats ok', 'thats fine'],
  },
  'A2: a verb yes is a yes only where the question is about that action': {
    // (Review MR6a: at the leftover offer, "save it" and "move it" ARE its yes: see ahrMergeM9.spec.ts. Not listed here.)
    items: ['undo', 'bank-dup', 'setup maybe_refund'],
    texts: ['save it', 'start it', 'use it', 'send it', 'yes save it', 'yes log it', 'yes add it', 'yes start it', 'yes use it'],
  },
  'A3: a lead only the rules read ("right, …", "fine 🤔 …") applies nothing': {
    items: ['split', 'undo', 'leftover', 'bank-dup', 'goal'],
    texts: ['right, how much is left this week', 'fine 🤔 how much is left this week', 'correct? how much is left this week', 'definitely 👎 what can i spend today',
      'right, it was more like £40 on food', 'k what can i spend today'],
  },
  'A4: "i\'m good", "not quite" are no answer to a question of fact': {
    items: ['setup maybe_refund', 'setup amount_changed', 'setup large_one_off'],
    texts: ["i'm good", 'im good', 'not quite'],
  },
  'A5: the item said again in a general word is no spend of its own': {
    items: ['split'],
    texts: ['yes and £40 for the meal', 'yes and £40 on food', 'yes, paid £40 for the meal', 'yes, had £40 of food', 'yes and £40 for the bill'],
  },
  'A6: an option number with a doubt mark picks nothing': {
    items: ['leftover', 'goal', 'setup maybe_refund', 'setup amount_changed'],
    texts: ['1 🤔', '1?', '1..', '1 👎', 'option 1?', '2 🤔'],
  },
  'A8: "yes but thanks": a but after a yes is never only politeness': {
    items: ['undo', 'leftover', 'split', 'goal', 'setup maybe_refund'],
    texts: ['yes but thanks', 'yes but cheers', 'yes but no worries', 'yes but please'],
  },
};

describe('M8 (MR5a): not a clear yes / no applies nothing', () => {
  for (const [name, { items, texts }] of Object.entries(NOT_CLEAR)) {
    it(name, async () => {
      const wrong: string[] = [];
      for (const item of items) {
        expect(OPENERS[item], item).toBeTypeOf('function');
        const b = await OPENERS[item]();
        const before = appliedSig(b.s());
        for (const text of texts) {
          const o = await OPENERS[item]();
          const out = await o.say(text);
          if (appliedSig(o.s()) !== before) wrong.push(`${item} | ${text} :: ${out.join(' // ').replace(/\s+/g, ' ').slice(0, 160)}`);
          if (out.length === 0) wrong.push(`${item} | ${text} :: no reply`);
        }
      }
      expect(wrong).toEqual([]);
    }, 900_000);
  }
});

describe('M8 (MR5a): the plain forms still work first time', () => {
  it('a plain yes, "1", "yes that\'s fine", "yes and £12 lunch" apply at once', async () => {
    const wrong: string[] = [];
    for (const [item, texts] of [
      ['undo', ['yes', "yes that's fine", 'yes thanks for that', 'yes please do that', "yes that's fine by me", 'yes sounds about right']],
      ['leftover', ['yes', '1', "yes that's ok", 'yes cheers for that']],
      ['split', ['yes', 'yes and £12 lunch', 'yes, spent 5 on coffee']],
      ['setup maybe_refund', ['yes', '1']],
    ] as [string, string[]][]) {
      const b = await OPENERS[item]();
      const before = appliedSig(b.s());
      for (const text of texts) {
        const o = await OPENERS[item]();
        const out = await o.say(text);
        if (appliedSig(o.s()) === before) wrong.push(`${item} | ${text} :: ${out.join(' // ').replace(/\s+/g, ' ').slice(0, 160)}`);
      }
    }
    expect(wrong).toEqual([]);
  }, 900_000);

  it('the reader: verbs are a yes only with the question\'s own verbs; "no not at the min" is a plain no', () => {
    // (Review MR6a: a verb alone without the question's verbs is a yes that is not clear, asked again: never a message of its own.)
    expect(readReply('save it')).toEqual({ lead: 'confirm', kind: 'doubt', after: '' });
    expect(readReply('yes save it')).toMatchObject({ lead: 'confirm', kind: 'rest' });
    expect(readReply('save it', /^save it$/)).toEqual({ lead: 'confirm', kind: 'plain' });
    expect(readReply('yes save it', /^save it$/)).toEqual({ lead: 'confirm', kind: 'plain' });
    expect(readReply('yes start it', /^save it$/)).toMatchObject({ lead: 'confirm', kind: 'rest' });
    expect(readReply("that's fine")).toEqual({ lead: null });
    expect(readReply("i'm good")).toEqual({ lead: null });
    expect(readReply('yes but thanks')).toMatchObject({ lead: 'confirm', kind: 'doubt' });
    expect(readReply('no not at the min')).toEqual({ lead: 'decline', kind: 'plain' });
  });
});

// A7: a set-up question waiting quietly under a note ("remember that i like pizza") is not answered by a bare yes after that exchange:
// it is asked again and nothing is applied. A plain yes to the question once it is asked again answers it.
describe('M8 (MR5a A7): a yes after a note does not answer an older question', () => {
  for (const [persona, kind] of [['sam', 'amount_changed'], ['jay', 'maybe_refund'], ['alex', 'large_one_off']] as const) {
    it(`${kind}: forget everything, a note, then "yes"`, async () => {
      const { setUpQuestion } = await import('./support/reviewX4');
      const { w, q } = await setUpQuestion(persona, kind);
      const status = () => w.s().questions.find((x) => x.id === q.id)!;
      for (const t of ['remember that rent is 850', 'forget everything', 'remember that i like pizza']) await w.asks(t);
      const out = await w.asks('yes');
      expect(status().status).toBe('asked');
      expect(status().answer).toBeUndefined();
      expect(out.join('\n')).toContain(q.prompt.split('\n')[0]);
      await w.asks('yes');
      expect(status().status).toBe('answered');
    }, 120_000);
  }
});
