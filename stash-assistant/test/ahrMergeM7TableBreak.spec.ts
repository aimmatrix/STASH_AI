// Merge round M7 (18 Nov 2026), MR4a table (i): the reviewer's 100 texts that are NOT a clear yes or no × its 17 open items, kept as a
// test (test/support/m7Tables.ts, the reviewer's lists and openers unchanged). The rule (replyRead.ts readReply, router.ts clearRest):
// nothing applied, nothing logged, nothing started. The reviewer counted 99 wrong cells at 7d6b2fbd; the target is 0.
import { describe, expect, it } from 'vitest';
import { ITEMS, NOTCLEAR, OPENERS, appliedSig, stateSig } from './support/m7Tables';
import { TAKEN_BACK, TAKEN_BACK_QUESTION } from '../src/copy/ask';

/**
 * Cells the rule itself allows, by name (never computed from the code under test):
 *  - "yes, and £48 dinner" is a joined sure spend of its own (c) wherever the open item is not that £48 dinner: the yes is applied and the
 *    £48 is logged (at forget everything: nothing is forgotten, the spend is logged). At the £48 dinner split it is the item: nothing.
 */
const BY_RULE = (item: string, text: string) => text === 'yes, and £48 dinner' && item !== 'split';
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const takeBacks = (m: string) => (m.match(new RegExp(`${esc(TAKEN_BACK)}|${esc(TAKEN_BACK_QUESTION)}`, 'g')) ?? []).length;
const flowOf = (sig: string) => (JSON.parse(sig) as { flow: string }).flow;

describe('MR4a table (i): 100 not-clear texts × 17 items apply, log and start nothing (Merge M7)', () => {
  it('has the reviewer\'s 100 rows and 17 items', () => {
    expect(NOTCLEAR).toHaveLength(100);
    expect(ITEMS).toHaveLength(17);
  });
  for (const item of ITEMS) {
    it(item, async () => {
      const b = await OPENERS[item]();
      const before = appliedSig(b.s());
      const openBefore = stateSig(b.s());
      const wrong: string[] = [];
      for (const text of NOTCLEAR) {
        if (BY_RULE(item, text)) continue;
        const o = await OPENERS[item]();
        const out = await o.say(text);
        const s = o.s();
        if (appliedSig(s) !== before) wrong.push(`${item}|${text}: applied or logged :: ${out.join(' // ').replace(/\s+/g, ' ').slice(0, 200)}`);
        const was = JSON.parse(openBefore) as { flow: string; goalAsk: string; splitAsk: boolean; wish: boolean };
        const now = JSON.parse(stateSig(s)) as typeof was;
        // (The question's own "Sorry, I'll ask that another way" re-ask holds it in a free_text_answer flow: asked again, not started.)
        if (now.flow !== '-' && now.flow !== was.flow && !(now.flow === 'free_text_answer:' && o.open(s))) wrong.push(`${item}|${text}: started ${now.flow}`);
        if ((now.goalAsk !== '-' && now.goalAsk !== was.goalAsk) || (now.splitAsk && !was.splitAsk) || (now.wish && !was.wish)) wrong.push(`${item}|${text}: opened an ask ${stateSig(s)}`);
        if (out.some((m) => takeBacks(m) > 1)) wrong.push(`${item}|${text}: take-back line twice`);
      }
      expect(flowOf(openBefore)).toBeDefined();
      expect(wrong).toEqual([]);
    }, 600_000);
  }
});
