// Hardening B6 (UX-12): shops, brands, bills and categories are not people. "pay Tesco £20" never asks for Tesco's sort code: it says
// Tesco is not someone Stash can pay, and how to log the spend. Read from what Stash already knows: the person's own card and direct-debit
// payees in their bank feed, the category guesser's words, and a short backstop list of very common UK names.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { world, type World } from './support/sendWorld';
import * as copy from '../src/copy/sendMoney';
import type { Txn } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

function feed(w: World, txns: Partial<Txn>[]): void {
  const s = w.s();
  s.txns = [...s.txns, ...txns.map((t, i) => ({ id: `b6-${i}`, date: '2026-11-15', amount: -1500, description: 'X', type: 'card', ...t }) as Txn)];
  w.deps.store.put(s);
}

describe('B6: not a person', () => {
  for (const [words, name, amount] of [
    ['pay Tesco £20', 'Tesco', '£20'], ['send £10 to Netflix', 'Netflix', '£10'], ['pay Uber £12', 'Uber', '£12'],
    ['pay lunch £20', 'Lunch', '£20'], ['send £30 to Amazon', 'Amazon', '£30'], ['pay Deliveroo £18', 'Deliveroo', '£18'],
  ] as const) {
    it(`"${words}": one line, no details asked, nothing at Plaid`, async () => {
      const w = await world();
      expect(await w.say(words)).toBe(copy.notAPerson(name, amount));
      expect(w.s().flow).toBeUndefined();
      expect(w.paths()).toEqual([]);
    });
  }

  it("a shop from the person's own bank feed (card or direct debit) is not a person", async () => {
    const w = await world();
    feed(w, [{ description: 'WAGAMAMA LONDON 4821', counterparty: 'Wagamama', type: 'card' }, { description: 'OCTOPUS ENERGY', counterparty: 'Octopus Energy', type: 'direct_debit' }]);
    expect(await w.say('pay Wagamama £15')).toBe(copy.notAPerson('Wagamama', '£15'));
    expect(await w.say('send £40 to Octopus Energy')).toBe(copy.notAPerson('Octopus Energy', '£40'));
  });

  it('a person paid by bank transfer, or a name no shop has, is still asked about as before', async () => {
    const w = await world();
    feed(w, [{ description: 'JAY SMITH', counterparty: 'Jay Smith', type: 'faster_payment' }]);
    expect(await w.say('send £20 to Jay Smith')).toMatch(/^What's Jay Smith's sort code/);
    await w.say('no');
    expect(await w.say('send £20 to Priya')).toMatch(/^What's Priya's sort code/);
  });

  it('the words', () => {
    expect(copy.notAPerson('Tesco', '£20')).toBe('Tesco isn\'t someone I can pay. If you spent £20 there, say "spent £20 at Tesco".');
  });
});
