// Final review (17 Nov 2026) of the understanding work: a spend is held back as "negated" only when the negation governs the spending
// word. A negation in another clause must not lose a real spend.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { person } from './support/understandPerson';
import { spendNegated } from '../src/brain/speechAct';

afterEach(() => { vi.unstubAllEnvs(); });

describe('a spend is negated only when the negation governs the spending word', () => {
  it.each([
    "i didn't spend 12 on lunch", 'never spent 20 on a taxi', "I haven't spent anything today", 'i did not actually spend 20 on that',
    'not spending £30 on that', "i won't spend 50 on shoes", 'didnt buy the £40 jacket', "i haven't paid the £60 yet",
  ])('negated: %s', (t) => { expect(spendNegated(t)).toBe(true); });

  it.each([
    "didn't have breakfast so spent £6 on a sandwich", "can't believe I spent £40 on dinner", 'spent £12 on lunch, not bad',
    'i spent 20 on a taxi lol never again', "spent 30 on petrol, wasn't cheap", "wasn't planning to but spent £15 on drinks",
    'no way, spent £60 on shoes', "couldn't resist, spent £9 on cake", 'spent 12 on lunch',
  ])('not negated: %s', (t) => { expect(spendNegated(t)).toBe(false); });

  it('"didn\'t have breakfast so spent £6 on a sandwich" is logged once', async () => {
    const p = await person({ llm: null as never });
    const r = await p.run("didn't have breakfast so spent £6 on a sandwich");
    expect(r.txnsSame, r.out).toBe(false);
    expect(r.out).toMatch(/^Got it, £6/);
  });

  it('"i never spent 20 on lunch" logs nothing', async () => {
    const p = await person({ llm: null as never });
    const r = await p.run('i never spent 20 on lunch');
    expect(r.txnsSame, r.out).toBe(true);
  });
});
