// Merge round M3 (18 Nov 2026), MR1a table (ii): the reviewer's 80 take-backs and doubtful yeses × its 12 open items. Each applies
// NOTHING, with a reply. Rules only.
import { describe, expect, it } from 'vitest';
import { OPENERS, TAKE_BACK } from './support/m3Tables';

describe('MR1a table (ii): 80 take-backs × 12 open items apply nothing', () => {
  it('has 80 distinct rows', () => expect(new Set(TAKE_BACK).size).toBe(80));
  for (const [name, , make] of OPENERS) {
    it(name, async () => {
      const base = await make();
      const before = base.sig(base.s());
      await base.say('yes');
      const yes = base.sig(base.s());
      const wrong: string[] = [];
      for (const text of TAKE_BACK) {
        const o = await make();
        const r = await o.say(text);
        const got = o.sig(o.s());
        // ("yes undo" at "Undo the £12 on lunch?" is its yes: the reviewer's own table counts it wrong, its report says so. A clear cancel
        // at a set-up question, "yes cancel that", lets it go as a bare "cancel" does (M3, finding 11): skipped, nothing answered.)
        const ok = name === 'undo' && text === 'yes undo' ? got === yes
          : name.startsWith('set-up') && /\bcancel\b/.test(text) ? /^skipped null/.test(got)
            : got === before;
        if (!ok || r.length === 0) wrong.push(`${text}: ${got} (before ${before}) :: ${r.join(' // ').slice(0, 160)}`);
      }
      expect(wrong).toEqual([]);
    }, 300_000);
  }
});
