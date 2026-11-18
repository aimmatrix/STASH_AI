// Merge round M7 (18 Nov 2026), MR4a table (ii): the reviewer's 100 ordinary British yes / no texts × its open items (forget everything
// excluded: it takes only the strict yes, test/ahrMergeM6TableOrdinary.spec.ts), kept as a test with the reviewer's A / N expectations
// (test/support/m7Tables.ts, unchanged). Each works FIRST time (the state a bare "yes" or "no" leaves) or, when asked again with nothing
// applied, on the SECOND try with a plain "yes" / "no". Never the wrong direction.
import { describe, expect, it } from 'vitest';
import { ITEMS, OPENERS, ORDINARY2, appliedSig } from './support/m7Tables';

/** Finding 9: ordinary replies the reviewer found refused everywhere, now a plain yes or no (written out, first time at every item). */
const FIRST_TIME = ["no i haven't", "no i don't", "no it isn't", 'yes that would be great', 'yeah sounds good to me', 'yes do that', 'yes confirm', "no don't save it",
  'no keep it', 'yes that would be lovely', 'yeah that works for me', 'yes please, that would be great', 'yeah that sounds good', 'no leave it as it is', "no don't",
  'no, thank you though', 'yes and thanks for the reminder'];
/**
 * By decision (AHR-MERGE.md "Round M7"), asked again first time: "yes i think so" (T2: "I'm not sure"), "yes send the link" (a request),
 * "yes, going out friday" / "yes, I'm at uni" (a fact after a yes is no (c): left asked again), "ok £12 lunch and £3 bus" (two spends).
 * A no with a cancel or way-out word may let the item go with nothing applied ("no cancel it" at a set-up question skips it).
 */
const LET_GO_NO = /\b(?:cancel|leave|skip|not now|not today|not yet|not this time)\b/;

describe('MR4a table (ii): 100 ordinary yes / no texts × 16 items work first or second time, never the wrong way (Merge M7)', () => {
  it('has the reviewer\'s 100 rows', () => expect(ORDINARY2).toHaveLength(100));
  for (const item of ITEMS.filter((x) => x !== 'forget')) {
    it(item, async () => {
      const b = await OPENERS[item](); const before = appliedSig(b.s());
      const y = await OPENERS[item](); await y.say('yes'); const yes = appliedSig(y.s());
      const n = await OPENERS[item](); await n.say('no'); const no = appliedSig(n.s());
      const wrong: string[] = [];
      for (const [text, e] of ORDINARY2) {
        const want = e === 'A' ? yes : no;
        const other = e === 'A' ? no : yes;
        const o = await OPENERS[item]();
        const out = await o.say(text);
        const got = appliedSig(o.s());
        if (got === want) continue;
        if (got === other && other !== before && other !== want) { wrong.push(`${item}|${text} (${e}): the WRONG direction :: ${out.join(' // ').slice(0, 160)}`); continue; }
        if (got !== before) { wrong.push(`${item}|${text} (${e}): something else applied :: ${out.join(' // ').slice(0, 160)}`); continue; }
        if (FIRST_TIME.includes(text)) wrong.push(`${item}|${text} (${e}): not first time :: ${out.join(' // ').slice(0, 160)}`);
        if (!o.open(o.s())) {
          if (!(e === 'N' && LET_GO_NO.test(text))) wrong.push(`${item}|${text} (${e}): let go with nothing applied :: ${out.join(' // ').slice(0, 160)}`);
          continue;
        }
        await o.say(e === 'A' ? 'yes' : 'no');
        if (appliedSig(o.s()) !== want) wrong.push(`${item}|${text} (${e}): not even on the second try`);
      }
      expect(wrong).toEqual([]);
    }, 600_000);
  }
});
