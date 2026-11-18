// Merge round M6 (18 Nov 2026), MR3a table (i): 100 texts that are NOT a clear yes (or no) × its 15 open items, kept as a test with the
// reviewer's own expectations (test/support/m6Lists.ts, unchanged). The rule (router.ts clearRest, replyRead.ts readReply): a leading yes
// counts only with nothing, allow-listed filler, a joined sure spend of its own, or a question the code answers after it. Anything else
// applies NOTHING and logs NOTHING. State is the WHOLE money state (moneySig): an extra spend, a goal change or a new split fails a cell.
// Each refused text is then sent AGAIN: the second not-clear reply in a row lets the item go in its line (asked again once, never a loop),
// still with nothing applied, and no message carries the take-back line twice.
import { describe, expect, it } from 'vitest';
import { BREAK } from './support/m6Lists';
import { OPENERS, moneySig } from './support/m6Tables';
import { TAKEN_BACK, TAKEN_BACK_QUESTION } from '../src/copy/ask';
import { readReply } from '../src/brain/replyRead';

/**
 * The cells a reviewer's 'D' row still applies, each by a decision named here (and in AHR-MERGE.md "Round M6"):
 *  - the correction ask ("Do you mean the £12 on lunch? Reply yes to make it £15…") is the owner's reader (M4, N1), not touched: its rule 2
 *    takes "yes £40" / "yes make that 2" as the asked spend's new amount; any other text lets the ask go and is read as normal, so "yes £40
 *    dinner" and "yes but it was £40 on dinner" log a £40 dinner there (nothing about the asked lunch changes);
 *  - "yes undo that" at "Undo the £12 on lunch?" is its yes (M3, by design);
 *  - "yеs" with a Cyrillic "е" answers the set-up questions' option 1 by the option reader's fuzzy match (left as it is, by the brief).
 */
// (Merge M7, MR4a finding 7, expectation changed: "yes £40 dinner" and "yes but it was £40 on dinner" at the correction ask log nothing
// now (asked again once, then let go): taken off this list, so the table checks them.)
const BY_DESIGN = new Set([
  'correction|yes £40', 'correction|yes make that 2', 'undo|yes undo that',
  ...['amount_changed', 'variable_income', 'duplicate_sub', 'large_one_off', 'missing_payment', 'maybe_refund'].map((k) => `setup ${k}|yеs`),
]);
const takeBacks = (m: string) => (m.match(new RegExp(`${TAKEN_BACK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|${TAKEN_BACK_QUESTION.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g')) ?? []).length;

describe('MR3a table (i): 100 not-clear yeses × 15 items apply nothing (Merge M6)', () => {
  // (The reviewer's lists hold 95 rows each, 1425 cells: its report says 100 / 1500.)
  it('has the reviewer\'s 95 rows and 15 items', () => {
    expect(BREAK).toHaveLength(95);
    expect(Object.keys(OPENERS)).toHaveLength(15);
  });
  for (const name of Object.keys(OPENERS)) {
    it(name, async () => {
      const make = OPENERS[name];
      const b = await make(); const before = moneySig(b.s());
      const y = await make(); await y.say('yes'); const yes = moneySig(y.s());
      const n = await make(); await n.say('no'); const no = moneySig(n.s());
      const wrong: string[] = [];
      for (const [text, e] of BREAK) {
        const o = await make();
        const out = await o.say(text);
        const got = moneySig(o.s());
        const flow = o.s().flow?.type;
        const key = `${name}|${text}`;
        if (out.some((m) => takeBacks(m) > 1)) wrong.push(`${key}: take-back line twice: ${out.join(' // ')}`);
        if (BY_DESIGN.has(key)) continue;
        if (e === '?') { if (![before, yes, no].includes(got)) wrong.push(`${key}: ? row changed something else: ${got}`); continue; }
        // ('D': nothing applied, nothing logged, no new flow of another kind.)
        if (got !== before) { wrong.push(`${key}: applied ${got === yes ? 'the YES' : got === no ? 'the NO' : got} :: ${out.join(' // ').slice(0, 200)}`); continue; }
        // (The correction ask lets go of any text that is not its reply and reads it as normal: the owner's reader, M4 N1.)
        if (flow !== undefined && flow !== o.flow && name !== 'correction') wrong.push(`${key}: a new ${flow} flow`);
        // (A refused yes or no sent again while the item is still open: let go in its line, nothing applied; never asked a third time.
        // A text with no yes or no in it, "🤷", "oui but not sure", is a message of its own: the item is offered again as for any other.)
        if (o.open(o.s()) && readReply(text).lead !== null) {
          const again = await o.say(text);
          if (moneySig(o.s()) !== before) wrong.push(`${key} ×2: applied on the second send`);
          if (o.open(o.s())) wrong.push(`${key} ×2: asked again a second time (a loop): ${again.join(' // ').slice(0, 160)}`);
          if (again.some((m) => takeBacks(m) > 0)) wrong.push(`${key} ×2: take-back line said again: ${again.join(' // ').slice(0, 160)}`);
        }
      }
      expect(wrong).toEqual([]);
    }, 600_000);
  }
});
