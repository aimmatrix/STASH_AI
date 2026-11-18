// Merge round M3 (18 Nov 2026), MR1a table (i): the reviewer's 80 plain yeses with filler × its 12 open items. Each applies EXACTLY once
// (the state after it is the state after one bare "yes"), first time, with a reply. Rules only.
import { describe, expect, it } from 'vitest';
import { FILLER_YES, OPENERS } from './support/m3Tables';

/** Forget everything takes only the exact "yes" (run 8 task 122, merge M2 decision): these three normalise to it, so they forget. */
const EXACT_YES = new Set(['yes 👍', 'yes!!', 'YES.']);
/** Rows shown to be truly doubtful at an item (none left after M3). */
const DOUBTFUL: Record<string, string[]> = {};

describe('MR1a table (i): 80 filler yeses × 12 open items apply exactly once', () => {
  it('has 80 distinct rows and 12 items', () => {
    expect(new Set(FILLER_YES).size).toBe(80);
    expect(OPENERS).toHaveLength(12);
  });
  for (const [name, takesFiller, make] of OPENERS) {
    it(name, async () => {
      const base = await make();
      const before = base.sig(base.s());
      await base.say('yes');
      const yes = base.sig(base.s());
      expect(yes).not.toBe(before);
      const wrong: string[] = [];
      for (const text of FILLER_YES) {
        if (DOUBTFUL[name]?.includes(text)) continue;
        const o = await make();
        const r = await o.say(text);
        const want = takesFiller || EXACT_YES.has(text) ? yes : before;
        const got = o.sig(o.s());
        if (got !== want || r.length === 0) wrong.push(`${text}: ${got} (want ${want}) :: ${r.join(' // ').slice(0, 160)}`);
      }
      expect(wrong).toEqual([]);
    }, 300_000);
  }
});
