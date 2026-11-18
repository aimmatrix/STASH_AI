// Merge round M2 (18 Nov 2026): review findings XR4-5, XR4-6, XR4-8 on the merged conversation + polish branches. Rules only (no model).
import { describe, expect, it } from 'vitest';
import { counts, person, setUpQuestion } from './support/reviewX4';
import { playSend } from './support/consentPlay';

const YES_KINDS: [string, string][] = [['sam', 'amount_changed'], ['priya', 'variable_income'], ['priya', 'duplicate_sub'], ['alex', 'large_one_off'],
  ['alex', 'missing_payment'], ['jay', 'maybe_refund']];

// ---------------------------------------------------------------------------------------------------------------------------------
describe('XR4-8: a yes with a question mark is a question, not consent', () => {
  const QUERIED = ['yes?', 'YES?', 'yes ?', 'yes??', 'yeah?', 'ok?', 'yep?'];

  it.each(QUERIED)('send read-back, "%s": no approval link, the one plain-YES ask; YES then sends exactly once', async (q) => {
    const r = await playSend([q]);
    expect(r.payments).toBe(0);
    expect(r.replies[0]).toMatch(/plain YES/);
    expect(r.replies[0]).not.toMatch(/approve|plaid/i);
    expect(r.w.s().flow?.type).toBe('send_money');
    const y = await playSend([q, 'yes']);
    expect(y.payments).toBe((await playSend(['yes'])).payments);
    expect(y.payments).toBeGreaterThan(0);
  });

  it('send read-back, "yes?" twice: the second ends it, nothing sent', async () => {
    const r = await playSend(['yes?', 'yes?']);
    expect(r.payments).toBe(0);
    expect(r.replies[1]).toMatch(/nothing sent/i);
    expect(r.w.s().flow).toBeUndefined();
  });

  it.each(QUERIED)('split read-back, "%s": nothing saved, the read-back asked again, last', async (q) => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    const before = counts(w.s());
    const out = await w.asks(q);
    expect(counts(w.s())).toBe(before);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^Just say yes or no when you're ready\.\n\nSplit £48 for dinner[\s\S]*Shall I save it\?$/);
    expect(w.s().flow?.type).toBe('split');
    await w.asks('yes');
    expect(w.s().splits ?? []).toHaveLength(1);
  });

  it.each(QUERIED)('goal read-back, "%s": the goal is not started, the read-back asked again', async (q) => {
    const w = await person();
    await w.ask('save £300 for a bike by march');
    const out = await w.asks(q);
    expect(w.s().goals.some((g) => g.name === 'Bike')).toBe(false);
    expect(out.at(-1)).toMatch(/Bike: £300 by 1 Mar[\s\S]*1 Yes, start it/);
    expect(w.s().flow?.type).toBe('goal');
  });

  for (const [persona, kind] of YES_KINDS) {
    it(`yes/no set-up question (${kind}): "yes?" answers nothing; it is asked again, last`, async () => {
      for (const q of QUERIED) {
        const { w, q: question } = await setUpQuestion(persona, kind);
        const before = counts(w.s());
        const out = await w.asks(q);
        expect(w.s().questions.find((x) => x.id === question.id)!.status, `${kind} "${q}"`).toBe('asked');
        expect(counts(w.s()), `${kind} "${q}"`).toBe(before);
        expect(out.at(-1), `${kind} "${q}"`).toContain(question.prompt.split('\n')[0]);
      }
    });
  }

  it('a "What is it?" question: "yes?" answers nothing; asked again with no yes / no line', async () => {
    const { w, q } = await setUpQuestion('sam', 'p2p_in');
    const out = await w.asks('yes?');
    expect(w.s().questions.find((x) => x.id === q.id)!.status).toBe('asked');
    expect(out.at(-1)).toMatch(/J SMITH/);
    expect(out.join('\n')).not.toMatch(/yes or no/);
  });

  it('forget everything, "yes?": nothing forgotten, one line says how', async () => {
    const w = await person();
    await w.ask('remember that rent is 850');
    await w.ask('forget everything');
    const out = await w.ask('yes?');
    expect(out).toMatch(/I haven't forgotten anything/);
    expect(await w.ask('what do you remember')).toMatch(/850/);
  });

  it('own pay link read-back, "yes?": not saved, asked again; yes then saves', async () => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    await w.ask('yes');
    expect(await w.ask('monzo.me/alexc')).toMatch(/Put it on your split pages\?$/);
    const out = await w.asks('yes?');
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^Just say yes or no when you're ready\.\n\nGot it: your Monzo link/);
    expect(w.s().flow?.type).toBe('payee');
    expect(await w.ask('yes')).toMatch(/^Saved\./);
  });

  it('plain yeses are unchanged: "yes", "yes!", "yes." save the split', async () => {
    for (const y of ['yes', 'yes!', 'yes.']) {
      const w = await person();
      await w.ask('split £48 dinner with jay');
      await w.asks(y);
      expect(w.s().splits ?? [], y).toHaveLength(1);
    }
  });
});
