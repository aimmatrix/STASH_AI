// Merge round M6 (18 Nov 2026), MR3a table (ii): the 100 most ordinary British ways to text yes or no × its 15 open items, kept as a test
// with the reviewer's expectations (test/support/m6Lists.ts, unchanged). Each must work FIRST time: a yes row leaves exactly the state a
// bare "yes" leaves, a no row exactly the state a bare "no" leaves (the WHOLE money state, moneySig). Forget-everything takes only the
// strict yes: the texts that forget are written out (FORGETS), never computed from the code under test.
import { describe, expect, it } from 'vitest';
import { ORDINARY } from './support/m6Lists';
import { FORGETS, OPENERS, moneySig } from './support/m6Tables';

describe('MR3a table (ii): 100 ordinary yes / no texts × 15 items work first time (Merge M6)', () => {
  // (The reviewer's list holds 95 rows, 1425 cells: its report says 100 / 1500.)
  it('has the reviewer\'s 95 rows', () => expect(ORDINARY).toHaveLength(95));
  for (const name of Object.keys(OPENERS)) {
    it(name, async () => {
      const make = OPENERS[name];
      const b = await make(); const before = moneySig(b.s());
      const y = await make(); await y.say('yes'); const yes = moneySig(y.s());
      const n = await make(); await n.say('no'); const no = moneySig(n.s());
      const wrong: string[] = [];
      for (const [text, e] of ORDINARY) {
        const o = await make();
        const out = await o.say(text);
        const got = moneySig(o.s());
        const want = name === 'forget' ? (e === 'A' && FORGETS.has(text) ? [yes] : [before])
          : e === 'A' ? [yes] : e === 'N' ? [no] : [before, yes, no];
        if (!want.includes(got)) wrong.push(`${name}|${text} (${e}): ${got === before ? 'nothing applied' : got === yes ? 'the YES' : got === no ? 'the NO' : got} :: ${out.join(' // ').slice(0, 200)}`);
      }
      expect(wrong).toEqual([]);
    }, 600_000);
  }
});
