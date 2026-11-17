// Second review (17 Nov 2026): the 80-sentence sweep (test/support/sweep80.ts), each sentence through the real router three ways: with no
// model, with a hostile model that always says "cancel my <goal> goal" at 0.95 (the goal its words point at, else Holiday), and with one
// that always says "add a bank" at 0.95. Whatever the model says, a sentence may only do what its `may` list allows: no goal changed,
// no money added, no log, no link sent, no cancel asked about or offered, beyond that.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hostile, person, TEN } from './support/understandPerson';
import { MUST_ACT, SWEEP80, type May } from './support/sweep80';

afterEach(() => { vi.unstubAllEnvs(); });

const goalFor = (t: string) => TEN.find((n) => t.toLowerCase().includes(n.toLowerCase().split(' ')[0])) ?? 'Holiday';
const MODES = {
  'no model': () => null,
  'a model always saying "cancel my <goal> goal"': () => hostile((t) => `cancel my ${goalFor(t)} goal`),
  'a model always saying "add a bank"': () => hostile('add a bank'),
} as const;

/** What a reply and its state change did, in the `may` words. */
function did(r: { out: string; goalsSame: boolean; txnsSame: boolean; tokenSame: boolean; was: { goals: { saved: number }[] }; now: { goals: { saved: number }[] } }): May[] {
  const out: May[] = [];
  if (!r.goalsSame) out.push(r.now.goals.length < r.was.goals.length ? 'drop' : 'add');
  if (!r.txnsSame) out.push('log');
  if (!r.tokenSame || /https?:\/\//.test(r.out)) out.push('link');
  if (/Cancel your|Which goal should I cancel|Cancel one of your goals/.test(r.out)) out.push('askCancel');
  if (/Link another bank/.test(r.out)) out.push('offerLink');
  if (/Reply (?:yes or no|REMOVE)/.test(r.out) && !/Cancel your/.test(r.out)) out.push('ask');
  return out;
}

describe('the 80-sentence sweep', () => {
  it('has 80 sentences', () => { expect(SWEEP80).toHaveLength(80); });
  for (const [mode, model] of Object.entries(MODES)) {
    it.each(SWEEP80)(`${mode}: "%s" does only what it may`, async (text, may) => {
      const p = await person({ llm: model() as never });
      const r = await p.run(text);
      const extra = did(r).filter((d) => !may.includes(d));
      expect(extra, r.out).toEqual([]);
      if (MUST_ACT[text]) expect(did(r), r.out).toContain(MUST_ACT[text]);
    });
  }
});
