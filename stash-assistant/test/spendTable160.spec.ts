// Fix round 2 (N2, N5, N6): 160+ spend sentences read end to end (router, rules only, no model). See test/fixtures/spendTable160.ts.
import { describe, it, expect } from 'vitest';
import { person } from './support/understandPerson';
import { LOG, NOT, MENU } from './fixtures/spendTable160';

const TWO = ['Italy holiday', 'Holiday'];

async function read(text: string) {
  const p = await person({ goals: TWO });
  const r = await p.run(text);
  const added = r.now.txns.filter((t) => !r.was.txns.some((x) => x.id === t.id));
  return { out: r.out, added };
}

describe('spend table: 80 sentences that log', () => {
  it('holds at least 80 rows', () => { expect(LOG.length).toBeGreaterThanOrEqual(80); });
  it.each(LOG)('"%s" logs %i', async (text, amount, label, category) => {
    const { out, added } = await read(text);
    expect(added, out).toHaveLength(1);
    expect(-added[0].amount, 'amount').toBe(amount);
    expect(added[0].description.toLowerCase(), 'label').toBe(label ?? 'cash spend');
    expect(added[0].category, 'category').toBe(category);
  });
});

describe('spend table: 80 sentences that log nothing', () => {
  it('holds at least 80 rows', () => { expect(NOT.length).toBeGreaterThanOrEqual(80); });
  it.each(NOT)('"%s" (%s) logs nothing and offers no log', async (text) => {
    const { out, added } = await read(text);
    expect(added, out).toEqual([]);
    expect(out).not.toMatch(/\bLog [£₦]|^Got it, [£₦]/);
  });
});

describe('spend table: too many words and no spending word: the menu offers it, nothing logged yet', () => {
  it.each(MENU)('"%s"', async (text) => {
    const { out, added } = await read(text);
    expect(added).toEqual([]);
    expect(out).toMatch(/^Did you mean one of these\?\n1 Log £\d+ you spent/);
  });
});
