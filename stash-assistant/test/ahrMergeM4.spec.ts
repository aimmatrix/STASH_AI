// Merge M4: MR2a findings (review A of the merged branch). The design change's tables are ahrMergeM4Tables*.spec.ts.
import { describe, expect, it } from 'vitest';
import { world, DETAILS, say } from './support/sendWorld';
import { person } from './support/reviewX4';
import { readReply, strictYesRaw } from '../src/brain/replyRead';

// ---------------------------------------------------------------------------------------------------------------------------------------
// A1: the strict YES is judged on the RAW text. 60 texts (emoji, dots, question marks, case, spaces): at the send read-back exactly the
// strict ones create a payment (once); at forget everything exactly the exact yes forgets.
// ---------------------------------------------------------------------------------------------------------------------------------------
/** [text, sends at the read-back, forgets everything] */
const RAW_YES: [string, boolean, boolean][] = [
  ['yes', true, true], ['YES', true, true], ['Yes', true, true], ['yes!', true, true], ['yes!!', true, true], ['YES!!!', true, true],
  ['yes.', true, true], ['Yes.', true, true], ['  yes  ', true, true], ['yes 👍', true, true], ['yes ✅', true, true], ['yes 👌', true, true],
  ['yes 🙏', true, true], ['yes 😊', true, true], ['YES 👍👍', true, true], ['yes! 🎉', true, true], ['yes ❤️', true, true], ['Yes 💯', true, true],
  ['yeah', true, false], ['yep', true, false], ['aye', true, false], ['yea', true, false], ['yass', true, false], ['yes do it', true, false],
  ['yes, send it', true, false], ['Yes please', true, false],
  ['yes 🤔', false, false], ['yes 😬', false, false], ['yes ❌', false, false], ['yes 👎', false, false], ['yes..', false, false],
  ['yes…', false, false], ['yes...', false, false], ['yes?', false, false], ['yes ?', false, false], ['YES?', false, false], ['yes!?', false, false],
  ['yes?!', false, false], ['yes 🙄', false, false], ['yes 😐', false, false], ['yes 😕', false, false], ['yes 😒', false, false],
  ['yes 💀', false, false], ['yes 😭', false, false], ['yes 🤷', false, false], ['yes 🤷‍♂️', false, false], ['yes 😳', false, false],
  ['yes 🤨', false, false], ['yes 🚫', false, false], ['yes 🛑', false, false], ['yes 👍?', false, false], ['yes 👍..', false, false],
  ['yes 👎👍', false, false], ['yes 👍👎', false, false], ['yes!!..', false, false], ['yes. .', false, false], ['y e s', false, false],
  ['yes ..', false, false], ['yes 😅', false, false], ['yes 🫠', false, false],
];

describe('A1: the strict YES on the raw text', () => {
  it('the table has 60 rows', () => { expect(RAW_YES.length).toBe(60); });
  it('send money: only the strict YES creates a payment, once; the rest get the plain-YES ask and a YES then sends once', async () => {
    const wrong: string[] = [];
    for (const [text, sends] of RAW_YES) {
      const w = await world({ env: { SPLIT_ENABLED: '1' } });
      await w.say('send £20 to Jay for dinner');
      await w.say(DETAILS);
      const creates = () => w.paths('/payment_initiation/payment/create').length;
      const out = await say(w, text); await w.flush();
      if (creates() !== (sends ? 1 : 0)) wrong.push(`${JSON.stringify(text)}: ${creates()} creates :: ${out.join(' // ')}`);
      // ("y e s" is no yes at all: the read-back ends, nothing sent, as for any other text.)
      if (!sends && readReply(text).lead !== null) {
        if (!/plain YES/.test(out.join('\n'))) wrong.push(`${JSON.stringify(text)}: no plain-YES ask :: ${out.join(' // ')}`);
        await say(w, 'YES'); await w.flush();
        if (creates() !== 1) wrong.push(`${JSON.stringify(text)} then YES: ${creates()} creates`);
      }
    }
    expect(wrong).toEqual([]);
  }, 300_000);
  it('forget everything: only the exact yes forgets', async () => {
    const wrong: string[] = [];
    for (const [text, , forgets] of RAW_YES) {
      const w = await person();
      await w.ask('remember that rent is 850');
      await w.ask('forget everything');
      const out = await w.asks(text);
      const active = (w.s().memories ?? []).filter((m) => m.status === 'active').length;
      if (active !== (forgets ? 0 : 1)) wrong.push(`${JSON.stringify(text)}: ${active} active :: ${out.join(' // ')}`);
      if (out.length === 0) wrong.push(`${JSON.stringify(text)}: no reply`);
    }
    expect(wrong).toEqual([]);
  }, 300_000);
  it('the one reader: a doubtful emoji, "?", ".." or "…" after a yes is never a plain yes', () => {
    for (const t of ['yes 🤔', 'yes 😬', 'yes ❌', 'yes 👎', 'yes..', 'yes…', 'yes?']) expect(readReply(t), t).toMatchObject({ lead: 'confirm', kind: 'doubt' });
    for (const t of ['yes 👍', 'yes ✅', 'yes!', 'yes.']) expect(readReply(t), t).toEqual({ lead: 'confirm', kind: 'plain' });
    expect(strictYesRaw('yes 👎', /^yes$/)).toBe(false);
  });
});
