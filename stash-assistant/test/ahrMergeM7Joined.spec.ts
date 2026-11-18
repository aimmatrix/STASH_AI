// Merge round M7 (18 Nov 2026), T1: branch (c), the joined spend. A yes followed by a spend is the reply AND a spend of its own only when
// the spend is joined by a word ("and", "also", "plus", "oh and", "&", "+") or by a comma / full stop FOLLOWED BY a spend verb ("spent",
// "paid", "bought", "got", "had", "logged"), and holds no correction or approximation word ("about", "more like", "it was", "i do",
// "just"…). 40 joined texts, the expectation written out, across every open item that has an amount.
import { describe, expect, it } from 'vitest';
import { OPENERS, appliedSig, cashOf } from './support/m7Tables';
import { readReply } from '../src/brain/replyRead';

/** [text, the spend's pence] — a spend of its own: the yes is applied and the spend is logged once. */
const OWN: [string, number][] = [
  ['yes and £5 on coffee', 500], ['yes, spent £5 on coffee', 500], ['yes. paid £3 for the bus', 300], ['yes and £3 bus', 300], ['yes also £4 on a sandwich', 400],
  ['yes plus £6 cinema', 600], ['yes & £7 taxi', 700], ['yes + £2 on gum', 200], ['yes oh and £5 coffee', 500], ['yes, spent £9 on a book', 900],
  ['yes. bought a £15 shirt', 1500], ['yes, got a £4 coffee', 400], ['yes, had a £6 sandwich', 600], ['yes and spent £8 on a magazine', 800], ['yes and £11 on petrol', 1100],
  ['yes, paid £5 for parking', 500], ['yes also spent £4 on chips', 400], ['yes and £13 on a phone case', 1300], ['yes plus spent £2 on sweets', 200], ['yeah and £3 on a cake', 300],
];
/** Not a spend of its own (no joiner word or spend verb, or a correction / approximation word): nothing applied, nothing logged. */
const NOT_OWN = [
  'yes, £40 on food', 'yes. £40 on food', 'yes £40 for the food', 'yes, £15 for coffee', 'yes, about £40 for food', 'yes and about £5 on coffee', 'yes and roughly £6 cinema',
  'yes, more like £40 on food', 'yes and it was £5 coffee', 'yes, it was £40 for the meal', 'yes and £5 coffee ish', 'yes and around £7 taxi', 'yes, i do £40 for food',
  'yes and actually £5 coffee', 'yes and £5 coffee instead', 'yes and just £5 coffee', 'yes and not £5 coffee', 'yes, closer to £40 for food', 'yes, rather £40 on food',
  'yes and only £5 coffee',
];
/** Every open item with an amount (MR4a's openers). */
const ITEMS = ['split', 'owe', 'goal', 'undo', 'bank-dup', 'leftover', 'clarify', 'splitpaid', 'setup amount_changed'];
describe('T1: a joined spend after a yes (Merge M7)', () => {
  it('has 40 texts', () => expect(OWN.length + NOT_OWN.length).toBe(40));
  it('the reader: OWN are (c) candidates joined, NOT_OWN never a joined rest without a correction', () => {
    for (const [t] of OWN) expect(readReply(t), t).toMatchObject({ lead: 'confirm', kind: 'rest', joined: true });
    for (const t of NOT_OWN) {
      const r = readReply(t);
      expect(r.lead, t).toBe('confirm');
      expect(r.lead !== null && (r.kind === 'doubt' || (r.kind === 'rest' && !r.joined)), t).toBe(true);
    }
  });
  for (const item of ITEMS) {
    it(item, async () => {
      const b = await OPENERS[item](); const before = appliedSig(b.s());
      const wrong: string[] = [];
      for (const [text, pence] of OWN) {
        const y = await OPENERS[item](); await y.say('yes'); const yes = appliedSig(y.s(), { skipCash: pence });
        const o = await OPENERS[item]();
        const out = await o.say(text);
        if (cashOf(o.s(), pence) - cashOf(b.s(), pence) !== 1) wrong.push(`${item}|${text}: the spend is not logged once :: ${out.join(' // ').slice(0, 160)}`);
        if (appliedSig(o.s(), { skipCash: pence }) !== yes) wrong.push(`${item}|${text}: the item is not its yes :: ${out.join(' // ').slice(0, 160)}`);
      }
      for (const text of NOT_OWN) {
        const o = await OPENERS[item]();
        const out = await o.say(text);
        if (appliedSig(o.s()) !== before) wrong.push(`${item}|${text}: applied or logged :: ${out.join(' // ').slice(0, 160)}`);
      }
      expect(wrong).toEqual([]);
    }, 600_000);
  }
});
